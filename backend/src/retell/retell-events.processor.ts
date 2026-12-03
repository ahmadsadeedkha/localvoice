import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { Job, Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { WalletService } from '../billing/wallet/wallet.service';
import { PricingService } from '../billing/pricing/pricing.service';
import { TelnyxCostService } from '../billing/pricing/telnyx-cost.service';
import { computeCallCharge } from '../billing/pricing/call-pricing';
import { Tenant } from '../database/entities/tenant.entity';
import {
  WebhookEvent,
  WebhookEventStatus,
  WebhookProvider,
} from '../database/entities/webhook-event.entity';

// Telnyx records can take a while to appear: wait, then retry for ~15 more minutes
const TELEPHONY_FIRST_DELAY_MS = 90_000;

type RetellCost = { cents: number; reported: number | null };

@Processor('retell-events')
export class RetellEventsProcessor extends WorkerHost {
  private readonly log = new Logger(RetellEventsProcessor.name);

  constructor(
    private wallets: WalletService,
    @InjectRepository(Tenant) private tenants: Repository<Tenant>,
    @InjectRepository(WebhookEvent) private events: Repository<WebhookEvent>,
    @InjectQueue('notifications') private notifications: Queue,
    private readonly config: ConfigService,
    private readonly pricing: PricingService,
    private readonly telnyx: TelnyxCostService,
    @InjectQueue('retell-events') private billingQueue: Queue,
  ) {
    super();
  }

  async process(job: Job) {
    const { call, tenantId: resolvedTenantId } = job.data;
    const key = {
      provider: WebhookProvider.Retell,
      externalEventId:
        job.data.externalEventId ?? `${call.call_id}:${job.name}`,
    };
    try {
      let tenantId: string | null = null;
      if (job.name === 'call_ended')
        tenantId = await this.onCallEnded(call, resolvedTenantId);
      else if (job.name === 'call_telephony_cost')
        tenantId = await this.onTelephonyCost(job, call, resolvedTenantId);
      else if (job.name === 'call_analyzed')
        tenantId = await this.onCallAnalyzed(call, resolvedTenantId);

      await this.events.update(key, {
        status: WebhookEventStatus.Processed,
        processedAt: new Date(),
        tenantId,
        error: null,
      });
    } catch (e) {
      await this.events.update(key, {
        status: WebhookEventStatus.Failed,
        error: e instanceof Error ? e.message : String(e),
      });
      throw e; // lets BullMQ retry
    }
  }

  private async resolveTenantId(call: any): Promise<string | null> {
    if (call.metadata?.tenant_id) return call.metadata.tenant_id;
    const byAgent = await this.tenants.findOne({
      where: { retellAgentId: call.agent_id },
      select: { id: true },
    });
    return byAgent?.id ?? null;
  }

  /** Retell's real cost in cents; an estimate (flagged by reported = null) if missing. */
  private retellCost(call: any, seconds: number): RetellCost {
    const reported = call.call_cost?.combined_cost;
    const has =
      typeof reported === 'number' && Number.isFinite(reported) && reported > 0;
    return {
      cents: has
        ? reported
        : (this.config.getOrThrow<number>('ESTIMATED_COST_PER_MINUTE') *
            100 *
            seconds) /
          60,
      reported: has ? reported : null,
    };
  }

  private estimateTelephonyCents(seconds: number): number {
    return (
      (this.config.getOrThrow<number>('ESTIMATED_TELEPHONY_COST_PER_MINUTE') *
        100 *
        seconds) /
      60
    );
  }

  private async onCallEnded(
    call: any,
    resolvedTenantId?: string,
  ): Promise<string | null> {
    const tenantId = resolvedTenantId ?? (await this.resolveTenantId(call));
    if (!tenantId) {
      console.warn('No tenant for call', call.call_id);
      return null;
    }

    const seconds = Math.ceil((call.duration_ms ?? 0) / 1000);
    if (seconds <= 0) return tenantId; // never connected / zero duration
    const retell = this.retellCost(call, seconds);
    const base = { call, tenantId, seconds, retell };

    // Not a Telnyx call (web call, or a number bought in Retell): Retell's cost
    // already includes the telephony, so bill straight away.
    if (!(await this.telnyx.usesTelnyx(call))) {
      await this.charge({ ...base, telephonyCents: null, note: null });
      return tenantId;
    }

    // Telnyx call, but no API key to look up its real cost: bill an estimate now.
    if (!this.telnyx.hasApiKey()) {
      await this.charge({
        ...base,
        telephonyCents: this.estimateTelephonyCents(seconds),
        note: 'Telnyx cost estimated',
      });
      return tenantId;
    }

    let actual: number | null = null;
    try {
      actual = await this.telnyx.findCallCostCents(call);
    } catch (e) {
      this.log.warn(
        `Telnyx lookup failed for ${call.call_id}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
    if (actual !== null) {
      await this.charge({ ...base, telephonyCents: actual, note: null });
      return tenantId;
    }

    // The Telnyx record isn't available yet: finish billing in a delayed job
    // (a slim copy of the call, without the transcript).
    await this.billingQueue.add(
      'call_telephony_cost',
      {
        tenantId,
        call: {
          call_id: call.call_id,
          call_type: call.call_type,
          direction: call.direction,
          from_number: call.from_number,
          to_number: call.to_number,
          start_timestamp: call.start_timestamp,
          duration_ms: call.duration_ms,
          call_cost: call.call_cost,
          metadata: call.metadata,
          agent_id: call.agent_id,
        },
      },
      {
        jobId: `telephony-${call.call_id}`,
        delay: TELEPHONY_FIRST_DELAY_MS,
        attempts: 6,
        backoff: { type: 'exponential', delay: 60_000 },
        removeOnComplete: 1000,
      },
    );
    return tenantId;
  }

  private async onTelephonyCost(
    job: Job,
    call: any,
    resolvedTenantId?: string,
  ): Promise<string | null> {
    const tenantId = resolvedTenantId ?? (await this.resolveTenantId(call));
    if (!tenantId) return null;
    const seconds = Math.ceil((call.duration_ms ?? 0) / 1000);
    if (seconds <= 0) return tenantId;
    const base = {
      call,
      tenantId,
      seconds,
      retell: this.retellCost(call, seconds),
    };

    // API errors throw, which makes BullMQ retry this job
    const actual = await this.telnyx.findCallCostCents(call);
    if (actual !== null) {
      await this.charge({ ...base, telephonyCents: actual, note: null });
      return tenantId;
    }

    const lastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    if (!lastAttempt) throw new Error('Telnyx cost not available yet');

    // Out of retries: bill an estimate and flag the row rather than never charging
    await this.charge({
      ...base,
      telephonyCents: this.estimateTelephonyCents(seconds),
      note: 'Telnyx cost not found; estimated',
    });
    return tenantId;
  }

  /** charge = (Retell cost + Telnyx cost) + margin for the exact seconds, rounded up to the cent */
  private async charge(p: {
    call: any;
    tenantId: string;
    seconds: number;
    retell: RetellCost;
    telephonyCents: number | null;
    note: string | null;
  }) {
    const marginPerMinute = await this.pricing.getMarginPerMinute();
    const credits = computeCallCharge({
      providerCostCents: p.retell.cents + (p.telephonyCents ?? 0),
      durationSeconds: p.seconds,
      marginPerMinute,
    });
    if (credits <= 0) return;

    const notes =
      [
        p.retell.reported === null
          ? 'Provider cost missing from Retell; estimated'
          : null,
        p.note,
      ]
        .filter(Boolean)
        .join('; ') || null;

    const r = await this.wallets.chargeForCall({
      tenantId: p.tenantId,
      callId: p.call.call_id,
      credits,
      providerCostCents: p.retell.reported,
      telephonyCostCents: p.telephonyCents,
      marginPerMinute,
      durationSeconds: p.seconds,
      note: notes,
    });
    if (!r.charged) return;

    if (r.crossedLow) {
      await this.notifications.add('low-balance', {
        tenantId: p.tenantId,
        balance: r.after,
      });
    }
    if (r.nowBlocked) {
      await this.notifications.add('balance-exhausted', {
        tenantId: p.tenantId,
      });
    }
  }

  private async onCallAnalyzed(
    call: any,
    resolvedTenantId?: string,
  ): Promise<string | null> {
    const tenantId = resolvedTenantId ?? (await this.resolveTenantId(call));

    // RetellWebhookService.ingest already saved call analysis before enqueueing.
    // Billing only backfills provider cost here; it never charges twice.
    if (call.call_cost?.combined_cost != null) {
      await this.wallets.backfillProviderCost(
        call.call_id,
        call.call_cost.combined_cost,
      );
    }
    return tenantId;
  }
}

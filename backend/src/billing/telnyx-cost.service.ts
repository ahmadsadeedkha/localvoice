import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

/** Only strings and numbers become text; anything else counts as empty. */
const text = (v: unknown): string =>
  typeof v === 'string' || typeof v === 'number' ? String(v) : '';
const digits = (v: unknown) => text(v).replace(/\D/g, '');
const last10 = (v: unknown) => digits(v).slice(-10);
const MATCH_WINDOW_MS = 3 * 60_000;

@Injectable()
export class TelnyxCostService {
  private readonly log = new Logger(TelnyxCostService.name);

  constructor(
    @InjectDataSource() private readonly ds: DataSource,
    private readonly config: ConfigService,
  ) {}

  hasApiKey(): boolean {
    return !!this.config.get<string>('TELNYX_API_KEY');
  }

  /** True when the call used a number managed through Telnyx (phone_numbers.provider). */
  async usesTelnyx(call: any): Promise<boolean> {
    if (call.call_type === 'web_call') return false;
    const ours =
      call.direction === 'outbound' ? call.from_number : call.to_number;
    if (typeof ours !== 'string') return false;
    const rows = await this.ds.query(
      `SELECT 1 FROM phone_numbers WHERE e164 = $1 AND provider = 'telnyx'`,
      [ours],
    );
    return rows.length > 0;
  }

  /**
   * Cost in cents of the Telnyx leg of this call, or null when no matching record
   * exists yet. Throws on API errors so the caller can retry.
   */
  async findCallCostCents(call: any): Promise<number | null> {
    const key = this.config.get<string>('TELNYX_API_KEY');
    if (!key) return null;

    const outbound = call.direction === 'outbound';
    const ours = last10(outbound ? call.from_number : call.to_number);
    const other = last10(outbound ? call.to_number : call.from_number);
    const startMs = Number(call.start_timestamp);

    const params = new URLSearchParams({
      'filter[record_type]': 'sip-trunking',
      'filter[date_range]': 'last_2_days',
      'page[size]': '50',
      sort: '-started_at',
    });
    const res = await fetch(
      `https://api.telnyx.com/v2/detail_records?${params}`,
      {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!res.ok) {
      throw new Error(
        `Telnyx ${res.status}: ${(await res.text()).slice(0, 200)}`,
      );
    }
    const body = (await res.json()) as { data?: Record<string, unknown>[] };

    let best: { diff: number; cost: number } | null = null;
    for (const rec of body.data ?? []) {
      const numbers = [rec.cld, rec.cli, rec.to, rec.from].map(last10);
      if (!numbers.includes(ours)) continue;
      if (other && !numbers.includes(other)) continue;

      const started = Date.parse(text(rec.started_at));
      if (!Number.isFinite(started) || !Number.isFinite(startMs)) continue;
      const diff = Math.abs(started - startMs);
      if (diff > MATCH_WINDOW_MS) continue;

      const cost = Number(rec.cost);
      if (!Number.isFinite(cost) || cost <= 0) continue; // not rated yet
      if (rec.currency && rec.currency !== 'USD') continue;

      if (!best || diff < best.diff) best = { diff, cost };
    }
    if (!best) {
      this.log.debug(
        `No Telnyx record matched call ${call.call_id} among ${body.data?.length ?? 0} recent record(s)`,
      );
      return null;
    }
    return best.cost * 100; // USD -> cents
  }
}

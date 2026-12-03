import {
  Controller,
  Post,
  Req,
  Headers,
  HttpCode,
  UnauthorizedException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { verifyRetellSignature } from './retell-signature';
import { RetellWebhookService } from './retell-webhook.service';
import { Public } from '../../auth/decorators';

@Controller('webhooks/retell')
export class RetellWebhookController {
  private readonly logger = new Logger(RetellWebhookController.name);
  constructor(private readonly service: RetellWebhookService) {}

  @Public()
  @Post()
  @HttpCode(204)
  async handle(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-retell-signature') signature?: string,
  ) {
    const raw = req.rawBody?.toString('utf8') ?? '';
    if (!verifyRetellSignature(raw, process.env.RETELL_API_KEY!, signature)) {
      this.logger.warn('Invalid Retell signature');
      throw new UnauthorizedException();
    }

    let payload: { event: string; call: any };
    try {
      payload = JSON.parse(raw);
    } catch {
      this.logger.warn('Retell payload is not valid JSON');
      throw new BadRequestException();
    }

    // Persist/enqueue only, then return fast. Heavy work goes to BullMQ.
    try {
      await this.service.ingest(payload.event, payload.call);
    } catch (err) {
      this.logger.error(
        `Retell ingest failed: ${payload.event} call=${payload.call?.call_id}: ${(err as Error).message}`,
        (err as Error).stack,
      );
      throw err;
    }
  }
}

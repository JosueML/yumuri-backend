import {
  Controller,
  Get,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import { Public } from '../auth/decorators/public.decorator';

/** Ruta de salud para balanceadores y el HEALTHCHECK de Docker. */
@ApiTags('salud')
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly dataSource: DataSource) {}

  @Public()
  @SkipThrottle()
  @Get()
  @ApiOperation({ summary: 'Estado de la API y de la base de datos' })
  async check(): Promise<{ status: 'ok'; db: 'ok' }> {
    try {
      await this.dataSource.query('SELECT 1');
    } catch (error) {
      this.logger.error(
        'La comprobación de la base de datos falló',
        error instanceof Error ? error.stack : String(error),
      );
      throw new ServiceUnavailableException({ status: 'error', db: 'error' });
    }
    return { status: 'ok', db: 'ok' };
  }
}

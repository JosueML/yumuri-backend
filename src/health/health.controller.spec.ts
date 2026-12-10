import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  const crear = async (query: jest.Mock) => {
    const modulo = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: DataSource, useValue: { query } }],
    }).compile();
    modulo.useLogger(false);
    return modulo.get(HealthController);
  };

  it('responde ok cuando la base de datos contesta', async () => {
    const query = jest.fn().mockResolvedValue([{ '?column?': 1 }]);
    const controller = await crear(query);

    await expect(controller.check()).resolves.toEqual({
      status: 'ok',
      db: 'ok',
    });
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('lanza 503 cuando la base de datos falla', async () => {
    const controller = await crear(
      jest.fn().mockRejectedValue(new Error('conexión rechazada')),
    );

    await expect(controller.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

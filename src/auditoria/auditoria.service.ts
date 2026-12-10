import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Auditoria } from './auditoria.entity';

@Injectable()
export class AuditoriaService {
  constructor(
    @InjectRepository(Auditoria)
    private readonly auditoriaRepository: Repository<Auditoria>,
  ) {}

  async registrar(context: Partial<Auditoria>) {
    const registro = this.auditoriaRepository.create(context);
    return this.auditoriaRepository.save(registro);
  }

  async findAll() {
    return this.auditoriaRepository.find({
      order: { fecha: 'DESC' },
      take: 100,
    });
  }
}

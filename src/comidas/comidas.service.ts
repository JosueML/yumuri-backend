import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Reservacione } from '../reservaciones/entities/reservacione.entity';
import { CreateComidaDto } from './dto/create-comida.dto';
import { UpdateComidaDto } from './dto/update-comida.dto';
import { Comida } from './entities/comida.entity';
import { esViolacionUnicidad } from './es-violacion-unicidad';

/** "la reserva 3" / "las reservas 3, 5" */
export function describirReservas(ids: number[]): string {
  return ids.length === 1
    ? `la reserva ${ids[0]}`
    : `las reservas ${ids.join(', ')}`;
}

// Las validaciones de formato (tipo de menú, nombre, precio) las hacen los
// DTOs; aquí solo quedan las reglas que dependen de los datos guardados.
@Injectable()
export class ComidasService {
  constructor(
    @InjectRepository(Comida)
    private readonly comidaRepository: Repository<Comida>,
    @InjectRepository(Reservacione)
    private readonly reservacionRepository: Repository<Reservacione>,
  ) {}

  private async resolveNextNumeroItem(
    tipoMenu: Comida['tipoMenu'],
  ): Promise<number> {
    const items =
      (await this.comidaRepository.find({
        where: { tipoMenu },
        order: { numeroItem: 'DESC' },
        take: 1,
      })) ?? [];

    return (items[0]?.numeroItem ?? 0) + 1;
  }

  /**
   * Guarda la comida traduciendo a 409 la violación de la restricción única
   * (tipoMenu, numeroItem), que solo ocurre si dos peticiones simultáneas
   * calculan el mismo número de ítem.
   */
  private async guardar(comida: Comida): Promise<Comida> {
    try {
      return await this.comidaRepository.save(comida);
    } catch (error) {
      if (esViolacionUnicidad(error)) {
        throw new ConflictException(
          `Ya existe un ítem con identificador ${comida.tipoMenu}${comida.numeroItem} ` +
            '(otra petición lo creó al mismo tiempo). Vuelve a intentarlo.',
        );
      }
      throw error;
    }
  }

  /** IDs de reservas que tienen la comida en `comidasAsignadas`. */
  private async reservasConAsignacion(id: number): Promise<number[]> {
    // El JSON se revisa en código para no depender de SQL de un motor concreto.
    const reservas = await this.reservacionRepository.find({
      select: { id: true, comidasAsignadas: true },
      loadEagerRelations: false,
    });

    return reservas
      .filter((reserva) =>
        (reserva.comidasAsignadas ?? []).some(
          (asignada) => Number(asignada.comidaId) === id,
        ),
      )
      .map((reserva) => reserva.id);
  }

  /** IDs de reservas que usan la comida (relación o asignaciones por día). */
  private async reservasQueUsan(id: number): Promise<number[]> {
    const relacionadas = await this.reservacionRepository.find({
      select: { id: true },
      where: { comidas: { id } },
      loadEagerRelations: false,
    });
    const ids = new Set(relacionadas.map((reserva) => reserva.id));

    for (const reservaId of await this.reservasConAsignacion(id)) {
      ids.add(reservaId);
    }

    return [...ids].sort((a, b) => a - b);
  }

  async create(createComidaDto: CreateComidaDto): Promise<Comida> {
    const numeroItem = await this.resolveNextNumeroItem(
      createComidaDto.tipoMenu,
    );

    const comida = this.comidaRepository.create({
      tipoMenu: createComidaDto.tipoMenu,
      numeroItem,
      nombre: createComidaDto.nombre,
      descripcion: createComidaDto.descripcion,
      precioActual: createComidaDto.precioActual,
      activo: createComidaDto.activo ?? true,
    });

    return this.guardar(comida);
  }

  async findAll(): Promise<Comida[]> {
    return this.comidaRepository.find({
      order: { id: 'ASC' },
    });
  }

  async findOne(id: number): Promise<Comida> {
    const comida = await this.comidaRepository.findOne({ where: { id } });

    if (!comida) {
      throw new NotFoundException(`No se encontró la comida con id ${id}`);
    }

    return comida;
  }

  async update(id: number, updateComidaDto: UpdateComidaDto): Promise<Comida> {
    const actual = await this.findOne(id);

    if (updateComidaDto.numeroItem !== undefined) {
      throw new BadRequestException(
        'El número del ítem se asigna automáticamente por el sistema',
      );
    }

    const tipoMenu = updateComidaDto.tipoMenu ?? actual.tipoMenu;
    const cambiaTipo = tipoMenu !== actual.tipoMenu;

    if (cambiaTipo) {
      const reservas = await this.reservasConAsignacion(id);
      if (reservas.length > 0) {
        throw new BadRequestException(
          `No se puede cambiar el tipo de menú de ${actual.tipoMenu}${actual.numeroItem}: ` +
            `está asignada a días de ${describirReservas(reservas)} como tipo ${actual.tipoMenu}. ` +
            'Crea un ítem nuevo con el otro tipo y desactiva este (activo: false).',
        );
      }
    }

    const payload = this.comidaRepository.merge(actual, {
      tipoMenu,
      numeroItem: cambiaTipo
        ? await this.resolveNextNumeroItem(tipoMenu)
        : actual.numeroItem,
      nombre: updateComidaDto.nombre ?? actual.nombre,
      descripcion:
        updateComidaDto.descripcion !== undefined
          ? updateComidaDto.descripcion
          : actual.descripcion,
      precioActual: updateComidaDto.precioActual ?? actual.precioActual,
      activo: updateComidaDto.activo ?? actual.activo,
    });

    return this.guardar(payload);
  }

  async remove(id: number): Promise<{ deleted: boolean }> {
    const comida = await this.findOne(id);
    const reservas = await this.reservasQueUsan(id);

    if (reservas.length > 0) {
      throw new ConflictException(
        `No se puede eliminar ${comida.tipoMenu}${comida.numeroItem}: está en uso en ${describirReservas(reservas)}. ` +
          'Desactívala (activo: false) para que no se ofrezca en nuevas reservas.',
      );
    }

    await this.comidaRepository.delete(id);
    return { deleted: true };
  }
}

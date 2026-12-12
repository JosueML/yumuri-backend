import { Repository } from 'typeorm';
import { BaseDePrueba, crearBaseDePrueba } from '../testing/base-de-prueba';
import { Auditoria } from './auditoria.entity';
import { AuditoriaService } from './auditoria.service';

describe('AuditoriaService (base de datos en memoria)', () => {
  let db: BaseDePrueba;
  let repo: Repository<Auditoria>;
  let auditoria: AuditoriaService;

  beforeEach(async () => {
    db = await crearBaseDePrueba();
    repo = db.dataSource.getRepository(Auditoria);
    auditoria = new AuditoriaService(repo);
  });

  afterEach(() => db.cerrar());

  describe('registrar', () => {
    it('guarda la acción con el actor, la IP y el payload', async () => {
      const guardado = await auditoria.registrar({
        accion: 'POST',
        recurso: '/reservaciones',
        payload: { cantPersonas: 80 },
        actorId: 3,
        actorEmail: 'staff@test.local',
        actorRol: 'staff',
        ip: '203.0.113.9',
        userAgent: 'jest',
      });

      expect(guardado.id).toEqual(expect.any(Number));
      expect(guardado.fecha).toBeInstanceOf(Date);
      await expect(repo.findOneBy({ id: guardado.id })).resolves.toMatchObject({
        accion: 'POST',
        recurso: '/reservaciones',
        payload: { cantPersonas: 80 },
        actorId: 3,
        actorEmail: 'staff@test.local',
        actorRol: 'staff',
        ip: '203.0.113.9',
        userAgent: 'jest',
      });
    });

    it('acepta registros sin actor (peticiones anónimas)', async () => {
      const guardado = await auditoria.registrar({ accion: 'POST' });
      await expect(repo.findOneBy({ id: guardado.id })).resolves.toMatchObject({
        accion: 'POST',
        actorId: null,
        actorEmail: null,
      });
    });
  });

  describe('findAll', () => {
    it('devuelve una lista vacía si no hay registros', async () => {
      await expect(auditoria.findAll()).resolves.toEqual([]);
    });

    it('devuelve como mucho 100 registros, los más recientes primero', async () => {
      const guardados = await repo.save(
        Array.from({ length: 120 }, (_, i) =>
          repo.create({ accion: 'PATCH', recurso: `/comidas/${i}` }),
        ),
      );
      // Fechas crecientes con el índice: el más reciente es el último.
      for (const [i, registro] of guardados.entries()) {
        await repo.update(registro.id, {
          fecha: new Date(Date.UTC(2030, 0, 1, 0, i)),
        });
      }

      const resultado = await auditoria.findAll();

      expect(resultado).toHaveLength(100);
      expect(resultado[0].recurso).toBe('/comidas/119');
      expect(resultado[99].recurso).toBe('/comidas/20');
      const fechas = resultado.map((r) => r.fecha.getTime());
      expect(fechas).toEqual([...fechas].sort((a, b) => b - a));
    });

    it('ordena por fecha y no por id', async () => {
      const antiguo = await auditoria.registrar({ accion: 'POST' });
      const reciente = await auditoria.registrar({ accion: 'DELETE' });
      await repo.update(antiguo.id, {
        fecha: new Date('2031-01-01T00:00:00Z'),
      });
      await repo.update(reciente.id, {
        fecha: new Date('2020-01-01T00:00:00Z'),
      });

      const resultado = await auditoria.findAll();

      expect(resultado.map((r) => r.accion)).toEqual(['POST', 'DELETE']);
    });
  });
});

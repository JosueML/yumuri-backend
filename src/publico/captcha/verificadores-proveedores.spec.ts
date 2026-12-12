import { Logger } from '@nestjs/common';
import { resolverConfiguracionCampamento } from '../../config/configuracion-campamento';
import {
  crearVerificadorCaptcha,
  VerificadorCaptchaNulo,
} from './verificador-captcha';
import {
  VerificadorHcaptcha,
  VerificadorRecaptcha,
  VerificadorTurnstile,
} from './verificadores-proveedores';

const SECRETO = 'secreto-de-prueba-no-real';
const CLAVE = 'clave-publica-de-prueba';
const IP = '203.0.113.7';

/** `fetch` simulado: nunca se llama al proveedor real. */
const fetchQueResponde = (cuerpo: unknown, status = 200) =>
  jest.fn<Promise<Response>, Parameters<typeof fetch>>(() =>
    Promise.resolve(
      new Response(JSON.stringify(cuerpo), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );

const PROVEEDORES = [
  {
    nombre: 'turnstile',
    Clase: VerificadorTurnstile,
    url: 'https://challenges.cloudflare.com/turnstile/v0/siteverify',
  },
  {
    nombre: 'recaptcha',
    Clase: VerificadorRecaptcha,
    url: 'https://www.google.com/recaptcha/api/siteverify',
  },
  {
    nombre: 'hcaptcha',
    Clase: VerificadorHcaptcha,
    url: 'https://api.hcaptcha.com/siteverify',
  },
] as const;

describe('verificadores de CAPTCHA', () => {
  let advertencias: jest.SpyInstance;

  beforeEach(() => {
    advertencias = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  /** Ningún log debe mostrar el secreto. */
  const logsSinSecreto = () =>
    expect(JSON.stringify(advertencias.mock.calls)).not.toContain(SECRETO);

  describe.each(PROVEEDORES)('$nombre', ({ nombre, Clase, url }) => {
    const crear = (fetchSimulado: typeof fetch, timeoutMs?: number) =>
      new Clase({
        secreto: SECRETO,
        clavePublica: CLAVE,
        fetch: fetchSimulado,
        timeoutMs,
      });

    it('expone proveedor, activo y clave pública', () => {
      const v = crear(fetchQueResponde({ success: true }));
      expect(v).toMatchObject({
        proveedor: nombre,
        activo: true,
        clavePublica: CLAVE,
      });
    });

    it('acepta un token válido y envía secret, response y remoteip como formulario', async () => {
      const fetchSimulado = fetchQueResponde({ success: true });
      await expect(
        crear(fetchSimulado).verificar(' token-valido ', IP),
      ).resolves.toBe(true);

      expect(fetchSimulado).toHaveBeenCalledTimes(1);
      const [destino, init] = fetchSimulado.mock.calls[0];
      expect(destino).toBe(url);
      expect(init?.method).toBe('POST');
      expect(init?.headers).toEqual({
        'Content-Type': 'application/x-www-form-urlencoded',
      });
      expect(init?.signal).toBeInstanceOf(AbortSignal);
      const cuerpo = new URLSearchParams(init?.body as string);
      expect(Object.fromEntries(cuerpo)).toEqual({
        secret: SECRETO,
        response: 'token-valido',
        remoteip: IP,
      });
    });

    it('sin IP no envía remoteip', async () => {
      const fetchSimulado = fetchQueResponde({ success: true });
      await crear(fetchSimulado).verificar('token');
      const cuerpo = new URLSearchParams(
        fetchSimulado.mock.calls[0][1]?.body as string,
      );
      expect(cuerpo.has('remoteip')).toBe(false);
    });

    it('rechaza un token que el proveedor da por no válido', async () => {
      const fetchSimulado = fetchQueResponde({
        success: false,
        'error-codes': ['invalid-input-response'],
      });
      await expect(crear(fetchSimulado).verificar('falso', IP)).resolves.toBe(
        false,
      );
      expect(advertencias).not.toHaveBeenCalled();
    });

    it('avisa si el proveedor rechaza el secreto, sin mostrarlo', async () => {
      const fetchSimulado = fetchQueResponde({
        success: false,
        'error-codes': ['invalid-input-secret'],
      });
      await expect(crear(fetchSimulado).verificar('tok', IP)).resolves.toBe(
        false,
      );
      expect(advertencias).toHaveBeenCalledWith(
        expect.stringContaining('CAPTCHA_SECRETO'),
      );
      logsSinSecreto();
    });

    it.each([undefined, '', '   '])(
      'token vacío (%p) = false sin llamar al proveedor',
      async (token) => {
        const fetchSimulado = fetchQueResponde({ success: true });
        await expect(crear(fetchSimulado).verificar(token, IP)).resolves.toBe(
          false,
        );
        expect(fetchSimulado).not.toHaveBeenCalled();
      },
    );

    it('error de red = false con advertencia', async () => {
      const fetchSimulado = jest.fn(() =>
        Promise.reject(new TypeError('fetch failed')),
      );
      await expect(crear(fetchSimulado).verificar('tok', IP)).resolves.toBe(
        false,
      );
      expect(advertencias).toHaveBeenCalledWith(
        expect.stringContaining('fetch failed'),
      );
      logsSinSecreto();
    });

    it('timeout = false: aborta la petición si el proveedor no responde', async () => {
      // Responde solo cuando se aborta la señal, como haría fetch real.
      const fetchSimulado = jest.fn(
        (_url: Parameters<typeof fetch>[0], init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(init.signal?.reason as Error),
            );
          }),
      );
      await expect(crear(fetchSimulado, 20).verificar('tok', IP)).resolves.toBe(
        false,
      );
      expect(advertencias).toHaveBeenCalledWith(
        expect.stringContaining('TimeoutError'),
      );
    });

    it('respuesta HTTP de error = false', async () => {
      await expect(
        crear(fetchQueResponde({ success: true }, 500)).verificar('tok', IP),
      ).resolves.toBe(false);
      expect(advertencias).toHaveBeenCalledWith(
        expect.stringContaining('HTTP 500'),
      );
    });

    it.each([['no es json'], [null], [[]], [{}], [{ success: 'true' }]])(
      'respuesta no válida (%p) = false',
      async (cuerpo) => {
        const fetchSimulado = jest.fn(() =>
          Promise.resolve(
            new Response(
              typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
            ),
          ),
        );
        await expect(crear(fetchSimulado).verificar('tok', IP)).resolves.toBe(
          false,
        );
        expect(advertencias).toHaveBeenCalled();
        logsSinSecreto();
      },
    );
  });

  describe('reCAPTCHA v3: puntuación', () => {
    const crear = (score: unknown, puntuacionMinima?: number) =>
      new VerificadorRecaptcha({
        secreto: SECRETO,
        clavePublica: CLAVE,
        puntuacionMinima,
        fetch: fetchQueResponde({ success: true, score, action: 'solicitud' }),
      });

    it('acepta una puntuación igual o mayor que el mínimo (0.5 por defecto)', async () => {
      await expect(crear(0.9).verificar('tok')).resolves.toBe(true);
      await expect(crear(0.5).verificar('tok')).resolves.toBe(true);
    });

    it('rechaza una puntuación baja aunque success sea true', async () => {
      await expect(crear(0.3).verificar('tok')).resolves.toBe(false);
      await expect(crear(0.6, 0.7).verificar('tok')).resolves.toBe(false);
    });

    it('rechaza una puntuación que no es un número', async () => {
      await expect(crear('0.9').verificar('tok')).resolves.toBe(false);
    });

    it('sin score (reCAPTCHA v2) basta success', async () => {
      const v2 = new VerificadorRecaptcha({
        secreto: SECRETO,
        clavePublica: CLAVE,
        fetch: fetchQueResponde({ success: true }),
      });
      await expect(v2.verificar('tok')).resolves.toBe(true);
    });
  });

  describe('crearVerificadorCaptcha', () => {
    const configuracion = (env: Record<string, string>) =>
      resolverConfiguracionCampamento({
        CAPTCHA_SECRETO: SECRETO,
        CAPTCHA_CLAVE_PUBLICA: CLAVE,
        ...env,
      }).captcha;

    it('sin proveedor usa el verificador nulo', () => {
      expect(crearVerificadorCaptcha(null)).toBeInstanceOf(
        VerificadorCaptchaNulo,
      );
      expect(crearVerificadorCaptcha(null)).toMatchObject({
        activo: false,
        proveedor: null,
        clavePublica: null,
      });
    });

    it.each(PROVEEDORES)('elige $nombre', ({ nombre, Clase }) => {
      const v = crearVerificadorCaptcha(
        configuracion({ CAPTCHA_PROVEEDOR: nombre }),
      );
      expect(v).toBeInstanceOf(Clase);
      expect(v.clavePublica).toBe(CLAVE);
    });

    it('pasa la puntuación mínima a reCAPTCHA', () => {
      const v = crearVerificadorCaptcha(
        configuracion({
          CAPTCHA_PROVEEDOR: 'recaptcha',
          CAPTCHA_PUNTUACION_MINIMA: '0.8',
        }),
      );
      expect((v as VerificadorRecaptcha).puntuacionMinima).toBe(0.8);
    });

    it('usa el fetch indicado', async () => {
      const fetchSimulado = fetchQueResponde({ success: true });
      const v = crearVerificadorCaptcha(
        configuracion({ CAPTCHA_PROVEEDOR: 'hcaptcha' }),
        { fetch: fetchSimulado },
      );
      await expect(v.verificar('tok', IP)).resolves.toBe(true);
      expect(fetchSimulado).toHaveBeenCalled();
    });
  });
});

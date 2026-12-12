import {
  parseListaEmails,
  resolverConfiguracionCorreo,
} from './configuracion-correo';

const BASE = {
  SMTP_HOST: 'smtp.ejemplo.com',
  SMTP_USER: 'usuario@ejemplo.com',
  SMTP_PASSWORD: 'clave-super-secreta',
  EMAIL_REMITENTE: 'Campamento <reservas@ejemplo.com>',
};

describe('resolverConfiguracionCorreo', () => {
  it('sin SMTP_HOST el correo queda desactivado aunque haya otras variables', () => {
    expect(resolverConfiguracionCorreo({})).toEqual({ activo: false });
    expect(
      resolverConfiguracionCorreo({
        SMTP_HOST: '  ',
        SMTP_USER: 'x',
        EMAIL_REMITENTE: 'y',
      }),
    ).toEqual({ activo: false });
  });

  it('usa el puerto 587 sin TLS directo por defecto', () => {
    expect(
      resolverConfiguracionCorreo({
        ...BASE,
        EMAIL_AVISOS_PERSONAL: 'a@ejemplo.com, b@ejemplo.com;a@ejemplo.com',
      }),
    ).toEqual({
      activo: true,
      host: 'smtp.ejemplo.com',
      port: 587,
      secure: false,
      auth: { user: 'usuario@ejemplo.com', pass: 'clave-super-secreta' },
      remitente: 'Campamento <reservas@ejemplo.com>',
      avisosPersonal: ['a@ejemplo.com', 'b@ejemplo.com'],
    });
  });

  it('SMTP_SECURE depende del puerto salvo que se indique', () => {
    const con = (extra: Record<string, string>) =>
      resolverConfiguracionCorreo({ ...BASE, ...extra });
    expect(con({ SMTP_PORT: '465' })).toMatchObject({
      port: 465,
      secure: true,
    });
    expect(con({ SMTP_PORT: '465', SMTP_SECURE: 'false' })).toMatchObject({
      secure: false,
    });
    expect(con({ SMTP_PORT: '2525', SMTP_SECURE: 'true' })).toMatchObject({
      port: 2525,
      secure: true,
    });
  });

  it('permite un servidor sin autenticación', () => {
    expect(
      resolverConfiguracionCorreo({
        SMTP_HOST: 'relay.local',
        EMAIL_REMITENTE: 'reservas@campamento.local',
      }),
    ).toMatchObject({ activo: true, auth: null, avisosPersonal: [] });
  });

  it.each([
    [{ EMAIL_REMITENTE: '' }, /falta EMAIL_REMITENTE/],
    [{ EMAIL_REMITENTE: 'no-es-un-email' }, /EMAIL_REMITENTE/],
    [{ SMTP_PASSWORD: '' }, /falta SMTP_PASSWORD/],
    [{ SMTP_USER: '' }, /falta SMTP_USER/],
    [{ SMTP_PORT: '0' }, /SMTP_PORT/],
    [{ SMTP_PORT: 'abc' }, /SMTP_PORT/],
    [{ SMTP_SECURE: 'quizas' }, /SMTP_SECURE/],
    [{ EMAIL_AVISOS_PERSONAL: 'ok@ejemplo.com, mal' }, /mal/],
  ])(
    'con SMTP_HOST y %p lanza un error claro sin mostrar la contraseña',
    (extra, mensaje) => {
      let error: Error | undefined;
      try {
        resolverConfiguracionCorreo({ ...BASE, ...extra });
      } catch (e) {
        error = e as Error;
      }
      expect(error?.message).toMatch(mensaje);
      expect(error?.message).toMatch(/Configuración de correo inválida/);
      expect(error?.message).not.toContain('clave-super-secreta');
    },
  );
});

describe('parseListaEmails', () => {
  it('separa por comas o punto y coma y quita vacías y duplicadas', () => {
    expect(parseListaEmails(undefined)).toEqual([]);
    expect(parseListaEmails(' a@x.com ,, b@x.com; a@x.com ')).toEqual([
      'a@x.com',
      'b@x.com',
    ]);
  });
});

import { AppService } from './app.service';

describe('AppService', () => {
  const html = new AppService().getHome();

  it('devuelve una página HTML completa en español', () => {
    expect(html.trim()).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain('<html lang="es">');
    expect(html).toContain('<meta charset="UTF-8" />');
    expect(html.trim()).toMatch(/<\/html>$/);
  });

  it('presenta la API y enlaza a la documentación de Swagger', () => {
    expect(html).toContain('<title>Yumuri Campamento API</title>');
    expect(html).toContain('href="/docs"');
  });

  it('lista los recursos principales', () => {
    for (const recurso of ['/comidas', '/habitaciones', '/reservaciones']) {
      expect(html).toContain(`<li>${recurso}</li>`);
    }
  });

  it('no incluye scripts ni datos del entorno', () => {
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/JWT_SECRET|ADMIN_PASSWORD|DB_FILE/);
  });

  it('siempre devuelve el mismo contenido', () => {
    expect(new AppService().getHome()).toBe(html);
  });
});

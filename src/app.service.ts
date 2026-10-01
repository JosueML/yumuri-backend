import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHome(): string {
    return `
      <!DOCTYPE html>
      <html lang="es">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>Yumuri Campamento API</title>
          <style>
            :root {
              --bg: #0f172a;
              --panel: #111827;
              --card: #1f2937;
              --primary: #f59e0b;
              --accent: #34d399;
              --text: #e5e7eb;
              --muted: #9ca3af;
            }
            * { box-sizing: border-box; }
            body {
              margin: 0;
              font-family: Arial, sans-serif;
              background: linear-gradient(135deg, #0f172a, #111827 30%, #1f2937);
              color: var(--text);
              min-height: 100vh;
              display: flex;
              align-items: center;
              justify-content: center;
              padding: 32px;
            }
            .container {
              max-width: 980px;
              width: 100%;
              background: rgba(17, 24, 39, 0.9);
              border: 1px solid rgba(255,255,255,0.08);
              border-radius: 18px;
              padding: 32px;
              box-shadow: 0 20px 60px rgba(0,0,0,0.35);
            }
            .badge {
              display: inline-block;
              background: rgba(245, 158, 11, 0.15);
              color: var(--primary);
              border: 1px solid rgba(245, 158, 11, 0.4);
              border-radius: 999px;
              padding: 8px 14px;
              font-size: 12px;
              font-weight: 700;
              letter-spacing: 0.08em;
              text-transform: uppercase;
            }
            h1 {
              font-size: clamp(2rem, 3vw, 3rem);
              margin: 18px 0 12px;
            }
            p {
              color: var(--muted);
              line-height: 1.6;
              margin: 0 0 16px;
            }
            .grid {
              display: grid;
              grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
              gap: 18px;
              margin-top: 24px;
            }
            .card {
              background: var(--card);
              border-radius: 12px;
              border: 1px solid rgba(255,255,255,0.06);
              padding: 18px;
            }
            .card h2 {
              margin: 0 0 10px;
              font-size: 1.1rem;
              color: var(--text);
            }
            .card a {
              color: var(--accent);
              text-decoration: none;
              font-weight: 600;
            }
            .card a:hover {
              text-decoration: underline;
            }
            ul {
              margin: 0;
              padding-left: 20px;
              color: var(--muted);
            }
          </style>
        </head>
        <body>
          <main class="container">
            <div class="badge">API Backend</div>
            <h1>Yumuri Campamento</h1>
            <p>
              Este servicio expone la API para gestionar comidas, habitaciones y reservas del campamento.
            </p>

            <div class="grid">
              <section class="card">
                <h2>Documentación</h2>
                <p>Explora la API con Swagger UI.</p>
                <a href="/docs">Abrir Swagger</a>
              </section>

              <section class="card">
                <h2>Recursos</h2>
                <ul>
                  <li>/comidas</li>
                  <li>/habitaciones</li>
                  <li>/reservaciones</li>
                </ul>
              </section>

              <section class="card">
                <h2>Estado</h2>
                <p>API activa y lista para consumo del frontend o Bruno.</p>
              </section>
            </div>
          </main>
        </body>
      </html>
    `;
  }
}

import { codigoSolicitud } from '../common/codigo-solicitud';
import { toDia } from '../common/fechas';
import type { ConfiguracionCampamento } from '../config/configuracion-campamento';
import type { Reservacione } from '../reservaciones/entities/reservacione.entity';

/** Datos del campamento que aparecen en los correos. */
export type DatosCampamento = Pick<
  ConfiguracionCampamento,
  'nombre' | 'direccion' | 'telefono' | 'email'
>;

/** Lo que usan las plantillas de una reserva. */
export type DatosReserva = Pick<
  Reservacione,
  | 'id'
  | 'nombreIglesia'
  | 'nombreContacto'
  | 'telefonoContacto'
  | 'emailContacto'
  | 'fechaInicio'
  | 'fechaFin'
  | 'cantPersonas'
  | 'observaciones'
>;

export interface CorreoCompuesto {
  asunto: string;
  texto: string;
  html: string;
}

/** Un párrafo del cuerpo; `dato` muestra una lista de «etiqueta: valor». */
type Bloque =
  { parrafo: string } | { datos: [etiqueta: string, valor: string | number][] };

export function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 'YYYY-MM-DD' → 'DD/MM/YYYY'. */
export function formatearFecha(fecha: string | Date): string {
  const [anio, mes, dia] = toDia(fecha).split('-');
  return `${dia}/${mes}/${anio}`;
}

function datosEstancia(reserva: DatosReserva): Bloque {
  return {
    datos: [
      ['Código', codigoSolicitud(reserva.id)],
      ['Iglesia', reserva.nombreIglesia],
      ['Entrada', formatearFecha(reserva.fechaInicio)],
      ['Salida', formatearFecha(reserva.fechaFin)],
      ['Personas', reserva.cantPersonas],
    ],
  };
}

function contactoCampamento(c: DatosCampamento): string[] {
  return [
    c.nombre,
    c.direccion,
    c.telefono ? `Teléfono: ${c.telefono}` : null,
    c.email ? `Email: ${c.email}` : null,
  ].filter((linea): linea is string => !!linea);
}

/** Compone el texto plano y el HTML con la misma estructura. */
function componer(
  asunto: string,
  saludo: string,
  bloques: Bloque[],
  campamento: DatosCampamento,
  pie: 'iglesia' | 'personal',
): CorreoCompuesto {
  const firma =
    pie === 'iglesia'
      ? contactoCampamento(campamento)
      : [`Aviso automático de ${campamento.nombre}.`];

  const texto = [
    saludo,
    '',
    ...bloques.flatMap((b) =>
      'parrafo' in b
        ? [b.parrafo, '']
        : [...b.datos.map(([k, v]) => `  ${k}: ${v}`), ''],
    ),
    pie === 'iglesia' ? 'Un saludo,' : '',
    ...firma,
  ]
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const e = escaparHtml;
  const cuerpo = bloques
    .map((b) =>
      'parrafo' in b
        ? `<p>${e(b.parrafo)}</p>`
        : `<table cellpadding="4" style="border-collapse:collapse">${b.datos
            .map(
              ([k, v]) =>
                `<tr><td style="color:#555"><strong>${e(k)}</strong></td><td>${e(String(v))}</td></tr>`,
            )
            .join('')}</table>`,
    )
    .join('\n');
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>${e(asunto)}</title></head>
<body style="font-family:Arial,Helvetica,sans-serif;color:#222;line-height:1.5;max-width:600px">
<p>${e(saludo)}</p>
${cuerpo}
<p style="color:#555;font-size:0.9em;border-top:1px solid #ddd;padding-top:8px">${
    pie === 'iglesia' ? 'Un saludo,<br>' : ''
  }${firma.map(e).join('<br>')}</p>
</body></html>`;

  return { asunto, texto, html };
}

const saludoIglesia = (r: DatosReserva) => `Hola, ${r.nombreContacto}:`;

const parrafoContacto = (c: DatosCampamento): Bloque => ({
  parrafo: `Si tienes alguna duda, responde a este correo o ponte en contacto con ${c.nombre}${
    c.telefono ? ` en el ${c.telefono}` : ''
  }.`,
});

// --------------------------------------------------------- a la iglesia

export function correoSolicitudRecibida(
  reserva: DatosReserva,
  c: DatosCampamento,
): CorreoCompuesto {
  return componer(
    `${c.nombre}: hemos recibido tu solicitud ${codigoSolicitud(reserva.id)}`,
    saludoIglesia(reserva),
    [
      {
        parrafo: `Hemos recibido la solicitud de reserva de ${reserva.nombreIglesia}. El campamento la revisará y te avisaremos cuando se apruebe o rechace. Todavía no está confirmada.`,
      },
      datosEstancia(reserva),
      { parrafo: 'Indica el código si te comunicas con nosotros.' },
      parrafoContacto(c),
    ],
    c,
    'iglesia',
  );
}

export function correoSolicitudAprobada(
  reserva: DatosReserva,
  c: DatosCampamento,
): CorreoCompuesto {
  return componer(
    `${c.nombre}: tu reserva ${codigoSolicitud(reserva.id)} está aprobada`,
    saludoIglesia(reserva),
    [
      {
        parrafo: `La reserva de ${reserva.nombreIglesia} ha sido aprobada. Las fechas quedan reservadas para ustedes.`,
      },
      datosEstancia(reserva),
      parrafoContacto(c),
    ],
    c,
    'iglesia',
  );
}

export function correoSolicitudRechazada(
  reserva: DatosReserva,
  motivo: string | null | undefined,
  c: DatosCampamento,
): CorreoCompuesto {
  return componer(
    `${c.nombre}: tu solicitud ${codigoSolicitud(reserva.id)} no ha sido aprobada`,
    saludoIglesia(reserva),
    [
      {
        parrafo: `Lamentamos comunicarte que la solicitud de reserva de ${reserva.nombreIglesia} no ha sido aprobada.`,
      },
      { datos: [['Motivo', motivo?.trim() || 'No se indicó un motivo']] },
      datosEstancia(reserva),
      parrafoContacto(c),
    ],
    c,
    'iglesia',
  );
}

export function correoReservaCancelada(
  reserva: DatosReserva,
  motivo: string | null | undefined,
  c: DatosCampamento,
): CorreoCompuesto {
  return componer(
    `${c.nombre}: la reserva ${codigoSolicitud(reserva.id)} ha sido cancelada`,
    saludoIglesia(reserva),
    [
      {
        parrafo: `La reserva de ${reserva.nombreIglesia} ha sido cancelada.`,
      },
      { datos: [['Motivo', motivo?.trim() || 'No se indicó un motivo']] },
      datosEstancia(reserva),
      parrafoContacto(c),
    ],
    c,
    'iglesia',
  );
}

// ---------------------------------------------------------- al personal

export function correoNuevaSolicitudPersonal(
  reserva: DatosReserva,
  c: DatosCampamento,
): CorreoCompuesto {
  return componer(
    `Nueva solicitud ${codigoSolicitud(reserva.id)}: ${reserva.nombreIglesia} (${formatearFecha(reserva.fechaInicio)} - ${formatearFecha(reserva.fechaFin)})`,
    'Ha llegado una nueva solicitud de reserva desde el formulario público.',
    [
      {
        datos: [
          ['Código', codigoSolicitud(reserva.id)],
          ['Id de la reserva', reserva.id],
          ['Iglesia', reserva.nombreIglesia],
          ['Contacto', reserva.nombreContacto],
          ['Teléfono', reserva.telefonoContacto],
          ['Email', reserva.emailContacto || '(no indicado)'],
          ['Entrada', formatearFecha(reserva.fechaInicio)],
          ['Salida', formatearFecha(reserva.fechaFin)],
          ['Personas', reserva.cantPersonas],
          ...(reserva.observaciones
            ? [['Observaciones', reserva.observaciones] as [string, string]]
            : []),
        ],
      },
      { parrafo: 'Está pendiente de revisión: apruébala o recházala.' },
    ],
    c,
    'personal',
  );
}

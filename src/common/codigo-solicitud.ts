/** Código que se muestra al público: identifica la solicitud ante el campamento. */
export const codigoSolicitud = (id: number) =>
  `SOL-${String(id).padStart(6, '0')}`;

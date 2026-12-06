// "2026-11-20" → "20/11/2026". Solo reordena el texto: no usa Date, porque Date interpretaría
// la fecha en otra zona horaria y podría mostrar el día anterior. Sin fecha devuelve texto vacío.
export function formatearFecha(fecha: string | null | undefined): string {
  if (!fecha) return '';
  const partes = fecha.split('-');
  return partes.length === 3 ? partes.reverse().join('/') : fecha;
}

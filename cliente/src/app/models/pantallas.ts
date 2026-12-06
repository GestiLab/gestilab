// Ícono y descripción corta de cada pantalla, para el menú y para los atajos de Inicio.
// Los permisos NO van aquí: siguen en auth/roles.ts (una sola fuente).
export interface InfoPantalla {
  icono: string;
  descripcion: string;
}

export const PANTALLAS: Record<string, InfoPantalla> = {
  '/catalogo': { icono: 'i-catalogo', descripcion: 'Consulta los equipos del laboratorio y su disponibilidad.' },
  '/mis-prestamos': { icono: 'i-prestamos', descripcion: 'Revisa el estado de tus solicitudes y las fechas de devolución.' },
  '/auxiliar': { icono: 'i-atender', descripcion: 'Autoriza solicitudes, entrega equipos y registra devoluciones.' },
  '/retrasos': { icono: 'i-retrasos', descripcion: 'Consulta los préstamos que superaron su fecha de devolución.' },
  '/admin/tipos': { icono: 'i-tipos', descripcion: 'Crea y edita los tipos de equipo y sus reglas de préstamo.' },
  '/admin/unidades': { icono: 'i-unidades', descripcion: 'Registra y actualiza las unidades del inventario.' },
};

export const PANTALLA_INICIO: InfoPantalla = { icono: 'i-inicio', descripcion: 'Página principal.' };

import type { Rol } from '../auth/roles';

// Forma de los datos TAL COMO LOS USA EL CLIENTE. Sigue el contrato
// acordado de GET /unidades/{id} (docs/contrato/openapi.yaml).

export type EstadoUnidad = 'DISPONIBLE' | 'PRESTADA' | 'EN_REVISION' | 'FUERA_DE_SERVICIO' | 'NO_DISPONIBLE';

export interface TipoEquipo {
  id: number;
  nombre: string;
  duracionMaximaDias: number;
  requiereAutorizacion: boolean;
}

export interface Unidad {
  id: number;
  numeroInventario: string;
  estado: EstadoUnidad;
  tipo: TipoEquipo;
}

// Spring Data envuelve las respuestas paginadas con esta estructura.
export interface PaginaUnidades {
  content: Unidad[];
  number: number;          // página actual (empieza en 0)
  totalElements: number;   // total de unidades en todas las páginas
}

// Texto que ve el usuario. El valor técnico del contrato (EN_REVISION) no se muestra tal cual.
export const ETIQUETA_ESTADO: Record<EstadoUnidad, string> = {
  DISPONIBLE: 'Disponible',
  PRESTADA: 'Prestada',
  EN_REVISION: 'En revisión',
  FUERA_DE_SERVICIO: 'Fuera de servicio',
  NO_DISPONIBLE: 'No disponible',
};

// Estados por los que cada rol puede FILTRAR el catálogo. Es una regla real del servicio de inventario:
// el usuario solo conoce DISPONIBLE, PRESTADA y NO_DISPONIBLE (para él, "en revisión" y "fuera de servicio"
// se ven como "no disponible"); si el cliente pidiera EN_REVISION o FUERA_DE_SERVICIO, el servicio respondería 400.
// El auxiliar filtra por los cuatro estados reales de la unidad (NO_DISPONIBLE no existe para él: es solo la forma en que
// el usuario ve dos de ellos, y el servicio lo rechazaría con 400). El rol vacío (sin sesión) se trata como usuario: es lo más restrictivo.
export const ESTADOS_FILTRABLES_USUARIO: EstadoUnidad[] = ['DISPONIBLE', 'PRESTADA', 'NO_DISPONIBLE'];
export const ESTADOS_FILTRABLES_AUXILIAR: EstadoUnidad[] =
  ['DISPONIBLE', 'PRESTADA', 'EN_REVISION', 'FUERA_DE_SERVICIO'];

export function estadosFiltrables(rol: Rol | null): EstadoUnidad[] {
  return rol === 'auxiliar' ? ESTADOS_FILTRABLES_AUXILIAR : ESTADOS_FILTRABLES_USUARIO;
}

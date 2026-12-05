import { EstadoUnidad, TipoEquipo, Unidad } from './unidad';

// Lo que el auxiliar recibe y envía al administrar el inventario. Amplía los modelos del catálogo
// con los campos que solo se ven aquí.

export interface TipoEquipoAdmin extends TipoEquipo {
  descripcion: string | null;
}

export interface UnidadAdmin extends Unidad {
  observaciones: string | null;
}

export interface PaginaUnidadesAdmin {
  content: UnidadAdmin[];
  number: number;          // página actual (empieza en 0)
  totalElements: number;   // total de unidades en todas las páginas
}

// Cuerpo de POST y PUT /tipos-equipo. La duración puede ir vacía: el servicio responde qué falta.
export interface DatosTipo {
  nombre: string;
  descripcion: string | null;
  duracionMaximaDias: number | null;
  requiereAutorizacion: boolean;
}

// Cuerpo de POST y PUT /unidades.
export interface DatosUnidad {
  tipoEquipoId: number | null;
  numeroInventario: string;
  estado: EstadoUnidad;
  observaciones: string | null;
}

// Los estados que se pueden elegir. PRESTADA no está: solo la fija el evento de entrega.
export const ESTADOS_ASIGNABLES: EstadoUnidad[] = ['DISPONIBLE', 'EN_REVISION', 'FUERA_DE_SERVICIO'];

// Los estados que tiene una unidad para el auxiliar: sirven para filtrar.
export const ESTADOS_UNIDAD: EstadoUnidad[] = ['DISPONIBLE', 'PRESTADA', 'EN_REVISION', 'FUERA_DE_SERVICIO'];

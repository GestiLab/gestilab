// Forma de un préstamo TAL COMO LO ENTREGA el servicio de préstamos (GET /prestamos).

export type EstadoPrestamo = 'PENDIENTE_AUTORIZACION' | 'SOLICITADO' | 'ENTREGADO' | 'DEVUELTO' | 'RECHAZADO';

export interface Prestamo {
  id: number;
  unidadId: number;
  tipoId: number;
  solicitanteId: string;              // el identificador (sub) de la persona, no su nombre
  estado: EstadoPrestamo;
  duracionAplicadaDias: number;
  fechaSolicitud: string;             // "AAAA-MM-DD"
  fechaDevolucionPrevista: string;    // "AAAA-MM-DD"
  fechaEntrega?: string | null;       // cuándo se entregó de verdad; los préstamos viejos no la traen
  fechaDevolucion?: string | null;    // cuándo volvió de verdad
  observacionDevolucion?: string | null;   // lo que escribió el auxiliar al recibir (RF-10); null si no escribió nada
}

// Lo que el auxiliar agrega al recibir una unidad (RF-10).
export interface DatosDevolucion {
  conDanio: boolean;
  observacion: string;
}

// Mismo tope que el servicio (Prestamo.MAXIMO_OBSERVACION_DEVOLUCION); el servicio es quien lo hace cumplir.
export const MAXIMO_OBSERVACION = 500;

// Una foto que se está bajando, que ya se puede mostrar o que no se pudo bajar.
export interface FotoDescargada {
  cargando: boolean;
  url: string | null;                 // URL de objeto (blob:) para el <img>
  error: string | null;
}

// Texto que ve la persona. El valor técnico no se muestra tal cual.
export const ETIQUETA_ESTADO_PRESTAMO: Record<EstadoPrestamo, string> = {
  PENDIENTE_AUTORIZACION: 'pendiente de autorización',
  SOLICITADO: 'solicitado',
  ENTREGADO: 'entregado',
  DEVUELTO: 'devuelto',
  RECHAZADO: 'rechazado',
};

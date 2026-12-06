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
}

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

import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { environment } from '../../environments/environment';
import { Prestamo } from '../models/prestamo';
import { Unidad } from '../models/unidad';

// providedIn: 'root' → una sola instancia para toda la app: el catálogo solicita
// y la pantalla "Mis préstamos" lista, las dos con este mismo servicio.
@Injectable({ providedIn: 'root' })
export class PrestamosService {

  private readonly http = inject(HttpClient);

  // La dirección sale del entorno: cambiarla no exige tocar este código.
  private readonly apiUrl = `${environment.prestamosApiUrl}/prestamos`;
  private readonly unidadesUrl = `${environment.apiUrl}/unidades`;   // inventario: solo para nombrar la unidad

  // ── Estado privado: solo este servicio puede escribirlo ─────────────────
  // Lista "Mis préstamos"
  private readonly _misPrestamos = signal<Prestamo[]>([]);
  private readonly _cargando     = signal(false);
  private readonly _error        = signal<string | null>(null);
  private readonly _consultado   = signal(false);   // ¿ya llegó al menos una respuesta?
  private readonly _numerosDeUnidad = signal<Record<number, string | undefined>>({});   // id de unidad → número de inventario
  // Solicitud de una unidad
  private readonly _solicitando    = signal(false);
  private readonly _solicitado     = signal<Prestamo | null>(null);
  private readonly _errorSolicitud = signal<string | null>(null);
  private readonly _unidadSolicitada = signal('');   // número de inventario de la unidad pedida, para nombrarla en el aviso

  private peticionLista?: Subscription;

  // ── Estado público: de solo lectura ─────────────────────────────────────
  readonly misPrestamos   = this._misPrestamos.asReadonly();
  readonly cargando       = this._cargando.asReadonly();
  readonly error          = this._error.asReadonly();
  readonly solicitando    = this._solicitando.asReadonly();
  readonly solicitado     = this._solicitado.asReadonly();
  readonly errorSolicitud = this._errorSolicitud.asReadonly();
  readonly unidadSolicitada = this._unidadSolicitada.asReadonly();
  readonly numerosDeUnidad  = this._numerosDeUnidad.asReadonly();

  // Respondió bien y la persona no tiene préstamos.
  readonly sinPrestamos = computed(
    () => this._consultado() && !this._cargando() && !this._error() && this._misPrestamos().length === 0,
  );
  readonly mostrarLista = computed(
    () => this._consultado() && !this._cargando() && !this._error() && this._misPrestamos().length > 0,
  );
  // El servicio decidió que esta solicitud espera autorización: aquí solo se lee su respuesta (SCRUM-35 CA-3).
  readonly pendienteDeAutorizacion = computed(
    () => this._solicitado()?.estado === 'PENDIENTE_AUTORIZACION',
  );

  // ── Mis préstamos (SCRUM-35 CA-4, CA-5) ──────────────────────────────────────────
  // No se manda ninguna persona: el servicio sabe quién es por el token y devuelve solo los suyos.
  cargarMisPrestamos(): void {
    this.peticionLista?.unsubscribe();   // si había una petición en vuelo, se descarta
    this._cargando.set(true);
    this._error.set(null);

    this.peticionLista = this.http.get<Prestamo[]>(this.apiUrl).subscribe({
      next: (lista) => {
        this._misPrestamos.set(lista);
        this._cargando.set(false);
        this._consultado.set(true);
        this.cargarNumeros(lista);
      },
      error: (err: HttpErrorResponse) => {
        this._error.set(this.describirErrorLista(err));
        this._cargando.set(false);
      },
    });
  }

  reintentar(): void {
    this.cargarMisPrestamos();
  }

  // El préstamo solo trae el id de la unidad; el número de inventario (el que la persona reconoce) lo tiene inventario.
  // Es un adorno de la lista: si inventario no responde, se queda el id y no se muestra ningún error.
  private cargarNumeros(lista: Prestamo[]): void {
    const conocidos = this._numerosDeUnidad();
    for (const id of new Set(lista.map((p) => p.unidadId))) {
      if (conocidos[id]) continue;
      this.http.get<Unidad>(`${this.unidadesUrl}/${id}`).subscribe({
        next: (unidad) => this._numerosDeUnidad.update((numeros) => ({ ...numeros, [id]: unidad.numeroInventario })),
        error: () => {},
      });
    }
  }

  // ── Solicitar una unidad (SCRUM-35 CA-1, CA-2, CA-3, CA-5) ───────────────────────
  // Si el servicio rechaza (409, 404...) solo se guarda su mensaje: la lista no se toca (SCRUM-35 CA-2).
  // El número de inventario no viaja en la petición: se guarda aquí para que el aviso pueda nombrar la unidad
  // aunque la persona salga del catálogo y vuelva antes de la respuesta.
  solicitar(unidadId: number, numeroInventario = ''): void {
    if (this._solicitando()) return;      // un doble clic no manda dos solicitudes
    this._unidadSolicitada.set(numeroInventario);
    this._solicitando.set(true);
    this._solicitado.set(null);
    this._errorSolicitud.set(null);

    this.http.post<Prestamo>(this.apiUrl, { unidadId }).subscribe({
      next: (prestamo) => {
        this._solicitado.set(prestamo);
        this._solicitando.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this._errorSolicitud.set(this.describirErrorSolicitud(err));
        this._solicitando.set(false);
      },
    });
  }

  // Borra el resultado anterior, para que una confirmación vieja no aparezca al volver al catálogo.
  limpiarSolicitud(): void {
    this._solicitado.set(null);
    this._errorSolicitud.set(null);
  }

  // Los servicios devuelven { status, error, mensaje, timestamp }: el mensaje ya viene en español.
  private mensajeDelServicio(err: HttpErrorResponse): string {
    return `Error ${err.status}: ${err.error?.mensaje ?? 'No se pudo completar la operación. Intenta de nuevo más tarde.'}`;
  }

  private describirErrorLista(err: HttpErrorResponse): string {
    switch (err.status) {
      case 0:
        return 'No hay conexión con el servicio de préstamos. Intenta de nuevo más tarde.';
      case 403:
        return 'No tienes permiso para ver estos préstamos.';
      case 503:
        return 'El servicio de préstamos no está disponible. Intenta más tarde.';
      default:
        return this.mensajeDelServicio(err);
    }
  }

  private describirErrorSolicitud(err: HttpErrorResponse): string {
    switch (err.status) {
      case 0:
        return 'No hay conexión con el servicio de préstamos. Intenta de nuevo más tarde.';
      case 403:
        return 'No tienes permiso para solicitar unidades.';
      case 404:
      case 409:
        // Regla de negocio (tope de 3, unidad no disponible, ya prestada): se muestra tal cual la dijo el servicio.
        return err.error?.mensaje ?? 'No se pudo registrar la solicitud.';
      case 503:
        // Al solicitar, préstamos consulta a inventario: el mensaje del servicio dice cuál de los dos está caído.
        return err.error?.mensaje ?? 'El servicio de préstamos no está disponible. Intenta más tarde.';
      default:
        return this.mensajeDelServicio(err);
    }
  }
}

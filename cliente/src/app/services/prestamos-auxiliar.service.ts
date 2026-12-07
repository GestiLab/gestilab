import { Injectable, WritableSignal, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, Subscription, catchError, finalize, forkJoin, from, map } from 'rxjs';
import { environment } from '../../environments/environment';
import { NumerosDeUnidadService } from './numeros-de-unidad.service';
import { DatosDevolucion, ETIQUETA_ESTADO_PRESTAMO, EstadoPrestamo, FotoDescargada, Prestamo } from '../models/prestamo';

const SIN_FOTO: FotoDescargada = { cargando: false, url: null, error: null };

// providedIn: 'root' → una sola instancia para toda la app, igual que el catálogo.
// No decide reglas: cada préstamo se ubica según el `estado` que respondió el servicio.
@Injectable({ providedIn: 'root' })
export class PrestamosAuxiliarService {

  private readonly http = inject(HttpClient);
  private readonly numeros = inject(NumerosDeUnidadService);

  // La dirección sale del entorno: cambiarla no exige tocar este código.
  private readonly apiUrl = `${environment.prestamosApiUrl}/prestamos`;

  // ── Estado privado: solo este servicio puede escribirlo ─────────────────
  private readonly _prestamos        = signal<Prestamo[]>([]);
  private readonly _cargando         = signal(false);
  private readonly _error            = signal<string | null>(null);
  private readonly _consultado       = signal(false);   // ¿ya llegó al menos una respuesta?
  private readonly _cargandoCerrados = signal(false);
  private readonly _errorCerrados    = signal<string | null>(null);
  private readonly _cerradosVisibles = signal(false);
  private readonly _enProceso        = signal<ReadonlyMap<number, string>>(new Map());   // préstamo → acción enviada
  private readonly _avisos           = signal<Readonly<Record<number, string>>>({});
  private readonly _confirmacion     = signal<string | null>(null);
  private readonly _abierto          = signal<number | null>(null);
  private readonly _fotoEntrega      = signal<FotoDescargada>(SIN_FOTO);
  private readonly _fotoDevolucion   = signal<FotoDescargada>(SIN_FOTO);

  private peticionActual?: Subscription;
  private peticionCerrados?: Subscription;
  private peticionFotos?: Subscription;

  // ── Estado público: de solo lectura ─────────────────────────────────────
  readonly numerosDeUnidad  = this.numeros.numeros;                // id de unidad → número de inventario
  readonly cargando         = this._cargando.asReadonly();
  readonly error            = this._error.asReadonly();
  readonly cargandoCerrados = this._cargandoCerrados.asReadonly();
  readonly errorCerrados    = this._errorCerrados.asReadonly();
  readonly cerradosVisibles = this._cerradosVisibles.asReadonly();
  readonly confirmacion     = this._confirmacion.asReadonly();
  readonly abierto          = this._abierto.asReadonly();          // préstamo cuyas fotos se ven
  readonly fotoEntrega      = this._fotoEntrega.asReadonly();
  readonly fotoDevolucion   = this._fotoDevolucion.asReadonly();
  // Al actualizar se conservan las listas en pantalla: por eso no depende de `cargando`.
  readonly mostrarListas    = this._consultado.asReadonly();

  readonly pendientes  = this.conEstado('PENDIENTE_AUTORIZACION');
  readonly solicitados = this.conEstado('SOLICITADO');
  readonly entregados  = this.conEstado('ENTREGADO');
  readonly cerrados    = this.conEstado('DEVUELTO');

  // ── Listas ──────────────────────────────────────────────────────────────
  cargar(): void {
    this.peticionActual?.unsubscribe();   // si había una petición en vuelo, se descarta
    this._cargando.set(true);
    this._error.set(null);

    this.peticionActual = forkJoin([
      this.pedir('PENDIENTE_AUTORIZACION'),
      this.pedir('SOLICITADO'),
      this.pedir('ENTREGADO'),
    ]).subscribe({
      next: (listas) => {
        this._prestamos.set(this.sinRepetir([...listas.flat(), ...this.cerrados()]));
        this.numeros.cargarPara(this._prestamos().map((p) => p.unidadId));
        this._cargando.set(false);
        this._consultado.set(true);
      },
      error: (err: HttpErrorResponse) => {
        this._error.set(this.describirError(err));
        this._cargando.set(false);
      },
    });
  }

  // Los cerrados pueden ser muchos: solo se piden cuando el auxiliar quiere verlos.
  cargarCerrados(): void {
    this.peticionCerrados?.unsubscribe();
    this._cargandoCerrados.set(true);
    this._errorCerrados.set(null);

    this.peticionCerrados = this.pedir('DEVUELTO').subscribe({
      next: (lista) => {
        this._prestamos.update((actuales) => this.sinRepetir([...actuales, ...lista]));
        this.numeros.cargarPara(lista.map((p) => p.unidadId));
        this._cargandoCerrados.set(false);
        this._cerradosVisibles.set(true);
      },
      error: (err: HttpErrorResponse) => {
        this._errorCerrados.set(this.describirError(err));
        this._cargandoCerrados.set(false);
      },
    });
  }

  // ── Acciones del auxiliar ───────────────────────────────────────────────
  autorizar(id: number): void {
    this.actuar(id, 'autorizar', null);
  }

  rechazar(id: number): void {
    this.actuar(id, 'rechazar', null);
  }

  entregar(id: number, foto: File | null): void {
    this.actuarConFoto(id, 'entregar', foto);
  }

  // RF-10: con daño, la unidad queda en revisión y el servicio exige la observación (aquí solo se avisa antes de enviar).
  recibir(id: number, foto: File | null, devolucion: DatosDevolucion = { conDanio: false, observacion: '' }): void {
    const observacion = devolucion.observacion.trim();
    if (devolucion.conDanio && !observacion) {
      this.avisar(id, 'Escribe la observación del daño antes de recibir.');   // no se llama al servicio
      return;
    }
    this.actuarConFoto(id, 'recibir', foto, (cuerpo) => {
      if (devolucion.conDanio) cuerpo.append('danio', 'true');
      if (observacion) cuerpo.append('observacion', observacion);
    });
  }

  enProceso(id: number): boolean {
    return this._enProceso().has(id);
  }

  // Cuál acción se está enviando: la pantalla marca el botón que se pulsó y no el de al lado.
  accionEnProceso(id: number): string | null {
    return this._enProceso().get(id) ?? null;
  }

  aviso(id: number): string | null {
    return this._avisos()[id] ?? null;
  }

  quitarAviso(id: number): void {
    this._avisos.update(({ [id]: _, ...resto }) => resto);
  }

  // ── Fotos de un préstamo cerrado (CA-5) ─────────────────────────────────
  // Se bajan con HttpClient porque un <img src> no puede enviar el token.
  abrirFotos(id: number): void {
    this.cerrarFotos();
    this._abierto.set(id);
    this.peticionFotos = new Subscription();
    this.peticionFotos.add(this.bajarFoto(id, 'foto-entrega', this._fotoEntrega));
    this.peticionFotos.add(this.bajarFoto(id, 'foto-devolucion', this._fotoDevolucion));
  }

  // Libera la memoria de las imágenes y descarta lo que aún se esté bajando.
  cerrarFotos(): void {
    this.peticionFotos?.unsubscribe();
    for (const foto of [this._fotoEntrega, this._fotoDevolucion]) {
      const url = foto().url;
      if (url) URL.revokeObjectURL(url);
      foto.set(SIN_FOTO);
    }
    this._abierto.set(null);
  }

  // Al entrar a la pantalla no deben quedar mensajes de la visita anterior.
  limpiarMensajes(): void {
    this._avisos.set({});
    this._confirmacion.set(null);
  }

  // ── Detalle interno ─────────────────────────────────────────────────────
  private conEstado(estado: EstadoPrestamo) {
    return computed(() => this._prestamos().filter((prestamo) => prestamo.estado === estado));
  }

  private pedir(estado: EstadoPrestamo): Observable<Prestamo[]> {
    return this.http.get<Prestamo[]>(this.apiUrl, { params: { estado } });
  }

  // Las listas se piden por separado: si un préstamo avanzó entre una respuesta y otra puede
  // venir en dos. Se queda con la última aparición, que es la del estado más avanzado.
  private sinRepetir(prestamos: Prestamo[]): Prestamo[] {
    return [...new Map(prestamos.map((prestamo) => [prestamo.id, prestamo])).values()];
  }

  private actuarConFoto(
    id: number, accion: 'entregar' | 'recibir', foto: File | null, completar?: (cuerpo: FormData) => void,
  ): void {
    if (!foto) {
      this.avisar(id, `Elige una foto antes de ${accion}.`);   // CA-4: no se llama al servicio
      return;
    }
    // Sin Content-Type a mano: el navegador lo pone con el separador (boundary) del multipart.
    const cuerpo = new FormData();
    cuerpo.append('foto', foto);
    completar?.(cuerpo);
    this.actuar(id, accion, cuerpo);
  }

  private actuar(id: number, accion: string, cuerpo: FormData | null): void {
    if (this.enProceso(id)) return;       // un doble clic no envía dos veces
    this.quitarAviso(id);
    this._confirmacion.set(null);
    this._enProceso.update((acciones) => new Map(acciones).set(id, accion));

    this.http.patch<Prestamo>(`${this.apiUrl}/${id}/${accion}`, cuerpo)
      .pipe(finalize(() => this.terminar(id)))
      .subscribe({
        next: (prestamo) => {
          this._prestamos.update((actuales) =>
            actuales.map((actual) => (actual.id === prestamo.id ? prestamo : actual)));
          this._confirmacion.set(`Préstamo ${prestamo.id}: ${ETIQUETA_ESTADO_PRESTAMO[prestamo.estado]}.`);
          // Una carga que ya iba en camino traería el estado anterior: se pide de nuevo.
          if (this._cargando()) this.cargar();
        },
        // CA-6: el préstamo no se toca, así que conserva su estado en pantalla.
        error: (err: HttpErrorResponse) => this.avisar(id, this.describirError(err)),
      });
  }

  private terminar(id: number): void {
    this._enProceso.update((acciones) => new Map([...acciones].filter(([otro]) => otro !== id)));
  }

  private avisar(id: number, mensaje: string): void {
    this._avisos.update((avisos) => ({ ...avisos, [id]: mensaje }));
  }

  private bajarFoto(id: number, ruta: string, destino: WritableSignal<FotoDescargada>): Subscription {
    destino.set({ cargando: true, url: null, error: null });
    return this.http.get(`${this.apiUrl}/${id}/${ruta}`, { responseType: 'blob' })
      .pipe(
        map((imagen): FotoDescargada => ({ cargando: false, url: URL.createObjectURL(imagen), error: null })),
        catchError((err: HttpErrorResponse) => from(this.describirErrorDeFoto(err)).pipe(
          map((error): FotoDescargada => ({ cargando: false, url: null, error })),
        )),
      )
      .subscribe((foto) => destino.set(foto));
  }

  // Al pedir un blob, el JSON del error también llega como blob y hay que abrirlo.
  private async describirErrorDeFoto(err: HttpErrorResponse): Promise<string> {
    let mensaje: string | undefined;
    try {
      mensaje = JSON.parse(await (err.error as Blob).text()).mensaje;
    } catch {
      // No traía el formato común: se usa el texto del estado HTTP.
    }
    return this.describirError(err, mensaje);
  }

  // CA-6: se muestra el mensaje del servicio ({ status, error, mensaje, timestamp }), también con 503.
  private describirError(err: HttpErrorResponse, mensaje: string | undefined = err.error?.mensaje): string {
    if (err.status === 0) return 'No hay conexión con el servicio de préstamos. Intenta de nuevo más tarde.';
    return mensaje ?? `Error ${err.status}: ${err.statusText}`;
  }
}

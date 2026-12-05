import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Observable, Subscription, finalize, of, switchMap } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  DatosTipo, DatosUnidad, PaginaUnidadesAdmin, TipoEquipoAdmin, UnidadAdmin,
} from '../models/administracion';
import { EstadoUnidad } from '../models/unidad';

const TAMANO_PAGINA = 20;

// providedIn: 'root' → una sola instancia para toda la app, igual que el catálogo.
// No valida por su cuenta: envía lo que escribió el auxiliar y muestra lo que responde el servicio.
@Injectable({ providedIn: 'root' })
export class AdministracionService {

  private readonly http = inject(HttpClient);

  // La dirección sale del entorno: cambiarla no exige tocar este código.
  private readonly tiposUrl = `${environment.apiUrl}/tipos-equipo`;
  private readonly unidadesUrl = `${environment.apiUrl}/unidades`;

  // ── Estado privado: solo este servicio puede escribirlo ─────────────────
  private readonly _tipos            = signal<TipoEquipoAdmin[]>([]);
  private readonly _cargandoTipos    = signal(false);
  private readonly _errorTipos       = signal<string | null>(null);
  private readonly _unidades         = signal<UnidadAdmin[]>([]);
  private readonly _pagina           = signal(0);
  private readonly _total            = signal(0);
  private readonly _cargandoUnidades = signal(false);
  private readonly _errorUnidades    = signal<string | null>(null);
  private readonly _filtroTipo       = signal<number | null>(null);
  private readonly _filtroEstado     = signal<EstadoUnidad | null>(null);
  // Formulario abierto
  private readonly _guardando        = signal(false);
  private readonly _errorGuardar     = signal<string | null>(null);
  private readonly _erroresCampo     = signal<Readonly<Record<string, string>>>({});
  private readonly _confirmacion     = signal<string | null>(null);

  private peticionTipos?: Subscription;
  private peticionUnidades?: Subscription;
  private peticionUnidad?: Subscription;

  // ── Estado público: de solo lectura ─────────────────────────────────────
  readonly tipos            = this._tipos.asReadonly();
  readonly cargandoTipos    = this._cargandoTipos.asReadonly();
  readonly errorTipos       = this._errorTipos.asReadonly();
  readonly unidades         = this._unidades.asReadonly();
  readonly pagina           = this._pagina.asReadonly();
  readonly total            = this._total.asReadonly();
  readonly cargandoUnidades = this._cargandoUnidades.asReadonly();
  readonly errorUnidades    = this._errorUnidades.asReadonly();
  readonly filtroTipo       = this._filtroTipo.asReadonly();
  readonly filtroEstado     = this._filtroEstado.asReadonly();
  readonly guardando        = this._guardando.asReadonly();
  readonly errorGuardar     = this._errorGuardar.asReadonly();
  readonly confirmacion     = this._confirmacion.asReadonly();

  readonly totalPaginas = computed(() => Math.ceil(this._total() / TAMANO_PAGINA));
  readonly anteriorDeshabilitado  = computed(() => this._cargandoUnidades() || this._pagina() <= 0);
  readonly siguienteDeshabilitado = computed(
    () => this._cargandoUnidades() || this._pagina() + 1 >= this.totalPaginas(),
  );

  // El mensaje del servicio para un campo del formulario (CA-6).
  errorDe(campo: string): string | null {
    return this._erroresCampo()[campo] ?? null;
  }

  // ── Tipos de equipo ─────────────────────────────────────────────────────
  cargarTipos(): void {
    this.peticionTipos?.unsubscribe();   // si había una petición en vuelo, se descarta
    this._cargandoTipos.set(true);
    this._errorTipos.set(null);
    this.peticionTipos = this.http.get<TipoEquipoAdmin[]>(this.tiposUrl).subscribe({
      next: (tipos) => {
        this._tipos.set(tipos);
        this._cargandoTipos.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this._errorTipos.set(this.describirError(err));
        this._cargandoTipos.set(false);
      },
    });
  }

  // Con id edita; sin id crea.
  guardarTipo(id: number | null, datos: DatosTipo, alGuardar: () => void): void {
    this.guardar<TipoEquipoAdmin>(this.tiposUrl, id, datos, (guardado) => {
      this._tipos.update((tipos) => (id === null
        ? [...tipos, guardado]
        : tipos.map((tipo) => (tipo.id === id ? guardado : tipo))));
      // Una carga que ya iba en camino traería la lista anterior: se pide de nuevo.
      if (this._cargandoTipos()) this.cargarTipos();
      this._confirmacion.set(`Tipo "${guardado.nombre}" guardado.`);
      alGuardar();
    });
  }

  // ── Unidades ────────────────────────────────────────────────────────────
  cargarUnidades(pagina = 0): void {
    this.mostrarPagina(this.pedirPagina(pagina));
  }

  cambiarFiltroTipo(tipoId: number | null): void {
    this._filtroTipo.set(tipoId);
    this.cargarUnidades();
  }

  cambiarFiltroEstado(estado: EstadoUnidad | null): void {
    this._filtroEstado.set(estado);
    this.cargarUnidades();
  }

  siguiente(): void {
    if (!this.siguienteDeshabilitado()) this.cargarUnidades(this._pagina() + 1);
  }

  anterior(): void {
    if (!this.anteriorDeshabilitado()) this.cargarUnidades(this._pagina() - 1);
  }

  // Al abrir el formulario se pide la unidad de nuevo: un evento pudo cambiar su estado
  // desde que se cargó la lista.
  abrirUnidad(id: number, alAbrir: (unidad: UnidadAdmin) => void): void {
    this.cancelarApertura();
    this._errorUnidades.set(null);
    this.peticionUnidad = this.http.get<UnidadAdmin>(`${this.unidadesUrl}/${id}`).subscribe({
      next: alAbrir,
      error: (err: HttpErrorResponse) => this._errorUnidades.set(this.describirError(err)),
    });
  }

  cancelarApertura(): void {
    this.peticionUnidad?.unsubscribe();
  }

  // Con id edita; sin id crea.
  guardarUnidad(id: number | null, datos: DatosUnidad, alGuardar: () => void, alFallar?: () => void): void {
    this.guardar<UnidadAdmin>(this.unidadesUrl, id, datos, (guardada) => {
      if (id === null) {
        // El servicio ordena por id: la nueva queda al final, y un filtro podría ocultarla.
        this.limpiarFiltros();
        this.mostrarPagina(this.pedirUltimaPagina());
      } else {
        this.cargarUnidades(this._pagina());
      }
      this._confirmacion.set(`Unidad "${guardada.numeroInventario}" guardada.`);
      alGuardar();
    }, alFallar);
  }

  limpiarFiltros(): void {
    this._filtroTipo.set(null);
    this._filtroEstado.set(null);
  }

  // El mensaje del servicio hablaba de un estado que el formulario ya no muestra.
  avisarCambioDeEstado(): void {
    this._erroresCampo.set({});
    this._errorGuardar.set('La unidad cambió de estado mientras la editabas. Revisa los datos y guarda de nuevo.');
  }

  // Al entrar a una pantalla o abrir un formulario no deben quedar mensajes anteriores.
  limpiarMensajes(): void {
    this._errorGuardar.set(null);
    this._erroresCampo.set({});
    this._confirmacion.set(null);
  }

  // ── Detalle interno ─────────────────────────────────────────────────────
  private guardar<T>(url: string, id: number | null, datos: object, alResponder: (guardado: T) => void,
                     alFallar?: () => void): void {
    if (this._guardando()) return;       // un doble clic no guarda dos veces
    this.limpiarMensajes();
    this._guardando.set(true);
    const peticion = id === null ? this.http.post<T>(url, datos) : this.http.put<T>(`${url}/${id}`, datos);

    peticion.pipe(finalize(() => this._guardando.set(false))).subscribe({
      next: alResponder,
      error: (err: HttpErrorResponse) => {
        this._errorGuardar.set(this.describirError(err));
        this._erroresCampo.set(err.error?.errores ?? {});   // solo viene en los 400 de validación
        if (err.status === 400 || err.status === 409) alFallar?.();
      },
    });
  }

  private mostrarPagina(peticion: Observable<PaginaUnidadesAdmin>): void {
    this.peticionUnidades?.unsubscribe();
    this._cargandoUnidades.set(true);
    this._errorUnidades.set(null);
    this.peticionUnidades = peticion.subscribe({
      next: (respuesta) => {
        this._unidades.set(respuesta.content);
        this._pagina.set(respuesta.number);
        this._total.set(respuesta.totalElements);
        this._cargandoUnidades.set(false);
        // Al editar, la última unidad de la página pudo dejar de cumplir el filtro: se retrocede.
        if (respuesta.content.length === 0 && respuesta.number > 0 && respuesta.totalElements > 0) {
          this.cargarUnidades(this.totalPaginas() - 1);
        }
      },
      error: (err: HttpErrorResponse) => {
        this._errorUnidades.set(this.describirError(err));
        this._cargandoUnidades.set(false);
      },
    });
  }

  private pedirPagina(pagina: number): Observable<PaginaUnidadesAdmin> {
    let params = new HttpParams().set('page', pagina).set('size', TAMANO_PAGINA);
    const tipoId = this._filtroTipo();
    const estado = this._filtroEstado();
    if (tipoId !== null) params = params.set('tipoId', tipoId);
    if (estado !== null) params = params.set('estado', estado);
    return this.http.get<PaginaUnidadesAdmin>(this.unidadesUrl, { params });
  }

  private pedirUltimaPagina(): Observable<PaginaUnidadesAdmin> {
    return this.pedirPagina(0).pipe(switchMap((primera) => {
      const ultima = Math.ceil(primera.totalElements / TAMANO_PAGINA) - 1;
      return ultima > 0 ? this.pedirPagina(ultima) : of(primera);
    }));
  }

  // Los servicios devuelven { status, error, mensaje, timestamp, errores? }.
  private describirError(err: HttpErrorResponse): string {
    if (err.status === 0) return 'No hay conexión con el servicio de inventario. Intenta de nuevo más tarde.';
    return err.error?.mensaje ?? `Error ${err.status}: ${err.statusText}`;
  }
}

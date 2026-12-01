import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdministracionService } from './administracion.service';
import { environment } from '../../environments/environment';
import { DatosTipo, DatosUnidad, TipoEquipoAdmin, UnidadAdmin } from '../models/administracion';

// Datos de ejemplo con la forma del contrato: ninguna prueba toca la API real.
const MULTIMETRO: TipoEquipoAdmin = {
  id: 1, nombre: 'Multímetro', descripcion: 'Mide voltaje', duracionMaximaDias: 7, requiereAutorizacion: false,
};
const DATOS_TIPO: DatosTipo = {
  nombre: 'Osciloscopio', descripcion: 'Señales', duracionMaximaDias: 5, requiereAutorizacion: true,
};
const DATOS_UNIDAD: DatosUnidad = {
  tipoEquipoId: 1, numeroInventario: 'MUL-900', estado: 'DISPONIBLE', observaciones: null,
};
const unidad = (id: number): UnidadAdmin => ({
  id, numeroInventario: `MUL-${id}`, estado: 'DISPONIBLE', observaciones: null, tipo: MULTIMETRO,
});

describe('AdministracionService', () => {
  let servicio: AdministracionService;
  let http: HttpTestingController;
  const tiposUrl = `${environment.apiUrl}/tipos-equipo`;
  const unidadesUrl = `${environment.apiUrl}/unidades`;
  const alGuardar = vi.fn();

  const pagina = (numero: number) =>
    http.expectOne((r) => r.method === 'GET' && r.url === unidadesUrl && r.params.get('page') === String(numero));
  const respuesta = (number: number, totalElements: number, content: UnidadAdmin[]) => ({ number, totalElements, content });
  const fallo = (status: number, mensaje: string, errores?: Record<string, string>) =>
    [{ status, error: 'Error', mensaje, timestamp: '2026-12-01T10:00:00', errores }, { status, statusText: 'Error' }] as const;

  function conTipos() {
    servicio.cargarTipos();
    http.expectOne(tiposUrl).flush([MULTIMETRO]);
  }

  function conUnidades(total = 1) {
    servicio.cargarUnidades();
    pagina(0).flush(respuesta(0, total, [unidad(1)]));
  }

  beforeEach(() => {
    alGuardar.mockClear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    servicio = TestBed.inject(AdministracionService);
    http = TestBed.inject(HttpTestingController);
  });

  // Falla si quedó alguna petición sin responder: ninguna prueba toca la red real.
  afterEach(() => http.verify());

  describe('tipos', () => {
    it('carga la lista', () => {
      servicio.cargarTipos();
      expect(servicio.cargandoTipos()).toBe(true);
      http.expectOne(tiposUrl).flush([MULTIMETRO]);
      expect(servicio.tipos()).toEqual([MULTIMETRO]);
      expect(servicio.cargandoTipos()).toBe(false);
    });

    it('si la lista falla, el mensaje es legible', () => {
      servicio.cargarTipos();
      http.expectOne(tiposUrl).error(new ProgressEvent('error'), { status: 0 });
      expect(servicio.errorTipos()).toContain('No hay conexión');
      expect(servicio.cargandoTipos()).toBe(false);
    });

    it('CA-1: el tipo nuevo se envía con POST y aparece en la lista', () => {
      conTipos();
      servicio.guardarTipo(null, DATOS_TIPO, alGuardar);
      expect(servicio.guardando()).toBe(true);
      const peticion = http.expectOne({ method: 'POST', url: tiposUrl });
      expect(peticion.request.body).toEqual(DATOS_TIPO);
      peticion.flush({ id: 4, ...DATOS_TIPO });

      expect(servicio.tipos()).toEqual([MULTIMETRO, { id: 4, ...DATOS_TIPO }]);
      expect(servicio.confirmacion()).toBe('Tipo "Osciloscopio" guardado.');
      expect(servicio.guardando()).toBe(false);
      expect(alGuardar).toHaveBeenCalledOnce();
    });

    it('CA-2: el tipo editado se envía con PUT y la lista refleja el cambio', () => {
      conTipos();
      const cambio = { ...DATOS_TIPO, nombre: 'Multímetro', duracionMaximaDias: 10 };
      servicio.guardarTipo(1, cambio, alGuardar);
      http.expectOne({ method: 'PUT', url: `${tiposUrl}/1` }).flush({ id: 1, ...cambio });

      expect(servicio.tipos()).toEqual([{ id: 1, ...cambio }]);
    });

    it('si se guarda durante una carga, la lista se vuelve a pedir', () => {
      servicio.cargarTipos();
      const vieja = http.expectOne({ method: 'GET', url: tiposUrl });
      servicio.guardarTipo(null, DATOS_TIPO, alGuardar);
      http.expectOne({ method: 'POST', url: tiposUrl }).flush({ id: 4, ...DATOS_TIPO });

      expect(vieja.cancelled).toBe(true);
      http.expectOne({ method: 'GET', url: tiposUrl }).flush([MULTIMETRO, { id: 4, ...DATOS_TIPO }]);
      expect(servicio.tipos().length).toBe(2);
    });

    it('un doble clic no guarda dos veces', () => {
      servicio.guardarTipo(null, DATOS_TIPO, alGuardar);
      servicio.guardarTipo(null, DATOS_TIPO, alGuardar);
      http.expectOne({ method: 'POST', url: tiposUrl }).flush({ id: 4, ...DATOS_TIPO });
    });
  });

  describe('unidades', () => {
    it('pide la página con los filtros y vuelve a la primera al cambiarlos', () => {
      servicio.cambiarFiltroTipo(1);
      const porTipo = pagina(0);
      expect(porTipo.request.params.get('tipoId')).toBe('1');
      expect(porTipo.request.params.has('estado')).toBe(false);
      porTipo.flush(respuesta(0, 1, [unidad(1)]));

      servicio.cambiarFiltroEstado('EN_REVISION');
      const porEstado = pagina(0);
      expect(porEstado.request.params.get('estado')).toBe('EN_REVISION');
      expect(porEstado.request.params.get('tipoId')).toBe('1');
      porEstado.flush(respuesta(0, 0, []));
    });

    it('avanza y retrocede sin salirse de los límites', () => {
      conUnidades(21);
      servicio.anterior();
      servicio.siguiente();
      pagina(1).flush(respuesta(1, 21, [unidad(21)]));
      expect(servicio.pagina()).toBe(1);
      servicio.siguiente();
      servicio.anterior();
      pagina(0).flush(respuesta(0, 21, [unidad(1)]));
    });

    it('si una página falla, muestra el mensaje del servicio y conserva la lista', () => {
      conUnidades();
      servicio.cargarUnidades();
      pagina(0).flush(...fallo(503, 'No disponible'));
      expect(servicio.errorUnidades()).toBe('No disponible');
      expect(servicio.unidades().length).toBe(1);
    });

    it('CA-3: la unidad nueva se envía con POST y se muestra la última página sin filtros', () => {
      servicio.cambiarFiltroTipo(2);
      pagina(0).flush(respuesta(0, 0, []));
      servicio.guardarUnidad(null, DATOS_UNIDAD, alGuardar);
      const peticion = http.expectOne({ method: 'POST', url: unidadesUrl });
      expect(peticion.request.body).toEqual(DATOS_UNIDAD);
      peticion.flush({ ...unidad(121), numeroInventario: 'MUL-900' });

      const primera = pagina(0);
      expect(primera.request.params.has('tipoId')).toBe(false);
      primera.flush(respuesta(0, 121, [unidad(1)]));
      pagina(6).flush(respuesta(6, 121, [{ ...unidad(121), numeroInventario: 'MUL-900' }]));

      expect(servicio.unidades().map((u) => u.numeroInventario)).toEqual(['MUL-900']);
      expect(servicio.confirmacion()).toBe('Unidad "MUL-900" guardada.');
      expect(alGuardar).toHaveBeenCalledOnce();
    });

    it('CA-3: si todo cabe en una página no pide otra', () => {
      servicio.guardarUnidad(null, DATOS_UNIDAD, alGuardar);
      http.expectOne({ method: 'POST', url: unidadesUrl }).flush(unidad(2));
      pagina(0).flush(respuesta(0, 2, [unidad(1), unidad(2)]));
      expect(servicio.unidades().length).toBe(2);
    });

    it('CA-4: con un número repetido muestra el mensaje del servicio y la lista no cambia', () => {
      conUnidades();
      servicio.guardarUnidad(null, DATOS_UNIDAD, alGuardar);
      http.expectOne({ method: 'POST', url: unidadesUrl })
        .flush(...fallo(409, 'Ya existe una unidad con el número de inventario "MUL-900"'));

      expect(servicio.errorGuardar()).toBe('Ya existe una unidad con el número de inventario "MUL-900"');
      expect(servicio.unidades()).toEqual([unidad(1)]);
      expect(servicio.confirmacion()).toBeNull();
      expect(servicio.guardando()).toBe(false);
      expect(alGuardar).not.toHaveBeenCalled();
    });

    it('CA-5: la unidad editada se envía con PUT y la página se vuelve a pedir', () => {
      conUnidades();
      servicio.guardarUnidad(1, { ...DATOS_UNIDAD, estado: 'EN_REVISION' }, alGuardar);
      http.expectOne({ method: 'PUT', url: `${unidadesUrl}/1` }).flush({ ...unidad(1), estado: 'EN_REVISION' });
      pagina(0).flush(respuesta(0, 1, [{ ...unidad(1), estado: 'EN_REVISION' }]));
      expect(servicio.unidades()[0].estado).toBe('EN_REVISION');
    });

    it('si la página editada queda vacía por el filtro, retrocede a la última con datos', () => {
      conUnidades(21);
      servicio.siguiente();
      pagina(1).flush(respuesta(1, 21, [unidad(21)]));
      servicio.guardarUnidad(21, DATOS_UNIDAD, alGuardar);
      http.expectOne({ method: 'PUT', url: `${unidadesUrl}/21` }).flush(unidad(21));
      pagina(1).flush(respuesta(1, 20, []));
      pagina(0).flush(respuesta(0, 20, [unidad(1)]));
      expect(servicio.pagina()).toBe(0);
    });

    it('al abrir una unidad la pide de nuevo; abrir otra descarta la anterior', () => {
      const alAbrir = vi.fn();
      servicio.abrirUnidad(1, alAbrir);
      const primera = http.expectOne(`${unidadesUrl}/1`);
      servicio.abrirUnidad(2, alAbrir);
      expect(primera.cancelled).toBe(true);
      http.expectOne(`${unidadesUrl}/2`).flush(unidad(2));
      expect(alAbrir).toHaveBeenCalledExactlyOnceWith(unidad(2));
    });

    it('si la unidad ya no existe, muestra el mensaje del servicio', () => {
      servicio.abrirUnidad(9, vi.fn());
      http.expectOne(`${unidadesUrl}/9`).flush(...fallo(404, 'Unidad 9 no encontrada'));
      expect(servicio.errorUnidades()).toBe('Unidad 9 no encontrada');
    });
  });

  describe('CA-6: errores por campo', () => {
    it('un 400 de tipos deja cada mensaje en su campo', () => {
      servicio.guardarTipo(null, { ...DATOS_TIPO, nombre: '', duracionMaximaDias: null }, alGuardar);
      http.expectOne({ method: 'POST', url: tiposUrl }).flush(...fallo(400, 'Datos de entrada inválidos', {
        nombre: 'El nombre es obligatorio', duracionMaximaDias: 'La duración máxima es obligatoria',
      }));

      expect(servicio.errorGuardar()).toBe('Datos de entrada inválidos');
      expect(servicio.errorDe('nombre')).toBe('El nombre es obligatorio');
      expect(servicio.errorDe('duracionMaximaDias')).toBe('La duración máxima es obligatoria');
      expect(servicio.errorDe('descripcion')).toBeNull();
      expect(alGuardar).not.toHaveBeenCalled();
    });

    it('un 400 de unidades deja el mensaje en su campo y se limpia al reintentar', () => {
      servicio.guardarUnidad(null, { ...DATOS_UNIDAD, numeroInventario: '' }, alGuardar);
      http.expectOne({ method: 'POST', url: unidadesUrl }).flush(...fallo(400, 'Datos de entrada inválidos', {
        numeroInventario: 'El número de inventario es obligatorio',
      }));
      expect(servicio.errorDe('numeroInventario')).toBe('El número de inventario es obligatorio');

      servicio.guardarUnidad(null, DATOS_UNIDAD, alGuardar);
      expect(servicio.errorDe('numeroInventario')).toBeNull();
      expect(servicio.errorGuardar()).toBeNull();
      http.expectOne({ method: 'POST', url: unidadesUrl }).flush(unidad(1));
      pagina(0).flush(respuesta(0, 1, [unidad(1)]));
    });

    it('un 400 sin campos muestra solo el mensaje general', () => {
      servicio.guardarTipo(null, { ...DATOS_TIPO, duracionMaximaDias: 3.5 }, alGuardar);
      http.expectOne({ method: 'POST', url: tiposUrl })
        .flush(...fallo(400, 'El cuerpo de la petición no es un JSON válido'));
      expect(servicio.errorGuardar()).toBe('El cuerpo de la petición no es un JSON válido');
      expect(servicio.errorDe('duracionMaximaDias')).toBeNull();
    });

    it('si el error no trae cuerpo, usa el estado HTTP', () => {
      servicio.guardarTipo(null, DATOS_TIPO, alGuardar);
      http.expectOne({ method: 'POST', url: tiposUrl }).flush(null, { status: 500, statusText: 'Server Error' });
      expect(servicio.errorGuardar()).toBe('Error 500: Server Error');
    });
  });
});

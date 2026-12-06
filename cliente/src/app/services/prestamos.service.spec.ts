import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PrestamosService } from './prestamos.service';
import { environment } from '../../environments/environment';
import { Prestamo } from '../models/prestamo';

// Datos de ejemplo con la forma del servicio: ninguna prueba toca la API real.
const SOLICITADO: Prestamo = {
  id: 7, unidadId: 12, tipoId: 2, solicitanteId: 'sub-ana', estado: 'SOLICITADO',
  duracionAplicadaDias: 7, fechaSolicitud: '2026-12-01', fechaDevolucionPrevista: '2026-12-08',
};
const PENDIENTE: Prestamo = {
  ...SOLICITADO, id: 8, unidadId: 31, tipoId: 1, estado: 'PENDIENTE_AUTORIZACION',
  duracionAplicadaDias: 3, fechaDevolucionPrevista: '2026-12-04',
};

describe('PrestamosService', () => {
  let servicio: PrestamosService;
  let http: HttpTestingController;
  const url = `${environment.prestamosApiUrl}/prestamos`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(PrestamosService);
    http = TestBed.inject(HttpTestingController);
  });

  // Falla si quedó alguna petición sin responder: ninguna prueba toca la red real.
  // Los números de inventario se piden aparte; las pruebas que no los miran los descartan aquí.
  afterEach(() => {
    http.match((r) => r.url.startsWith(`${environment.apiUrl}/unidades/`));
    http.verify();
  });

  const pedida = () => http.expectOne(url);

  describe('SCRUM-35 CA-1 · solicitar', () => {
    it('manda POST con la unidad elegida y sin ninguna persona (quién es lo sabe el servicio por el token)', () => {
      servicio.solicitar(12);

      const peticion = pedida();
      expect(peticion.request.method).toBe('POST');
      expect(peticion.request.body).toEqual({ unidadId: 12 });
      peticion.flush(SOLICITADO, { status: 201, statusText: 'Created' });
    });

    it('guarda la confirmación con la fecha de devolución que devolvió el servicio', () => {
      servicio.solicitar(12);
      pedida().flush(SOLICITADO, { status: 201, statusText: 'Created' });

      expect(servicio.solicitado()?.fechaDevolucionPrevista).toBe('2026-12-08');
      expect(servicio.pendienteDeAutorizacion()).toBe(false);
      expect(servicio.errorSolicitud()).toBeNull();
      expect(servicio.solicitando()).toBe(false);
    });

    it('mientras espera, "solicitando" es verdadero', () => {
      servicio.solicitar(12);
      expect(servicio.solicitando()).toBe(true);

      pedida().flush(SOLICITADO, { status: 201, statusText: 'Created' });
      expect(servicio.solicitando()).toBe(false);
    });

    it('un doble clic no manda dos solicitudes', () => {
      servicio.solicitar(12);
      servicio.solicitar(12);

      const peticiones = http.match(url);
      expect(peticiones.length).toBe(1);
      peticiones[0].flush(SOLICITADO, { status: 201, statusText: 'Created' });
    });
  });

  describe('SCRUM-35 CA-2 · rechazos del servicio (409)', () => {
    it('muestra el mensaje del servicio tal cual y no guarda confirmación', () => {
      servicio.solicitar(12);
      pedida().flush(
        { status: 409, error: 'Conflict', mensaje: 'La unidad 12 no está disponible (estado: Prestada)' },
        { status: 409, statusText: 'Conflict' },
      );

      expect(servicio.errorSolicitud()).toBe('La unidad 12 no está disponible (estado: Prestada)');
      expect(servicio.solicitado()).toBeNull();
      expect(servicio.solicitando()).toBe(false);
    });

    it('con el tope de 3 alcanzado muestra el mensaje del servicio', () => {
      const mensaje = 'Se alcanzó el tope de 3 unidades prestadas a la vez. Devuelve una para solicitar otra.';
      servicio.solicitar(12);
      pedida().flush({ status: 409, mensaje }, { status: 409, statusText: 'Conflict' });

      expect(servicio.errorSolicitud()).toBe(mensaje);
    });

    it('no cambia la lista de mis préstamos', () => {
      servicio.cargarMisPrestamos();
      pedida().flush([SOLICITADO]);
      const antes = servicio.misPrestamos();

      servicio.solicitar(31);
      http.expectOne((r) => r.method === 'POST').flush(
        { status: 409, mensaje: 'La unidad 31 ya tiene un préstamo activo' },
        { status: 409, statusText: 'Conflict' },
      );

      expect(servicio.misPrestamos()).toBe(antes);
      expect(servicio.misPrestamos().length).toBe(1);
    });

    it('si la unidad no existe (404) muestra el mensaje del servicio', () => {
      servicio.solicitar(999);
      pedida().flush({ status: 404, mensaje: 'La unidad 999 no existe' }, { status: 404, statusText: 'Not Found' });

      expect(servicio.errorSolicitud()).toBe('La unidad 999 no existe');
      expect(servicio.solicitado()).toBeNull();
    });

    it('una solicitud nueva borra el rechazo anterior', () => {
      servicio.solicitar(12);
      pedida().flush({ status: 409, mensaje: 'rechazo' }, { status: 409, statusText: 'Conflict' });
      expect(servicio.errorSolicitud()).toBe('rechazo');

      servicio.solicitar(13);
      expect(servicio.errorSolicitud()).toBeNull();
      pedida().flush(SOLICITADO, { status: 201, statusText: 'Created' });
    });
  });

  describe('SCRUM-35 CA-3 · pendiente de autorización', () => {
    it('si el servicio responde PENDIENTE_AUTORIZACION, lo indica', () => {
      servicio.solicitar(31);
      pedida().flush(PENDIENTE, { status: 201, statusText: 'Created' });

      expect(servicio.pendienteDeAutorizacion()).toBe(true);
      expect(servicio.solicitado()?.fechaDevolucionPrevista).toBe('2026-12-04');
    });

    it('limpiarSolicitud quita la confirmación anterior', () => {
      servicio.solicitar(31);
      pedida().flush(PENDIENTE, { status: 201, statusText: 'Created' });

      servicio.limpiarSolicitud();
      expect(servicio.solicitado()).toBeNull();
      expect(servicio.pendienteDeAutorizacion()).toBe(false);
    });
  });

  describe('SCRUM-35 CA-5 · error al solicitar', () => {
    const casos: [number, string, string][] = [
      [0, 'sin conexión', 'No hay conexión con el servicio de préstamos'],
      [403, 'sin permiso', 'No tienes permiso para solicitar unidades.'],
      [500, 'error inesperado', 'Error 500: Error inesperado. Por favor contacta al administrador.'],
    ];

    it('con 503 muestra el mensaje del servicio, que dice cuál está caído', () => {
      servicio.solicitar(12);
      pedida().flush(
        { status: 503, mensaje: 'El servicio de inventario no está disponible. Intenta más tarde.' },
        { status: 503, statusText: 'Service Unavailable' },
      );

      expect(servicio.errorSolicitud()).toBe('El servicio de inventario no está disponible. Intenta más tarde.');
      expect(servicio.solicitando()).toBe(false);
    });

    it('con 503 sin mensaje (por ejemplo de un proxy) habla del servicio de préstamos', () => {
      servicio.solicitar(12);
      pedida().flush(null, { status: 503, statusText: 'Service Unavailable' });

      expect(servicio.errorSolicitud()).toBe('El servicio de préstamos no está disponible. Intenta más tarde.');
    });

    it('un error sin mensaje del servicio sale en español, no en inglés', () => {
      servicio.solicitar(12);
      pedida().flush(null, { status: 502, statusText: 'Bad Gateway' });

      expect(servicio.errorSolicitud()).toBe('Error 502: No se pudo completar la operación. Intenta de nuevo más tarde.');
      expect(servicio.errorSolicitud()).not.toContain('Bad Gateway');
    });

    for (const [status, nombre, esperado] of casos) {
      it(`${nombre} (${status}) da un mensaje legible y libera el botón`, () => {
        servicio.solicitar(12);
        const peticion = pedida();
        if (status === 0) {
          peticion.error(new ProgressEvent('error'));
        } else {
          peticion.flush(
            { status, mensaje: 'Error inesperado. Por favor contacta al administrador.' },
            { status, statusText: 'Error' },
          );
        }

        expect(servicio.errorSolicitud()).toContain(esperado);
        expect(servicio.solicitando()).toBe(false);
        expect(servicio.solicitado()).toBeNull();
      });
    }
  });

  describe('SCRUM-35 CA-4 · mis préstamos', () => {
    it('pide la lista con GET y sin filtro de persona: el servicio devuelve solo los del token', () => {
      servicio.cargarMisPrestamos();

      const peticion = pedida();
      expect(peticion.request.method).toBe('GET');
      expect(peticion.request.params.keys().length).toBe(0);      // sin filtros ni persona
      expect(peticion.request.urlWithParams).toBe(url);
      peticion.flush([]);
    });

    it('guarda la lista tal como llega, con estado y fecha de cada uno', () => {
      servicio.cargarMisPrestamos();
      pedida().flush([PENDIENTE, SOLICITADO]);

      expect(servicio.misPrestamos()).toEqual([PENDIENTE, SOLICITADO]);
      expect(servicio.mostrarLista()).toBe(true);
      expect(servicio.sinPrestamos()).toBe(false);
    });

    it('pide a inventario el número de cada unidad una sola vez, aunque se repita o se recargue', () => {
      const urlUnidad = `${environment.apiUrl}/unidades/12`;

      servicio.cargarMisPrestamos();
      pedida().flush([SOLICITADO, { ...SOLICITADO, id: 9 }]);
      http.expectOne(urlUnidad).flush({ id: 12, numeroInventario: 'MULT-012' });
      servicio.cargarMisPrestamos();
      pedida().flush([SOLICITADO]);

      http.expectNone(urlUnidad);
      expect(servicio.numerosDeUnidad()[12]).toBe('MULT-012');
    });

    it('con la lista vacía lo indica y no muestra tabla', () => {
      servicio.cargarMisPrestamos();
      pedida().flush([]);

      expect(servicio.sinPrestamos()).toBe(true);
      expect(servicio.mostrarLista()).toBe(false);
    });
  });

  describe('SCRUM-35 CA-5 · carga y error de la lista', () => {
    it('mientras espera, "cargando" es verdadero y no hay lista a la vista', () => {
      servicio.cargarMisPrestamos();
      expect(servicio.cargando()).toBe(true);
      expect(servicio.mostrarLista()).toBe(false);
      expect(servicio.sinPrestamos()).toBe(false);

      pedida().flush([SOLICITADO]);
      expect(servicio.cargando()).toBe(false);
    });

    it('si el servicio no responde, da un mensaje legible', () => {
      servicio.cargarMisPrestamos();
      pedida().error(new ProgressEvent('error'));

      expect(servicio.error()).toContain('No hay conexión con el servicio de préstamos');
      expect(servicio.cargando()).toBe(false);
      expect(servicio.mostrarLista()).toBe(false);
      expect(servicio.sinPrestamos()).toBe(false);
    });

    it('con 503 dice que el servicio no está disponible', () => {
      servicio.cargarMisPrestamos();
      pedida().flush({ status: 503, mensaje: 'x' }, { status: 503, statusText: 'Service Unavailable' });

      expect(servicio.error()).toContain('no está disponible');
    });

    it('con 403 dice que no tiene permiso', () => {
      servicio.cargarMisPrestamos();
      pedida().flush({ status: 403, mensaje: 'x' }, { status: 403, statusText: 'Forbidden' });

      expect(servicio.error()).toContain('No tienes permiso');
    });

    it('Reintentar pide de nuevo y, si llega, quita el error', () => {
      servicio.cargarMisPrestamos();
      pedida().error(new ProgressEvent('error'));
      expect(servicio.error()).not.toBeNull();

      servicio.reintentar();
      expect(servicio.error()).toBeNull();
      pedida().flush([SOLICITADO]);

      expect(servicio.mostrarLista()).toBe(true);
    });

    it('si se pide dos veces seguidas, la primera petición se descarta', () => {
      servicio.cargarMisPrestamos();
      const primera = pedida();
      servicio.cargarMisPrestamos();
      const segunda = pedida();

      expect(primera.cancelled).toBe(true);
      segunda.flush([SOLICITADO]);
      expect(servicio.misPrestamos()).toEqual([SOLICITADO]);
    });
  });
});

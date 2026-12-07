import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PrestamosAuxiliarService } from './prestamos-auxiliar.service';
import { environment } from '../../environments/environment';
import { EstadoPrestamo, Prestamo } from '../models/prestamo';

// Datos de ejemplo con la forma del contrato: ninguna prueba toca la API real.
const prestamo = (id: number, estado: EstadoPrestamo): Prestamo => ({
  id, estado, unidadId: id + 10, tipoId: 1, solicitanteId: 'sub-ana', duracionAplicadaDias: 7,
  fechaSolicitud: '2026-11-20', fechaDevolucionPrevista: '2026-11-27',
});
const PENDIENTE = prestamo(1, 'PENDIENTE_AUTORIZACION');
const SOLICITADO = prestamo(2, 'SOLICITADO');
const ENTREGADO = prestamo(3, 'ENTREGADO');
const CERRADO = prestamo(4, 'DEVUELTO');

describe('PrestamosAuxiliarService', () => {
  let servicio: PrestamosAuxiliarService;
  let http: HttpTestingController;
  const url = `${environment.prestamosApiUrl}/prestamos`;
  const foto = new File(['contenido'], 'foto.png', { type: 'image/png' });

  const lista = (estado: EstadoPrestamo) =>
    http.expectOne((r) => r.method === 'GET' && r.url === url && r.params.get('estado') === estado);
  const accion = (id: number, nombre: string) =>
    http.expectOne((r) => r.method === 'PATCH' && r.url === `${url}/${id}/${nombre}`);
  const ids = (prestamos: Prestamo[]) => prestamos.map((p) => p.id);

  function responderListas(pendientes = [PENDIENTE], solicitados = [SOLICITADO], entregados = [ENTREGADO]) {
    lista('PENDIENTE_AUTORIZACION').flush(pendientes);
    lista('SOLICITADO').flush(solicitados);
    lista('ENTREGADO').flush(entregados);
  }

  function cargar() {
    servicio.cargar();
    responderListas();
  }

  const fallo = (status: number, mensaje: string) =>
    [{ status, error: 'Error', mensaje, timestamp: '2026-11-30T10:00:00' }, { status, statusText: 'Error' }] as const;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    servicio = TestBed.inject(PrestamosAuxiliarService);
    http = TestBed.inject(HttpTestingController);
  });

  // Falla si quedó alguna petición sin responder: ninguna prueba toca la red real.
  afterEach(() => {
    // Los números de inventario se piden aparte; las pruebas que no los miran los descartan aquí.
    http.match((r) => r.url.startsWith(`${environment.apiUrl}/unidades/`));
    http.verify();
    vi.unstubAllGlobals();
  });

  describe('listas', () => {
    it('pide las tres listas y ubica cada préstamo según su estado', () => {
      servicio.cargar();
      expect(servicio.cargando()).toBe(true);
      expect(servicio.mostrarListas()).toBe(false);
      responderListas();

      expect(ids(servicio.pendientes())).toEqual([1]);
      expect(ids(servicio.solicitados())).toEqual([2]);
      expect(ids(servicio.entregados())).toEqual([3]);
      expect(servicio.cargando()).toBe(false);
      expect(servicio.mostrarListas()).toBe(true);
    });

    it('si un préstamo viene en dos listas, queda solo en la más avanzada', () => {
      servicio.cargar();
      responderListas([PENDIENTE], [prestamo(1, 'SOLICITADO')], []);

      expect(servicio.pendientes()).toEqual([]);
      expect(ids(servicio.solicitados())).toEqual([1]);
    });

    it('si falla al actualizar, muestra el error y conserva las listas', () => {
      cargar();
      servicio.cargar();
      lista('PENDIENTE_AUTORIZACION').flush(...fallo(503, 'Servicio en mantenimiento'));
      http.match(() => true);   // forkJoin cancela las otras dos

      expect(servicio.error()).toBe('Servicio en mantenimiento');
      expect(servicio.cargando()).toBe(false);
      expect(ids(servicio.solicitados())).toEqual([2]);
    });

    it('sin conexión el mensaje es legible', () => {
      servicio.cargar();
      lista('SOLICITADO').error(new ProgressEvent('error'), { status: 0 });
      http.match(() => true);
      expect(servicio.error()).toContain('No hay conexión');
    });

    it('si se pide dos veces seguidas, la primera se descarta', () => {
      servicio.cargar();
      const primeras = http.match(() => true);
      servicio.cargar();
      expect(primeras.every((p) => p.cancelled)).toBe(true);
      responderListas();
    });

    it('los cerrados solo se piden a solicitud y se conservan al actualizar', () => {
      cargar();
      expect(servicio.cerradosVisibles()).toBe(false);
      servicio.cargarCerrados();
      lista('DEVUELTO').flush([CERRADO]);
      expect(servicio.cerradosVisibles()).toBe(true);

      cargar();
      expect(ids(servicio.cerrados())).toEqual([4]);
    });

    it('si los cerrados fallan, muestra el mensaje del servicio', () => {
      servicio.cargarCerrados();
      lista('DEVUELTO').flush(...fallo(503, 'No disponible'));
      expect(servicio.errorCerrados()).toBe('No disponible');
      expect(servicio.cargandoCerrados()).toBe(false);
    });
  });

  it('CA-1: al autorizar, el préstamo pasa a la lista de solicitados', () => {
    cargar();
    servicio.autorizar(1);
    expect(servicio.enProceso(1)).toBe(true);
    accion(1, 'autorizar').flush(prestamo(1, 'SOLICITADO'));

    expect(servicio.pendientes()).toEqual([]);
    expect(ids(servicio.solicitados())).toEqual([1, 2]);
    expect(servicio.enProceso(1)).toBe(false);
    expect(servicio.confirmacion()).toBe('Préstamo 1: solicitado.');
  });

  it('al rechazar, la solicitud sale de pendientes y no pasa a ninguna otra lista', () => {
      cargar();
      servicio.rechazar(1);
      expect(servicio.accionEnProceso(1)).toBe('rechazar');
      accion(1, 'rechazar').flush(prestamo(1, 'RECHAZADO'));

      expect(servicio.pendientes()).toEqual([]);
      expect(ids(servicio.solicitados())).toEqual([2]);
      expect(servicio.cerrados()).toEqual([]);
      expect(servicio.confirmacion()).toBe('Préstamo 1: rechazado.');
      expect(servicio.accionEnProceso(1)).toBeNull();
    });

    it('mientras se autoriza no se puede rechazar la misma solicitud', () => {
      cargar();
      servicio.autorizar(1);
      servicio.rechazar(1);

      const enviadas = http.match((r) => r.method === 'PATCH');
      expect(enviadas.map((p) => p.request.url)).toEqual([`${url}/1/autorizar`]);
      enviadas[0].flush(prestamo(1, 'SOLICITADO'));
    });

  it('CA-2: al entregar con foto, la envía como la parte "foto" y el préstamo pasa a entregados', () => {
    cargar();
    servicio.entregar(2, foto);
    const peticion = accion(2, 'entregar');
    expect(peticion.request.body).toBeInstanceOf(FormData);
    expect((peticion.request.body as FormData).get('foto')).toEqual(foto);
    expect(peticion.request.headers.has('Content-Type')).toBe(false);
    peticion.flush(prestamo(2, 'ENTREGADO'));

    expect(servicio.solicitados()).toEqual([]);
    expect(ids(servicio.entregados())).toEqual([2, 3]);
  });

  it('CA-3: al recibir con foto, el préstamo sale de la lista de entregados', () => {
    cargar();
    servicio.recibir(3, foto);
    const peticion = accion(3, 'recibir');
    expect((peticion.request.body as FormData).get('foto')).toEqual(foto);
    peticion.flush(prestamo(3, 'DEVUELTO'));

    expect(servicio.entregados()).toEqual([]);
    expect(ids(servicio.cerrados())).toEqual([3]);
  });

  describe('RF-10: recibir con daño', () => {
    it('con daño envía la bandera y la observación sin espacios de más', () => {
      cargar();
      servicio.recibir(3, foto, { conDanio: true, observacion: '  Pantalla rota ' });
      const peticion = accion(3, 'recibir');
      const cuerpo = peticion.request.body as FormData;
      expect(cuerpo.get('danio')).toBe('true');
      expect(cuerpo.get('observacion')).toBe('Pantalla rota');
      peticion.flush({ ...prestamo(3, 'DEVUELTO'), observacionDevolucion: 'Pantalla rota' });

      expect(ids(servicio.cerrados())).toEqual([3]);
    });

    it('con daño y sin observación no llama al servicio', () => {
      cargar();
      servicio.recibir(3, foto, { conDanio: true, observacion: '   ' });
      http.expectNone((r) => r.method === 'PATCH');

      expect(servicio.aviso(3)).toBe('Escribe la observación del daño antes de recibir.');
      expect(ids(servicio.entregados())).toEqual([3]);
    });

    it('sin daño la observación es opcional y no se manda la bandera', () => {
      cargar();
      servicio.recibir(3, foto, { conDanio: false, observacion: 'Faltaba el cable' });
      const peticion = accion(3, 'recibir');
      const cuerpo = peticion.request.body as FormData;
      expect(cuerpo.has('danio')).toBe(false);
      expect(cuerpo.get('observacion')).toBe('Faltaba el cable');
      peticion.flush(prestamo(3, 'DEVUELTO'));
    });
  });

  it('CA-4: sin foto no llama al servicio y explica el motivo', () => {
    cargar();
    servicio.entregar(2, null);
    servicio.recibir(3, null);
    http.expectNone((r) => r.method === 'PATCH');

    expect(servicio.aviso(2)).toBe('Elige una foto antes de entregar.');
    expect(servicio.aviso(3)).toBe('Elige una foto antes de recibir.');
    expect(ids(servicio.solicitados())).toEqual([2]);
    expect(ids(servicio.entregados())).toEqual([3]);

    servicio.quitarAviso(2);
    expect(servicio.aviso(2)).toBeNull();
    expect(servicio.aviso(3)).not.toBeNull();
  });

  describe('CA-6: errores del servicio', () => {
    const acciones = [
      { nombre: 'autorizar', id: 1, hacer: () => servicio.autorizar(1) },
      { nombre: 'rechazar', id: 1, hacer: () => servicio.rechazar(1) },
      { nombre: 'entregar', id: 2, hacer: () => servicio.entregar(2, foto) },
      { nombre: 'recibir', id: 3, hacer: () => servicio.recibir(3, foto) },
    ];
    const casos = acciones.flatMap((a) => [400, 409, 503].map((status) => ({ ...a, status })));

    it.each(casos)('$nombre con $status muestra el mensaje y no mueve el préstamo', ({ nombre, id, hacer, status }) => {
      cargar();
      hacer();
      accion(id, nombre).flush(...fallo(status, `Motivo ${status}`));

      expect(servicio.aviso(id)).toBe(`Motivo ${status}`);
      expect(servicio.enProceso(id)).toBe(false);
      expect(servicio.confirmacion()).toBeNull();
      expect(servicio.pendientes()).toEqual([PENDIENTE]);
      expect(servicio.solicitados()).toEqual([SOLICITADO]);
      expect(servicio.entregados()).toEqual([ENTREGADO]);
    });

    it('si el error no trae mensaje usa el estado HTTP, y al reintentar el aviso se limpia', () => {
      cargar();
      servicio.autorizar(1);
      accion(1, 'autorizar').flush(null, { status: 500, statusText: 'Server Error' });
      expect(servicio.aviso(1)).toBe('Error 500: Server Error');

      servicio.autorizar(1);
      expect(servicio.aviso(1)).toBeNull();
      accion(1, 'autorizar').flush(prestamo(1, 'SOLICITADO'));
    });
  });

  it('un doble clic no envía la acción dos veces', () => {
    cargar();
    servicio.autorizar(1);
    servicio.autorizar(1);
    accion(1, 'autorizar').flush(prestamo(1, 'SOLICITADO'));
  });

  it('si una acción termina durante una carga, se vuelve a pedir para no mostrar el estado viejo', () => {
    cargar();
    servicio.autorizar(1);
    servicio.cargar();
    const viejas = http.match((r) => r.method === 'GET' && r.url.startsWith(url));   // las listas, no los números de inventario
    accion(1, 'autorizar').flush(prestamo(1, 'SOLICITADO'));

    expect(viejas.every((p) => p.cancelled)).toBe(true);
    responderListas([], [prestamo(1, 'SOLICITADO'), SOLICITADO]);
    expect(ids(servicio.solicitados())).toEqual([1, 2]);
  });

  it('limpiarMensajes quita avisos y confirmación', () => {
    servicio.entregar(2, null);
    servicio.limpiarMensajes();
    expect(servicio.aviso(2)).toBeNull();
    expect(servicio.confirmacion()).toBeNull();
  });

  describe('CA-5: fotos', () => {
    const revocar = vi.fn();
    const pedidaFoto = (ruta: string) => http.expectOne(`${url}/4/${ruta}`);

    beforeEach(() => {
      let n = 0;
      revocar.mockClear();
      vi.stubGlobal('URL', Object.assign(class extends URL {}, {
        createObjectURL: () => `blob:foto-${++n}`,
        revokeObjectURL: revocar,
      }));
    });

    it('baja las dos como blob y al cerrar libera las URL', () => {
      servicio.abrirFotos(4);
      expect(servicio.fotoEntrega().cargando).toBe(true);
      const entrega = pedidaFoto('foto-entrega');
      expect(entrega.request.responseType).toBe('blob');
      entrega.flush(new Blob(['a']));
      pedidaFoto('foto-devolucion').flush(new Blob(['b']));

      expect(servicio.abierto()).toBe(4);
      expect(servicio.fotoEntrega().url).toBe('blob:foto-1');
      expect(servicio.fotoDevolucion().url).toBe('blob:foto-2');

      servicio.cerrarFotos();
      expect(revocar.mock.calls.flat()).toEqual(['blob:foto-1', 'blob:foto-2']);
      expect(servicio.abierto()).toBeNull();
      expect(servicio.fotoEntrega().url).toBeNull();
    });

    it('si una falla muestra el mensaje que viene dentro del blob y la otra se ve', async () => {
      servicio.abrirFotos(4);
      pedidaFoto('foto-entrega').flush(
        new Blob([JSON.stringify({ mensaje: 'No hay foto de entrega' })]), { status: 404, statusText: 'Not Found' });
      pedidaFoto('foto-devolucion').flush(new Blob(['b']));

      await vi.waitFor(() => expect(servicio.fotoEntrega().error).toBe('No hay foto de entrega'));
      expect(servicio.fotoDevolucion().url).toBe('blob:foto-1');
    });

    it('si el error no es JSON usa el estado HTTP', async () => {
      servicio.abrirFotos(4);
      pedidaFoto('foto-entrega').flush(new Blob(['<html>']), { status: 503, statusText: 'Unavailable' });
      pedidaFoto('foto-devolucion').flush(new Blob(['b']));
      await vi.waitFor(() => expect(servicio.fotoEntrega().error).toBe('Error 503: Unavailable'));
    });

    it('al cerrar mientras se bajan, las peticiones se cancelan', () => {
      servicio.abrirFotos(4);
      const pedidas = http.match(() => true);
      servicio.cerrarFotos();
      expect(pedidas.length).toBe(2);
      expect(pedidas.every((p) => p.cancelled)).toBe(true);
    });
  });
});

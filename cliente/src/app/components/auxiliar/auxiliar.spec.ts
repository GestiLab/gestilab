import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Auxiliar } from './auxiliar';
import { environment } from '../../../environments/environment';
import { EstadoPrestamo, Prestamo } from '../../models/prestamo';

// Datos de ejemplo: ninguna prueba toca la API real.
const prestamo = (id: number, estado: EstadoPrestamo): Prestamo => ({
  id, estado, unidadId: id + 10, tipoId: 1, solicitanteId: 'sub-ana', duracionAplicadaDias: 7,
  fechaSolicitud: '2026-11-20', fechaDevolucionPrevista: '2026-11-27',
});

describe('Auxiliar (pantalla)', () => {
  let fixture: ComponentFixture<Auxiliar>;
  let http: HttpTestingController;
  const url = `${environment.prestamosApiUrl}/prestamos`;
  const foto = new File(['contenido'], 'foto.png', { type: 'image/png' });

  const html = () => fixture.nativeElement as HTMLElement;
  const tabla = (nombre: string) => html().querySelector(`table[data-lista="${nombre}"]`);
  const boton = (texto: string) =>
    Array.from(html().querySelectorAll('button')).find(
      (b) => b.textContent?.includes(texto) || b.getAttribute('aria-label')?.includes(texto))!;
  const lista = (estado: EstadoPrestamo) =>
    http.expectOne((r) => r.url === url && r.params.get('estado') === estado);

  async function pintar() {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function abrir() {
    fixture = TestBed.createComponent(Auxiliar);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();                                  // ngOnInit
    lista('PENDIENTE_AUTORIZACION').flush([prestamo(1, 'PENDIENTE_AUTORIZACION')]);
    lista('SOLICITADO').flush([prestamo(2, 'SOLICITADO')]);
    lista('ENTREGADO').flush([prestamo(3, 'ENTREGADO')]);
    await pintar();
  }

  function elegirFoto(nombreLista: string, archivos: File[] = [foto]) {
    const input = tabla(nombreLista)!.querySelector('input')!;
    Object.defineProperty(input, 'files', { value: archivos, configurable: true });
    input.dispatchEvent(new Event('change'));
  }

  async function pulsar(texto: string) {
    boton(texto).click();
    await pintar();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Auxiliar],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
    vi.unstubAllGlobals();
  });

  it('muestra las tres listas con sus préstamos', async () => {
    await abrir();
    const celdas = Array.from(tabla('autorizar')!.querySelectorAll('td')).slice(0, 5).map((c) => c.textContent?.trim());
    expect(celdas).toEqual(['1', '11', 'sub-ana', '20/11/2026', '27/11/2026']);
    expect(tabla('entregar')!.querySelectorAll('tbody tr').length).toBe(1);
    expect(tabla('recibir')!.querySelectorAll('tbody tr').length).toBe(1);
    expect(tabla('autorizar')!.querySelector('input')).toBeNull();
  });

  it('CA-1: Autorizar mueve el préstamo a solicitados, lo anuncia y no pierde el foco', async () => {
    await abrir();
    await pulsar('Autorizar préstamo 1');
    expect(boton('Autorizar préstamo 1').disabled).toBe(true);
    http.expectOne(`${url}/1/autorizar`).flush(prestamo(1, 'SOLICITADO'));
    await pintar();

    expect(tabla('autorizar')).toBeNull();
    expect(tabla('entregar')!.querySelectorAll('tbody tr').length).toBe(2);
    expect(html().querySelector('[role="status"]')?.textContent).toContain('Préstamo 1: solicitado.');
    expect(document.activeElement).toBe(html().querySelector('h2'));
  });

  it('cada solicitud pendiente se puede autorizar o rechazar; las demás listas no ofrecen rechazar', async () => {
    await abrir();

    const botones = (nombre: string) =>
      Array.from(tabla(nombre)!.querySelectorAll('button')).map((b) => b.getAttribute('aria-label'));
    expect(botones('autorizar')).toEqual(['Autorizar préstamo 1', 'Rechazar préstamo 1']);
    expect(botones('entregar')).toEqual(['Entregar préstamo 2']);
    expect(botones('recibir')).toEqual(['Recibir préstamo 3']);
  });

  it('Rechazar quita la solicitud de pendientes y lo anuncia', async () => {
    await abrir();
    await pulsar('Rechazar préstamo 1');
    expect(boton('Autorizar préstamo 1').disabled).toBe(true);
    expect(boton('Rechazar préstamo 1').disabled).toBe(true);
    expect(boton('Rechazar préstamo 1').textContent?.trim()).toBe('Enviando…');
    expect(boton('Autorizar préstamo 1').textContent?.trim()).toBe('Autorizar');

    http.expectOne(`${url}/1/rechazar`).flush(prestamo(1, 'RECHAZADO'));
    await pintar();

    expect(tabla('autorizar')).toBeNull();
    expect(tabla('entregar')!.querySelectorAll('tbody tr').length).toBe(1);
    expect(html().querySelector('[role="status"]')?.textContent).toContain('Préstamo 1: rechazado.');
  });

  it('CA-2: entrega con la foto elegida, y esa foto no sirve después para recibir', async () => {
    await abrir();
    elegirFoto('entregar');
    await pulsar('Entregar préstamo 2');
    const peticion = http.expectOne(`${url}/2/entregar`);
    expect((peticion.request.body as FormData).get('foto')).toEqual(foto);
    peticion.flush(prestamo(2, 'ENTREGADO'));
    await pintar();

    expect(tabla('entregar')).toBeNull();
    expect(tabla('recibir')!.querySelectorAll('tbody tr').length).toBe(2);

    await pulsar('Recibir préstamo 2');
    expect(html().textContent).toContain('Elige una foto antes de recibir.');
  });

  it('CA-3: recibe con la foto elegida y el préstamo sale de la lista', async () => {
    await abrir();
    elegirFoto('recibir');
    await pulsar('Recibir préstamo 3');
    http.expectOne(`${url}/3/recibir`).flush(prestamo(3, 'DEVUELTO'));
    await pintar();
    expect(tabla('recibir')).toBeNull();
  });

  it('CA-4: sin foto lo impide, muestra el motivo y al elegirla el motivo desaparece', async () => {
    await abrir();
    await pulsar('Entregar préstamo 2');
    expect(tabla('entregar')!.textContent).toContain('Elige una foto antes de entregar.');

    elegirFoto('entregar');
    await pintar();
    expect(tabla('entregar')!.textContent).not.toContain('Elige una foto');
  });

  it('CA-4: si cancela la selección vuelve a exigir la foto', async () => {
    await abrir();
    elegirFoto('entregar');
    elegirFoto('entregar', []);
    await pulsar('Entregar préstamo 2');
    expect(tabla('entregar')!.textContent).toContain('Elige una foto antes de entregar.');
  });

  it('CA-5: abre un préstamo cerrado, ve las dos fotos y las oculta', async () => {
    vi.stubGlobal('URL', Object.assign(class extends URL {}, {
      createObjectURL: () => 'blob:foto', revokeObjectURL: () => undefined,
    }));
    await abrir();
    await pulsar('Ver cerrados');
    lista('DEVUELTO').flush([prestamo(4, 'DEVUELTO')]);
    await pintar();

    await pulsar('Ver fotos');
    expect(html().textContent).toContain('Cargando foto');
    http.expectOne(`${url}/4/foto-entrega`).flush(new Blob(['a']));
    http.expectOne(`${url}/4/foto-devolucion`).flush(new Blob(['b']));
    await pintar();

    const imagenes = Array.from(html().querySelectorAll('img'));
    expect(imagenes.map((i) => i.alt)).toEqual(['Foto de entrega del préstamo 4', 'Foto de devolución del préstamo 4']);
    expect(imagenes.map((i) => i.getAttribute('src'))).toEqual(['blob:foto', 'blob:foto']);

    await pulsar('Ocultar fotos');
    expect(html().querySelector('img')).toBeNull();
  });

  it('sin préstamos cerrados lo dice', async () => {
    await abrir();
    await pulsar('Ver cerrados');
    lista('DEVUELTO').flush([]);
    await pintar();
    expect(html().textContent).toContain('No hay préstamos cerrados.');
  });

  it.each([400, 409, 503])('CA-6: con %i muestra el mensaje en su fila y el préstamo sigue en su lista', async (status) => {
    await abrir();
    elegirFoto('entregar');
    await pulsar('Entregar préstamo 2');
    http.expectOne(`${url}/2/entregar`).flush({ mensaje: `Motivo ${status}` }, { status, statusText: 'Error' });
    await pintar();

    expect(tabla('entregar')!.querySelector('[role="alert"]')?.textContent).toContain(`Motivo ${status}`);
    expect(tabla('entregar')!.querySelectorAll('tbody tr').length).toBe(1);
    expect(boton('Entregar préstamo 2').disabled).toBe(false);
  });

  it('si falla la carga muestra el error y Actualizar vuelve a pedir', async () => {
    fixture = TestBed.createComponent(Auxiliar);
    fixture.detectChanges();
    lista('SOLICITADO').flush({ mensaje: 'No disponible' }, { status: 503, statusText: 'Error' });
    http.match(() => true);
    await pintar();
    expect(html().querySelector('[role="alert"]')?.textContent).toContain('No disponible');

    await pulsar('Actualizar');
    expect(http.match((r) => r.url === url).length).toBe(3);
  });
});

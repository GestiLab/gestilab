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
  // La lista de tarjetas de la pestaña que se está viendo (solo hay una a la vez).
  const tabla = (nombre: string) => html().querySelector(`ul[data-lista="${nombre}"]`);
  const tarjetas = (nombre: string) => Array.from(tabla(nombre)?.querySelectorAll(':scope > li') ?? []);
  const texto = (elemento: Element | null | undefined) => elemento?.textContent?.replace(/\s+/g, ' ').trim();
  // Lo que dice cada fecha de la tarjeta, por ejemplo { 'Devolver el': '27/11/2026' }.
  const fechas = (tarjeta: Element) => Object.fromEntries(
    Array.from(tarjeta.querySelectorAll('dl > div')).map((d) => [texto(d.querySelector('dt')), texto(d.querySelector('dd'))]));
  const pestana = (nombre: string) =>
    Array.from(html().querySelectorAll<HTMLButtonElement>('[role="tab"]')).find((t) => t.textContent?.includes(nombre))!;
  // Lo que dice cada pestaña: "Por autorizar 1".
  const pestanas = () => Array.from(html().querySelectorAll('[role="tab"]')).map((t) => texto(t));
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

  // Cambia de pestaña como lo haría la persona.
  async function ir(nombre: string) {
    pestana(nombre).click();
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
    // Los números de inventario se piden aparte; las pruebas que no los miran los descartan aquí.
    http.match((r) => r.url.startsWith(`${environment.apiUrl}/unidades/`));
    http.verify();
    vi.unstubAllGlobals();
  });

  it('muestra una pestaña por estado con su contador y una tarjeta por préstamo', async () => {
    await abrir();
    expect(pestanas()).toEqual(['Por autorizar 1', 'Por entregar 1', 'En préstamo 1', 'Devueltos']);

    const tarjeta = tarjetas('autorizar')[0];
    expect(texto(tarjeta.querySelector('h3'))).toBe('Préstamo 1 · Unidad 11');
    expect(texto(tarjeta)).toContain('Solicitante: sub-ana');
    expect(fechas(tarjeta)).toEqual({ 'Solicitado el': '20/11/2026', 'Devolver el': '27/11/2026' });
    expect(texto(tarjeta.querySelector('.etiqueta'))).toBe('Pendiente de autorización');
    expect(tarjeta.querySelector('input')).toBeNull();

    await ir('Por entregar');
    expect(tarjetas('entregar').length).toBe(1);
    expect(texto(tarjetas('entregar')[0].querySelector('.etiqueta'))).toBe('Solicitado');
    await ir('En préstamo');
    expect(tarjetas('recibir').length).toBe(1);
    expect(texto(tarjetas('recibir')[0].querySelector('.etiqueta'))).toBe('Entregado');
  });

  it('la tarjeta nombra la unidad por su número de inventario, no por su id interno', async () => {
    await abrir();
    expect(texto(tarjetas('autorizar')[0].querySelector('h3'))).toBe('Préstamo 1 · Unidad 11');   // mientras llega

    http.expectOne(`${environment.apiUrl}/unidades/11`).flush({ id: 11, numeroInventario: 'POR-011' });
    await pintar();
    expect(texto(tarjetas('autorizar')[0].querySelector('h3'))).toBe('Préstamo 1 · Unidad POR-011');
  });

  it('las pestañas son accesibles: tablist, una seleccionada, y el panel apunta a su pestaña', async () => {
    await abrir();
    expect(html().querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe('Préstamos por estado');
    expect(Array.from(html().querySelectorAll('[role="tab"]')).map((t) => t.getAttribute('aria-selected')))
      .toEqual(['true', 'false', 'false', 'false']);
    // Solo la pestaña activa entra en el orden de tabulación; las demás se alcanzan con las flechas.
    expect(Array.from(html().querySelectorAll('[role="tab"]')).map((t) => t.getAttribute('tabindex')))
      .toEqual(['0', '-1', '-1', '-1']);

    const panel = html().querySelector('[role="tabpanel"]')!;
    expect(panel.getAttribute('aria-labelledby')).toBe(pestana('Por autorizar').id);
    expect(pestana('Por autorizar').getAttribute('aria-controls')).toBe(panel.id);

    await ir('En préstamo');
    expect(pestana('En préstamo').getAttribute('aria-selected')).toBe('true');
    expect(pestana('Por autorizar').getAttribute('aria-selected')).toBe('false');
    expect(html().querySelector('[role="tabpanel"]')?.getAttribute('aria-labelledby')).toBe(pestana('En préstamo').id);
  });

  it('las flechas, Inicio y Fin cambian de pestaña y llevan el foco', async () => {
    await abrir();
    const tecla = async (key: string) => {
      (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      await pintar();
    };
    pestana('Por autorizar').focus();

    await tecla('ArrowRight');
    expect(pestana('Por entregar').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(pestana('Por entregar'));

    await tecla('End');
    expect(document.activeElement).toBe(pestana('Devueltos'));
    http.expectOne((r) => r.url === url && r.params.get('estado') === 'DEVUELTO').flush([]);

    await tecla('ArrowRight');                       // da la vuelta al principio
    expect(document.activeElement).toBe(pestana('Por autorizar'));
    await tecla('ArrowLeft');                        // y hacia atrás al final
    expect(document.activeElement).toBe(pestana('Devueltos'));
    await tecla('Home');
    expect(pestana('Por autorizar').getAttribute('aria-selected')).toBe('true');
  });

  it('empieza en la primera pestaña que tiene préstamos', async () => {
    fixture = TestBed.createComponent(Auxiliar);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    lista('PENDIENTE_AUTORIZACION').flush([]);
    lista('SOLICITADO').flush([]);
    lista('ENTREGADO').flush([prestamo(3, 'ENTREGADO')]);
    await pintar();

    expect(pestanas()).toEqual(['Por autorizar 0', 'Por entregar 0', 'En préstamo 1', 'Devueltos']);
    expect(pestana('En préstamo').getAttribute('aria-selected')).toBe('true');
    expect(tarjetas('recibir').length).toBe(1);
  });

  it('cada pestaña vacía explica con calidez que no hay nada y qué pasará', async () => {
    fixture = TestBed.createComponent(Auxiliar);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    lista('PENDIENTE_AUTORIZACION').flush([]);
    lista('SOLICITADO').flush([]);
    lista('ENTREGADO').flush([]);
    await pintar();

    const panel = () => texto(html().querySelector('[role="tabpanel"] .estado-vacio'));
    expect(panel()).toContain('No hay solicitudes por autorizar');
    await ir('Por entregar');
    expect(panel()).toContain('No hay equipos por entregar');
    await ir('En préstamo');
    expect(panel()).toContain('No hay equipos en préstamo');
    expect(html().querySelector('ul.rejilla-tarjetas')).toBeNull();
  });

  it('no mueve a la persona de pestaña cuando atiende el último préstamo de la que está viendo', async () => {
    await abrir();
    await pulsar('Autorizar préstamo 1');
    http.expectOne(`${url}/1/autorizar`).flush(prestamo(1, 'SOLICITADO'));
    await pintar();

    expect(pestana('Por autorizar').getAttribute('aria-selected')).toBe('true');
    expect(html().querySelector('[role="tabpanel"] .estado-vacio')?.textContent).toContain('No hay solicitudes por autorizar');
    expect(pestanas()).toEqual(['Por autorizar 0', 'Por entregar 2', 'En préstamo 1', 'Devueltos']);
  });

  it('CA-1: Autorizar mueve el préstamo a solicitados, lo anuncia y no pierde el foco', async () => {
    await abrir();
    await pulsar('Autorizar préstamo 1');
    expect(boton('Autorizar préstamo 1').disabled).toBe(true);
    http.expectOne(`${url}/1/autorizar`).flush(prestamo(1, 'SOLICITADO'));
    await pintar();

    expect(tabla('autorizar')).toBeNull();
    expect(pestanas()[1]).toBe('Por entregar 2');
    await ir('Por entregar');
    expect(tarjetas('entregar').length).toBe(2);
    expect(html().querySelector('[role="status"]')?.textContent).toContain('Préstamo 1: solicitado.');
    expect(document.activeElement).toBe(html().querySelector('h2'));
  });

  it('cada solicitud pendiente se puede autorizar o rechazar; las demás listas no ofrecen rechazar', async () => {
    await abrir();

    const botones = (nombre: string) =>
      Array.from(tabla(nombre)!.querySelectorAll('button')).map((b) => b.getAttribute('aria-label'));
    expect(botones('autorizar')).toEqual(['Autorizar préstamo 1', 'Rechazar préstamo 1']);
    await ir('Por entregar');
    expect(botones('entregar')).toEqual(['Entregar préstamo 2']);
    await ir('En préstamo');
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
    expect(pestanas()[0]).toBe('Por autorizar 0');
    expect(pestanas()[1]).toBe('Por entregar 1');            // el rechazado no pasa a entrega
    expect(html().querySelector('[role="status"]')?.textContent).toContain('Préstamo 1: rechazado.');
  });

  it('CA-2: entrega con la foto elegida, y esa foto no sirve después para recibir', async () => {
    await abrir();
    await ir('Por entregar');
    elegirFoto('entregar');
    await pulsar('Entregar préstamo 2');
    const peticion = http.expectOne(`${url}/2/entregar`);
    expect((peticion.request.body as FormData).get('foto')).toEqual(foto);
    peticion.flush(prestamo(2, 'ENTREGADO'));
    await pintar();

    expect(tabla('entregar')).toBeNull();
    expect(pestanas()[2]).toBe('En préstamo 2');
    await ir('En préstamo');
    expect(tarjetas('recibir').length).toBe(2);

    await pulsar('Recibir préstamo 2');
    expect(html().textContent).toContain('Elige una foto antes de recibir.');
  });

  describe('RF-10: devolución con daño', () => {
    const marcarDanio = async () => {
      const casilla = tabla('recibir')!.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
      casilla.checked = true;
      casilla.dispatchEvent(new Event('change'));
      await pintar();
    };
    const escribir = async (observacion: string) => {
      const area = tabla('recibir')!.querySelector<HTMLTextAreaElement>('textarea')!;
      area.value = observacion;
      area.dispatchEvent(new Event('input'));
      await pintar();
    };

    it('la tarjeta de En préstamo ofrece marcar el daño y escribir la observación', async () => {
      await abrir();
      await ir('En préstamo');
      expect(texto(tabla('recibir'))).toContain('Observación (opcional)');
      await marcarDanio();
      expect(texto(tabla('recibir'))).toContain('Observación (obligatoria)');
    });

    it('con daño y observación envía las dos con la foto', async () => {
      await abrir();
      await ir('En préstamo');
      elegirFoto('recibir');
      await marcarDanio();
      await escribir('  Pantalla rota  ');
      await pulsar('Recibir préstamo 3');
      const peticion = http.expectOne(`${url}/3/recibir`);
      const cuerpo = peticion.request.body as FormData;
      expect(cuerpo.get('foto')).toEqual(foto);
      expect(cuerpo.get('danio')).toBe('true');
      expect(cuerpo.get('observacion')).toBe('Pantalla rota');
      peticion.flush(prestamo(3, 'DEVUELTO'));
    });

    it('con daño y sin observación no llama al servicio y explica el motivo', async () => {
      await abrir();
      await ir('En préstamo');
      elegirFoto('recibir');
      await marcarDanio();
      await pulsar('Recibir préstamo 3');
      http.expectNone((r) => r.method === 'PATCH');
      expect(html().textContent).toContain('Escribe la observación del daño antes de recibir.');
    });

    it('una devolución sin daño no manda la bandera', async () => {
      await abrir();
      await ir('En préstamo');
      elegirFoto('recibir');
      await pulsar('Recibir préstamo 3');
      const peticion = http.expectOne(`${url}/3/recibir`);
      expect((peticion.request.body as FormData).has('danio')).toBe(false);
      peticion.flush(prestamo(3, 'DEVUELTO'));
    });

    it('la pestaña Devueltos muestra cuándo se entregó y cuándo volvió de verdad, además de la fecha prevista', async () => {
      await abrir();
      await ir('Devueltos');
      lista('DEVUELTO').flush([{ ...prestamo(4, 'DEVUELTO'), fechaEntrega: '2026-11-21', fechaDevolucion: '2026-11-26' }]);
      await pintar();

      expect(fechas(tarjetas('cerrados')[0])).toEqual({
        'Solicitado el': '20/11/2026',
        'Devolución prevista el': '27/11/2026',
        'Entregado el': '21/11/2026',
        'Devuelto el': '26/11/2026',
      });
    });

    it('un préstamo cerrado antes de que se guardaran las fechas no inventa ninguna', async () => {
      await abrir();
      await ir('Devueltos');
      lista('DEVUELTO').flush([prestamo(4, 'DEVUELTO')]);
      await pintar();

      expect(fechas(tarjetas('cerrados')[0])).toEqual({ 'Solicitado el': '20/11/2026', 'Devolución prevista el': '27/11/2026' });
    });

    it('la pestaña Devueltos muestra la observación que quedó escrita', async () => {
      await abrir();
      await ir('Devueltos');
      lista('DEVUELTO').flush([{ ...prestamo(4, 'DEVUELTO'), observacionDevolucion: 'Pantalla rota' }]);
      await pintar();
      expect(texto(tarjetas('cerrados')[0])).toContain('Observación al recibir: Pantalla rota');
    });
  });

  it('CA-3: recibe con la foto elegida y el préstamo sale de la lista', async () => {
    await abrir();
    await ir('En préstamo');
    elegirFoto('recibir');
    await pulsar('Recibir préstamo 3');
    http.expectOne(`${url}/3/recibir`).flush(prestamo(3, 'DEVUELTO'));
    await pintar();
    expect(tabla('recibir')).toBeNull();
    expect(pestanas()[2]).toBe('En préstamo 0');
  });

  it('CA-4: sin foto lo impide, muestra el motivo y al elegirla el motivo desaparece', async () => {
    await abrir();
    await ir('Por entregar');
    await pulsar('Entregar préstamo 2');
    expect(tabla('entregar')!.textContent).toContain('Elige una foto antes de entregar.');

    elegirFoto('entregar');
    await pintar();
    expect(tabla('entregar')!.textContent).not.toContain('Elige una foto');
  });

  it('CA-4: si cancela la selección vuelve a exigir la foto', async () => {
    await abrir();
    await ir('Por entregar');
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
    expect(pestanas()[3]).toBe('Devueltos');                  // aún no se pidieron: no se inventa el número
    await ir('Devueltos');
    lista('DEVUELTO').flush([prestamo(4, 'DEVUELTO')]);
    await pintar();
    expect(pestanas()[3]).toBe('Devueltos 1');
    expect(texto(tarjetas('cerrados')[0].querySelector('.etiqueta'))).toBe('Devuelto');

    await pulsar('Ver fotos');
    expect(html().textContent).toContain('Cargando foto');
    expect(html().querySelectorAll('.fotos .esqueleto').length).toBe(2);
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
    await ir('Devueltos');
    lista('DEVUELTO').flush([]);
    await pintar();
    expect(html().textContent).toContain('No hay préstamos cerrados.');
    expect(pestanas()[3]).toBe('Devueltos 0');
  });

  it('los devueltos se piden solo la primera vez que se abre su pestaña y se pueden actualizar', async () => {
    await abrir();
    await ir('Devueltos');
    lista('DEVUELTO').flush([prestamo(4, 'DEVUELTO')]);
    await pintar();

    await ir('Por autorizar');
    await ir('Devueltos');                                   // ya están en pantalla: no vuelve a pedirlos
    await pulsar('Actualizar cerrados');
    lista('DEVUELTO').flush([prestamo(4, 'DEVUELTO'), prestamo(5, 'DEVUELTO')]);
    await pintar();
    expect(pestanas()[3]).toBe('Devueltos 2');
  });

  it('si fallan los devueltos muestra el aviso y Reintentar vuelve a pedirlos', async () => {
    await abrir();
    await ir('Devueltos');
    lista('DEVUELTO').flush({ mensaje: 'Sin conexión con fotos' }, { status: 503, statusText: 'Error' });
    await pintar();
    expect(html().querySelector('[role="tabpanel"] [role="alert"]')?.textContent).toContain('Sin conexión con fotos');

    await pulsar('Reintentar');
    lista('DEVUELTO').flush([prestamo(4, 'DEVUELTO')]);
    await pintar();
    expect(tarjetas('cerrados').length).toBe(1);
  });

  it.each([400, 409, 503])('CA-6: con %i muestra el mensaje en su fila y el préstamo sigue en su lista', async (status) => {
    await abrir();
    await ir('Por entregar');
    elegirFoto('entregar');
    await pulsar('Entregar préstamo 2');
    http.expectOne(`${url}/2/entregar`).flush({ mensaje: `Motivo ${status}` }, { status, statusText: 'Error' });
    await pintar();

    expect(tabla('entregar')!.querySelector('[role="alert"]')?.textContent).toContain(`Motivo ${status}`);
    expect(tarjetas('entregar').length).toBe(1);
    expect(boton('Entregar préstamo 2').disabled).toBe(false);
  });

  it('si falla la carga muestra el error y Actualizar vuelve a pedir', async () => {
    fixture = TestBed.createComponent(Auxiliar);
    fixture.detectChanges();
    lista('SOLICITADO').flush({ mensaje: 'No disponible' }, { status: 503, statusText: 'Error' });
    http.match(() => true);
    await pintar();
    expect(html().querySelector('[role="alert"]')?.textContent).toContain('No disponible');
    expect(html().querySelector('[role="tablist"]')).toBeNull();

    await pulsar('Actualizar');
    expect(http.match((r) => r.url === url).length).toBe(3);
  });

  it('si falla la carga ofrece Reintentar, que vuelve a pedir las listas', async () => {
    fixture = TestBed.createComponent(Auxiliar);
    fixture.detectChanges();
    lista('SOLICITADO').flush({ mensaje: 'No disponible' }, { status: 503, statusText: 'Error' });
    http.match(() => true);
    await pintar();

    await pulsar('Reintentar');
    expect(http.match((r) => r.url === url).length).toBe(3);
  });

  it('mientras cargan por primera vez muestra esqueletos y ninguna pestaña', async () => {
    fixture = TestBed.createComponent(Auxiliar);
    fixture.detectChanges();
    await pintar();

    expect(html().querySelectorAll('.esqueleto').length).toBeGreaterThan(0);
    expect(html().querySelector('[role="tablist"]')).toBeNull();
    expect(html().querySelector('[role="status"]')?.textContent).toContain('Cargando préstamos');
    http.match(() => true);
  });

  describe('foto elegida', () => {
    it('muestra el nombre del archivo y cambia el botón a "Cambiar foto"', async () => {
      await abrir();
      await ir('Por entregar');
      const tarjeta = tarjetas('entregar')[0];
      expect(texto(tarjeta.querySelector('.elegir'))).toBe('Elegir foto');
      expect(texto(tarjeta.querySelector('.seleccion'))).toBe('Sin foto todavía');

      elegirFoto('entregar');
      await pintar();
      expect(texto(tarjeta.querySelector('.nombre-archivo'))).toBe('foto.png');
      expect(texto(tarjeta.querySelector('.elegir'))).toBe('Cambiar foto');
    });

    it('muestra la miniatura cuando el navegador la puede crear, sin cambiar lo que se envía', async () => {
      vi.stubGlobal('URL', Object.assign(class extends URL {}, {
        createObjectURL: () => 'blob:miniatura', revokeObjectURL: vi.fn(),
      }));
      await abrir();
      await ir('Por entregar');
      elegirFoto('entregar');
      await pintar();
      expect(tabla('entregar')!.querySelector('img.mini')?.getAttribute('src')).toBe('blob:miniatura');

      await pulsar('Entregar préstamo 2');
      expect((http.expectOne(`${url}/2/entregar`).request.body as FormData).get('foto')).toEqual(foto);
    });

    it('si cancela la selección vuelve a mostrar que falta la foto', async () => {
      await abrir();
      await ir('Por entregar');
      elegirFoto('entregar');
      await pintar();
      elegirFoto('entregar', []);
      await pintar();
      expect(texto(tarjetas('entregar')[0].querySelector('.seleccion'))).toBe('Sin foto todavía');
    });

    it('el selector conserva su nombre accesible y se enlaza con el aviso de la tarjeta', async () => {
      await abrir();
      await ir('Por entregar');
      const entrada = tabla('entregar')!.querySelector('input')!;
      expect(entrada.getAttribute('aria-label')).toBe('Elegir foto para entregar el préstamo 2');
      expect(entrada.getAttribute('aria-describedby')).toBeNull();

      await pulsar('Entregar préstamo 2');
      expect(entrada.getAttribute('aria-describedby')).toBe('aviso-2');
      expect(html().querySelector('#aviso-2')?.textContent).toContain('Elige una foto antes de entregar.');
    });

    it('un doble clic en Entregar envía una sola vez', async () => {
      await abrir();
      await ir('Por entregar');
      elegirFoto('entregar');
      boton('Entregar préstamo 2').click();
      boton('Entregar préstamo 2').click();
      await pintar();
      http.expectOne(`${url}/2/entregar`).flush(prestamo(2, 'ENTREGADO'));
    });
  });
});

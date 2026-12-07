import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Retrasos } from './retrasos';
import { environment } from '../../../environments/environment';
import { Retraso } from '../../models/retraso';

// Datos de ejemplo: ninguna prueba toca la API real.
const RETRASOS: Retraso[] = [
  { prestamoId: 7, unidadId: 12, solicitanteId: 'sub-ana', fechaDevolucionPrevista: '2026-11-20', diasRetraso: 6 },
  { prestamoId: 9, unidadId: 31, solicitanteId: 'sub-luis', fechaDevolucionPrevista: '2026-11-10', diasRetraso: 16 },
];

describe('Retrasos (pantalla)', () => {
  let fixture: ComponentFixture<Retrasos>;
  let http: HttpTestingController;
  const url = `${environment.prestamosApiUrl}/prestamos/retrasos`;

  const html = () => fixture.nativeElement as HTMLElement;
  const tarjetas = () => Array.from(html().querySelectorAll('ul.rejilla-tarjetas > li'));
  const texto = (elemento: Element) => elemento.textContent?.replace(/\s+/g, ' ').trim();
  // Lo que dice cada dato de la tarjeta, por ejemplo { Persona: 'sub-ana' }.
  const datos = (tarjeta: Element) => Object.fromEntries(
    Array.from(tarjeta.querySelectorAll('dl > div')).map((d) => [texto(d.querySelector('dt')!), texto(d.querySelector('dd')!)]));
  const boton = (texto: string) =>
    Array.from(html().querySelectorAll('button')).find((b) => b.textContent?.includes(texto));

  // Espera a que Angular termine de pintar lo que cambió en las señales.
  async function pintar() {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  // Abre la pantalla; la petición queda pendiente.
  function abrir() {
    fixture = TestBed.createComponent(Retrasos);
    fixture.detectChanges();                                  // ngOnInit
  }

  // Abre la pantalla y responde la petición.
  async function abrirConRespuesta(lista: Retraso[]) {
    abrir();
    http.expectOne(url).flush(lista);
    await pintar();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Retrasos],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // Los números de inventario se piden aparte; las pruebas que no los miran los descartan aquí.
    http.match((r) => r.url.startsWith(`${environment.apiUrl}/unidades/`));
    http.verify();
  });

  it('SCRUM-38 CA-1: muestra una tarjeta por préstamo con unidad, persona, fecha y días de retraso, en el orden del servicio', async () => {
    await abrirConRespuesta(RETRASOS);

    expect(tarjetas().length).toBe(2);
    expect(texto(tarjetas()[0].querySelector('h3')!)).toBe('Unidad 12');
    expect(datos(tarjetas()[0])).toEqual({ Persona: 'sub-ana', 'Debía devolverlo el': '20/11/2026' });
    expect(texto(tarjetas()[0].querySelector('.etiqueta--retraso')!)).toBe('6 días de retraso');
    expect(texto(tarjetas()[1].querySelector('h3')!)).toBe('Unidad 31');
    expect(datos(tarjetas()[1])).toEqual({ Persona: 'sub-luis', 'Debía devolverlo el': '10/11/2026' });
    expect(texto(tarjetas()[1].querySelector('.etiqueta--retraso')!)).toBe('16 días de retraso');
  });

  it('muestra el número de inventario de la unidad (y el id mientras no llega)', async () => {
    await abrirConRespuesta(RETRASOS);
    expect(texto(tarjetas()[0].querySelector('h3')!)).toBe('Unidad 12');

    http.expectOne(`${environment.apiUrl}/unidades/12`).flush({ id: 12, numeroInventario: 'MUL-012' });
    http.expectOne(`${environment.apiUrl}/unidades/31`).flush({ id: 31, numeroInventario: 'POR-031' });
    await pintar();
    expect(texto(tarjetas()[0].querySelector('h3')!)).toBe('Unidad MUL-012');
    expect(texto(tarjetas()[1].querySelector('h3')!)).toBe('Unidad POR-031');
  });

  it('muestra destacada la cifra de préstamos con retraso en la región de estado', async () => {
    await abrirConRespuesta(RETRASOS);

    const estado = html().querySelector('[role="status"]')!;
    expect(estado.querySelector('.cifra')?.textContent?.trim()).toBe('2');
    expect(texto(estado)).toContain('2 préstamos con retraso');
  });

  it('SCRUM-38 CA-1: la lista tiene nombre y cada dato de la tarjeta está rotulado', async () => {
    await abrirConRespuesta(RETRASOS);

    expect(html().querySelector('ul.rejilla-tarjetas')?.getAttribute('aria-label')).toBe('Préstamos retrasados');
    expect(Object.keys(datos(tarjetas()[0]))).toEqual(['Persona', 'Debía devolverlo el']);
    expect(tarjetas()[0].querySelector('time')?.getAttribute('datetime')).toBe('2026-11-20');
    // El ícono acompaña al texto: el retraso no se comunica solo con el color.
    expect(tarjetas()[0].querySelector('.etiqueta--retraso app-icono')).not.toBeNull();
  });

  it('SCRUM-38 CA-2: sin retrasos dice con claridad que todo está al día y no dibuja la lista', async () => {
    await abrirConRespuesta([]);

    expect(html().querySelector('[role="status"]')?.textContent).toContain('¡Todo al día!');
    expect(html().querySelector('[role="status"]')?.textContent).toContain('No hay préstamos retrasados.');
    expect(html().querySelector('ul.rejilla-tarjetas')).toBeNull();
    expect(html().querySelector('.cifra')).toBeNull();
  });

  it('SCRUM-38 CA-3: mientras espera muestra "Cargando" con esqueletos y ninguna lista', async () => {
    abrir();
    await pintar();

    expect(html().querySelector('[role="status"]')?.textContent).toContain('Cargando retrasos');
    expect(html().querySelectorAll('.esqueleto').length).toBeGreaterThan(0);
    expect(html().querySelector('ul.rejilla-tarjetas')).toBeNull();
    http.expectOne(url).flush(RETRASOS);
  });

  it('SCRUM-38 CA-3: si el servicio falla muestra un mensaje legible y el botón Reintentar', async () => {
    abrir();
    http.expectOne(url).error(new ProgressEvent('error'), { status: 0 });
    await pintar();

    expect(html().querySelector('[role="alert"]')?.textContent).toContain('No hay conexión con el servicio de préstamos');
    expect(boton('Reintentar')).toBeDefined();
    expect(html().querySelector('ul.rejilla-tarjetas')).toBeNull();
  });

  it('SCRUM-38 CA-3: "Reintentar" vuelve a pedir y, si responde bien, muestra la lista', async () => {
    abrir();
    http.expectOne(url).error(new ProgressEvent('error'), { status: 0 });
    await pintar();

    boton('Reintentar')!.click();
    http.expectOne(url).flush(RETRASOS);
    await pintar();

    expect(tarjetas().length).toBe(2);
    expect(boton('Reintentar')).toBeUndefined();
  });

  it('el aviso usa el singular cuando hay un solo préstamo retrasado', async () => {
    await abrirConRespuesta([RETRASOS[0]]);

    expect(texto(html().querySelector('[role="status"]')!)).toContain('1 préstamo con retraso');
    expect(html().querySelector('[role="status"]')?.textContent).not.toContain('préstamos');
    expect(texto(tarjetas()[0].querySelector('.etiqueta--retraso')!)).toBe('6 días de retraso');
  });

  it('con un solo día de retraso la etiqueta usa el singular', async () => {
    await abrirConRespuesta([{ ...RETRASOS[0], diasRetraso: 1 }]);

    expect(texto(tarjetas()[0].querySelector('.etiqueta--retraso')!)).toBe('1 día de retraso');
  });

  it('al pulsar Reintentar el foco pasa al encabezado y no se pierde', async () => {
    abrir();
    http.expectOne(url).error(new ProgressEvent('error'), { status: 0 });
    await pintar();

    boton('Reintentar')!.click();
    await pintar();

    expect(document.activeElement).toBe(html().querySelector('h2'));
    http.expectOne(url).flush(RETRASOS);
  });

  it('SCRUM-38 CA-4: los días se muestran tal como llegan, sin importar la fecha del navegador', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2035-01-01T12:00:00Z'));
    try {
      await abrirConRespuesta(RETRASOS);
      expect(texto(tarjetas()[0].querySelector('.etiqueta--retraso')!)).toBe('6 días de retraso');
    } finally {
      vi.useRealTimers();
    }
  });
});

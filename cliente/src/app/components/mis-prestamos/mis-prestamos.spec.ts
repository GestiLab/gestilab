import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MisPrestamos } from './mis-prestamos';
import { environment } from '../../../environments/environment';
import { Prestamo } from '../../models/prestamo';

// Datos de ejemplo: ninguna prueba toca la API real.
const PRESTAMOS: Prestamo[] = [
  { id: 8, unidadId: 31, tipoId: 1, solicitanteId: 'sub-ana', estado: 'PENDIENTE_AUTORIZACION',
    duracionAplicadaDias: 3, fechaSolicitud: '2026-12-01', fechaDevolucionPrevista: '2026-12-04' },
  { id: 7, unidadId: 12, tipoId: 2, solicitanteId: 'sub-ana', estado: 'ENTREGADO',
    duracionAplicadaDias: 7, fechaSolicitud: '2026-11-20', fechaDevolucionPrevista: '2026-11-27' },
];

describe('MisPrestamos (pantalla)', () => {
  let fixture: ComponentFixture<MisPrestamos>;
  let http: HttpTestingController;
  const url = `${environment.prestamosApiUrl}/prestamos`;

  const html = () => fixture.nativeElement as HTMLElement;
  const filas = () => Array.from(html().querySelectorAll('ul.rejilla-tarjetas > li'));
  const texto = (elemento: Element) => elemento.textContent?.replace(/\s+/g, ' ').trim();
  const titulo = (tarjeta: Element) => texto(tarjeta.querySelector('h3')!);
  const etiqueta = (tarjeta: Element) => texto(tarjeta.querySelector('.etiqueta')!);
  const boton = (texto: string) =>
    Array.from(html().querySelectorAll('button')).find((b) => b.textContent?.includes(texto)) as HTMLButtonElement;

  async function pintar() {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  // Abre la pantalla; la petición queda pendiente hasta que la prueba la responda.
  function abrir() {
    fixture = TestBed.createComponent(MisPrestamos);
    fixture.detectChanges();                                  // ngOnInit
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MisPrestamos],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  const urlUnidad = (id: number) => `${environment.apiUrl}/unidades/${id}`;

  // Los números de inventario se piden aparte; las pruebas que no los miran los descartan aquí.
  afterEach(() => {
    http.match((r) => r.url.startsWith(`${environment.apiUrl}/unidades/`));
    http.verify();
  });

  it('una solicitud rechazada se ve como "Rechazado" y sin fecha de devolución', async () => {
    abrir();
    http.expectOne(url).flush([{ ...PRESTAMOS[0], estado: 'RECHAZADO' }]);
    await pintar();

    expect(etiqueta(filas()[0])).toBe('Rechazado');
    expect(filas()[0].textContent).not.toContain('04/12/2026');
    expect(filas()[0].querySelector('.plazo')).toBeNull();
  });

  it('muestra el número de inventario de cada unidad y no su identificador interno', async () => {
    abrir();
    http.expectOne(url).flush(PRESTAMOS);
    http.expectOne(urlUnidad(31)).flush({ id: 31, numeroInventario: 'CAM-001' });
    http.expectOne(urlUnidad(12)).flush({ id: 12, numeroInventario: 'MULT-012' });
    await pintar();

    expect(titulo(filas()[0])).toBe('Unidad CAM-001');
    expect(titulo(filas()[1])).toBe('Unidad MULT-012');
  });

  it('si inventario no responde, la lista se muestra igual con el identificador y sin error', async () => {
    abrir();
    http.expectOne(url).flush(PRESTAMOS);
    http.expectOne(urlUnidad(31)).error(new ProgressEvent('error'));
    http.expectOne(urlUnidad(12)).flush(null, { status: 503, statusText: 'Service Unavailable' });
    await pintar();

    expect(filas().length).toBe(2);
    expect(titulo(filas()[0])).toBe('Unidad 31');
    expect(html().querySelector('[role="alert"]')?.textContent?.trim()).toBe('');
  });

  it('SCRUM-35 CA-4: al abrirla pide la lista y muestra cada préstamo con su estado y su fecha de devolución', async () => {
    abrir();
    http.expectOne(url).flush(PRESTAMOS);
    await pintar();

    expect(filas().length).toBe(2);
    expect(etiqueta(filas()[0])).toBe('Pendiente de autorización');
    expect(filas()[0].textContent).toContain('04/12/2026');
    expect(etiqueta(filas()[1])).toBe('Entregado');
    expect(filas()[1].textContent).toContain('27/11/2026');
    expect(html().textContent).not.toContain('PENDIENTE_AUTORIZACION');
  });

  it('un estado que el cliente no conoce se muestra tal cual y no en blanco', async () => {
    abrir();
    http.expectOne(url).flush([{ ...PRESTAMOS[1], estado: 'EN_REPARACION' }]);
    await pintar();

    expect(etiqueta(filas()[0])).toBe('EN_REPARACION');
    expect(filas()[0].textContent).toContain('27/11/2026');
  });

  it('cada estado se explica con una frase simple y la etiqueta lleva ícono además del color', async () => {
    abrir();
    http.expectOne(url).flush([
      { ...PRESTAMOS[0], id: 1, estado: 'PENDIENTE_AUTORIZACION' },
      { ...PRESTAMOS[0], id: 2, estado: 'SOLICITADO' },
      { ...PRESTAMOS[0], id: 3, estado: 'ENTREGADO' },
      { ...PRESTAMOS[0], id: 4, estado: 'DEVUELTO' },
      { ...PRESTAMOS[0], id: 5, estado: 'RECHAZADO' },
    ]);
    await pintar();

    const frases = filas().map((f) => texto(f.querySelector('.ayuda')!));
    expect(frases).toEqual([
      'Esperando que el auxiliar apruebe tu solicitud.',
      'Tu solicitud está lista. Pasa por el laboratorio a recoger el equipo.',
      'Ya tienes el equipo contigo.',
      'Ya lo devolviste. ¡Gracias!',
      'No se aprobó esta solicitud.',
    ]);
    expect(filas().map(etiqueta)).toEqual(['Pendiente de autorización', 'Solicitado', 'Entregado', 'Devuelto', 'Rechazado']);
    for (const fila of filas()) expect(fila.querySelector('.etiqueta app-icono')).not.toBeNull();
  });

  it('destaca "Devuelve el equipo antes del…" cuando tiene el equipo o está por recogerlo, y no cuando ya no aplica', async () => {
    abrir();
    http.expectOne(url).flush([
      { ...PRESTAMOS[1], id: 1, estado: 'SOLICITADO' },
      { ...PRESTAMOS[1], id: 2, estado: 'ENTREGADO' },
      { ...PRESTAMOS[1], id: 3, estado: 'DEVUELTO' },
      { ...PRESTAMOS[1], id: 4, estado: 'RECHAZADO' },
      { ...PRESTAMOS[0], id: 5, estado: 'PENDIENTE_AUTORIZACION' },
    ]);
    await pintar();

    const plazos = filas().map((f) => f.querySelector('.plazo') && texto(f.querySelector('.plazo')!));
    expect(plazos).toEqual([
      'Devuelve el equipo antes del 27/11/2026',
      'Devuelve el equipo antes del 27/11/2026',
      null,
      null,
      // Aún no tiene el equipo: se muestra solo como fecha prevista, sin la orden de devolver.
      'Devolución prevista: 04/12/2026',
    ]);
    expect(filas()[1].querySelector('time')?.getAttribute('datetime')).toBe('2026-11-27');
  });

  it('anuncia cuántos préstamos tiene, en singular y en plural', async () => {
    abrir();
    http.expectOne(url).flush(PRESTAMOS);
    await pintar();
    expect(html().querySelector('[role="status"]')?.textContent).toContain('Tienes 2 préstamos');

    fixture.destroy();
    abrir();
    http.expectOne(url).flush([PRESTAMOS[0]]);
    await pintar();
    expect(html().querySelector('[role="status"]')?.textContent).toContain('Tienes 1 préstamo');
    expect(html().querySelector('[role="status"]')?.textContent).not.toContain('préstamos');
  });

  it('accesibilidad: los préstamos son una lista con nombre y cada tarjeta tiene su título', async () => {
    abrir();
    http.expectOne(url).flush(PRESTAMOS);
    await pintar();

    const lista = html().querySelector('ul.rejilla-tarjetas');
    expect(lista?.getAttribute('aria-label')).toBe('Mis préstamos');
    expect(filas().every((f) => f.querySelector('h3'))).toBe(true);
    expect(html().querySelector('table')).toBeNull();
  });

  it('SCRUM-35 CA-5: mientras espera muestra "Cargando" con esqueletos y no hay lista', async () => {
    abrir();
    await pintar();

    expect(html().querySelector('[role="status"]')?.textContent).toContain('Cargando tus préstamos');
    expect(html().querySelectorAll('.esqueleto').length).toBeGreaterThan(0);
    expect(html().querySelector('ul.rejilla-tarjetas')).toBeNull();
    http.expectOne(url).flush(PRESTAMOS);
  });

  it('con la lista vacía dice que no tiene préstamos y ofrece ir al catálogo', async () => {
    abrir();
    http.expectOne(url).flush([]);
    await pintar();

    const estado = html().querySelector('[role="status"]')!;
    expect(estado.textContent).toContain('No tienes préstamos');
    expect(texto(estado)).toContain('Aún no tienes préstamos. Cuando solicites un equipo, aparecerá aquí.');
    expect(html().querySelector('ul.rejilla-tarjetas')).toBeNull();

    const enlace = estado.querySelector('a') as HTMLAnchorElement;
    expect(enlace.textContent).toContain('Ir al catálogo');
    expect(enlace.getAttribute('href')).toBe('/catalogo');
  });

  it('con préstamos no muestra el estado vacío ni el enlace al catálogo', async () => {
    abrir();
    http.expectOne(url).flush(PRESTAMOS);
    await pintar();

    expect(html().querySelector('.estado-vacio')).toBeNull();
    expect(html().querySelector('a[href="/catalogo"]')).toBeNull();
  });

  it('SCRUM-35 CA-5: si el servicio falla muestra un mensaje legible y "Reintentar" vuelve a pedir', async () => {
    abrir();
    http.expectOne(url).error(new ProgressEvent('error'));
    await pintar();

    expect(html().querySelector('[role="alert"]')?.textContent).toContain('No hay conexión con el servicio de préstamos');
    expect(html().querySelector('ul.rejilla-tarjetas')).toBeNull();

    boton('Reintentar').click();
    http.expectOne(url).flush(PRESTAMOS);
    await pintar();

    expect(filas().length).toBe(2);
    expect(html().querySelector('[role="alert"]')?.textContent?.trim()).toBe('');
  });

  it('accesibilidad: al reintentar el foco pasa al encabezado y no se pierde', async () => {
    abrir();
    http.expectOne(url).error(new ProgressEvent('error'));
    await pintar();

    boton('Reintentar').click();
    expect(document.activeElement).toBe(html().querySelector('h2'));
    http.expectOne(url).flush(PRESTAMOS);
  });

  it('accesibilidad: hay un título, una región de estado y una de avisos siempre presentes', async () => {
    abrir();
    http.expectOne(url).flush(PRESTAMOS);
    await pintar();

    expect(html().querySelector('h2')?.textContent).toContain('Mis préstamos');
    expect(html().querySelector('[role="status"][aria-live="polite"]')).not.toBeNull();
    expect(html().querySelector('[role="alert"]')).not.toBeNull();
  });
});

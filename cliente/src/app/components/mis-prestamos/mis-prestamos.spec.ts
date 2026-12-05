import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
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
  const filas = () => html().querySelectorAll('tbody tr');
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
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('SCRUM-35 CA-4: al abrirla pide la lista y muestra cada préstamo con su estado y su fecha de devolución', async () => {
    abrir();
    http.expectOne(url).flush(PRESTAMOS);
    await pintar();

    expect(filas().length).toBe(2);
    expect(filas()[0].textContent).toContain('Pendiente de autorización');
    expect(filas()[0].textContent).toContain('04/12/2026');
    expect(filas()[1].textContent).toContain('Entregado');
    expect(filas()[1].textContent).toContain('27/11/2026');
    expect(html().textContent).not.toContain('PENDIENTE_AUTORIZACION');
  });

  it('un estado que el cliente no conoce se muestra tal cual y no en blanco', async () => {
    abrir();
    http.expectOne(url).flush([{ ...PRESTAMOS[1], estado: 'EN_REPARACION' }]);
    await pintar();

    expect(filas()[0].textContent).toContain('EN_REPARACION');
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

  it('accesibilidad: la tabla está en una región con nombre y se puede desplazar con el teclado', async () => {
    abrir();
    http.expectOne(url).flush(PRESTAMOS);
    await pintar();

    const region = html().querySelector('.tabla');
    expect(region?.getAttribute('role')).toBe('region');
    expect(region?.getAttribute('aria-label')).toBe('Tabla de mis préstamos');
    expect(region?.getAttribute('tabindex')).toBe('0');
  });

  it('SCRUM-35 CA-5: mientras espera muestra "Cargando" y no hay tabla', async () => {
    abrir();
    await pintar();

    expect(html().querySelector('[role="status"]')?.textContent).toContain('Cargando tus préstamos');
    expect(html().querySelector('table')).toBeNull();
    http.expectOne(url).flush(PRESTAMOS);
  });

  it('con la lista vacía dice que no tiene préstamos', async () => {
    abrir();
    http.expectOne(url).flush([]);
    await pintar();

    expect(html().querySelector('[role="status"]')?.textContent).toContain('No tienes préstamos');
    expect(html().querySelector('table')).toBeNull();
  });

  it('SCRUM-35 CA-5: si el servicio falla muestra un mensaje legible y "Reintentar" vuelve a pedir', async () => {
    abrir();
    http.expectOne(url).error(new ProgressEvent('error'));
    await pintar();

    expect(html().querySelector('[role="alert"]')?.textContent).toContain('No hay conexión con el servicio de préstamos');
    expect(html().querySelector('table')).toBeNull();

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

  it('accesibilidad: la tabla tiene título, las columnas tienen alcance y hay una región de estado', async () => {
    abrir();
    http.expectOne(url).flush(PRESTAMOS);
    await pintar();

    expect(html().querySelector('caption')?.textContent).toContain('Mis préstamos');
    expect(html().querySelectorAll('th[scope="col"]').length).toBe(3);
    expect(html().querySelector('h2')?.textContent).toContain('Mis préstamos');
  });
});

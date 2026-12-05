import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminTipos } from './admin-tipos';
import { environment } from '../../../environments/environment';
import { TipoEquipoAdmin } from '../../models/administracion';

// Datos de ejemplo: ninguna prueba toca la API real.
const MULTIMETRO: TipoEquipoAdmin = {
  id: 1, nombre: 'Multímetro', descripcion: 'Mide voltaje', duracionMaximaDias: 1, requiereAutorizacion: false,
};

describe('AdminTipos (pantalla)', () => {
  let fixture: ComponentFixture<AdminTipos>;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/tipos-equipo`;

  const html = () => fixture.nativeElement as HTMLElement;
  const boton = (texto: string) =>
    Array.from(html().querySelectorAll('button')).find((b) => b.textContent?.trim() === texto)!;
  const campo = (nombre: string) => html().querySelector<HTMLInputElement>(`[formControlName="${nombre}"]`)!;
  const filas = () => Array.from(html().querySelectorAll('tbody tr')).map((fila) =>
    Array.from(fila.querySelectorAll('td')).slice(0, 4).map((c) => c.textContent?.trim()));

  async function pintar() {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function pulsar(texto: string) {
    boton(texto).click();
    await pintar();
  }

  function escribir(nombre: string, valor: string) {
    campo(nombre).value = valor;
    campo(nombre).dispatchEvent(new Event('input'));
  }

  async function abrir() {
    fixture = TestBed.createComponent(AdminTipos);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    http.expectOne(url).flush([MULTIMETRO]);
    await pintar();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminTipos],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
  });

  it('CA-1: el tipo nuevo aparece en la lista, se anuncia y el formulario se cierra', async () => {
    await abrir();
    await pulsar('Nuevo tipo');
    expect(document.activeElement).toBe(campo('nombre'));
    escribir('nombre', 'Osciloscopio');
    escribir('duracionMaximaDias', '5');
    campo('requiereAutorizacion').click();
    await pulsar('Guardar');

    const peticion = http.expectOne({ method: 'POST', url });
    expect(peticion.request.body).toEqual(
      { nombre: 'Osciloscopio', descripcion: null, duracionMaximaDias: 5, requiereAutorizacion: true });
    expect(boton('Guardando…').disabled).toBe(true);
    peticion.flush({ id: 2, ...peticion.request.body });
    await pintar();

    expect(filas()).toEqual([
      ['Multímetro', 'Mide voltaje', '1 día', 'No'],
      ['Osciloscopio', '', '5 días', 'Sí'],
    ]);
    expect(html().querySelector('[role="status"]')?.textContent).toContain('Tipo "Osciloscopio" guardado.');
    expect(html().querySelector('form')).toBeNull();
    expect(document.activeElement).toBe(html().querySelector('h2'));
  });

  it('CA-2: al editar, el formulario trae los datos y la lista refleja el cambio', async () => {
    await abrir();
    await pulsar('Editar');
    expect(campo('nombre').value).toBe('Multímetro');
    expect(campo('descripcion').value).toBe('Mide voltaje');
    escribir('duracionMaximaDias', '10');
    await pulsar('Guardar');

    const peticion = http.expectOne({ method: 'PUT', url: `${url}/1` });
    peticion.flush({ id: 1, ...peticion.request.body });
    await pintar();
    expect(filas()).toEqual([['Multímetro', 'Mide voltaje', '10 días', 'No']]);
  });

  it('CA-6: cada mensaje sale junto a su campo y lo escrito se conserva', async () => {
    await abrir();
    await pulsar('Nuevo tipo');
    escribir('descripcion', 'Algo');
    await pulsar('Guardar');
    const peticion = http.expectOne({ method: 'POST', url });
    expect(peticion.request.body.duracionMaximaDias).toBeNull();
    peticion.flush({
      mensaje: 'Datos de entrada inválidos',
      errores: { nombre: 'El nombre es obligatorio', duracionMaximaDias: 'La duración máxima es obligatoria' },
    }, { status: 400, statusText: 'Bad Request' });
    await pintar();

    expect(html().querySelector('#error-nombre')?.textContent).toBe('El nombre es obligatorio');
    expect(html().querySelector('#error-duracionMaximaDias')?.textContent).toBe('La duración máxima es obligatoria');
    expect(html().querySelector('#error-descripcion')?.textContent).toBe('');
    expect(campo('nombre').getAttribute('aria-invalid')).toBe('true');
    expect(html().querySelector('form [role="alert"]')?.textContent).toContain('Datos de entrada inválidos');
    expect(campo('descripcion').value).toBe('Algo');
  });

  it('Cancelar cierra sin guardar y los errores no pasan al siguiente formulario', async () => {
    await abrir();
    await pulsar('Nuevo tipo');
    await pulsar('Guardar');
    http.expectOne({ method: 'POST', url }).flush(
      { mensaje: 'Datos de entrada inválidos', errores: { nombre: 'El nombre es obligatorio' } },
      { status: 400, statusText: 'Bad Request' });
    await pintar();
    await pulsar('Cancelar');
    expect(html().querySelector('form')).toBeNull();

    await pulsar('Nuevo tipo');
    expect(html().querySelector('#error-nombre')?.textContent).toBe('');
  });

  it('si la lista falla muestra el error y Reintentar vuelve a pedir', async () => {
    fixture = TestBed.createComponent(AdminTipos);
    fixture.detectChanges();
    http.expectOne(url).flush({ mensaje: 'No disponible' }, { status: 503, statusText: 'Error' });
    await pintar();
    expect(html().querySelector('[role="alert"]')?.textContent).toContain('No disponible');

    await pulsar('Reintentar');
    http.expectOne(url).flush([MULTIMETRO]);
    await pintar();
    expect(filas().length).toBe(1);
  });
});

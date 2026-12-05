import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminUnidades } from './admin-unidades';
import { environment } from '../../../environments/environment';
import { TipoEquipoAdmin, UnidadAdmin } from '../../models/administracion';

// Datos de ejemplo: ninguna prueba toca la API real.
const TIPOS: TipoEquipoAdmin[] = [
  { id: 1, nombre: 'Multímetro', descripcion: null, duracionMaximaDias: 7, requiereAutorizacion: false },
  { id: 2, nombre: 'Cámara', descripcion: null, duracionMaximaDias: 3, requiereAutorizacion: true },
];
const UNIDAD: UnidadAdmin = {
  id: 5, numeroInventario: 'MUL-005', estado: 'DISPONIBLE', observaciones: 'Buen estado', tipo: TIPOS[0],
};

describe('AdminUnidades (pantalla)', () => {
  let fixture: ComponentFixture<AdminUnidades>;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/unidades`;

  const html = () => fixture.nativeElement as HTMLElement;
  const boton = (texto: string) =>
    Array.from(html().querySelectorAll('button')).find((b) => b.textContent?.trim() === texto)!;
  const campo = <T extends HTMLElement = HTMLInputElement>(nombre: string) =>
    html().querySelector<T>(`[formControlName="${nombre}"]`)!;
  const opciones = (select: HTMLSelectElement) => Array.from(select.options).map((o) => o.textContent?.trim());
  const listado = () => http.expectOne((r) => r.method === 'GET' && r.url === url);
  const responder = (content: UnidadAdmin[], totalElements = content.length, number = 0) =>
    listado().flush({ content, totalElements, number });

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

  function elegir(select: HTMLSelectElement, texto: string) {
    select.selectedIndex = opciones(select).indexOf(texto);
    select.dispatchEvent(new Event('change'));
  }

  async function abrir(unidades = [UNIDAD], total = unidades.length) {
    fixture = TestBed.createComponent(AdminUnidades);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/tipos-equipo`).flush(TIPOS);
    responder(unidades, total);
    await pintar();
  }

  async function editar(unidad: UnidadAdmin) {
    await pulsar('Editar');
    http.expectOne(`${url}/${unidad.id}`).flush(unidad);
    await pintar();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AdminUnidades],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
  });

  it('muestra cada unidad con su tipo, su estado legible y sus observaciones', async () => {
    await abrir();
    const celdas = Array.from(html().querySelectorAll('tbody td')).slice(0, 4).map((c) => c.textContent?.trim());
    expect(celdas).toEqual(['MUL-005', 'Multímetro', 'Disponible', 'Buen estado']);
  });

  it('CA-3: crea la unidad con su tipo y la muestra en la lista', async () => {
    await abrir();
    await pulsar('Nueva unidad');
    expect(document.activeElement).toBe(campo('tipoEquipoId'));
    elegir(campo<HTMLSelectElement>('tipoEquipoId'), 'Cámara');
    escribir('numeroInventario', 'CAM-900');
    await pulsar('Guardar');

    const peticion = http.expectOne({ method: 'POST', url });
    expect(peticion.request.body).toEqual(
      { tipoEquipoId: 2, numeroInventario: 'CAM-900', estado: 'DISPONIBLE', observaciones: null });
    const creada: UnidadAdmin = { id: 6, numeroInventario: 'CAM-900', estado: 'DISPONIBLE', observaciones: null, tipo: TIPOS[1] };
    peticion.flush(creada);
    responder([UNIDAD, creada]);
    await pintar();

    expect(html().querySelector('tbody')?.textContent).toContain('CAM-900');
    expect(html().querySelector('[role="status"]')?.textContent).toContain('Unidad "CAM-900" guardada.');
    expect(html().querySelector('form')).toBeNull();
  });

  it('CA-4: con un número repetido muestra el mensaje, conserva lo escrito y no cambia la lista', async () => {
    await abrir();
    await pulsar('Nueva unidad');
    escribir('numeroInventario', 'MUL-005');
    await pulsar('Guardar');
    http.expectOne({ method: 'POST', url }).flush(
      { mensaje: 'Ya existe una unidad con el número de inventario "MUL-005"' }, { status: 409, statusText: 'Conflict' });
    await pintar();

    expect(html().querySelector('form [role="alert"]')?.textContent).toContain('Ya existe una unidad');
    expect(campo('numeroInventario').value).toBe('MUL-005');
    expect(html().querySelectorAll('tbody tr').length).toBe(1);
  });

  it('CA-5: edita estado y observaciones, y el selector no ofrece prestada', async () => {
    await abrir();
    await editar(UNIDAD);
    const selector = campo<HTMLSelectElement>('estado');
    expect(opciones(selector)).toEqual(['Disponible', 'En revisión', 'Fuera de servicio']);
    elegir(selector, 'En revisión');
    escribir('observaciones', 'Calibración');
    await pulsar('Guardar');

    const peticion = http.expectOne({ method: 'PUT', url: `${url}/5` });
    expect(peticion.request.body).toEqual(
      { tipoEquipoId: 1, numeroInventario: 'MUL-005', estado: 'EN_REVISION', observaciones: 'Calibración' });
    const editada: UnidadAdmin = { ...UNIDAD, estado: 'EN_REVISION', observaciones: 'Calibración' };
    peticion.flush(editada);
    responder([editada]);
    await pintar();
    expect(html().querySelector('tbody')?.textContent).toContain('En revisión');
  });

  it('CA-5: la lista decía disponible, pero ya está prestada: el estado es fijo y se reenvía igual', async () => {
    await abrir();
    const prestada: UnidadAdmin = { ...UNIDAD, estado: 'PRESTADA' };
    await editar(prestada);
    expect(campo('estado')).toBeNull();
    expect(html().querySelector('#estado-fijo')?.textContent).toContain('Prestada');
    escribir('observaciones', 'Rayón en la tapa');
    await pulsar('Guardar');

    const peticion = http.expectOne({ method: 'PUT', url: `${url}/5` });
    expect(peticion.request.body.estado).toBe('PRESTADA');
    peticion.flush(prestada);
    responder([prestada]);
  });

  it('CA-6: cada mensaje sale junto a su campo', async () => {
    await abrir();
    await pulsar('Nueva unidad');
    await pulsar('Guardar');
    http.expectOne({ method: 'POST', url }).flush({
      mensaje: 'Datos de entrada inválidos',
      errores: {
        tipoEquipoId: 'El tipo de equipo es obligatorio',
        numeroInventario: 'El número de inventario es obligatorio',
        estado: 'Estado no permitido',
        observaciones: 'Muy largas',
      },
    }, { status: 400, statusText: 'Bad Request' });
    await pintar();

    expect(html().querySelector('#error-tipoEquipoId')?.textContent).toBe('El tipo de equipo es obligatorio');
    expect(html().querySelector('#error-numeroInventario')?.textContent).toBe('El número de inventario es obligatorio');
    expect(html().querySelector('#error-estado')?.textContent).toBe('Estado no permitido');
    expect(html().querySelector('#error-observaciones')?.textContent).toBe('Muy largas');
  });

  it('si se entregó mientras se editaba, el estado pasa a fijo y se conserva lo escrito', async () => {
    await abrir();
    await editar(UNIDAD);
    escribir('observaciones', 'Falta una punta');
    await pulsar('Guardar');
    http.expectOne({ method: 'PUT', url: `${url}/5` })
      .flush({ mensaje: 'La unidad está prestada.' }, { status: 409, statusText: 'Conflict' });
    http.expectOne({ method: 'GET', url: `${url}/5` }).flush({ ...UNIDAD, estado: 'PRESTADA' });
    await pintar();

    expect(html().querySelector('#estado-fijo')?.textContent).toContain('Prestada');
    expect(campo<HTMLTextAreaElement>('observaciones').value).toBe('Falta una punta');
    expect(html().querySelector('form [role="alert"]')?.textContent).toContain('cambió de estado');

    await pulsar('Guardar');
    const segundo = http.expectOne({ method: 'PUT', url: `${url}/5` });
    expect(segundo.request.body.estado).toBe('PRESTADA');
    segundo.flush({ ...UNIDAD, estado: 'PRESTADA', observaciones: 'Falta una punta' });
    responder([UNIDAD]);
  });

  it('si se devolvió mientras se editaba, vuelve el selector de estado', async () => {
    const prestada: UnidadAdmin = { ...UNIDAD, estado: 'PRESTADA' };
    await abrir([prestada]);
    await editar(prestada);
    await pulsar('Guardar');
    http.expectOne({ method: 'PUT', url: `${url}/5` }).flush(
      { mensaje: 'Datos de entrada inválidos', errores: { estado: 'Estado no permitido.' } },
      { status: 400, statusText: 'Bad Request' });
    http.expectOne({ method: 'GET', url: `${url}/5` }).flush(UNIDAD);
    await pintar();

    expect(html().querySelector('#estado-fijo')).toBeNull();
    const estado = campo<HTMLSelectElement>('estado');
    expect(estado.options[estado.selectedIndex].textContent?.trim()).toBe('Disponible');
    expect(html().querySelector('#error-estado')?.textContent?.trim()).toBe('');
  });

  it('filtra por tipo y estado, y al crear una unidad los filtros vuelven a Todos', async () => {
    await abrir();
    const [tipo, estado] = Array.from(html().querySelectorAll<HTMLSelectElement>('.filtros select'));
    elegir(tipo, 'Cámara');
    responder([]);
    elegir(estado, 'Prestada');
    const peticion = listado();
    expect(peticion.request.params.get('tipoId')).toBe('2');
    expect(peticion.request.params.get('estado')).toBe('PRESTADA');
    peticion.flush({ content: [], totalElements: 0, number: 0 });
    await pintar();
    expect(html().textContent).toContain('No hay unidades que coincidan');

    await pulsar('Nueva unidad');
    await pulsar('Guardar');
    http.expectOne({ method: 'POST', url }).flush(UNIDAD);
    responder([UNIDAD]);
    await pintar();
    expect(tipo.value).toBe('');
    expect(estado.value).toBe('');
  });

  it('pagina la lista', async () => {
    await abrir([UNIDAD], 21);
    expect(html().textContent).toContain('Página 1 de 2');
    await pulsar('Siguiente');
    responder([UNIDAD], 21, 1);
    await pintar();
    expect(boton('Siguiente').disabled).toBe(true);
    await pulsar('Anterior');
    responder([UNIDAD], 21);
  });

  it('si la unidad no se puede abrir muestra el mensaje y Reintentar vuelve a pedir', async () => {
    await abrir();
    await pulsar('Editar');
    http.expectOne(`${url}/5`).flush({ mensaje: 'Unidad 5 no encontrada' }, { status: 404, statusText: 'Not Found' });
    await pintar();
    expect(html().querySelector('[role="alert"]')?.textContent).toContain('Unidad 5 no encontrada');

    await pulsar('Reintentar');
    http.expectOne(`${environment.apiUrl}/tipos-equipo`).flush(TIPOS);
    responder([UNIDAD]);
  });

  it('Cancelar cierra el formulario sin guardar', async () => {
    await abrir();
    await editar(UNIDAD);
    await pulsar('Cancelar');
    expect(html().querySelector('form')).toBeNull();
    expect(document.activeElement).toBe(html().querySelector('h2'));
  });
});

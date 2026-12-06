import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { OAuthService } from 'angular-oauth2-oidc';
import { Catalogo } from './catalogo';
import { AuthService } from '../../auth/auth-service';
import { OAuthFalso, fabricarToken } from '../../auth/oauth-falso';
import { PrestamosService } from '../../services/prestamos.service';
import { CatalogoService } from '../../services/catalogo.service';
import { environment } from '../../../environments/environment';
import { PaginaUnidades, TipoEquipo, Unidad } from '../../models/unidad';
import { Prestamo } from '../../models/prestamo';

// Datos de ejemplo: ninguna prueba toca la API real.
const TIPOS: TipoEquipo[] = [
  { id: 1, nombre: 'Osciloscopio', duracionMaximaDias: 3, requiereAutorizacion: true },
  { id: 2, nombre: 'Multímetro', duracionMaximaDias: 7, requiereAutorizacion: false },
];

function unidades(cuantas: number, desde = 1): Unidad[] {
  return Array.from({ length: cuantas }, (_, i) => ({
    id: desde + i,
    numeroInventario: `MULT-${String(desde + i).padStart(3, '0')}`,
    estado: 'DISPONIBLE' as const,
    tipo: TIPOS[1],
  }));
}

function pagina(numero: number, total = 120, cuantas = 20): PaginaUnidades {
  return { number: numero, totalElements: total, content: unidades(cuantas, numero * 20 + 1) };
}

describe('Catalogo (pantalla)', () => {
  let fixture: ComponentFixture<Catalogo>;
  let http: HttpTestingController;
  let oauth: OAuthFalso;
  const urlUnidades = `${environment.apiUrl}/unidades`;
  const urlTipos = `${environment.apiUrl}/tipos-equipo`;

  const html = () => fixture.nativeElement as HTMLElement;
  const boton = (texto: string) => {
    const encontrado = Array.from(html().querySelectorAll('button')).find((b) =>
      b.textContent?.includes(texto),
    );
    if (!encontrado) throw new Error(`No hay un botón con el texto "${texto}"`);
    return encontrado as HTMLButtonElement;
  };
  // Por defecto el catálogo son tarjetas; las filas de la tabla solo existen en la vista "Lista" del auxiliar.
  const filas = () => html().querySelectorAll('.equipo');
  const filasTabla = () => html().querySelectorAll('tbody tr');
  // Una píldora, buscada dentro de su grupo (hay un "Todos" en estado y otro en tipo).
  const pildora = (grupo: 'Estado' | 'Tipo de equipo', texto: string) => {
    const titulo = Array.from(html().querySelectorAll('.grupo-titulo')).find((t) => t.textContent?.trim() === grupo)!;
    const contenedor = html().querySelector(`[role="group"][aria-labelledby="${titulo.id}"]`)!;
    const encontrada = Array.from(contenedor.querySelectorAll('button')).find((b) => b.textContent?.trim() === texto);
    if (!encontrada) throw new Error(`No hay una píldora "${texto}" en ${grupo}`);
    return encontrada as HTMLButtonElement;
  };
  const textosPildoras = (grupo: 'Estado' | 'Tipo de equipo') => {
    const titulo = Array.from(html().querySelectorAll('.grupo-titulo')).find((t) => t.textContent?.trim() === grupo)!;
    return Array.from(html().querySelectorAll(`[role="group"][aria-labelledby="${titulo.id}"] button`)).map((b) => b.textContent!.trim());
  };
  const activa = (grupo: 'Estado' | 'Tipo de equipo') => {
    const titulo = Array.from(html().querySelectorAll('.grupo-titulo')).find((t) => t.textContent?.trim() === grupo)!;
    return Array.from(html().querySelectorAll(`[role="group"][aria-labelledby="${titulo.id}"] button[aria-pressed="true"]`))
      .map((b) => b.textContent!.trim());
  };
  const peticionUnidades = () => http.expectOne((r) => r.url === urlUnidades);

  // Espera a que Angular termine de pintar lo que cambió en las señales.
  async function pintar() {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  // Abre la pantalla y responde la lista de tipos; la primera página queda pendiente.
  function iniciar() {
    fixture = TestBed.createComponent(Catalogo);
    fixture.detectChanges();                                  // ngOnInit
    http.expectOne(urlTipos).flush(TIPOS);
  }

  // Abre la pantalla y responde también la primera página.
  async function abrirPantalla(primera: PaginaUnidades = pagina(0)) {
    iniciar();
    peticionUnidades().flush(primera);
    await pintar();
  }

  // Pulsa "Siguiente" y responde con la página indicada.
  async function irA(numero: number) {
    boton('Siguiente').click();
    peticionUnidades().flush(pagina(numero));
    await pintar();
  }

  // Inicia sesión con los roles indicados antes de abrir la pantalla (sin Keycloak real).
  async function conSesion(roles: string[]) {
    oauth.token = fabricarToken({ preferred_username: 'persona.prueba', realm_access: { roles } });
    await TestBed.inject(AuthService).iniciar();
  }

  beforeEach(() => {
    oauth = new OAuthFalso();
    TestBed.configureTestingModule({
      imports: [Catalogo],
      providers: [
        { provide: OAuthService, useValue: oauth },
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  it('CA-1: con 120 unidades muestra 20 filas con tipo, número y estado', async () => {
    await abrirPantalla();

    expect(filas().length).toBe(20);
    const primera = filas()[0].textContent!;
    expect(primera).toContain('Multímetro');
    expect(primera).toContain('MULT-001');
    expect(primera).toContain('Disponible');
    expect(filas()[0].querySelector('.mono')?.textContent).toBe('MULT-001');   // número en monoespaciada
  });

  it('muestra los estados con texto legible y no con el valor técnico', async () => {
    const enRevision: Unidad = { ...unidades(1)[0], estado: 'EN_REVISION' };
    await abrirPantalla({ number: 0, totalElements: 1, content: [enRevision] });

    expect(filas()[0].textContent).toContain('En revisión');
    expect(html().textContent).not.toContain('EN_REVISION');
  });

  it('presenta la proyección NO_DISPONIBLE con una etiqueta legible', async () => {
    const noDisponible: Unidad = { ...unidades(1)[0], estado: 'NO_DISPONIBLE' };
    await abrirPantalla({ number: 0, totalElements: 1, content: [noDisponible] });

    expect(filas()[0].querySelector('.etiqueta')?.textContent?.trim()).toBe('No disponible');
    expect(filas()[0].querySelector('.etiqueta--nodisponible')).not.toBeNull();   // borde punteado, no solo color
  });

  it('CA-2: "siguiente" pide la página siguiente y el indicador dice página 2 de 6', async () => {
    await abrirPantalla();
    expect(html().textContent).toContain('Página 1 de 6');

    boton('Siguiente').click();
    const peticion = peticionUnidades();
    expect(peticion.request.params.get('page')).toBe('1');
    peticion.flush(pagina(1));
    await pintar();

    expect(html().textContent).toContain('Página 2 de 6');
    expect(filas()[0].textContent).toContain('MULT-021');
  });

  it('CA-3: en la primera página "anterior" está deshabilitado y en la última, "siguiente"', async () => {
    await abrirPantalla();
    expect(boton('Anterior').disabled).toBe(true);
    expect(boton('Siguiente').disabled).toBe(false);

    await irA(5);                                             // página 6 de 6

    expect(boton('Siguiente').disabled).toBe(true);
    expect(boton('Anterior').disabled).toBe(false);
  });

  it('CA-4: mientras la API no responde muestra "Cargando", sin lista y con los botones bloqueados', async () => {
    iniciar();
    await pintar();

    expect(html().textContent).toContain('Cargando');
    expect(filas().length).toBe(0);
    expect(boton('Anterior').disabled).toBe(true);
    expect(boton('Siguiente').disabled).toBe(true);

    peticionUnidades().flush(pagina(0));                      // cierra la petición pendiente
  });

  it('CA-5: si la API falla muestra un mensaje legible y "Reintentar" vuelve a pedir', async () => {
    iniciar();
    peticionUnidades().error(new ProgressEvent('error'), { status: 0 });
    await pintar();

    expect(html().querySelector('[role="alert"]')?.textContent).toContain('No hay conexión');
    expect(filas().length).toBe(0);

    boton('Reintentar').click();
    peticionUnidades().flush(pagina(0));
    await pintar();
    expect(filas().length).toBe(20);
    expect(html().querySelector('[role="alert"]')?.textContent?.trim()).toBe('');
  });

  it('CA-5: "Reintentar" repite la página que falló, no la primera', async () => {
    await abrirPantalla();
    await irA(1);
    await irA(2);

    boton('Siguiente').click();                               // pide la página índice 3
    peticionUnidades().error(new ProgressEvent('error'), { status: 0 });
    await pintar();

    boton('Reintentar').click();
    const reintento = peticionUnidades();
    expect(reintento.request.params.get('page')).toBe('3');   // no vuelve a la 0
    reintento.flush(pagina(3));
    await pintar();

    expect(html().textContent).toContain('Página 4 de 6');
  });

  it('CA-7: elegir un tipo y un estado pide con esos filtros y vuelve a la página 1', async () => {
    await abrirPantalla();
    await irA(1);
    expect(html().textContent).toContain('Página 2 de 6');

    pildora('Tipo de equipo', 'Multímetro').click();
    let peticion = peticionUnidades();
    expect(peticion.request.params.get('tipoId')).toBe('2');
    expect(peticion.request.params.get('page')).toBe('0');
    peticion.flush({ number: 0, totalElements: 40, content: unidades(20) });
    await pintar();

    pildora('Estado', 'Disponibles').click();
    peticion = peticionUnidades();
    expect(peticion.request.params.get('tipoId')).toBe('2');
    expect(peticion.request.params.get('estado')).toBe('DISPONIBLE');
    expect(peticion.request.params.get('page')).toBe('0');
    peticion.flush({ number: 0, totalElements: 20, content: unidades(20) });
    await pintar();

    expect(html().textContent).toContain('Página 1 de 1');
    expect(filas().length).toBe(20);
  });

  it('CA-8: escribir "multi" hace UNA sola petición, tras la pausa, con ese nombre', async () => {
    await abrirPantalla();
    vi.useFakeTimers();

    const caja = html().querySelector('input[type=search]') as HTMLInputElement;
    for (const texto of ['m', 'mu', 'mul', 'mult', 'multi']) {
      caja.value = texto;
      caja.dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(100);                            // menos de 300 ms entre teclas
    }
    vi.advanceTimersByTime(199);                              // 299 ms desde la última tecla
    http.expectNone((r) => r.url === urlUnidades);            // todavía no pidió nada

    vi.advanceTimersByTime(1);                                // se cumplen los 300 ms
    const peticion = peticionUnidades();                      // exactamente una
    expect(peticion.request.params.get('nombre')).toBe('multi');
    expect(peticion.request.params.get('page')).toBe('0');
    peticion.flush({ number: 0, totalElements: 20, content: unidades(20) });
  });

  it('CA-8: un espacio al final no repite la búsqueda', async () => {
    await abrirPantalla();
    vi.useFakeTimers();

    const caja = html().querySelector('input[type=search]') as HTMLInputElement;
    caja.value = 'multi';
    caja.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    peticionUnidades().flush({ number: 0, totalElements: 20, content: unidades(20) });

    caja.value = 'multi ';                                    // mismo texto + un espacio
    caja.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    http.expectNone((r) => r.url === urlUnidades);
  });

  it('CA-8: escribir solo espacios no lanza ninguna petición', async () => {
    await abrirPantalla();
    vi.useFakeTimers();

    const caja = html().querySelector('input[type=search]') as HTMLInputElement;
    caja.value = '   ';
    caja.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);

    http.expectNone((r) => r.url === urlUnidades);            // el filtro no cambió: nada que pedir
  });

  it('CA-3: "Anterior" vuelve a la página anterior', async () => {
    await abrirPantalla();
    await irA(1);
    expect(html().textContent).toContain('Página 2 de 6');

    boton('Anterior').click();
    const peticion = peticionUnidades();
    expect(peticion.request.params.get('page')).toBe('0');
    peticion.flush(pagina(0));
    await pintar();

    expect(html().textContent).toContain('Página 1 de 6');
    expect(boton('Anterior').disabled).toBe(true);
  });

  it('CA-7: volver a "Todos" quita el filtro de tipo', async () => {
    await abrirPantalla();

    pildora('Tipo de equipo', 'Multímetro').click();
    expect(peticionUnidades().request.params.get('tipoId')).toBe('2');
    // la petición anterior se cancela al pedir otra, así que se responde la nueva
    pildora('Tipo de equipo', 'Todos').click();
    const peticion = peticionUnidades();

    expect(peticion.request.params.has('tipoId')).toBe(false);
    expect(peticion.request.params.get('page')).toBe('0');
    peticion.flush(pagina(0));
  });

  it('al volver a entrar a la pantalla los filtros guardados en el servicio se limpian', async () => {
    await abrirPantalla();
    pildora('Tipo de equipo', 'Multímetro').click();
    peticionUnidades().flush({ number: 0, totalElements: 40, content: unidades(20) });
    await pintar();
    fixture.destroy();                                        // el usuario sale del catálogo

    iniciar();                                                // y vuelve a entrar
    const peticion = peticionUnidades();

    expect(peticion.request.params.has('tipoId')).toBe(false);
    expect(peticion.request.params.has('estado')).toBe(false);
    expect(peticion.request.params.has('nombre')).toBe(false);
    peticion.flush(pagina(0));
  });

  it('un estado que el cliente no conoce se muestra tal cual y no en blanco', async () => {
    const desconocida = { ...unidades(1)[0], estado: 'RETIRADA' as never };
    await abrirPantalla({ number: 0, totalElements: 1, content: [desconocida] });

    expect(filas()[0].textContent).toContain('RETIRADA');
  });

  it('CA-10: sin resultados muestra un mensaje y los dos botones quedan deshabilitados', async () => {
    await abrirPantalla({ number: 0, totalElements: 0, content: [] });

    expect(html().textContent).toContain('Aún no hay equipos en el catálogo');
    expect(filas().length).toBe(0);
    expect(boton('Anterior').disabled).toBe(true);
    expect(boton('Siguiente').disabled).toBe(true);
  });

  it('accesibilidad: la lista tiene nombre, los grupos de píldoras están rotulados y la paginación está nombrada', async () => {
    await abrirPantalla();

    expect(html().querySelector('ul[aria-label="Equipos del catálogo"]')).not.toBeNull();
    expect(html().querySelectorAll('[role="group"][aria-labelledby]').length).toBe(2);
    expect(html().querySelector('label[for="buscar-equipo"]')?.textContent).toContain('Buscar por nombre');
    expect(html().querySelector('nav')?.getAttribute('aria-label')).toBe('Paginación del catálogo');
    expect(html().querySelector('[role="status"]')).not.toBeNull();
  });

  // ── Píldoras de estado y de tipo ──────────────────────────────
  describe('filtros con píldoras', () => {
    it('el usuario ve Todos, Disponibles, Prestados y No disponibles (nada de En revisión ni Fuera de servicio)', async () => {
      await conSesion(['usuario']);
      await abrirPantalla();

      expect(textosPildoras('Estado')).toEqual(['Todos', 'Disponibles', 'Prestados', 'No disponibles']);
    });

    it('el auxiliar ve además En revisión y Fuera de servicio, y no "No disponibles" (el servicio lo rechazaría)', async () => {
      await conSesion(['auxiliar']);
      await abrirPantalla();

      expect(textosPildoras('Estado')).toEqual(
        ['Todos', 'Disponibles', 'Prestados', 'En revisión', 'Fuera de servicio'],
      );
    });

    it('cada píldora de estado lleva ícono además del texto', async () => {
      await conSesion(['auxiliar']);
      await abrirPantalla();

      const botones = Array.from(html().querySelectorAll('[aria-labelledby="grupo-estado"] button'));
      expect(botones.length).toBe(5);
      for (const b of botones) {
        expect(b.querySelector('svg use')?.getAttribute('href')).toMatch(/^#i-/);
        expect(b.textContent!.trim().length).toBeGreaterThan(0);
      }
    });

    it('el usuario envía el valor exacto de cada estado que conoce', async () => {
      await conSesion(['usuario']);
      await abrirPantalla();

      for (const [texto, estado] of [['Disponibles', 'DISPONIBLE'], ['Prestados', 'PRESTADA'], ['No disponibles', 'NO_DISPONIBLE']]) {
        pildora('Estado', texto).click();
        const peticion = peticionUnidades();
        expect(peticion.request.params.get('estado')).toBe(estado);
        expect(peticion.request.params.get('page')).toBe('0');
        peticion.flush(pagina(0));
        await pintar();
      }
    });

    it('el usuario NUNCA envía EN_REVISION ni FUERA_DE_SERVICIO (el servicio respondería 400)', async () => {
      await conSesion(['usuario']);
      await abrirPantalla();
      const catalogo = fixture.componentInstance as unknown as { elegirEstado(e: string): void };

      // Aunque algo intentara pedirlos, la pantalla no manda la petición.
      catalogo.elegirEstado('EN_REVISION');
      catalogo.elegirEstado('FUERA_DE_SERVICIO');
      http.expectNone((r) => r.url === urlUnidades);
      expect(html().textContent).not.toContain('Fuera de servicio');
    });

    it('sin sesión se ofrecen solo los estados del usuario', async () => {
      await abrirPantalla();

      expect(textosPildoras('Estado')).toEqual(['Todos', 'Disponibles', 'Prestados', 'No disponibles']);
    });

    it('el auxiliar envía EN_REVISION y FUERA_DE_SERVICIO exactos', async () => {
      await conSesion(['auxiliar']);
      await abrirPantalla();

      pildora('Estado', 'En revisión').click();
      let peticion = peticionUnidades();
      expect(peticion.request.params.get('estado')).toBe('EN_REVISION');
      peticion.flush(pagina(0));
      await pintar();

      pildora('Estado', 'Fuera de servicio').click();
      peticion = peticionUnidades();
      expect(peticion.request.params.get('estado')).toBe('FUERA_DE_SERVICIO');
      peticion.flush(pagina(0));
    });

    it('solo hay una píldora activa a la vez y la activa lo dice con aria-pressed', async () => {
      await conSesion(['usuario']);
      await abrirPantalla();
      expect(activa('Estado')).toEqual(['Todos']);

      pildora('Estado', 'Prestados').click();
      peticionUnidades().flush(pagina(0));
      await pintar();
      expect(activa('Estado')).toEqual(['Prestados']);
      expect(pildora('Estado', 'Todos').getAttribute('aria-pressed')).toBe('false');

      pildora('Estado', 'Disponibles').click();
      peticionUnidades().flush(pagina(0));
      await pintar();
      expect(activa('Estado')).toEqual(['Disponibles']);

      pildora('Estado', 'Todos').click();
      const peticion = peticionUnidades();
      expect(peticion.request.params.has('estado')).toBe(false);
      peticion.flush(pagina(0));
      await pintar();
      expect(activa('Estado')).toEqual(['Todos']);
    });

    it('elegir un estado desde otra página vuelve a la página 1', async () => {
      await conSesion(['usuario']);
      await abrirPantalla();
      await irA(2);

      pildora('Estado', 'Prestados').click();
      const peticion = peticionUnidades();
      expect(peticion.request.params.get('page')).toBe('0');
      peticion.flush(pagina(0));
    });

    it('volver a pulsar la píldora que ya está activa no repite la consulta', async () => {
      await conSesion(['usuario']);
      await abrirPantalla();

      pildora('Estado', 'Todos').click();
      pildora('Tipo de equipo', 'Todos').click();
      http.expectNone((r) => r.url === urlUnidades);
    });

    it('las píldoras de tipo salen de la lista de tipos y la elegida queda marcada', async () => {
      await abrirPantalla();
      expect(textosPildoras('Tipo de equipo')).toEqual(['Todos', 'Osciloscopio', 'Multímetro']);
      expect(activa('Tipo de equipo')).toEqual(['Todos']);

      pildora('Tipo de equipo', 'Osciloscopio').click();
      const peticion = peticionUnidades();
      expect(peticion.request.params.get('tipoId')).toBe('1');
      peticion.flush(pagina(0));
      await pintar();

      expect(activa('Tipo de equipo')).toEqual(['Osciloscopio']);
    });

    it('si no se pudieron traer los tipos, queda solo "Todos" y el catálogo sigue funcionando', async () => {
      fixture = TestBed.createComponent(Catalogo);
      fixture.detectChanges();
      http.expectOne(urlTipos).flush('', { status: 500, statusText: 'Server Error' });
      peticionUnidades().flush(pagina(0));
      await pintar();

      expect(textosPildoras('Tipo de equipo')).toEqual(['Todos']);
      expect(filas().length).toBe(20);
    });

    it('arriba se ve cuántos equipos hay: "Mostrando X de Y equipos"', async () => {
      await abrirPantalla();

      expect(html().querySelector('.conteo')?.textContent).toContain('Mostrando 20 de 120 equipos');
    });
  });

  // ── Tarjetas ───────────────────────────────────────────────────
  describe('tarjetas', () => {
    it('cada tarjeta muestra ícono del tipo, tipo, inventario y estado con ícono y texto', async () => {
      await conSesion(['usuario']);
      await abrirPantalla({ number: 0, totalElements: 1, content: unidades(1) });

      const tarjeta = filas()[0];
      expect(tarjeta.querySelector('.equipo-icono use')?.getAttribute('href')).toBe('#e-multimetro');
      expect(tarjeta.querySelector('.equipo-tipo')?.textContent).toBe('Multímetro');
      expect(tarjeta.querySelector('.mono')?.textContent).toBe('MULT-001');
      expect(tarjeta.querySelector('.etiqueta--disponible')?.textContent?.trim()).toBe('Disponible');
      expect(tarjeta.querySelector('.etiqueta use')?.getAttribute('href')).toBe('#i-ok');
    });

    it('un tipo sin ícono propio usa el genérico', async () => {
      const raro: Unidad = { ...unidades(1)[0], tipo: { ...TIPOS[0], nombre: 'Soldador' } };
      await abrirPantalla({ number: 0, totalElements: 1, content: [raro] });

      expect(filas()[0].querySelector('.equipo-icono use')?.getAttribute('href')).toBe('#i-equipo');
    });

    it('el botón Solicitar aparece solo si eres usuario Y la unidad está Disponible', async () => {
      const mezcla: Unidad[] = (['DISPONIBLE', 'PRESTADA', 'EN_REVISION', 'FUERA_DE_SERVICIO', 'NO_DISPONIBLE'] as const)
        .map((estado, i) => ({ ...unidades(1, i + 1)[0], estado }));
      await conSesion(['usuario']);
      await abrirPantalla({ number: 0, totalElements: 5, content: mezcla });

      const conBoton = Array.from(filas()).map((f) => f.querySelector('button.principal') !== null);
      expect(conBoton).toEqual([true, false, false, false, false]);
    });

    it('el auxiliar no ve Solicitar ni siquiera en unidades Disponibles', async () => {
      await conSesion(['auxiliar']);
      await abrirPantalla({ number: 0, totalElements: 1, content: unidades(1) });

      expect(filas()[0].querySelector('button')).toBeNull();
    });

    it('mientras carga muestra esqueletos de tarjetas ocultos para el lector de pantalla', async () => {
      iniciar();
      await pintar();

      const esqueletos = html().querySelectorAll('.esqueleto-tarjeta');
      expect(esqueletos.length).toBeGreaterThan(0);
      expect(esqueletos[0].closest('[aria-hidden="true"]')).not.toBeNull();
      peticionUnidades().flush(pagina(0));
      await pintar();
      expect(html().querySelectorAll('.esqueleto-tarjeta').length).toBe(0);
    });

    it('un error se ve como aviso con el mensaje y el botón Reintentar', async () => {
      iniciar();
      peticionUnidades().error(new ProgressEvent('error'), { status: 0 });
      await pintar();

      expect(html().querySelector('[role="alert"] .aviso--error')?.textContent).toContain('No hay conexión');
      expect(boton('Reintentar')).toBeTruthy();
      expect(html().querySelectorAll('.esqueleto-tarjeta').length).toBe(0);
    });
  });

  // ── Vista de lista (solo auxiliar) ─────────────────────────────
  describe('vista de lista', () => {
    const conmutador = (texto: string) =>
      Array.from(html().querySelectorAll('[aria-label="Forma de ver los equipos"] button'))
        .find((b) => b.textContent?.includes(texto)) as HTMLButtonElement;

    it('el usuario no ve el conmutador: siempre son tarjetas', async () => {
      await conSesion(['usuario']);
      await abrirPantalla();

      expect(html().querySelector('[aria-label="Forma de ver los equipos"]')).toBeNull();
      expect(html().querySelector('table')).toBeNull();
    });

    it('el auxiliar empieza en tarjetas y puede pasar a una tabla accesible y volver', async () => {
      await conSesion(['auxiliar']);
      await abrirPantalla();
      expect(conmutador('Tarjetas').getAttribute('aria-pressed')).toBe('true');
      expect(html().querySelector('table')).toBeNull();

      conmutador('Lista').click();
      await pintar();
      expect(conmutador('Lista').getAttribute('aria-pressed')).toBe('true');
      expect(conmutador('Tarjetas').getAttribute('aria-pressed')).toBe('false');
      expect(filasTabla().length).toBe(20);
      expect(html().querySelector('caption')?.textContent).toContain('Equipos del catálogo');
      expect(html().querySelectorAll('th[scope="col"]').length).toBe(3);
      expect(filasTabla()[0].textContent).toContain('MULT-001');
      expect(filasTabla()[0].textContent).toContain('Disponible');

      conmutador('Tarjetas').click();
      await pintar();
      expect(filas().length).toBe(20);
      expect(html().querySelector('table')).toBeNull();
    });
  });

  // ── Quitar filtros ─────────────────────────────────────────────
  describe('quitar filtros', () => {
    it('sin resultados y con filtros: muestra el mensaje cordial y "Quitar filtros" limpia estado, tipo y búsqueda', async () => {
      await conSesion(['usuario']);
      await abrirPantalla();

      pildora('Estado', 'Prestados').click();
      peticionUnidades().flush(pagina(0));
      await pintar();
      pildora('Tipo de equipo', 'Osciloscopio').click();
      peticionUnidades().flush(pagina(0));
      await pintar();

      vi.useFakeTimers();
      const caja = html().querySelector('input[type=search]') as HTMLInputElement;
      caja.value = 'zzz';
      caja.dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(300);
      const vacia = peticionUnidades();
      expect(vacia.request.params.get('nombre')).toBe('zzz');
      vacia.flush({ number: 0, totalElements: 0, content: [] });
      vi.useRealTimers();
      await pintar();

      expect(html().querySelector('.estado-vacio')?.textContent).toContain('No encontramos equipos con esos filtros.');
      expect(html().querySelector('.estado-vacio use')?.getAttribute('href')).toBe('#arte-vacio');

      boton('Quitar filtros').click();
      const peticion = peticionUnidades();
      expect(peticion.request.params.has('estado')).toBe(false);
      expect(peticion.request.params.has('tipoId')).toBe(false);
      expect(peticion.request.params.has('nombre')).toBe(false);
      expect(peticion.request.params.get('page')).toBe('0');
      peticion.flush(pagina(0));
      await pintar();

      expect(caja.value).toBe('');
      expect(activa('Estado')).toEqual(['Todos']);
      expect(activa('Tipo de equipo')).toEqual(['Todos']);
      expect(filas().length).toBe(20);
    });

    it('con resultados y algún filtro, "Quitar filtros" también está junto al conteo; sin filtros no aparece', async () => {
      await abrirPantalla();
      expect(Array.from(html().querySelectorAll('button')).some((b) => b.textContent?.includes('Quitar filtros'))).toBe(false);

      pildora('Estado', 'Prestados').click();
      peticionUnidades().flush(pagina(0));
      await pintar();

      boton('Quitar filtros').click();
      expect(peticionUnidades().request.params.has('estado')).toBe(false);
      http.match((r) => r.url === urlUnidades).forEach((r) => r.flush(pagina(0)));
    });

    it('tras quitar los filtros se puede volver a buscar el mismo texto', async () => {
      await abrirPantalla();
      vi.useFakeTimers();
      const caja = html().querySelector('input[type=search]') as HTMLInputElement;
      caja.value = 'multi';
      caja.dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(300);
      peticionUnidades().flush(pagina(0));
      fixture.detectChanges();                                // con el reloj simulado no se espera a whenStable

      boton('Quitar filtros').click();
      peticionUnidades().flush(pagina(0));
      vi.advanceTimersByTime(300);                            // la pausa de la búsqueda que se canceló no pide nada
      http.expectNone((r) => r.url === urlUnidades);

      caja.value = 'multi';
      caja.dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(300);
      const peticion = peticionUnidades();
      expect(peticion.request.params.get('nombre')).toBe('multi');
      peticion.flush(pagina(0));
    });
  });

  // ── Actualización automática: la pantalla la enciende al abrirse y la apaga al cerrarse ──
  it('al abrir la pantalla enciende la actualización y al salir la apaga (SCRUM-39 CA-4)', async () => {
    const servicio = TestBed.inject(CatalogoService);
    const encender = vi.spyOn(servicio, 'iniciarActualizacion');
    const apagar = vi.spyOn(servicio, 'detenerActualizacion');

    await abrirPantalla();
    expect(encender).toHaveBeenCalledTimes(1);
    const antes = apagar.mock.calls.length;   // encender ya limpia un temporizador anterior

    fixture.destroy();                        // la persona cambia de pantalla
    expect(apagar.mock.calls.length).toBe(antes + 1);
  });

  it('la actualización automática cambia los datos sin mostrar esqueletos ni quitar las tarjetas', () => {
    vi.useFakeTimers();                                       // antes de abrir: así el temporizador del servicio es simulado
    iniciar();
    peticionUnidades().flush(pagina(0));
    fixture.detectChanges();
    expect(filas().length).toBe(20);

    vi.advanceTimersByTime(2000);
    const refresco = peticionUnidades();
    fixture.detectChanges();
    expect(filas().length).toBe(20);                          // sigue la lista mientras se consulta
    expect(html().querySelectorAll('.esqueleto-tarjeta').length).toBe(0);

    refresco.flush({ number: 0, totalElements: 120, content: unidades(20).map((u) => ({ ...u, estado: 'PRESTADA' as const })) });
    fixture.detectChanges();
    expect(filas()[0].textContent).toContain('Prestada');
    expect(html().querySelectorAll('.esqueleto-tarjeta').length).toBe(0);
  });

  // ── Solicitar una unidad (SCRUM-35) ──────────────────────────
  describe('solicitar', () => {
    const urlPrestamos = `${environment.prestamosApiUrl}/prestamos`;
    const PRESTADA: Unidad = { ...unidades(1, 99)[0], estado: 'PRESTADA' };
    const SOLICITADO: Prestamo = {
      id: 7, unidadId: 1, tipoId: 2, solicitanteId: 'sub-ana', estado: 'SOLICITADO',
      duracionAplicadaDias: 7, fechaSolicitud: '2026-12-01', fechaDevolucionPrevista: '2026-12-08',
    };
    // Todo el texto de las regiones de alerta (la del catálogo y la de la solicitud).
    const alertas = () =>
      Array.from(html().querySelectorAll('[role="alert"]')).map((e) => e.textContent).join(' ');
    const botonesSolicitar = () =>
      Array.from(html().querySelectorAll('button')).filter((b) => b.textContent?.includes('Solicitar'));

    it('SCRUM-35 CA-1: el usuario ve un botón Solicitar en cada unidad disponible y ninguno en las demás', async () => {
      await conSesion(['usuario']);
      await abrirPantalla({ number: 0, totalElements: 3, content: [...unidades(2), PRESTADA] });

      expect(botonesSolicitar().length).toBe(2);
      expect(filas()[2].querySelector('button')).toBeNull();
      expect(filas()[2].textContent).toContain('Prestada');
    });

    it('accesibilidad: cada botón dice a qué unidad se refiere', async () => {
      await conSesion(['usuario']);
      await abrirPantalla({ number: 0, totalElements: 1, content: unidades(1) });

      expect(botonesSolicitar()[0].getAttribute('aria-label')).toBe('Solicitar MULT-001');
    });

    it('el auxiliar no ve botones de solicitar (el servicio le respondería 403)', async () => {
      await conSesion(['auxiliar']);
      await abrirPantalla();

      expect(botonesSolicitar().length).toBe(0);
    });

    it('sin sesión tampoco hay botones', async () => {
      await abrirPantalla();

      expect(botonesSolicitar().length).toBe(0);
    });

    it('SCRUM-35 CA-1: al pulsar Solicitar manda la unidad y muestra la fecha de devolución que respondió el servicio', async () => {
      await conSesion(['usuario']);
      await abrirPantalla({ number: 0, totalElements: 1, content: unidades(1) });

      botonesSolicitar()[0].click();
      const peticion = http.expectOne(urlPrestamos);
      expect(peticion.request.method).toBe('POST');
      expect(peticion.request.body).toEqual({ unidadId: 1 });
      peticion.flush(SOLICITADO, { status: 201, statusText: 'Created' });
      await pintar();

      expect(html().textContent).toContain('Solicitud de MULT-001 registrada');
      expect(html().textContent).toContain('08/12/2026');
    });

    // La confirmación de una solicitud es de la lista que se estaba mirando: al pasar a otro filtro o
    // búsqueda deja de tener sentido y no debe quedarse pegada arriba.
    describe('la confirmación no sobrevive a un cambio de filtros', () => {
      const CONFIRMACION = 'Solicitud de MULT-001 registrada';

      async function conSolicitudRegistrada() {
        await conSesion(['usuario']);
        await abrirPantalla({ number: 0, totalElements: 1, content: unidades(1) });
        botonesSolicitar()[0].click();
        http.expectOne(urlPrestamos).flush(SOLICITADO, { status: 201, statusText: 'Created' });
        await pintar();
        expect(html().textContent).toContain(CONFIRMACION);   // punto de partida
      }

      it('al elegir otro estado', async () => {
        await conSolicitudRegistrada();

        pildora('Estado', 'Prestados').click();
        peticionUnidades().flush(pagina(0));
        await pintar();

        expect(html().textContent).not.toContain(CONFIRMACION);
      });

      it('al elegir otro tipo', async () => {
        await conSolicitudRegistrada();

        pildora('Tipo de equipo', 'Osciloscopio').click();
        peticionUnidades().flush(pagina(0));
        await pintar();

        expect(html().textContent).not.toContain(CONFIRMACION);
      });

      it('al buscar por nombre', async () => {
        await conSolicitudRegistrada();

        vi.useFakeTimers();
        const caja = html().querySelector('input[type=search]') as HTMLInputElement;
        caja.value = 'multi';
        caja.dispatchEvent(new Event('input'));
        vi.advanceTimersByTime(300);
        peticionUnidades().flush(pagina(0));
        vi.useRealTimers();
        await pintar();

        expect(html().textContent).not.toContain(CONFIRMACION);
      });

      it('al pulsar Quitar filtros', async () => {
        await conSolicitudRegistrada();
        pildora('Estado', 'Prestados').click();           // este cambio ya la quita; se vuelve a solicitar abajo
        peticionUnidades().flush(pagina(0));
        await pintar();
        botonesSolicitar()[0].click();
        http.expectOne(urlPrestamos).flush(SOLICITADO, { status: 201, statusText: 'Created' });
        await pintar();
        expect(html().textContent).toContain(CONFIRMACION);

        boton('Quitar filtros').click();
        peticionUnidades().flush(pagina(0));
        await pintar();

        expect(html().textContent).not.toContain(CONFIRMACION);
      });

      it('pulsar la píldora que ya está activa no la quita (no cambió nada)', async () => {
        await conSolicitudRegistrada();

        pildora('Estado', 'Todos').click();                // ya estaba activa: no hay petición

        await pintar();
        expect(html().textContent).toContain(CONFIRMACION);
      });
    });

    it('mientras se envía, avisa y marca los botones como no disponibles sin quitarles el foco', async () => {
      await conSesion(['usuario']);
      await abrirPantalla({ number: 0, totalElements: 2, content: unidades(2) });

      botonesSolicitar()[0].click();
      await pintar();

      expect(html().textContent).toContain('Enviando solicitud');
      expect(botonesSolicitar().every((b) => b.getAttribute('aria-disabled') === 'true')).toBe(true);
      http.expectOne(urlPrestamos).flush(SOLICITADO, { status: 201, statusText: 'Created' });
    });

    it('si se pulsa otra unidad mientras hay una solicitud en curso, se manda una sola y el aviso nombra la primera', async () => {
      await conSesion(['usuario']);
      await abrirPantalla({ number: 0, totalElements: 2, content: unidades(2) });

      botonesSolicitar()[0].click();
      botonesSolicitar()[1].click();           // el servicio la ignora: ya hay una en curso
      const peticion = http.expectOne(urlPrestamos);   // falla si salieron dos
      expect(peticion.request.body).toEqual({ unidadId: 1 });
      peticion.flush(SOLICITADO, { status: 201, statusText: 'Created' });
      await pintar();

      expect(html().textContent).toContain('Solicitud de MULT-001 registrada');
      expect(html().textContent).not.toContain('MULT-002 registrada');
    });

    it('accesibilidad: el botón pulsado no pierde el foco mientras se envía', async () => {
      await conSesion(['usuario']);
      await abrirPantalla({ number: 0, totalElements: 1, content: unidades(1) });

      const pulsado = botonesSolicitar()[0];
      pulsado.focus();
      pulsado.click();
      await pintar();

      expect(document.activeElement).toBe(pulsado);
      http.expectOne(urlPrestamos).flush(SOLICITADO, { status: 201, statusText: 'Created' });
    });

    it('SCRUM-35 CA-2: si el servicio responde 409 muestra su mensaje y la lista del catálogo no cambia', async () => {
      await conSesion(['usuario']);
      await abrirPantalla({ number: 0, totalElements: 2, content: unidades(2) });

      botonesSolicitar()[0].click();
      http.expectOne(urlPrestamos).flush(
        { status: 409, mensaje: 'Se alcanzó el tope de 3 unidades prestadas a la vez. Devuelve una para solicitar otra.' },
        { status: 409, statusText: 'Conflict' },
      );
      await pintar();

      expect(alertas()).toContain('Se alcanzó el tope de 3 unidades');
      expect(html().textContent).not.toContain('Solicitud de');
      expect(filas().length).toBe(2);
    });

    it('SCRUM-35 CA-3: si queda pendiente de autorización, el aviso lo dice con la fecha prevista', async () => {
      await conSesion(['usuario']);
      await abrirPantalla({ number: 0, totalElements: 1, content: unidades(1) });

      botonesSolicitar()[0].click();
      http.expectOne(urlPrestamos).flush(
        { ...SOLICITADO, estado: 'PENDIENTE_AUTORIZACION', fechaDevolucionPrevista: '2026-12-04' },
        { status: 201, statusText: 'Created' },
      );
      await pintar();

      expect(html().textContent).toContain('Tu solicitud de MULT-001 espera la autorización del auxiliar');
      expect(html().textContent).toContain('04/12/2026');
      expect(html().textContent).not.toContain('Solicitud de');
    });

    it('SCRUM-35 CA-5: si el servicio no responde, muestra un mensaje legible', async () => {
      await conSesion(['usuario']);
      await abrirPantalla({ number: 0, totalElements: 1, content: unidades(1) });

      botonesSolicitar()[0].click();
      http.expectOne(urlPrestamos).error(new ProgressEvent('error'));
      await pintar();

      expect(alertas()).toContain('No hay conexión con el servicio de préstamos');
    });

    it('si se sale y se vuelve antes de la respuesta, el aviso sigue nombrando la unidad', async () => {
      await conSesion(['usuario']);
      await abrirPantalla({ number: 0, totalElements: 1, content: unidades(1) });
      botonesSolicitar()[0].click();
      const peticion = http.expectOne(urlPrestamos);

      fixture.destroy();                                       // la persona se va a otra pantalla
      await abrirPantalla();                                   // y vuelve antes de que responda
      peticion.flush(SOLICITADO, { status: 201, statusText: 'Created' });
      await pintar();

      expect(html().textContent).toContain('Solicitud de MULT-001 registrada');
    });

    it('al volver a la pantalla no queda la confirmación de una solicitud anterior', async () => {
      await conSesion(['usuario']);
      const prestamos = TestBed.inject(PrestamosService);
      prestamos.solicitar(1);
      http.expectOne(urlPrestamos).flush(SOLICITADO, { status: 201, statusText: 'Created' });

      await abrirPantalla();

      expect(html().textContent).not.toContain('Solicitud de');
    });
  });
});

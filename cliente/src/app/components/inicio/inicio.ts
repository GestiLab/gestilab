import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../auth/auth-service';
import { OPCIONES_MENU } from '../../auth/roles';
import { Icono } from '../icono/icono';
import { PANTALLAS } from '../../models/pantallas';

// Pantalla pública: a ella vuelve la persona al cerrar sesión (CA-7).
// Sin sesión da la bienvenida y explica en tres pasos cómo se usa; con sesión ofrece atajos a lo suyo.
@Component({
  selector: 'app-inicio',
  imports: [RouterLink, Icono],
  styles: [`
    .hero { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, .85fr); gap: var(--s-6); align-items: center; padding: var(--s-6) 0 var(--s-4); }
    .hero h2 { font-size: clamp(2.1rem, 1.4rem + 3vw, 3.4rem); }
    .hero .lead { font-size: var(--t-lg); color: var(--c-tinta-suave); max-width: 46ch; }
    .hero .acciones { display: flex; flex-wrap: wrap; gap: var(--s-3); margin-top: var(--s-5); }
    .arte { max-width: 340px; width: 100%; justify-self: center; }
    .arte svg { width: 100%; height: auto; }
    .pasos { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--s-4); margin: var(--s-6) 0 0; padding: 0; list-style: none; counter-reset: paso; }
    .pasos li { counter-increment: paso; padding: var(--s-5); }
    .pasos li::before {
      content: counter(paso); display: grid; place-items: center; width: 32px; height: 32px; margin-bottom: var(--s-3);
      border-radius: 50%; background: var(--c-marca-media); color: var(--c-marca-texto); font-weight: 700; font-size: var(--t-sm);
    }
    .pasos h3 { font-size: var(--t-base); margin-bottom: var(--s-1); }
    .pasos p { margin: 0; color: var(--c-tinta-suave); font-size: var(--t-sm); }
    .subtitulo { margin: var(--s-6) 0 0; font-size: var(--t-lg); }
    .atajos { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: var(--s-4); margin: var(--s-5) 0 0; padding: 0; list-style: none; }
    .atajo { display: flex; flex-direction: column; gap: var(--s-2); height: 100%; color: inherit; text-decoration: none; }
    .atajo .icono { width: 2.4rem; height: 2.4rem; padding: .55rem; border-radius: var(--r-md); background: var(--c-marca-suave); color: var(--c-marca-texto); }
    .atajo strong { font-size: var(--t-lg); color: var(--c-titulo); }
    .atajo span { color: var(--c-tinta-suave); font-size: var(--t-sm); }
    @media (max-width: 899px) {
      .hero { grid-template-columns: 1fr; padding-top: var(--s-3); }
      .arte { max-width: 150px; order: -1; justify-self: start; }
      .pasos { grid-template-columns: 1fr; }
    }
  `],
  template: `
    <section aria-labelledby="titulo-inicio">
      @if (auth.autenticado()) {
        <div class="hero hero--sesion">
          <div>
            <h2 id="titulo-inicio">{{ saludo }}, {{ auth.usuario() }}</h2>
            <p class="lead">{{ mensajeDelRol() }}</p>
            @if (principal(); as destino) {
              <div class="acciones">
                <a class="boton principal" [routerLink]="destino.ruta">
                  <app-icono [nombre]="pantalla(destino.ruta).icono" />{{ destino.texto }}
                </a>
              </div>
            }
          </div>
          <div class="arte" aria-hidden="true">
            <svg viewBox="0 0 160 130" focusable="false"><use href="#arte-vacio" /></svg>
          </div>
        </div>

        @if (otros().length > 0) {
          <h3 class="subtitulo">Accesos rápidos</h3>
          <ul class="atajos">
            @for (opcion of otros(); track opcion.ruta) {
              <li>
                <a class="tarjeta tarjeta--elevable atajo" [routerLink]="opcion.ruta">
                  <app-icono [nombre]="pantalla(opcion.ruta).icono" />
                  <strong>{{ opcion.texto }}</strong>
                  <span>{{ pantalla(opcion.ruta).descripcion }}</span>
                </a>
              </li>
            }
          </ul>
        }
      } @else {
        <div class="hero">
          <div>
            <h2 id="titulo-inicio">Bienvenido a GestiLab</h2>
            <p class="lead">
              Plataforma de préstamo de equipos del laboratorio. Consulta la disponibilidad, solicita equipos
              y haz seguimiento a tus préstamos en un solo lugar. Inicia sesión para continuar.
            </p>
            <div class="acciones">
              <button type="button" class="principal" (click)="auth.entrar()">Iniciar sesión</button>
            </div>
          </div>
          <div class="arte" aria-hidden="true">
            <svg viewBox="0 0 160 130" focusable="false"><use href="#arte-vacio" /></svg>
          </div>
        </div>

        <ol class="pasos">
          <li class="tarjeta">
            <h3>Inicia sesión</h3>
            <p>Tu rol define las pantallas y las acciones disponibles para ti.</p>
          </li>
          <li class="tarjeta">
            <h3>Consulta la disponibilidad</h3>
            <p>Filtra por tipo de equipo o por estado y revisa qué está disponible.</p>
          </li>
          <li class="tarjeta">
            <h3>Solicita y haz seguimiento</h3>
            <p>Conoce la fecha de devolución y si el préstamo requiere autorización.</p>
          </li>
        </ol>
      }
    </section>
  `,
})
export class Inicio {
  protected readonly auth = inject(AuthService);

  // Saludo según la hora de quien abre la página.
  protected readonly saludo = (() => {
    const hora = new Date().getHours();
    return hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  })();

  // Los atajos son las mismas opciones del menú del rol (no se repiten los permisos aquí).
  private readonly atajos = computed(() => {
    const rol = this.auth.rol();
    return OPCIONES_MENU.filter(opcion => rol !== null && opcion.roles.includes(rol));
  });

  // Lo que casi siempre se viene a hacer según el rol va destacado; el resto, como atajos.
  // Solo se destaca una opción que el rol realmente tenga (los permisos siguen en auth/roles.ts).
  private static readonly DESTACADA: Record<string, string> = { usuario: '/catalogo', auxiliar: '/auxiliar' };
  protected readonly principal = computed(() => {
    const opciones = this.atajos();
    const ruta = Inicio.DESTACADA[this.auth.rol() ?? ''];
    return opciones.find(opcion => opcion.ruta === ruta) ?? opciones[0] ?? null;
  });
  protected readonly otros = computed(() => this.atajos().filter(opcion => opcion.ruta !== this.principal()?.ruta));

  protected readonly mensajeDelRol = computed(() => {
    switch (this.auth.rol()) {
      case 'usuario': return 'Consulta la disponibilidad de los equipos del laboratorio, solicita el que necesites y haz seguimiento a tus préstamos.';
      case 'auxiliar': return 'Gestiona las solicitudes, entregas y devoluciones de equipos y supervisa los préstamos con retraso.';
      default: return 'Tu cuenta aún no tiene un rol asignado. Solicita a la administración del laboratorio que lo configure.';
    }
  });

  protected pantalla(ruta: string) {
    return PANTALLAS[ruta] ?? { icono: 'i-equipo', descripcion: '' };
  }
}

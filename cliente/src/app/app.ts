import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './auth/auth-service';
import { OPCIONES_MENU } from './auth/roles';
import { Icono } from './components/icono/icono';
import { PANTALLAS, PANTALLA_INICIO } from './models/pantallas';
import { TemaService } from './services/tema.service';

// Estructura de toda la app: lateral con la marca y el menú (en el celular pasa a ser una barra
// inferior), cabecera con la sesión y el modo nocturno, y el contenido de cada pantalla.
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icono],
  styles: [`
    :host { display: block; min-height: 100vh; }
    .saltar { position: absolute; left: -9999px; }
    .saltar:focus { left: var(--s-4); top: var(--s-4); z-index: 50; background: var(--c-superficie); padding: var(--s-2) var(--s-4); }

    .app { display: grid; grid-template-columns: 272px minmax(0, 1fr); min-height: 100vh; }

    /* ── Lateral (escritorio) ── */
    .lateral {
      position: sticky; top: 0; height: 100vh; display: flex; flex-direction: column; gap: var(--s-5);
      padding: var(--s-5) var(--s-4); background: var(--c-superficie); border-right: 1px solid var(--c-linea);
    }
    .marca { display: flex; align-items: center; gap: var(--s-3); margin: 0; padding: 0 var(--s-3); font-size: 1.35rem; letter-spacing: -0.02em; }
    .marca .logo { width: 40px; height: 40px; fill: none; stroke: none; }
    .marca small { display: block; font-size: var(--t-xs); font-weight: 500; letter-spacing: 0; color: var(--c-tinta-suave); line-height: 1.2; }
    nav ul { display: flex; flex-direction: column; gap: var(--s-1); list-style: none; margin: 0; padding: 0; }
    nav a {
      display: flex; align-items: center; gap: var(--s-3); min-height: var(--objetivo-min); padding: .6rem var(--s-4);
      border-radius: var(--r-pill); font-weight: 600; font-size: var(--t-sm); color: var(--c-tinta); text-decoration: none;
      transition: background var(--mov);
    }
    nav a:hover { background: var(--c-marca-suave); }
    nav a.activa { background: var(--c-marca); color: var(--c-fondo); }
    .pie { margin: auto 0 0; padding: 0 var(--s-3); font-size: var(--t-xs); color: var(--c-tinta-suave); }

    /* ── Columna principal ── */
    .columna { min-width: 0; display: flex; flex-direction: column; }
    .barra {
      display: flex; flex-wrap: wrap; gap: var(--s-3); align-items: center; justify-content: flex-end;
      padding: var(--s-4) var(--s-6);
    }
    .sesion-texto { display: flex; align-items: center; gap: var(--s-2); margin: 0 auto 0 0; font-size: var(--t-sm); color: var(--c-tinta-suave); }
    .sesion-texto strong { color: var(--c-tinta); }
    .sesion-texto .icono { width: 2rem; height: 2rem; padding: .35rem; border-radius: 50%; background: var(--c-marca-media); color: var(--c-marca-texto); }
    .tema { order: 2; padding: 0; width: var(--objetivo-min); }
    .barra button.sesion { order: 3; }
    main { padding: var(--s-2) var(--s-6) var(--s-8); width: 100%; max-width: 1180px; margin: 0 auto; }
    .avisos { padding: 0 var(--s-6); }
    .avisos:empty { display: none; }

    /* ── Celular y tableta: la marca va arriba, el menú abajo ── */
    @media (max-width: 899px) {
      .app { display: block; }
      .lateral {
        position: static; height: auto; padding: 0; background: transparent; border: 0; display: block;
      }
      .marca { position: fixed; top: 0; left: 0; z-index: 20; height: 64px; padding: 0 var(--s-4); }
      .marca small { display: none; }
      .pie { display: none; }
      nav {
        position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; background: var(--c-superficie);
        border-top: 1px solid var(--c-linea); padding: var(--s-1) var(--s-2) calc(var(--s-1) + env(safe-area-inset-bottom));
        box-shadow: 0 -6px 20px rgba(13, 79, 79, .08);
      }
      nav ul { flex-direction: row; gap: 0; overflow-x: auto; scrollbar-width: none; }
      nav li { flex: 1 0 62px; }
      nav a { flex-direction: column; gap: 2px; justify-content: center; padding: .4rem .25rem; font-size: .72rem; text-align: center; line-height: 1.15; border-radius: var(--r-md); }
      nav a.activa { background: var(--c-marca-suave); color: var(--c-marca-texto); }
      .barra { padding: 0 var(--s-4) 0 150px; min-height: 64px; justify-content: flex-end; gap: var(--s-2); }
      .sesion-texto { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
      .barra button.sesion span { display: none; }
      .barra button.sesion { padding: 0; width: var(--objetivo-min); }
      /* Sin sesión, Inicio ya trae su propio botón grande: aquí se oculta para no repetirlo ni apretar la cabecera */
      .barra button.sesion.principal { display: none; }
      main { padding: var(--s-3) var(--s-4) 7rem; }
      .avisos { padding: 0 var(--s-4); }
    }
  `],
  template: `
    <a class="saltar" href="#contenido">Saltar al contenido</a>

    <div class="app">
      <aside class="lateral">
        <h1 class="marca">
          <svg class="logo" aria-hidden="true" focusable="false"><use href="#logo" /></svg>
          <span>GestiLab<small>Préstamo de equipos</small></span>
        </h1>

        <nav aria-label="Principal">
          <ul>
            <li>
              <a routerLink="/" routerLinkActive="activa" [routerLinkActiveOptions]="{ exact: true }">
                <app-icono [nombre]="inicioIcono" /><span>Inicio</span>
              </a>
            </li>
            @for (opcion of opciones(); track opcion.ruta) {
              <li>
                <a [routerLink]="opcion.ruta" routerLinkActive="activa">
                  <app-icono [nombre]="icono(opcion.ruta)" /><span>{{ opcion.texto }}</span>
                </a>
              </li>
            }
          </ul>
        </nav>

        <p class="pie">TEDE-SOFT · Laboratorio</p>
      </aside>

      <div class="columna">
        <header class="barra">
          @if (auth.autenticado()) {
            <p class="sesion-texto">
              <app-icono nombre="i-usuario" />
              <span>Sesión de <strong>{{ auth.usuario() }}</strong>, rol {{ auth.rol() ?? 'sin rol' }}</span>
            </p>
            <button type="button" class="sesion" (click)="auth.salir()">
              <app-icono nombre="i-salir" /><span>Cerrar sesión</span>
            </button>
          } @else {
            <button type="button" class="sesion principal" (click)="auth.entrar()">
              <app-icono nombre="i-entrar" /><span>Iniciar sesión</span>
            </button>
          }
          <button type="button" class="tema" aria-label="Modo nocturno" [attr.aria-pressed]="tema.oscuro()" (click)="tema.alternar()">
            <app-icono [nombre]="tema.oscuro() ? 'i-sol' : 'i-luna'" />
          </button>
        </header>

        <!-- Región siempre presente para que el lector de pantalla anuncie los avisos -->
        <div role="alert" class="avisos">
          @if (auth.sesionVencida()) {
            <p class="aviso aviso--atencion">
              <app-icono nombre="i-alerta" />
              <span>Tu sesión venció o fue rechazada. Inicia sesión de nuevo para continuar.</span>
            </p>
          }
          @if (auth.sinConexion()) {
            <p class="aviso aviso--error">
              <app-icono nombre="i-alerta" />
              <span>No se pudo contactar al servicio de inicio de sesión. Intenta de nuevo más tarde.</span>
            </p>
          }
        </div>

        <main id="contenido">
          <router-outlet />
        </main>
      </div>
    </div>
  `,
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly tema = inject(TemaService);
  protected readonly inicioIcono = PANTALLA_INICIO.icono;

  // CA-5: solo las opciones del rol de la persona. Se recalcula sola al entrar o salir.
  protected readonly opciones = computed(() => {
    const rol = this.auth.rol();
    return OPCIONES_MENU.filter(opcion => rol !== null && opcion.roles.includes(rol));
  });

  protected icono(ruta: string): string {
    return PANTALLAS[ruta]?.icono ?? 'i-equipo';
  }
}

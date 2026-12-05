import { Routes } from '@angular/router';
import { AdminTipos } from './components/admin-tipos/admin-tipos';
import { AdminUnidades } from './components/admin-unidades/admin-unidades';
import { Auxiliar } from './components/auxiliar/auxiliar';
import { Catalogo } from './components/catalogo/catalogo';
import { Inicio } from './components/inicio/inicio';
import { MisPrestamos } from './components/mis-prestamos/mis-prestamos';
import { Retrasos } from './components/retrasos/retrasos';
import { rolPermitido } from './auth/rol-permitido';
import { sesionIniciada } from './auth/sesion-iniciada';
import {
  ROLES_ADMINISTRACION,
  ROLES_AUXILIAR,
  ROLES_CATALOGO,
  ROLES_MIS_PRESTAMOS,
  ROLES_RETRASOS,
} from './auth/roles';

// Cada pantalla agrega aquí su ruta cuando se construye.
// `title` es lo que aparece en la pestaña del navegador.
// La raíz es pública (CA-7); las demás exigen sesión (CA-4) y el rol que declaran (CA-5).
export const routes: Routes = [
  { path: '', component: Inicio, title: 'Inicio · GestiLab', pathMatch: 'full' },
  {
    path: 'catalogo',
    component: Catalogo,
    title: 'Catálogo de equipos · GestiLab',
    canActivate: [sesionIniciada, rolPermitido],
    data: { roles: ROLES_CATALOGO },
  },
  {
    path: 'mis-prestamos',
    component: MisPrestamos,
    title: 'Mis préstamos · GestiLab',
    canActivate: [sesionIniciada, rolPermitido],
    data: { roles: ROLES_MIS_PRESTAMOS },
  },
  {
    path: 'auxiliar',
    component: Auxiliar,
    title: 'Atender préstamos · GestiLab',
    canActivate: [sesionIniciada, rolPermitido],
    data: { roles: ROLES_AUXILIAR },
  },
  {
    path: 'retrasos',
    component: Retrasos,
    title: 'Préstamos retrasados · GestiLab',
    canActivate: [sesionIniciada, rolPermitido],
    data: { roles: ROLES_RETRASOS },
  },
  {
    path: 'admin/tipos',
    component: AdminTipos,
    title: 'Tipos de equipo · GestiLab',
    canActivate: [sesionIniciada, rolPermitido],
    data: { roles: ROLES_ADMINISTRACION },
  },
  {
    path: 'admin/unidades',
    component: AdminUnidades,
    title: 'Unidades · GestiLab',
    canActivate: [sesionIniciada, rolPermitido],
    data: { roles: ROLES_ADMINISTRACION },
  },
];

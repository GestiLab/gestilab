// Los dos roles del realm gestilab. El texto debe ser idéntico al del realm.
export type Rol = 'usuario' | 'auxiliar';

// Qué roles pueden entrar a cada pantalla o hacer cada acción. Menú, rutas y botones leen de aquí,
// así no se escribe el permiso en dos sitios que luego se desincronizan.
export const ROLES_CATALOGO: Rol[] = ['usuario', 'auxiliar'];
export const ROLES_RETRASOS: Rol[] = ['auxiliar'];
export const ROLES_AUXILIAR: Rol[] = ['auxiliar'];
export const ROLES_MIS_PRESTAMOS: Rol[] = ['usuario'];
// Solo el usuario solicita unidades: si el auxiliar lo intentara, el servicio respondería 403.
export const ROLES_SOLICITAR: Rol[] = ['usuario'];
export const ROLES_ADMINISTRACION: Rol[] = ['auxiliar'];

// Una opción del menú: solo la ve quien tenga alguno de sus roles (CA-5).
export interface OpcionMenu {
  texto: string;
  ruta: string;
  roles: Rol[];
}

// Cada pantalla de rol que se construya agrega aquí su opción.
export const OPCIONES_MENU: OpcionMenu[] = [
  { texto: 'Catálogo', ruta: '/catalogo', roles: ROLES_CATALOGO },
  { texto: 'Mis préstamos', ruta: '/mis-prestamos', roles: ROLES_MIS_PRESTAMOS },
  { texto: 'Atender préstamos', ruta: '/auxiliar', roles: ROLES_AUXILIAR },
  { texto: 'Retrasos', ruta: '/retrasos', roles: ROLES_RETRASOS },
  { texto: 'Tipos', ruta: '/admin/tipos', roles: ROLES_ADMINISTRACION },
  { texto: 'Unidades', ruta: '/admin/unidades', roles: ROLES_ADMINISTRACION },
];

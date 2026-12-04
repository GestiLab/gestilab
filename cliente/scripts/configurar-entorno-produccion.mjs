import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const dominiosReservados = [
  'example.com', 'example.net', 'example.org', 'example', 'localhost', 'local',
  'localdomain', 'test', 'invalid', 'onion', 'internal', 'home.arpa',
];

function leerUrl(variables, nombre, ruta) {
  const valor = variables[nombre]?.trim();
  const url = URL.parse(valor ?? '');
  if (!url || !/^https:\/\/[^/]/u.test(valor) || /[\s\\?#]/u.test(valor) ||
      url.username || url.password) {
    throw new Error(`${nombre} debe contener una URL HTTPS válida, sin credenciales, consulta ni fragmento.`);
  }

  const dominio = url.hostname.replace(/\.$/, '');
  const nombreDns = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/u;
  if (dominio.length > 253 || !nombreDns.test(dominio) ||
      dominiosReservados.some((reservado) => dominio === reservado || dominio.endsWith(`.${reservado}`))) {
    throw new Error(`${nombre} debe usar un dominio público de despliegue.`);
  }

  const base = url.pathname.replace(/\/$/, '');
  if (base !== ruta) {
    throw new Error(`${nombre} debe usar la ruta ${ruta}.`);
  }
  return url.origin + base;
}

export function configurarEntorno(variables) {
  return {
    apiUrl: leerUrl(variables, 'GESTILAB_INVENTARIO_API_URL', '/api/v1/inventario-service'),
    prestamosApiUrl: leerUrl(variables, 'GESTILAB_PRESTAMOS_API_URL', '/api/v1/prestamos-service'),
    keycloak: {
      issuer: leerUrl(variables, 'GESTILAB_KEYCLOAK_ISSUER', '/realms/gestilab'),
      clientId: 'gestilab-web',
      requireHttps: true,
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const entorno = configurarEntorno(process.env);
    const destino = new URL('../src/environments/environment.ts', import.meta.url);
    writeFileSync(destino, `export const environment = ${JSON.stringify(entorno, null, 2)};\n`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

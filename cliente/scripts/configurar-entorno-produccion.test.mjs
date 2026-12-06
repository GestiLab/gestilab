import assert from 'node:assert/strict';
import { test } from 'node:test';

import { configurarEntorno } from './configurar-entorno-produccion.mjs';

// Se valida la forma de las URL con texto sintético. Las pruebas no hacen peticiones.
const variables = {
  GESTILAB_INVENTARIO_API_URL: 'https://inventario.gestilab-auditoria.net/api/v1/inventario-service',
  GESTILAB_PRESTAMOS_API_URL: 'https://prestamos.gestilab-auditoria.net/api/v1/prestamos-service',
  GESTILAB_KEYCLOAK_ISSUER: 'https://sesion.gestilab-auditoria.net/realms/gestilab',
};

test('prepara las tres URL requeridas y normaliza una barra final', () => {
  const entorno = configurarEntorno({
    ...variables,
    GESTILAB_KEYCLOAK_ISSUER: variables.GESTILAB_KEYCLOAK_ISSUER + '/',
  });
  assert.deepEqual(entorno, {
    apiUrl: variables.GESTILAB_INVENTARIO_API_URL,
    prestamosApiUrl: variables.GESTILAB_PRESTAMOS_API_URL,
    keycloak: { issuer: variables.GESTILAB_KEYCLOAK_ISSUER, clientId: 'gestilab-web', requireHttps: true },
  });
});

for (const nombre of Object.keys(variables)) {
  test(`exige ${nombre} incluso cuando las demás variables son válidas`, () => {
    assert.throws(() => configurarEntorno({ ...variables, [nombre]: undefined }), new RegExp(nombre));
    assert.throws(() => configurarEntorno({ ...variables, [nombre]: ' ' }), new RegExp(nombre));
  });
}

for (const base of [
  'http://prestamos.gestilab-auditoria.net', 'https://localhost', 'https://127.0.0.1',
  'https://[::1]', 'https://prestamos.example.com', 'https://prestamos.example.org.',
  'https://servidor.test', 'https://servidor', 'https://usuario@servidor.net',
  'https://servidor.net?x=', 'https://servidor.net#', 'https://servidor .net',
  '//servidor.net', 'https:servidor.net', 'https:///servidor.net', 'texto',
]) {
  test(`rechaza la base ${base}`, () => {
    assert.throws(() => configurarEntorno({
      ...variables, GESTILAB_PRESTAMOS_API_URL: base + '/api/v1/prestamos-service',
    }), /GESTILAB_PRESTAMOS_API_URL/);
  });
}

test('rechaza una ruta de API o de realm incompleta', () => {
  assert.throws(() => configurarEntorno({
    ...variables, GESTILAB_INVENTARIO_API_URL: 'https://inventario.gestilab-auditoria.net/api/v1',
  }), /GESTILAB_INVENTARIO_API_URL/);
  assert.throws(() => configurarEntorno({
    ...variables, GESTILAB_KEYCLOAK_ISSUER: 'https://sesion.gestilab-auditoria.net',
  }), /GESTILAB_KEYCLOAK_ISSUER/);
});

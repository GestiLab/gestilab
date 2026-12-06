// Entorno de PRODUCCIÓN (el que usa `ng build`).
// Las direcciones viven aquí y en ningún otro archivo (sin localhost en producción).
// En el despliegue automático (deploy-cliente.yml) pueden sobrescribirse desde variables de GitHub.
export const environment = {
  apiUrl: 'https://inventario-gestilab.example.com/api/v1/inventario-service',
  prestamosApiUrl: 'https://prestamos-gestilab.example.com/api/v1/prestamos-service',
  // Keycloak: el realm y el client público de la aplicación (flujo Authorization Code + PKCE).
  keycloak: {
    issuer: 'https://keycloak-gestilab.example.com/realms/gestilab',
    clientId: 'gestilab-web',
    requireHttps: true,
  },
};

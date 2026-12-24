import type { CapacitorConfig } from '@capacitor/cli';

// La plataforma Android se agrega en el Sprint 4 (`npx cap add android`).
const config: CapacitorConfig = {
  appId: 'pe.rutatecnica.app',
  appName: 'Ruta Técnica',
  webDir: 'dist',
  backgroundColor: '#FDF0E3',
};

export default config;

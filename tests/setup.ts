import { afterEach } from 'vitest';

// En los archivos de pruebas de interfaz se usa `// @vitest-environment jsdom`.
if (typeof document !== 'undefined') {
  await import('@testing-library/jest-dom/vitest');
  const { cleanup } = await import('@testing-library/react');
  afterEach(() => cleanup());
}

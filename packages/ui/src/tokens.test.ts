import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
const componentes = readFileSync(new URL('./componentes.css', import.meta.url), 'utf8');

function token(nombre: string): string {
  const m = new RegExp(`--${nombre}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  if (!m) throw new Error(`No existe el token --${nombre}`);
  return m[1]!;
}

function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contraste(a: string, b: string): number {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return (claro + 0.05) / (oscuro + 0.05);
}

// [texto, fondo] que se usan juntos en la interfaz
const PARES: Array<[string, string]> = [
  ['rt-ink', 'rt-bg'],
  ['rt-ink', 'rt-surface'],
  ['rt-ink-dim', 'rt-bg'],
  ['rt-ink-dim', 'rt-surface'],
  ['rt-ink-dim', 'rt-surface-soft'],
  ['rt-on-primary', 'rt-primary'],
  ['rt-on-primary', 'rt-primary-hover'],
  ['rt-primary', 'rt-surface'],
  ['rt-primary-ink', 'rt-primary-soft'],
  ['rt-success-ink', 'rt-success-soft'],
  ['rt-danger-ink', 'rt-danger-soft'],
  ['rt-danger-ink', 'rt-surface'],
];

describe('tokens de diseño', () => {
  it.each(PARES)('el texto %s sobre %s cumple contraste AA (4.5:1)', (texto, fondo) => {
    expect(contraste(token(texto), token(fondo))).toBeGreaterThanOrEqual(4.5);
  });

  it('el acento brillante no se usa para texto', () => {
    expect(componentes).not.toMatch(/color:\s*var\(--rt-primary-bright\)/);
  });

  it('todo botón tiene al menos 44 px de alto táctil', () => {
    expect(css).toMatch(/--rt-touch:\s*44px/);
    expect(componentes).toMatch(/\.rt-btn\s*\{[^}]*min-height:\s*52px/s);
  });

  it('todas las variables usadas en los componentes están definidas', () => {
    const usadas = new Set(
      [...componentes.matchAll(/var\((--rt-[a-z0-9-]+)\)/g)].map((m) => m[1]!),
    );
    const definidas = new Set([...css.matchAll(/(--rt-[a-z0-9-]+):/g)].map((m) => m[1]!));
    const faltan = [...usadas].filter((u) => !definidas.has(u));
    expect(faltan).toEqual([]);
  });
});

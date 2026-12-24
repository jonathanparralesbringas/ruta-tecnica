// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { CLAVE_DEMO, USUARIOS_DEMO, crearAuthDemo } from '@ruta/core';
import { App } from './App';

async function entrarComo(rol: 'tecnico' | 'supervisor' | 'admin') {
  const u = USUARIOS_DEMO.find((x) => x.perfil.rol === rol)!;
  render(<App servicios={{ auth: crearAuthDemo(localStorage), modo: 'demo' }} />);
  await userEvent.type(await screen.findByLabelText('Correo'), u.email);
  await userEvent.type(screen.getByLabelText('Contraseña'), CLAVE_DEMO);
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
}

describe('Panel · acceso por rol', () => {
  beforeEach(() => localStorage.clear());

  it('deja entrar a un supervisor', async () => {
    await entrarComo('supervisor');
    expect(await screen.findByRole('heading', { name: 'Hola, Lucía' })).toBeInTheDocument();
  });

  it('deja entrar a un administrador', async () => {
    await entrarComo('admin');
    expect(await screen.findByRole('heading', { name: 'Hola, Marco' })).toBeInTheDocument();
  });

  it('no deja usar el panel a un técnico y le indica la app móvil', async () => {
    await entrarComo('tecnico');
    expect(
      await screen.findByRole('heading', { name: 'Este panel es para supervisores' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/app móvil/)).toBeInTheDocument();
  });
});

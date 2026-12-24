// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { CLAVE_DEMO, USUARIOS_DEMO, crearAuthDemo } from '@ruta/core';
import { App } from './App';

const TECNICO = USUARIOS_DEMO[0]!.email;

function app() {
  localStorage.clear();
  return render(<App servicios={{ auth: crearAuthDemo(localStorage), modo: 'demo' }} />);
}

describe('App móvil · inicio de sesión', () => {
  beforeEach(() => localStorage.clear());

  it('muestra el formulario cuando no hay sesión', async () => {
    app();
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
  });

  it('entra con credenciales válidas y muestra el saludo y el rol', async () => {
    app();
    await userEvent.type(await screen.findByLabelText('Correo'), TECNICO);
    await userEvent.type(screen.getByLabelText('Contraseña'), CLAVE_DEMO);
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('heading', { name: 'Hola, Carlos' })).toBeInTheDocument();
    expect(screen.getByText('Técnico')).toBeInTheDocument();
  });

  it('con credenciales inválidas muestra un mensaje que no revela qué dato falló', async () => {
    app();
    await userEvent.type(await screen.findByLabelText('Correo'), TECNICO);
    await userEvent.type(screen.getByLabelText('Contraseña'), 'incorrecta');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos.');
  });

  it('mantiene la sesión al cerrar y abrir la app, y la cierra con el botón', async () => {
    const primera = app();
    await userEvent.type(await screen.findByLabelText('Correo'), TECNICO);
    await userEvent.type(screen.getByLabelText('Contraseña'), CLAVE_DEMO);
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await screen.findByRole('heading', { name: 'Hola, Carlos' });
    primera.unmount();

    render(<App servicios={{ auth: crearAuthDemo(localStorage), modo: 'demo' }} />);
    expect(await screen.findByRole('heading', { name: 'Hola, Carlos' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(localStorage.length).toBe(0);
  });
});

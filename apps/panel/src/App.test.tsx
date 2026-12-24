// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { CLAVE_DEMO, USUARIOS_DEMO, crearServicios } from '@ruta/core';
import { App, type Enlace } from './App';

function servicios() {
  return crearServicios({ VITE_MODO_DEMO: '1' });
}

async function entrarComo(rol: 'tecnico' | 'supervisor' | 'admin', enlace: Enlace = null) {
  const u = USUARIOS_DEMO.find((x) => x.perfil.rol === rol)!;
  render(<App servicios={servicios()} enlace={enlace} />);
  await userEvent.type(await screen.findByLabelText('Correo'), u.email);
  await userEvent.type(screen.getByLabelText('Contraseña'), CLAVE_DEMO);
  await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
}

const irA = (h: string) => {
  window.location.hash = h;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
};

describe('Panel · acceso por rol', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '';
  });

  it('un supervisor entra a las órdenes y no ve «Usuarios»', async () => {
    await entrarComo('supervisor');
    expect(await screen.findByRole('heading', { name: 'Órdenes de trabajo' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Usuarios' })).not.toBeInTheDocument();
  });

  it('un administrador ve «Usuarios»', async () => {
    await entrarComo('admin');
    expect(await screen.findByRole('link', { name: 'Usuarios' })).toBeInTheDocument();
  });

  it('un supervisor que escribe #/usuarios a mano no ve esa página', async () => {
    window.location.hash = '#/usuarios';
    await entrarComo('supervisor');
    expect(await screen.findByRole('heading', { name: 'Órdenes de trabajo' })).toBeInTheDocument();
  });

  it('no deja usar el panel a un técnico y le indica la app móvil', async () => {
    await entrarComo('tecnico');
    expect(
      await screen.findByRole('heading', { name: 'Este panel es para supervisores' }),
    ).toBeInTheDocument();
  });
});

describe('Panel · recuperar contraseña', () => {
  beforeEach(() => localStorage.clear());

  it('pide el enlace y responde lo mismo exista o no la cuenta', async () => {
    render(<App servicios={servicios()} />);
    await userEvent.click(await screen.findByRole('button', { name: '¿Olvidaste tu contraseña?' }));
    await userEvent.type(screen.getByLabelText('Correo'), 'nadie@nada.pe');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }));
    expect(await screen.findByRole('heading', { name: 'Revisa tu correo' })).toBeInTheDocument();
  });

  it('valida el correo antes de enviar', async () => {
    render(<App servicios={servicios()} />);
    await userEvent.click(await screen.findByRole('button', { name: '¿Olvidaste tu contraseña?' }));
    await userEvent.type(screen.getByLabelText('Correo'), 'mal');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/correo válido/i);
  });

  it('un enlace vencido lleva a pedir uno nuevo', async () => {
    render(<App servicios={servicios()} enlace="vencido" />);
    expect(
      await screen.findByRole('heading', { name: 'Recuperar contraseña' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/venció/i);
  });

  it('con el enlace del correo se fija la contraseña nueva (y se valida)', async () => {
    const s = servicios();
    await s.auth.iniciarSesion(USUARIOS_DEMO[1]!.email, CLAVE_DEMO);
    render(<App servicios={s} enlace="recuperacion" />);
    await userEvent.type(await screen.findByLabelText('Contraseña nueva'), 'corta');
    await userEvent.type(screen.getByLabelText('Repite la contraseña'), 'corta');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/8 caracteres/);

    await userEvent.clear(screen.getByLabelText('Contraseña nueva'));
    await userEvent.type(screen.getByLabelText('Contraseña nueva'), 'Segura2027');
    await userEvent.clear(screen.getByLabelText('Repite la contraseña'));
    await userEvent.type(screen.getByLabelText('Repite la contraseña'), 'Otra2027x');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/no coinciden/);

    await userEvent.clear(screen.getByLabelText('Repite la contraseña'));
    await userEvent.type(screen.getByLabelText('Repite la contraseña'), 'Segura2027');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByRole('heading', { name: 'Órdenes de trabajo' })).toBeInTheDocument();
  });
});

describe('Panel · catálogos y órdenes (modo ejemplo)', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '';
  });

  it('crea un cliente y luego un sitio con ubicación', async () => {
    await entrarComo('supervisor');
    await screen.findByRole('heading', { name: 'Órdenes de trabajo' });
    irA('#/clientes');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo cliente' }));
    await userEvent.click(screen.getByRole('button', { name: 'Crear cliente' }));
    expect(await screen.findByText('Escribe el nombre del cliente.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Nombre o razón social'), 'Hotel Sol');
    await userEvent.click(screen.getByRole('button', { name: 'Crear cliente' }));
    const enlace = await screen.findByRole('link', { name: 'Hotel Sol' });

    await userEvent.click(enlace);
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo sitio' }));
    await userEvent.type(screen.getByLabelText('Nombre del sitio'), 'Anexo');
    await userEvent.type(screen.getByLabelText('Dirección'), 'Calle 1');
    await userEvent.type(screen.getByLabelText('Latitud (opcional)'), '-12.05');
    await userEvent.click(screen.getByRole('button', { name: 'Crear sitio' }));
    expect(await screen.findByText('Falta la longitud.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Longitud (opcional)'), '-77.04');
    await userEvent.click(screen.getByRole('button', { name: 'Crear sitio' }));
    expect(await screen.findByText('Ver en mapa')).toBeInTheDocument();
  });

  it('crea una orden: el sitio depende del cliente y queda en la lista', async () => {
    await entrarComo('supervisor');
    await screen.findByRole('heading', { name: 'Órdenes de trabajo' });
    await userEvent.click(screen.getByRole('button', { name: 'Nueva orden' }));
    const sitio = await screen.findByLabelText('Sitio');
    expect(sitio).toBeDisabled();
    await userEvent.selectOptions(screen.getByLabelText('Cliente'), 'Edificio Torre Centro');
    expect(sitio).toBeEnabled();
    expect(within(sitio).getByRole('option', { name: 'Sede principal' })).toBeInTheDocument();
    expect(
      within(sitio).queryByRole('option', { name: 'Sede Jesús María' }),
    ).not.toBeInTheDocument();
    await userEvent.selectOptions(sitio, 'Sede principal');
    await userEvent.selectOptions(screen.getByLabelText('Técnico (opcional)'), 'Carlos Mendoza');
    await userEvent.click(screen.getByRole('button', { name: 'Crear orden' }));
    expect(await screen.findByText(/#3 · Edificio Torre Centro/)).toBeInTheDocument();
  });

  it('exige cliente y sitio al crear una orden', async () => {
    await entrarComo('supervisor');
    await userEvent.click(await screen.findByRole('button', { name: 'Nueva orden' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Crear orden' }));
    expect(await screen.findByText('Elige un cliente.')).toBeInTheDocument();
    expect(screen.getByText('Elige un sitio.')).toBeInTheDocument();
  });

  it('solo el administrador crea tipos de servicio, con su checklist', async () => {
    await entrarComo('admin');
    await screen.findByRole('heading', { name: 'Órdenes de trabajo' });
    irA('#/servicios');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo tipo' }));
    await userEvent.click(screen.getByRole('button', { name: 'Crear tipo de servicio' }));
    expect(await screen.findByText('Escribe el nombre del tipo de servicio.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Nombre'), 'Revisión eléctrica');
    await userEvent.type(screen.getByLabelText('Paso 1'), 'Cortar el suministro');
    await userEvent.click(screen.getByRole('button', { name: 'Agregar paso' }));
    await userEvent.type(screen.getByLabelText('Paso 2'), 'Medir tensión');
    await userEvent.click(screen.getByRole('button', { name: 'Crear tipo de servicio' }));
    const lista = await screen.findByRole('list', { name: 'Checklist de Revisión eléctrica' });
    expect(within(lista).getAllByRole('listitem')).toHaveLength(2);
  });

  it('un supervisor ve los tipos pero no puede crearlos', async () => {
    await entrarComo('supervisor');
    await screen.findByRole('heading', { name: 'Órdenes de trabajo' });
    irA('#/servicios');
    expect(await screen.findByText(/Solo un administrador puede crear/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nuevo tipo' })).not.toBeInTheDocument();
  });

  it('el administrador crea un usuario y ve la clave temporal una sola vez; puede desactivar a otros', async () => {
    await entrarComo('admin');
    await screen.findByRole('heading', { name: 'Órdenes de trabajo' });
    irA('#/usuarios');
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo usuario' }));
    await userEvent.type(screen.getByLabelText('Nombre completo'), 'Luis Soto');
    await userEvent.type(screen.getByLabelText('Correo'), 'luis@empresa.pe');
    await userEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));
    expect(await screen.findByText(/No se vuelve a mostrar/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Listo, ya la anoté' }));
    expect(screen.queryByText(/Contraseña temporal/)).not.toBeInTheDocument();
    expect(await screen.findByText('Luis Soto')).toBeInTheDocument();

    expect(
      screen.queryByRole('button', { name: 'Desactivar a Marco Quispe' }),
    ).not.toBeInTheDocument(); // uno mismo
    await userEvent.click(screen.getByRole('button', { name: 'Desactivar a Luis Soto' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sí, desactivar' }));
    expect(
      await screen.findByRole('button', { name: 'Reactivar a Luis Soto' }),
    ).toBeInTheDocument();
  });
});

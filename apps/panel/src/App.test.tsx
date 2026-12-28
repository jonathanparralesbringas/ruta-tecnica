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

  it('en el modo de ejemplo se entra con un botón, sin escribir la contraseña', async () => {
    render(<App servicios={servicios()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Probar como supervisor' }));
    expect(await screen.findByRole('heading', { name: 'Órdenes de trabajo' })).toBeInTheDocument();
  });

  it('con un Supabase real no aparecen los accesos de ejemplo', async () => {
    render(<App servicios={{ ...servicios(), modo: 'supabase' }} />);
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Probar como/ })).not.toBeInTheDocument();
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
    expect(
      await screen.findByRole('link', { name: /#4 · Edificio Torre Centro/ }),
    ).toBeInTheDocument();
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

describe('Panel · flujo de órdenes (modo ejemplo)', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '';
  });

  it('filtra por estado y busca por texto, y se puede limpiar', async () => {
    await entrarComo('supervisor');
    await screen.findByRole('heading', { name: 'Órdenes de trabajo' });
    expect(await screen.findByText('3 órdenes')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Estado'), 'Pendiente');
    expect(await screen.findByText('1 orden')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Clínica San Felipe/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Edificio Torre Centro/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(await screen.findByText('3 órdenes')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Buscar'), 'torre');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText('2 órdenes')).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Buscar'));
    await userEvent.type(screen.getByLabelText('Buscar'), 'zzz');
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(await screen.findByText('Ninguna orden coincide con estos filtros')).toBeInTheDocument();
  });

  it('asigna una orden pendiente y queda en el historial', async () => {
    await entrarComo('supervisor');
    await userEvent.click(await screen.findByRole('link', { name: /#2 · Clínica San Felipe/ }));
    expect(await screen.findByRole('heading', { name: 'Orden #2' })).toBeInTheDocument();
    expect(screen.getByText('Sin asignar')).toBeInTheDocument();

    const boton = screen.getByRole('button', { name: 'Quitar técnico' });
    expect(boton).toBeDisabled(); // no hay nada que cambiar todavía
    await userEvent.selectOptions(screen.getByLabelText('Técnico'), 'Carlos Mendoza');
    await userEvent.click(screen.getByRole('button', { name: 'Asignar' }));
    expect(await screen.findByText('Técnico asignado.')).toBeInTheDocument();
    const historial = await screen.findByRole('list', { name: 'Historial de la orden' });
    expect(within(historial).getByText(/Asignada a Carlos Mendoza/)).toBeInTheDocument();
    expect(within(historial).getByText(/Estado: Pendiente → Asignada/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reasignar' })).toBeDisabled();
  });

  it('cancela una orden con motivo; después ya no se puede asignar ni cancelar', async () => {
    await entrarComo('supervisor');
    await userEvent.click(await screen.findByRole('link', { name: /#1 · Edificio Torre Centro/ }));
    await screen.findByRole('heading', { name: 'Orden #1' });
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar orden' }));
    await userEvent.type(screen.getByLabelText('Motivo (opcional)'), 'Cliente reprogramó');
    await userEvent.click(screen.getByRole('button', { name: 'Sí, cancelar la orden' }));
    expect(await screen.findByText('Orden cancelada.')).toBeInTheDocument();
    const historial = screen.getByRole('list', { name: 'Historial de la orden' });
    expect(
      within(historial).getByText(/Asignada → Cancelada \(Cliente reprogramó\)/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar orden' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Técnico')).not.toBeInTheDocument();
  });

  it('las observaciones del supervisor se guardan y se ven en el detalle', async () => {
    await entrarComo('supervisor');
    await userEvent.click(await screen.findByRole('button', { name: 'Nueva orden' }));
    await userEvent.selectOptions(await screen.findByLabelText('Cliente'), 'Colegio Los Pinos');
    await userEvent.selectOptions(screen.getByLabelText('Sitio'), 'Local principal');
    await userEvent.type(
      screen.getByLabelText('Observaciones para el técnico (opcional)'),
      'Llevar escalera',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Crear orden' }));
    await userEvent.click(await screen.findByRole('link', { name: /#4 · Colegio Los Pinos/ }));
    expect(await screen.findByText('Llevar escalera')).toBeInTheDocument();
  });
});

describe('Panel · evidencias de una orden (modo ejemplo)', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '';
  });

  it('muestra checklist, materiales, fotos por etiqueta, firma y ubicación', async () => {
    await entrarComo('supervisor', null);
    await screen.findByRole('heading', { name: 'Órdenes de trabajo' });
    irA('#/ordenes/o3');
    expect(await screen.findByRole('heading', { name: 'Trabajo en campo' })).toBeInTheDocument();

    expect(
      within(screen.getByRole('list', { name: 'Checklist' })).getAllByRole('listitem'),
    ).toHaveLength(3);
    expect(screen.getByText('El filtro estaba muy sucio.')).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: 'Materiales' })).getByText(/Filtro de aire · 2/),
    ).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Fotos: antes' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Fotos: después' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Fotos: durante' })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Firma del cliente' })).getByText(/Rosa Medina/),
    ).toBeInTheDocument();

    expect(screen.getByText(/Ubicación al llegar: a 35 m del sitio/)).toBeInTheDocument();
    expect(screen.getByText(/Fuera de rango al terminar: a 330 m del sitio/)).toBeInTheDocument();
  });

  it('se amplía una foto con enlace de descarga y se cierra', async () => {
    await entrarComo('supervisor', null);
    await screen.findByRole('heading', { name: 'Órdenes de trabajo' });
    irA('#/ordenes/o3');
    const antes = within(await screen.findByRole('region', { name: 'Fotos: antes' }));
    await userEvent.click(antes.getByRole('button', { name: /Ampliar foto antes/ }));
    const visor = screen.getByRole('dialog', { name: 'Evidencia ampliada' });
    expect(within(visor).getByRole('link', { name: 'Descargar' })).toHaveAttribute('download');
    await userEvent.click(within(visor).getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog', { name: 'Evidencia ampliada' })).not.toBeInTheDocument();
  });

  it('una orden sin trabajo en campo no muestra esa sección', async () => {
    await entrarComo('supervisor', null);
    await screen.findByRole('heading', { name: 'Órdenes de trabajo' });
    irA('#/ordenes/o2');
    await screen.findByRole('heading', { name: 'Historial' });
    expect(screen.queryByRole('heading', { name: 'Trabajo en campo' })).not.toBeInTheDocument();
  });
});

describe('Panel · tablero, avisos e incidentes', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '';
  });

  it('el tablero muestra los indicadores y avisa si el rango está al revés', async () => {
    window.location.hash = '#/tablero';
    await entrarComo('supervisor');
    expect(await screen.findByRole('heading', { name: 'Tablero' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Indicadores')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Órdenes por estado' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Órdenes por técnico' })).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Desde'));
    await userEvent.type(screen.getByLabelText('Desde'), '2099-01-01');
    expect(await screen.findByText(/debe ser anterior o igual/)).toBeInTheDocument();
  });

  it('la campana cuenta los avisos sin leer, abre la orden y se vacía al marcarlos', async () => {
    await entrarComo('supervisor');
    const campana = await screen.findByRole('button', { name: /Avisos: \d+ sin leer/ });
    await userEvent.click(campana);
    expect(await screen.findByText('Orden #3 completada')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Marcar todos como leídos' }));
    expect(await screen.findByRole('button', { name: 'Avisos: nada nuevo' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Orden #3 completada/ }));
    expect(await screen.findByRole('heading', { name: 'Incidentes' })).toBeInTheDocument();
  });

  it('un incidente atendido se ve como tal', async () => {
    irA('#/ordenes/o3');
    await entrarComo('supervisor');
    const lista = await screen.findByRole('list', { name: 'Incidentes' });
    expect(within(lista).getByText(/tablero estaba bajo llave/)).toBeInTheDocument();
    expect(within(lista).getByText('Atendido')).toBeInTheDocument();
  });
});

describe('Panel · comentarios, historial y exportar', () => {
  beforeEach(() => {
    localStorage.clear();
    window.location.hash = '';
  });

  it('muestra los comentarios con autor y deja escribir uno nuevo', async () => {
    irA('#/ordenes/o3');
    await entrarComo('supervisor');
    const lista = await screen.findByRole('list', { name: 'Comentarios' });
    expect(within(lista).getByText(/no al portero/)).toBeInTheDocument();
    const comentar = screen.getByRole('button', { name: 'Comentar' });
    expect(comentar).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Nuevo comentario'), 'Gracias, queda conforme');
    await userEvent.click(comentar);
    expect(await screen.findByText('Gracias, queda conforme')).toBeInTheDocument();
    expect(screen.getByLabelText('Nuevo comentario')).toHaveValue('');
  });

  it('el cliente muestra su historial de servicios', async () => {
    irA('#/clientes/c1');
    await entrarComo('supervisor');
    expect(
      await screen.findByRole('heading', { name: 'Historial de servicios' }),
    ).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Historial de servicios' })).toBeInTheDocument();
  });

  it('la lista de órdenes ofrece exportar a Excel y la orden descargar el PDF', async () => {
    await entrarComo('supervisor');
    expect(await screen.findByRole('button', { name: 'Exportar a Excel' })).toBeInTheDocument();
    irA('#/ordenes/o3');
    expect(await screen.findByRole('button', { name: 'Descargar PDF' })).toBeInTheDocument();
  });
});

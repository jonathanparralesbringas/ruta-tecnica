// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { Field } from './Field';
import { LoginScreen } from './LoginScreen';
import { StatusTag } from './StatusTag';

describe('Button', () => {
  it('llama a onClick', async () => {
    const f = vi.fn();
    render(<Button onClick={f}>Guardar</Button>);
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(f).toHaveBeenCalledOnce();
  });

  it('se bloquea y avisa que está ocupado mientras carga', async () => {
    const f = vi.fn();
    render(
      <Button cargando onClick={f}>
        Enviar
      </Button>,
    );
    const b = screen.getByRole('button', { name: 'Enviar' });
    expect(b).toBeDisabled();
    expect(b).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(b);
    expect(f).not.toHaveBeenCalled();
  });

  it('por defecto no envía formularios por accidente', () => {
    render(<Button>Ok</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });
});

describe('Field', () => {
  it('asocia la etiqueta con el campo', () => {
    render(<Field etiqueta="Correo" />);
    expect(screen.getByLabelText('Correo')).toBeInTheDocument();
  });

  it('muestra el error y lo vincula al campo', () => {
    render(<Field etiqueta="Correo" error="Escribe tu correo." />);
    const campo = screen.getByLabelText('Correo');
    expect(campo).toHaveAttribute('aria-invalid', 'true');
    expect(campo).toHaveAccessibleDescription('Escribe tu correo.');
    expect(screen.getByRole('alert')).toHaveTextContent('Escribe tu correo.');
  });

  it('permite ver y ocultar la contraseña', async () => {
    render(<Field etiqueta="Contraseña" type="password" />);
    const campo = screen.getByLabelText('Contraseña');
    expect(campo).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(campo).toHaveAttribute('type', 'text');
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar contraseña' }));
    expect(campo).toHaveAttribute('type', 'password');
  });
});

describe('StatusTag', () => {
  it('muestra su texto con el tono pedido', () => {
    render(<StatusTag tono="exito">Completada</StatusTag>);
    expect(screen.getByText('Completada')).toHaveClass('rt-tag--exito');
  });
});

describe('LoginScreen', () => {
  const llenar = async (correo: string, clave: string) => {
    await userEvent.type(screen.getByLabelText('Correo'), correo);
    await userEvent.type(screen.getByLabelText('Contraseña'), clave);
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  };

  it('envía los datos escritos', async () => {
    const onEntrar = vi.fn(async () => ({ ok: true as const }));
    render(<LoginScreen subtitulo="App" onEntrar={onEntrar} />);
    await llenar('ana@empresa.pe', 'clave');
    expect(onEntrar).toHaveBeenCalledWith('ana@empresa.pe', 'clave');
  });

  it('muestra un error general en una alerta', async () => {
    const onEntrar = vi.fn(async () => ({
      ok: false as const,
      mensaje: 'Correo o contraseña incorrectos.',
    }));
    render(<LoginScreen subtitulo="App" onEntrar={onEntrar} />);
    await llenar('ana@empresa.pe', 'mala');
    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos.');
  });

  it('muestra el error de un campo junto a ese campo', async () => {
    const onEntrar = vi.fn(async () => ({
      ok: false as const,
      mensaje: 'Escribe un correo válido.',
      campo: 'email' as const,
    }));
    render(<LoginScreen subtitulo="App" onEntrar={onEntrar} />);
    await llenar('ana', 'x');
    expect(await screen.findByLabelText('Correo')).toHaveAccessibleDescription(
      'Escribe un correo válido.',
    );
  });

  it('se recupera si el envío falla de forma inesperada', async () => {
    const onEntrar = vi.fn(async () => {
      throw new Error('boom');
    });
    render(<LoginScreen subtitulo="App" onEntrar={onEntrar} />);
    await llenar('ana@empresa.pe', 'x');
    expect(await screen.findByRole('alert')).toHaveTextContent('Algo salió mal');
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled();
  });
});

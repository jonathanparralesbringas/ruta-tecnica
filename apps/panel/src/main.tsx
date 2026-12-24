import '@ruta/ui/src/tokens.css';
import '@ruta/ui/src/componentes.css';
import './panel.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { crearServicios } from '@ruta/core';
import { App, type Enlace } from './App';
import { errorDeEnlace } from './Recuperacion';

// Se lee ANTES de crear los servicios: el cliente de Supabase procesa y limpia el fragmento (#...).
const hash = window.location.hash;
const enlace: Enlace = /type=recovery/.test(hash)
  ? 'recuperacion'
  : errorDeEnlace(hash)
    ? 'vencido'
    : null;

const servicios = crearServicios(
  import.meta.env,
  window.location.origin + window.location.pathname,
);
const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('No se encontró el elemento #raiz');

createRoot(raiz).render(
  <StrictMode>
    <App servicios={servicios} enlace={enlace} />
  </StrictMode>,
);

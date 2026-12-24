import '@ruta/ui/src/tokens.css';
import '@ruta/ui/src/componentes.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { crearServicios } from '@ruta/core';
import { App } from './App';

const servicios = crearServicios(import.meta.env);
const raiz = document.getElementById('raiz');
if (!raiz) throw new Error('No se encontró el elemento #raiz');

createRoot(raiz).render(
  <StrictMode>
    <App servicios={servicios} />
  </StrictMode>,
);

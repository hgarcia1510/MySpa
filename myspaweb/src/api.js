import { crearClienteApi } from '@myspa/compartido';

export const urlServidor = import.meta.env.VITE_URL_API ?? 'http://localhost:3000';

const configuracion = {
  urlBase: `${urlServidor}/api`,
  obtenerToken: () => localStorage.getItem('tokenMySpa'),
  plataforma: 'Web',
};

/**
 * Las pruebas automatizadas (Selenium) guardan origenBitacora = "Prueba automatizada" en el navegador;
 * así la bitácora distingue lo que hizo una prueba de lo que hizo una persona.
 */
const origenBitacora = () => {
  try {
    const origen = localStorage.getItem('origenBitacora');
    return origen ? { 'X-Origen': origen } : {};
  } catch {
    return {};
  }
};

export const api = crearClienteApi({ ...configuracion, encabezadosExtra: origenBitacora });

/** Consultas de la precarga sin conexión: no se registran una por una en la bitácora. */
export const apiPrecarga = crearClienteApi({ ...configuracion, encabezadosExtra: () => ({ ...origenBitacora(), 'X-Precarga': '1' }) });

/** Descarga un Blob como archivo en el navegador. */
export function guardarArchivo(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

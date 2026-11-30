import { roles } from '@myspa/compartido';
import { apiPrecarga as api } from './api';

/**
 * PWA sin conexión.
 * El service worker (vite.config.js) guarda cada consulta GET de la API en la caché "apiMySpa".
 * Aquí se hacen por adelantado las consultas de TODAS las pantallas del rol, para que funcionen
 * sin conexión aunque el usuario no las haya abierto antes.
 */
const nombreCache = 'apiMySpa';
const ignorar = () => null;

/** ¿Responde la API? (con tiempo límite, para no quedarse en la pantalla de carga) */
export function verificarServidor(milisegundos = 4000) {
  const limite = new Promise((_, rechazar) => setTimeout(() => rechazar(new Error('Tiempo agotado')), milisegundos));
  return Promise.race([api.peticion('/estado'), limite]);
}

/** Ejecuta las tareas de pocas en pocas para no saturar al servidor. */
async function enLotes(tareas, tamanio = 4) {
  for (let indice = 0; indice < tareas.length; indice += tamanio) {
    await Promise.all(tareas.slice(indice, indice + tamanio).map((tarea) => tarea().catch(ignorar)));
  }
}

/** En la primera visita el service worker tarda un momento en tomar el control de la página. */
function esperarServiceWorker(milisegundos = 10000) {
  if (typeof caches === 'undefined' || !('serviceWorker' in navigator)) return Promise.resolve(false);
  if (navigator.serviceWorker.controller) return Promise.resolve(true);
  return new Promise((resolver) => {
    const temporizador = setTimeout(() => resolver(false), milisegundos);
    navigator.serviceWorker.addEventListener('controllerchange', () => { clearTimeout(temporizador); resolver(true); }, { once: true });
  });
}

export async function precargarDatos(sesion) {
  if (!(await esperarServiceWorker())) return; // sin service worker (p. ej. npm run dev) no hay dónde guardar

  // Catálogo público de salas (también lo usa el cliente)
  const [salas] = await Promise.all([api.salas.listar().catch(() => []), api.sucursales.listar().catch(ignorar)]);
  const horariosSalas = (salas ?? []).map((sala) => () => api.salas.obtenerHorarios(sala.idSala));

  if (!sesion) return enLotes(horariosSalas);

  if (sesion.rol === roles.cliente) {
    const [reservaciones] = await Promise.all([api.reservaciones.listarMias().catch(() => []), api.autenticacion.obtenerMiPerfil().catch(ignorar)]);
    const detalles = (reservaciones ?? []).filter((r) => r.idServicio).map((r) => () => api.reservaciones.obtenerDetalle(r.idReservacion));
    return enLotes([...horariosSalas, ...detalles]);
  }

  // Empleado: todas las listas, el dashboard y el detalle de los servicios más recientes
  const [servicios] = await Promise.all([
    api.servicios.listar({ buscar: '' }).catch(() => []),
    api.reservaciones.listar({ buscar: '' }).catch(ignorar),
    ...['clientes', 'empleados', 'productos', 'tratamientos', 'horarios'].map((recurso) => api[recurso].listar().catch(ignorar)),
  ]);
  const detalles = (servicios ?? []).slice(0, 40).map((s) => () => api.servicios.obtenerDetalle(s.idServicio));
  const dashboard = [6, 1, 3, 12].map((meses) => () => api.dashboard.obtener(meses));
  return enLotes([...dashboard, ...horariosSalas, ...detalles]);
}

/** Al cerrar sesión se borran los datos guardados, para que el siguiente usuario no vea los del anterior. */
export function borrarDatosGuardados() {
  if (typeof caches !== 'undefined') caches.delete(nombreCache).catch(ignorar);
}

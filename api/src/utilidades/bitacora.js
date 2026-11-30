import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import jwt from 'jsonwebtoken';

/**
 * Bitácora (log) del sistema en un archivo de texto: api/logs/bitacora.txt
 * Registra TODO: inicios y cierres de sesión, consultas, altas, cambios, bajas, errores,
 * navegación de la web, visitas, correos, arranque del servidor y pruebas automatizadas.
 * Una línea por evento, columnas separadas por " | ". Se puede exportar a Excel.
 */
const carpetaActual = path.dirname(fileURLToPath(import.meta.url));
export const carpetaLogs = path.resolve(carpetaActual, '../../logs');
export const rutaBitacoraTxt = path.join(carpetaLogs, 'bitacora.txt');
export const rutaBitacoraExcel = path.join(carpetaLogs, 'bitacora.xlsx');

export const columnasBitacora = ['Fecha', 'Nivel', 'Origen', 'Plataforma', 'Usuario', 'Rol', 'Acción', 'Detalle', 'Método', 'Ruta', 'Estado', 'Duración (ms)', 'IP'];

fs.mkdirSync(carpetaLogs, { recursive: true });
if (!fs.existsSync(rutaBitacoraTxt) || !fs.statSync(rutaBitacoraTxt).size) {
  fs.writeFileSync(rutaBitacoraTxt, `${columnasBitacora.join(' | ')}\n`, 'utf8');
}
const flujo = fs.createWriteStream(rutaBitacoraTxt, { flags: 'a', encoding: 'utf8' });

const dd = (n) => String(n).padStart(2, '0');
const fechaLocal = (f = new Date()) =>
  `${f.getFullYear()}-${dd(f.getMonth() + 1)}-${dd(f.getDate())} ${dd(f.getHours())}:${dd(f.getMinutes())}:${dd(f.getSeconds())}`;
const limpiar = (valor) => String(valor ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\|/g, '/').trim();

/** Escribe un evento en la bitácora. */
export function registrarEvento({ nivel = 'INFO', origen = 'Sistema', plataforma = '', usuario = '', rol = '', accion, detalle = '', metodo = '', ruta = '', estado = '', duracionMs = '', ip = '' }) {
  const linea = [fechaLocal(), nivel, origen, plataforma, usuario || 'Anónimo', rol, accion, detalle, metodo, ruta, estado, duracionMs, ip].map(limpiar).join(' | ');
  flujo.write(`${linea}\n`);
}

/** Lee la bitácora como lista de objetos (para exportar a Excel). */
export function leerBitacora() {
  return fs.readFileSync(rutaBitacoraTxt, 'utf8')
    .replace(/^﻿/, '')
    .split('\n')
    .filter((linea) => linea.trim() && !linea.startsWith('Fecha |'))
    .map((linea) => {
      const valores = linea.split(' | ');
      return Object.fromEntries(columnasBitacora.map((columna, i) => [columna, valores[i] ?? '']));
    });
}

// ---------- Registro automático de cada petición a la API ----------
const singulares = {
  empleados: 'empleado', clientes: 'cliente', productos: 'producto', sucursales: 'sucursal', salas: 'sala',
  horarios: 'horario', tratamientos: 'tratamiento', reservaciones: 'reservación', servicios: 'servicio',
};
const conBajaLogica = new Set(['empleados', 'clientes', 'productos', 'sucursales', 'salas', 'tratamientos']);
const nombresPlataforma = { Web: 'Web', Movil: 'App móvil' };

/** Traduce la petición a una acción entendible ("Alta de tratamiento", "Cancelación de la reservación #4"…) */
function describirAccion(metodo, ruta, exito) {
  const [recurso, id, subrecurso, idSub] = ruta.replace(/^\/api\//, '').split('?')[0].split('/').filter(Boolean);
  const unidad = singulares[recurso] ?? recurso;
  const reglas = [
    [metodo === 'POST' && recurso === 'autenticacion' && id === 'iniciarSesion', exito ? 'Inicio de sesión' : 'Intento fallido de inicio de sesión'],
    [metodo === 'POST' && recurso === 'autenticacion' && id === 'cerrarSesion', 'Cierre de sesión'],
    [metodo === 'POST' && recurso === 'autenticacion' && id === 'registro', 'Registro de cliente nuevo'],
    [metodo === 'GET' && recurso === 'autenticacion' && id === 'miPerfil', 'Consulta de su perfil'],
    [metodo === 'PUT' && recurso === 'autenticacion' && id === 'miPerfil', 'Actualización de su perfil'],
    [metodo === 'GET' && recurso === 'reservaciones' && id === 'mias', 'Consulta de sus reservaciones'],
    [metodo === 'PATCH' && subrecurso === 'cancelar', `Cancelación de la reservación #${id}`],
    [metodo === 'POST' && subrecurso === 'resena', `Calificación del servicio de la reservación #${id}`],
    [metodo === 'GET' && subrecurso === 'detalle', `Consulta del detalle de ${unidad} #${id}`],
    [metodo === 'POST' && recurso === 'servicios' && subrecurso === 'tratamientos', `Tratamiento agregado al servicio #${id}`],
    [metodo === 'DELETE' && recurso === 'servicios' && subrecurso === 'tratamientos', `Tratamiento #${idSub} quitado del servicio #${id}`],
    [metodo === 'GET' && recurso === 'salas' && subrecurso === 'horarios', `Consulta de horarios de la sala #${id}`],
    [metodo === 'PUT' && recurso === 'salas' && subrecurso === 'horarios', `Asignación de horarios a la sala #${id}`],
    [metodo === 'GET' && recurso === 'dashboard', 'Consulta del dashboard'],
    [metodo === 'POST' && recurso === 'dashboard' && id === 'gastos', 'Registro de gasto de publicidad'],
    [metodo === 'DELETE' && recurso === 'dashboard' && id === 'gastos', `Eliminación del gasto de publicidad #${subrecurso}`],
    [metodo === 'POST' && recurso === 'dashboard' && id === 'competidores', 'Alta de competidor'],
    [metodo === 'DELETE' && recurso === 'dashboard' && id === 'competidores', `Eliminación del competidor #${subrecurso}`],
    [metodo === 'POST' && recurso === 'dashboard' && id === 'dafo', 'Alta de elemento del DAFO'],
    [metodo === 'DELETE' && recurso === 'dashboard' && id === 'dafo', `Eliminación del elemento #${subrecurso} del DAFO`],
    [metodo === 'PUT' && recurso === 'dashboard' && id === 'objetivos', 'Actualización de metas del dashboard'],
    [metodo === 'POST' && recurso === 'metricas' && id === 'visita', 'Visita a la web / app'],
    [metodo === 'POST' && recurso === 'metricas' && id === 'instalacion', 'Instalación de la app'],
    [metodo === 'GET' && recurso === 'bitacora', 'Descarga de la bitácora'],
    [metodo === 'GET' && !id, `Consulta de ${recurso}`],
    [metodo === 'GET' && id, `Consulta de ${unidad} #${id}`],
    [metodo === 'POST' && !id, `Alta de ${unidad}`],
    [metodo === 'PUT' && id, `Modificación de ${unidad} #${id}`],
    [metodo === 'DELETE' && id, conBajaLogica.has(recurso) ? `Baja (desactivación) de ${unidad} #${id}` : `Eliminación de ${unidad} #${id}`],
  ];
  return reglas.find(([coincide]) => coincide)?.[1] ?? `${metodo} ${ruta}`;
}

/** Datos útiles de la respuesta: folio creado, número asignado, cantidad de registros… */
function describirDetalle(peticion, respuesta) {
  const partes = [];
  const { buscar, meses, formato } = peticion.query ?? {};
  if (buscar) partes.push(`Búsqueda: "${buscar}"`);
  if (meses) partes.push(`Periodo: ${meses} mes(es)`);
  if (formato) partes.push(`Formato: ${formato}`);
  if (peticion.path.endsWith('/iniciarSesion')) partes.push(`Usuario: ${peticion.body?.nombreUsuario ?? ''}`);
  const cuerpo = respuesta.locals.cuerpoRespuesta;
  if (Array.isArray(cuerpo)) partes.push(`${cuerpo.length} registro(s)`);
  else if (cuerpo && typeof cuerpo === 'object' && peticion.method !== 'GET') {
    for (const campo of ['idReservacion', 'idServicio', 'idCliente', 'idEmpleado', 'idProducto', 'idSala', 'idTratamiento', 'idSucursal', 'idHorario', 'idGasto', 'idCompetidor', 'idDafo', 'numeroUnico', 'numeroEmpleado', 'estatus']) {
      if (cuerpo[campo] !== undefined && cuerpo[campo] !== null) partes.push(`${campo}: ${cuerpo[campo]}`);
    }
  }
  if (respuesta.locals.mensajeError) partes.push(`Error: ${respuesta.locals.mensajeError}`);
  return partes.join(' · ');
}

const secreto = () => process.env.JWT_SECRETO ?? 'secretoDesarrollo';
function leerSesion(peticion) {
  const [, token] = (peticion.headers.authorization ?? '').split(' ');
  if (!token) return null;
  try { return jwt.verify(token, secreto()); } catch { return null; }
}

/** Origen del evento: el usuario desde la web/app o las pruebas automatizadas (encabezado X-Origen). */
export function datosCliente(peticion) {
  const plataforma = nombresPlataforma[peticion.get('X-Plataforma')] ?? (peticion.get('X-Plataforma') ? peticion.get('X-Plataforma') : 'API');
  const origen = peticion.get('X-Origen') === 'Prueba automatizada' ? 'Prueba automatizada' : 'Usuario';
  const sesion = leerSesion(peticion);
  return { plataforma, origen, sesion, ip: (peticion.ip ?? '').replace('::ffff:', '') };
}

// Rutas que no se registran: la comprobación de conexión, el tiempo de permanencia (cada 30 s),
// la precarga para uso sin conexión y los eventos que manda la web (los registra su propia ruta).
const omitir = (peticion) =>
  peticion.method === 'OPTIONS' ||
  peticion.path === '/api/estado' ||
  (peticion.method === 'PATCH' && peticion.path.startsWith('/api/metricas/visita/')) ||
  peticion.get('X-Precarga') === '1' ||
  (peticion.method === 'POST' && peticion.path === '/api/bitacora');

export function middlewareBitacora(peticion, respuesta, siguiente) {
  if (omitir(peticion)) return siguiente();
  const inicio = process.hrtime.bigint();
  const jsonOriginal = respuesta.json.bind(respuesta);
  respuesta.json = (cuerpo) => { respuesta.locals.cuerpoRespuesta = cuerpo; return jsonOriginal(cuerpo); };

  respuesta.on('finish', () => {
    const { plataforma, origen, sesion, ip } = datosCliente(peticion);
    const usuarioSesion = respuesta.locals.cuerpoRespuesta?.sesion ?? sesion; // al iniciar sesión, el usuario que entró
    const estado = respuesta.statusCode;
    registrarEvento({
      nivel: estado >= 500 ? 'ERROR' : estado >= 400 ? 'ADVERTENCIA' : 'INFO',
      origen,
      plataforma,
      usuario: usuarioSesion?.nombre ?? (peticion.path.endsWith('/iniciarSesion') ? peticion.body?.nombreUsuario : ''),
      rol: usuarioSesion?.rol ?? '',
      accion: describirAccion(peticion.method, peticion.originalUrl, estado < 400),
      detalle: describirDetalle(peticion, respuesta),
      metodo: peticion.method,
      ruta: peticion.originalUrl.split('?')[0],
      estado,
      duracionMs: (Number(process.hrtime.bigint() - inicio) / 1e6).toFixed(0),
      ip,
    });
  });
  siguiente();
}

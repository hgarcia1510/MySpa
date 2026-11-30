import { Router } from 'express';
import { verificarToken, permitirRoles } from '../middlewares/autenticacion.js';
import { ErrorNegocio } from '../utilidades/errores.js';
import { datosCliente, registrarEvento, rutaBitacoraTxt } from '../utilidades/bitacora.js';
import { generarExcelBitacora } from '../servicios/bitacoraExcel.js';
import { roles } from '@myspa/compartido';

export const bitacoraRutas = Router();

const nivelesPermitidos = ['INFO', 'ADVERTENCIA', 'ERROR'];

/**
 * Eventos que manda la web (navegación entre pantallas, errores de la interfaz) y las
 * pruebas automatizadas (inicio, resultado de cada prueba y fin). Sesión opcional.
 */
bitacoraRutas.post('/', (peticion, respuesta) => {
  const accion = String(peticion.body?.accion ?? '').trim().slice(0, 120);
  if (!accion) throw new ErrorNegocio('Falta la acción');
  const { plataforma, origen, sesion, ip } = datosCliente(peticion);
  registrarEvento({
    nivel: nivelesPermitidos.includes(peticion.body?.nivel) ? peticion.body.nivel : 'INFO',
    origen,
    plataforma,
    usuario: sesion?.nombre ?? String(peticion.body?.usuario ?? '').slice(0, 60),
    rol: sesion?.rol ?? '',
    accion,
    detalle: String(peticion.body?.detalle ?? '').slice(0, 500),
    ip,
  });
  respuesta.status(201).json({ mensaje: 'Registrado' });
});

// Descarga del archivo de la bitácora: ?formato=xlsx (Excel) o ?formato=txt
bitacoraRutas.get('/archivo', verificarToken, permitirRoles(roles.empleado), async (peticion, respuesta) => {
  const hoy = new Date();
  const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  if (peticion.query.formato === 'txt') {
    return respuesta.download(rutaBitacoraTxt, `bitacora-mySpa-${fecha}.txt`);
  }
  const buffer = await generarExcelBitacora();
  respuesta.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  respuesta.setHeader('Content-Disposition', `attachment; filename="bitacora-mySpa-${fecha}.xlsx"`);
  respuesta.send(Buffer.from(buffer));
});

import fs from 'node:fs';
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { By } from 'selenium-webdriver';
import {
  carpetaDescargas, config, crearAcciones, crearNavegador, crearReporte, registrarEnBitacora, verificarServidores,
} from './utilidades.js';

/**
 * Pruebas automatizadas de MySPA (Selenium + Chrome).
 * Recorren la web como lo haría una persona: cliente nuevo y administrador.
 * TODO lo que hacen queda en la bitácora del sistema (api/logs/bitacora.txt) con origen
 * "Prueba automatizada", y al terminar SIEMPRE se cierra la sesión.
 */
const sello = Date.now().toString().slice(-6);
const clientePrueba = {
  nombre: 'Prueba',
  apellidoPaterno: 'Selenium',
  apellidoMaterno: 'Automatizada',
  genero: 'Femenino',
  domicilio: 'León, Gto.',
  telefono: '4770000000',
  correo: `prueba.${sello}@myspa.test`, // dominio reservado: no se envían correos reales
  nombreUsuario: `prueba_${sello}`,
  contrasenia: 'Prueba123',
};
const nombreTratamiento = `Tratamiento Selenium ${sello}`;

let navegador;
let web;
let numeroCliente = null;
const reporte = crearReporte();

/** Envuelve cada prueba: mide el tiempo, guarda el resultado en el reporte y en la bitácora y toma captura si falla. */
function prueba(nombre, cuerpo) {
  it(nombre, { timeout: 90000 }, async () => {
    const inicio = Date.now();
    const notas = [];
    try {
      await cuerpo((nota) => notas.push(nota));
      reporte.agregar({ nombre, aprobada: true, duracionMs: Date.now() - inicio, notas });
      await registrarEnBitacora(`Prueba aprobada: ${nombre}`, notas.join(' · '));
    } catch (error) {
      const captura = await web.capturarPantalla(nombre).catch(() => null);
      reporte.agregar({ nombre, aprobada: false, duracionMs: Date.now() - inicio, error: error.message.split('\n')[0], captura, notas });
      await registrarEnBitacora(`Prueba FALLIDA: ${nombre}`, `${error.message.split('\n')[0]}${captura ? ` · Captura: ${captura}` : ''}`, 'ERROR');
      throw error;
    }
  });
}

describe('MySPA - pruebas automatizadas con Selenium', () => {
  before(async () => {
    await verificarServidores();
    await registrarEnBitacora('Inicio de pruebas automatizadas', `Selenium + Chrome · Web ${config.urlWeb}`);
    navegador = await crearNavegador();
    web = crearAcciones(navegador);
    await web.abrir('/salas');
    await web.marcarOrigen(); // desde aquí todo lo que haga el navegador queda como "Prueba automatizada"
  });

  // ---------- Visitante y cliente ----------
  prueba('La página pública de salas carga con el logo y las salas', async (nota) => {
    await web.abrir('/salas');
    await web.esperar('.encabezado .logotipo');
    await web.esperarTexto('Encuentra tu sala ideal', 'h1');
    const salas = await navegador.findElements(By.css('.tarjetaSala'));
    nota(`${salas.length} sala(s) en el catálogo`);
  });

  prueba('Un inicio de sesión con contraseña incorrecta se rechaza', async () => {
    await web.abrir('/iniciarSesion');
    await web.escribir('#nombreUsuario', config.usuarioAdmin);
    await web.escribir('#contrasenia', 'contraseñaIncorrecta');
    await web.clicBoton('Entrar');
    await web.esperarTexto('incorrectos', '.mensajeError');
    assert.equal(await web.haySesion(), false, 'No debería haber sesión');
  });

  prueba('Registro de un cliente nuevo desde la web', async (nota) => {
    await web.abrir('/registro');
    for (const campo of ['nombre', 'apellidoPaterno', 'apellidoMaterno', 'domicilio', 'telefono', 'correo', 'nombreUsuario', 'contrasenia']) {
      await web.escribir(`#${campo}`, clientePrueba[campo]);
    }
    await web.elegirOpcion('#genero', clientePrueba.genero);
    await web.clicBoton('Registrarme');
    const aviso = await web.esperarAviso('Cuenta creada');
    numeroCliente = /es\s+(\S+?)\.?$/m.exec(aviso)?.[1] ?? null;
    await web.esperarUrl('/cliente/salas');
    assert.ok(await web.haySesion(), 'El cliente debería quedar con sesión iniciada');
    nota(`Usuario ${clientePrueba.nombreUsuario} · Número de cliente ${numeroCliente ?? '¿?'}`);
  });

  prueba('El cliente consulta las salas, sus reservaciones y su perfil', async () => {
    await web.clicMenu('Mis reservaciones');
    await web.esperarTexto('Mis reservaciones', 'h1');
    await web.clicMenu('Mi perfil');
    await web.esperarTexto(`${clientePrueba.nombre} ${clientePrueba.apellidoPaterno}`, 'h1');
    await web.clicMenu('Salas');
    await web.esperarTexto('Encuentra tu sala ideal', 'h1');
  });

  prueba('El cliente cierra sesión', async () => {
    await web.cerrarSesion();
    assert.equal(await web.haySesion(), false);
  });

  // ---------- Administrador ----------
  prueba('El administrador inicia sesión', async () => {
    await web.iniciarSesion(config.usuarioAdmin, config.contraseniaAdmin);
    await web.esperarUrl('/empleado/');
    await web.esperar('.botonUsuario');
    assert.ok(await web.haySesion());
  });

  prueba('El dashboard muestra sus indicadores en todas las pestañas', async (nota) => {
    await web.clicMenu('Dashboard');
    await web.esperar('.kpi');
    const pestanas = ['Resumen', 'Ventas y engagement', 'Clientes', 'Marketing', 'Feedback', 'Competencia', 'Tendencias y DAFO'];
    for (const pestana of pestanas) {
      await web.clicBoton(pestana, '//nav[contains(@class, "pestanas")]');
      await web.esperar('.panel');
    }
    nota(`${pestanas.length} pestañas revisadas`);
  });

  prueba('Alta, búsqueda, edición y baja de un tratamiento', async (nota) => {
    await web.clicMenu('Tratamientos');
    await web.esperarTexto('Tratamientos', 'h1');
    await web.clicBoton('Nuevo');
    await web.esperar('[data-prueba="formulario-tratamientos"]');
    await web.escribir('#nombre', nombreTratamiento);
    await web.escribir('#descripcion', 'Creado por las pruebas automatizadas.');
    await web.clicBoton('Guardar');
    await web.esperarAviso('Registro creado');

    await web.escribir('input[placeholder^="Buscar por cualquier campo"]', nombreTratamiento);
    const fila = await web.filaQueContiene(nombreTratamiento);
    await web.clic(await fila.findElement(By.xpath('.//button[contains(., "Editar")]')));
    await web.escribir('#descripcion', 'Editado por las pruebas automatizadas.');
    await web.clicBoton('Guardar');
    await web.esperarAviso('Cambios guardados');

    const filaEditada = await web.filaQueContiene('Editado por las pruebas');
    await web.clic(await filaEditada.findElement(By.css('.botonPeligro')));
    await web.confirmar('Sí, desactivar');
    await web.esperarAviso('Registro desactivado');
    nota(nombreTratamiento);
  });

  prueba('Nueva reservación para el cliente de prueba y su cancelación', async (nota) => {
    assert.ok(numeroCliente, 'Se necesita el número del cliente registrado');
    await web.clicMenu('Reservaciones');
    await web.clicBoton('Nueva reservación');
    await web.esperar('[data-prueba="formulario-reservacion"]');
    await web.elegirOpcion('#idCliente', numeroCliente);
    const sala = await web.elegirOpcion('#idSala');
    const manana = new Date(Date.now() + 86400000);
    const fecha = `${manana.getFullYear()}-${String(manana.getMonth() + 1).padStart(2, '0')}-${String(manana.getDate()).padStart(2, '0')}T11:00`;
    await web.asignarValor('#fecha', fecha);
    await web.clicBoton('Guardar');
    await web.esperarAviso('Reservación creada');

    await web.escribir('input[placeholder^="Buscar por cliente"]', numeroCliente);
    const fila = await web.filaQueContiene('Pendiente');
    await web.clic(await fila.findElement(By.css('button[title="Cancelar"]')));
    await web.confirmar('Sí, cancelar');
    await web.esperarAviso('Reservación cancelada');
    nota(`${sala} · ${fecha.replace('T', ' ')}`);
  });

  prueba('Servicios: paginado de la lista y detalle de un servicio', async (nota) => {
    await web.clicMenu('Servicios');
    await web.esperarTexto('Servicios', 'h1');
    const elementos = await navegador.findElements(By.css('[data-prueba="servicio"]'));
    if (!elementos.length) {
      await web.esperar('.panelSinSeleccion');
      return nota('No hay servicios registrados: se revisó la pantalla vacía');
    }
    const siguiente = await navegador.findElements(By.css('.paginacion button[aria-label="Página siguiente"]:not([disabled])'));
    if (siguiente.length) {
      await web.clic(siguiente[0]);
      await web.esperarTexto('Mostrando 9–', '.paginacion');
      nota('Se cambió a la página 2');
    }
    await web.clicCss('[data-prueba="servicio"]');
    await web.esperar('.maestro');
    nota('Se abrió el detalle maestro-detalle');
  });

  prueba('Baja (desactivación) del cliente de prueba', async () => {
    assert.ok(numeroCliente, 'Se necesita el número del cliente registrado');
    await web.clicMenu('Clientes');
    await web.esperarTexto('Clientes', 'h1');
    await web.escribir('input[placeholder^="Buscar por cualquier campo"]', numeroCliente);
    const fila = await web.filaQueContiene(numeroCliente);
    await web.clic(await fila.findElement(By.css('.botonPeligro')));
    await web.confirmar('Sí, desactivar');
    await web.esperarAviso('Registro desactivado');
  });

  prueba('Descarga de la bitácora del sistema en Excel y en .txt', async (nota) => {
    for (const [formato, opcion] of [['.xlsx', 'bitacoraExcel'], ['.txt', 'bitacoraTxt']]) {
      const antes = fs.readdirSync(carpetaDescargas);
      await web.clicCss('.botonUsuario');
      await web.clicCss(`[data-prueba="${opcion}"]`);
      const archivo = await web.esperarDescarga(formato, antes);
      assert.ok(fs.statSync(archivo).size > 0, `El archivo ${formato} está vacío`);
      nota(`pruebas/resultados/descargas/${archivo.split(/[\\/]/).pop()}`);
    }
  });

  prueba('El administrador cierra sesión', async () => {
    await web.cerrarSesion();
    assert.equal(await web.haySesion(), false);
  });

  // ---------- Al terminar: la sesión SIEMPRE queda cerrada ----------
  after(async () => {
    let sesionCerrada = false;
    if (navegador) {
      try {
        if (await web.haySesion()) await web.cerrarSesion();
      } catch {
        await web.cerrarSesionForzado();
      }
      sesionCerrada = !(await web.haySesion());
      await web.quitarMarcaOrigen();
      await navegador.quit().catch(() => {});
    }
    const { ruta, aprobadas, total } = reporte.guardar({ sesionCerrada });
    await registrarEnBitacora('Fin de pruebas automatizadas', `${aprobadas} de ${total} aprobadas · Sesión cerrada: ${sesionCerrada ? 'sí' : 'no'} · Reporte: ${ruta}`, aprobadas === total ? 'INFO' : 'ADVERTENCIA');
    console.log(`\nReporte: ${ruta}`);
    console.log('Bitácora del sistema: api/logs/bitacora.txt');
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Builder, By, until } from 'selenium-webdriver';
import chrome from 'selenium-webdriver/chrome.js';

/**
 * Herramientas para las pruebas automatizadas de MySPA con Selenium.
 * Configuración con variables de entorno (todas opcionales):
 *   URL_WEB (http://localhost:5173), URL_API (http://localhost:3000/api),
 *   ADMIN_USUARIO (admin), ADMIN_CONTRASENIA (admin123), HEADLESS=1 para no mostrar el navegador.
 */
export const config = {
  urlWeb: (process.env.URL_WEB ?? 'http://localhost:5173').replace(/\/$/, ''),
  urlApi: (process.env.URL_API ?? 'http://localhost:3000/api').replace(/\/$/, ''),
  usuarioAdmin: process.env.ADMIN_USUARIO ?? 'admin',
  contraseniaAdmin: process.env.ADMIN_CONTRASENIA ?? 'admin123',
  oculto: process.env.HEADLESS === '1',
  espera: 15000,
};

const carpetaActual = path.dirname(fileURLToPath(import.meta.url));
export const carpetaResultados = path.resolve(carpetaActual, '../resultados');
export const carpetaCapturas = path.join(carpetaResultados, 'capturas');
export const carpetaDescargas = path.join(carpetaResultados, 'descargas');
for (const carpeta of [carpetaResultados, carpetaCapturas, carpetaDescargas]) fs.mkdirSync(carpeta, { recursive: true });

const ORIGEN = 'Prueba automatizada';
const dd = (n) => String(n).padStart(2, '0');
export const fechaLocal = (f = new Date()) => `${f.getFullYear()}-${dd(f.getMonth() + 1)}-${dd(f.getDate())} ${dd(f.getHours())}:${dd(f.getMinutes())}:${dd(f.getSeconds())}`;
const esperarMs = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

// ---------- Bitácora del sistema (api/logs/bitacora.txt) ----------
/** Registra un evento de las pruebas en la bitácora de la API (si la API no responde, no detiene las pruebas). */
export async function registrarEnBitacora(accion, detalle = '', nivel = 'INFO') {
  try {
    await fetch(`${config.urlApi}/bitacora`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Origen': ORIGEN, 'X-Plataforma': 'Selenium' },
      body: JSON.stringify({ accion, detalle, nivel, usuario: 'Selenium' }),
    });
  } catch { /* sin API */ }
}

export async function verificarServidores() {
  const revisar = async (url, nombre, ayuda) => {
    try {
      const respuesta = await fetch(url);
      if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    } catch (error) {
      throw new Error(`${nombre} no responde en ${url} (${error.message}). ${ayuda}`);
    }
  };
  await revisar(`${config.urlApi}/estado`, 'La API', 'Enciéndela con "npm run dev" en la carpeta api.');
  await revisar(config.urlWeb, 'La página web', 'Enciéndela con "npm run dev" en la carpeta myspaweb.');
}

// ---------- Reporte de la ejecución (archivo .txt en pruebas/resultados) ----------
export function crearReporte() {
  const inicio = new Date();
  const resultados = [];
  const nombreArchivo = `reporte-pruebas-${fechaLocal(inicio).replace(/[: ]/g, '-')}.txt`;
  return {
    resultados,
    agregar: (resultado) => resultados.push(resultado),
    guardar({ sesionCerrada }) {
      const aprobadas = resultados.filter((r) => r.aprobada).length;
      const linea = '='.repeat(78);
      const texto = [
        linea,
        ' MySPA - Reporte de pruebas automatizadas (Selenium + Chrome)',
        ` Inicio: ${fechaLocal(inicio)}    Fin: ${fechaLocal()}`,
        ` Web: ${config.urlWeb}    API: ${config.urlApi}`,
        linea,
        ...resultados.map((r, i) => {
          const base = `[${r.aprobada ? 'APROBADA' : 'FALLIDA '}] ${String(i + 1).padStart(2, '0')}. ${r.nombre} (${(r.duracionMs / 1000).toFixed(1)} s)`;
          return [base, ...(r.notas ?? []).map((nota) => `            · ${nota}`), ...(r.aprobada ? [] : [`            Error: ${r.error}`, `            Captura: ${r.captura ?? '—'}`])].join('\n');
        }),
        '-'.repeat(78),
        ` Total: ${resultados.length}   Aprobadas: ${aprobadas}   Fallidas: ${resultados.length - aprobadas}   Duración: ${((Date.now() - inicio) / 1000).toFixed(1)} s`,
        ` Sesión cerrada al terminar: ${sesionCerrada ? 'Sí' : 'NO'}`,
        ` Bitácora del sistema: api/logs/bitacora.txt (Excel descargado en pruebas/resultados/descargas)`,
        linea,
        '',
      ].join('\n');
      const ruta = path.join(carpetaResultados, nombreArchivo);
      fs.writeFileSync(ruta, texto, 'utf8');
      fs.writeFileSync(path.join(carpetaResultados, 'ultimo-reporte.txt'), texto, 'utf8');
      return { ruta, aprobadas, total: resultados.length };
    },
  };
}

// ---------- Navegador ----------
export async function crearNavegador() {
  const opciones = new chrome.Options();
  if (config.oculto) opciones.addArguments('--headless=new');
  opciones.addArguments('--window-size=1440,960', '--lang=es-MX', '--disable-search-engine-choice-screen');
  opciones.setUserPreferences({ 'download.default_directory': carpetaDescargas, 'download.prompt_for_download': false, 'safebrowsing.enabled': true });
  return new Builder().forBrowser('chrome').setChromeOptions(opciones).build();
}

/** Acciones de alto nivel sobre la web de MySPA. */
export function crearAcciones(navegador) {
  const acciones = {
    async abrir(ruta = '/') {
      await navegador.get(`${config.urlWeb}${ruta}`);
      await acciones.esperarAppLista();
    },

    /** Espera a que pase la pantalla de carga inicial. */
    async esperarAppLista() {
      await navegador.wait(async () => (await navegador.findElements(By.css('.pantallaCarga'))).length === 0, config.espera, 'La app se quedó en la pantalla de carga');
    },

    /** Marca el navegador para que la bitácora registre todo como "Prueba automatizada". */
    async marcarOrigen() {
      await navegador.executeScript(`localStorage.setItem('origenBitacora', '${ORIGEN}')`);
    },
    async quitarMarcaOrigen() {
      await navegador.executeScript("localStorage.removeItem('origenBitacora')").catch(() => {});
    },

    async esperar(css, mensaje) {
      const elemento = await navegador.wait(until.elementLocated(By.css(css)), config.espera, mensaje ?? `No apareció: ${css}`);
      await navegador.wait(until.elementIsVisible(elemento), config.espera, mensaje ?? `No se ve: ${css}`);
      return elemento;
    },

    async esperarXpath(xpath, mensaje) {
      const elemento = await navegador.wait(until.elementLocated(By.xpath(xpath)), config.espera, mensaje ?? `No apareció: ${xpath}`);
      await navegador.wait(until.elementIsVisible(elemento), config.espera, mensaje ?? `No se ve: ${xpath}`);
      return elemento;
    },

    async esperarTexto(texto, css = 'body') {
      await navegador.wait(async () => {
        const elementos = await navegador.findElements(By.css(css));
        for (const elemento of elementos) if ((await elemento.getText()).includes(texto)) return true;
        return false;
      }, config.espera, `No apareció el texto "${texto}"`);
    },

    async esperarUrl(fragmento) {
      await navegador.wait(async () => (await navegador.getCurrentUrl()).includes(fragmento), config.espera, `La dirección no cambió a ${fragmento}`);
    },

    /** Clic robusto: si un aviso tapa el botón, lo presiona con JavaScript. */
    async clic(elemento) {
      await navegador.executeScript('arguments[0].scrollIntoView({ block: "center" })', elemento);
      try {
        await elemento.click();
      } catch {
        await navegador.executeScript('arguments[0].click()', elemento);
      }
    },
    async clicCss(css) { await acciones.clic(await acciones.esperar(css)); },
    async clicBoton(texto, dentroDe = '') {
      const xpath = `${dentroDe}//button[contains(normalize-space(.), "${texto}") and not(@disabled)]`;
      await acciones.clic(await acciones.esperarXpath(xpath, `No apareció el botón "${texto}"`));
    },
    async clicMenu(texto) {
      await acciones.clic(await acciones.esperarXpath(`//nav[contains(@class, "menu")]//a[normalize-space(.) = "${texto}"]`, `No está la opción de menú "${texto}"`));
    },

    async escribir(css, texto) {
      const elemento = await acciones.esperar(css);
      await elemento.clear();
      await elemento.sendKeys(texto);
      return elemento;
    },

    /** Asigna un valor a un input controlado por React (útil para datetime-local). */
    async asignarValor(css, valor) {
      const elemento = await acciones.esperar(css);
      await navegador.executeScript(`
        const [campo, valor] = arguments;
        const asignar = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        asignar.call(campo, valor);
        campo.dispatchEvent(new Event('input', { bubbles: true }));
        campo.dispatchEvent(new Event('change', { bubbles: true }));`, elemento, valor);
    },

    async elegirOpcion(cssSelect, textoParcial) {
      const select = await acciones.esperar(cssSelect);
      const opcion = await navegador.wait(async () => {
        const opciones = await select.findElements(By.xpath(textoParcial ? `.//option[contains(., "${textoParcial}")]` : './/option[@value != ""]'));
        return opciones[0] ?? null;
      }, config.espera, `No hay una opción "${textoParcial ?? 'válida'}" en ${cssSelect}`);
      await opcion.click();
      return opcion.getText();
    },

    /** Espera un aviso (toast) que contenga el texto y regresa su contenido. */
    async esperarAviso(texto) {
      let contenido = '';
      await navegador.wait(async () => {
        for (const aviso of await navegador.findElements(By.css('.aviso'))) {
          const textoAviso = await aviso.getText().catch(() => '');
          if (textoAviso.includes(texto)) { contenido = textoAviso; return true; }
        }
        return false;
      }, config.espera, `No apareció el aviso "${texto}"`);
      return contenido;
    },

    async confirmar(textoBoton) {
      await acciones.esperar('[role="alertdialog"]');
      await acciones.clicBoton(textoBoton, '//*[@role="alertdialog"]');
      await navegador.wait(async () => (await navegador.findElements(By.css('[role="alertdialog"]'))).length === 0, config.espera);
    },

    async filaQueContiene(texto) {
      return acciones.esperarXpath(`//tbody/tr[contains(., "${texto}")]`, `No apareció la fila con "${texto}"`);
    },

    async haySesion() {
      return Boolean(await navegador.executeScript("return localStorage.getItem('tokenMySpa')").catch(() => null));
    },

    async iniciarSesion(usuario, contrasenia) {
      if (await acciones.haySesion()) await acciones.cerrarSesion();
      await acciones.abrir('/iniciarSesion');
      await acciones.marcarOrigen();
      await acciones.escribir('#nombreUsuario', usuario);
      await acciones.escribir('#contrasenia', contrasenia);
      await acciones.clicBoton('Entrar');
    },

    /** Cierra la sesión desde la interfaz (menú del usuario → Cerrar sesión → confirmar) y lo verifica. */
    async cerrarSesion() {
      await acciones.clicCss('.botonUsuario');
      await acciones.clicCss('.opcionDesplegable.peligro');
      await acciones.confirmar('Cerrar sesión');
      await acciones.esperarUrl('/iniciarSesion');
      await navegador.wait(async () => !(await acciones.haySesion()), config.espera, 'El token de sesión no se borró');
    },

    /** Último recurso si la interfaz falla: avisa a la API y borra la sesión del navegador. */
    async cerrarSesionForzado() {
      const token = await navegador.executeScript("return localStorage.getItem('tokenMySpa')").catch(() => null);
      if (token) {
        await fetch(`${config.urlApi}/autenticacion/cerrarSesion`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'X-Origen': ORIGEN, 'X-Plataforma': 'Selenium' } }).catch(() => {});
      }
      await navegador.executeScript("localStorage.removeItem('tokenMySpa'); localStorage.removeItem('sesionMySpa');").catch(() => {});
    },

    async capturarPantalla(nombre) {
      const archivo = `${fechaLocal().replace(/[: ]/g, '-')}-${nombre.replace(/[^\w\-áéíóúñ]+/gi, '_').slice(0, 60)}.png`;
      const ruta = path.join(carpetaCapturas, archivo);
      fs.writeFileSync(ruta, await navegador.takeScreenshot(), 'base64');
      return path.relative(carpetaResultados, ruta);
    },

    /** Espera a que termine de bajar un archivo nuevo con esa extensión en la carpeta de descargas. */
    async esperarDescarga(extension, antes) {
      let encontrado = null;
      await navegador.wait(async () => {
        encontrado = fs.readdirSync(carpetaDescargas).find((archivo) => archivo.endsWith(extension) && !antes.includes(archivo));
        return Boolean(encontrado);
      }, config.espera, `No se descargó ningún archivo ${extension}`);
      await esperarMs(300);
      return path.join(carpetaDescargas, encontrado);
    },
  };
  return acciones;
}

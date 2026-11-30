import ExcelJS from 'exceljs';
import { columnasBitacora, leerBitacora, rutaBitacoraExcel } from '../utilidades/bitacora.js';

const anchos = { Fecha: 20, Nivel: 13, Origen: 20, Plataforma: 12, Usuario: 24, Rol: 11, 'Acción': 42, Detalle: 50, 'Método': 9, Ruta: 36, Estado: 8, 'Duración (ms)': 13, IP: 16 };
const colorNivel = { ERROR: 'FFF8E0DD', ADVERTENCIA: 'FFFBF1DC' };

/** Convierte bitacora.txt en un libro de Excel (hoja Bitácora + hoja Resumen). Lo guarda en api/logs y regresa el buffer. */
export async function generarExcelBitacora({ guardar = true } = {}) {
  const eventos = leerBitacora();
  const libro = new ExcelJS.Workbook();
  libro.creator = 'MySPA';
  libro.created = new Date();

  // ---- Hoja 1: todos los eventos ----
  const hoja = libro.addWorksheet('Bitácora', { views: [{ state: 'frozen', ySplit: 1 }] });
  hoja.columns = columnasBitacora.map((columna) => ({ header: columna, key: columna, width: anchos[columna] ?? 15 }));
  eventos.forEach((evento) => {
    const fila = hoja.addRow({ ...evento, Estado: evento.Estado ? Number(evento.Estado) : '', 'Duración (ms)': evento['Duración (ms)'] ? Number(evento['Duración (ms)']) : '' });
    const fondo = colorNivel[evento.Nivel] ?? (evento.Origen === 'Prueba automatizada' ? 'FFEEF4F1' : null);
    if (fondo) fila.eachCell((celda) => { celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fondo } }; });
  });
  const encabezado = hoja.getRow(1);
  encabezado.font = { bold: true, color: { argb: 'FFFFF3DA' } };
  encabezado.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3D36' } };
  encabezado.alignment = { vertical: 'middle' };
  encabezado.height = 22;
  hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columnasBitacora.length } };

  // ---- Hoja 2: resumen ----
  const resumen = libro.addWorksheet('Resumen');
  resumen.columns = [{ width: 46 }, { width: 14 }];
  const titulo = (texto) => {
    const fila = resumen.addRow([texto]);
    fila.font = { bold: true, size: 12, color: { argb: 'FF85652F' } };
  };
  const tabla = (encabezados, filas) => {
    const filaEncabezado = resumen.addRow(encabezados);
    filaEncabezado.font = { bold: true, color: { argb: 'FFFFF3DA' } };
    filaEncabezado.eachCell((celda) => { celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3D36' } }; });
    filas.forEach((fila) => resumen.addRow(fila));
    resumen.addRow([]);
  };
  const contar = (campo) => Object.entries(eventos.reduce((conteo, evento) => ({ ...conteo, [evento[campo] || '—']: (conteo[evento[campo] || '—'] ?? 0) + 1 }), {}))
    .sort((a, b) => b[1] - a[1]);

  titulo('Bitácora de MySPA');
  resumen.addRow(['Generado', new Date().toLocaleString('es-MX')]);
  resumen.addRow(['Total de eventos', eventos.length]);
  resumen.addRow(['Primer evento', eventos[0]?.Fecha ?? '—']);
  resumen.addRow(['Último evento', eventos.at(-1)?.Fecha ?? '—']);
  resumen.addRow([]);
  titulo('Eventos por nivel');
  tabla(['Nivel', 'Eventos'], contar('Nivel'));
  titulo('Eventos por origen');
  tabla(['Origen', 'Eventos'], contar('Origen'));
  titulo('Eventos por usuario');
  tabla(['Usuario', 'Eventos'], contar('Usuario'));
  titulo('Acciones más frecuentes');
  tabla(['Acción', 'Veces'], contar('Acción').slice(0, 30));

  const buffer = await libro.xlsx.writeBuffer();
  if (guardar) await libro.xlsx.writeFile(rutaBitacoraExcel);
  return buffer;
}

// npm run exportarBitacora -> crea api/logs/bitacora.xlsx
if (process.argv[1]?.endsWith('bitacoraExcel.js')) {
  generarExcelBitacora()
    .then(() => console.log(`Bitácora exportada a ${rutaBitacoraExcel}`))
    .catch((error) => { console.error('No se pudo exportar la bitácora:', error.message); process.exitCode = 1; });
}

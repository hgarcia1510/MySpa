/**
 * Datos de DEMOSTRACIÓN para ver el dashboard lleno (12 meses de clientes, reservaciones,
 * servicios, reseñas, visitas, gastos de publicidad, competencia y DAFO).
 *
 *   npm run datosDemo            -> los agrega (usa tus salas, tratamientos, productos y empleados)
 *   npm run datosDemo -- --borrar -> quita SOLO lo que agregó este script
 *
 * Los clientes demo usan el usuario demo_1, demo_2… con contraseña demo123.
 */
import mysql from 'mysql2/promise';
import bcrypt from 'bcryptjs';
import { calcularCostoServicio, calcularCostoTratamiento } from '@myspa/compartido';

const conexion = await mysql.createConnection({
  host: process.env.BD_HOST ?? 'localhost',
  user: process.env.BD_USUARIO ?? 'root',
  password: process.env.BD_CONTRASENIA ?? '',
  database: process.env.BD_NOMBRE ?? 'mySpa',
  dateStrings: true,
});

const competidoresDemo = [
  { nombre: 'Spa Serenidad', factorVentas: 1.6, precio: 1.15, calificacion: 4.4, caracteristicas: 'Cadena con 3 sucursales, fuerte en masajes y paquetes para parejas' },
  { nombre: 'Oasis Day Spa', factorVentas: 1.1, precio: 0.85, calificacion: 4.1, caracteristicas: 'Precios bajos, promociones constantes en redes sociales' },
  { nombre: 'Bambú Wellness', factorVentas: 0.7, precio: 1.4, calificacion: 4.7, caracteristicas: 'Experiencia premium, tratamientos orgánicos, sin app de reservaciones' },
];
const dafoDemo = [
  ['Fortaleza', 'Reservación en línea desde web y app móvil'],
  ['Fortaleza', 'Salas temáticas con tratamientos personalizados'],
  ['Debilidad', 'Marca nueva, poco reconocida en la ciudad'],
  ['Debilidad', 'Dependencia de pocos tratamientos para la mayoría de las ventas'],
  ['Oportunidad', 'Crecimiento del turismo de bienestar en la región'],
  ['Oportunidad', 'Convenios con empresas para paquetes de bienestar laboral'],
  ['Amenaza', 'Competidores con precios más bajos y promociones agresivas'],
  ['Amenaza', 'Aumento en el costo de los productos importados'],
];
const marcaGasto = '[Demo]';

async function borrar() {
  const [clientes] = await conexion.query("SELECT c.idCliente, c.idPersona, c.idUsuario FROM cliente c JOIN usuario u ON u.idUsuario = c.idUsuario WHERE u.nombreUsuario LIKE 'demo\\_%'");
  if (clientes.length) {
    const ids = clientes.map((c) => c.idCliente);
    await conexion.query('DELETE sv FROM servicio sv JOIN reservacion r ON r.idReservacion = sv.idReservacion WHERE r.idCliente IN (?)', [ids]);
    await conexion.query('DELETE FROM reservacion WHERE idCliente IN (?)', [ids]);
    await conexion.query('DELETE FROM cliente WHERE idCliente IN (?)', [ids]);
    await conexion.query('DELETE FROM persona WHERE idPersona IN (?)', [clientes.map((c) => c.idPersona)]);
    await conexion.query('DELETE FROM usuario WHERE idUsuario IN (?)', [clientes.map((c) => c.idUsuario)]);
  }
  const [[rango]] = await conexion.query("SELECT MAX(IF(indicador = 'demoEventoDesde', meta, NULL)) AS desde, MAX(IF(indicador = 'demoEventoHasta', meta, NULL)) AS hasta FROM objetivo");
  if (rango.desde !== null) await conexion.query('DELETE FROM evento WHERE idEvento BETWEEN ? AND ?', [rango.desde, rango.hasta]);
  await conexion.query("DELETE FROM objetivo WHERE indicador IN ('demoEventoDesde', 'demoEventoHasta')");
  await conexion.query('DELETE FROM gastoMarketing WHERE descripcion LIKE ?', [`${marcaGasto}%`]);
  await conexion.query('DELETE FROM competidor WHERE nombre IN (?)', [competidoresDemo.map((c) => c.nombre)]);
  await conexion.query('DELETE FROM dafo WHERE descripcion IN (?)', [dafoDemo.map(([, d]) => d)]);
  console.log(`Datos demo eliminados (${clientes.length} clientes demo).`);
}

// Números pseudoaleatorios con semilla: siempre genera los mismos datos
let semilla = 20261129;
const aleatorio = () => { semilla = (semilla * 1664525 + 1013904223) % 4294967296; return semilla / 4294967296; };
const entre = (minimo, maximo) => Math.floor(aleatorio() * (maximo - minimo + 1)) + minimo;
const elegir = (lista) => lista[Math.floor(aleatorio() * lista.length)];
const elegirPeso = (opciones) => { let r = aleatorio() * opciones.reduce((t, [, p]) => t + p, 0); for (const [valor, peso] of opciones) { if ((r -= peso) <= 0) return valor; } return opciones[0][0]; };
const dd = (n) => String(n).padStart(2, '0');
const aFechaBd = (f) => `${f.getFullYear()}-${dd(f.getMonth() + 1)}-${dd(f.getDate())} ${dd(f.getHours())}:${dd(f.getMinutes())}:${dd(f.getSeconds())}`;

async function agregar() {
  const [[existe]] = await conexion.query("SELECT COUNT(*) AS n FROM usuario WHERE nombreUsuario LIKE 'demo\\_%'");
  if (existe.n) return console.log('Ya hay datos demo. Bórralos primero con: npm run datosDemo -- --borrar');

  const [salas] = await conexion.query("SELECT idSala FROM sala WHERE estatus = 'Activo'");
  const [tratamientos] = await conexion.query("SELECT idTratamiento FROM tratamiento WHERE estatus = 'Activo'");
  const [productos] = await conexion.query("SELECT idProducto, precioUso FROM producto WHERE estatus = 'Activo'");
  const [empleados] = await conexion.query("SELECT idEmpleado FROM empleado WHERE estatus = 'Activo'");
  if (!salas.length || !tratamientos.length || !productos.length || !empleados.length) {
    return console.log('Primero registra al menos una sala, un tratamiento, un producto y un empleado activos.');
  }

  const ahora = new Date();
  const inicio = new Date(ahora.getFullYear(), ahora.getMonth() - 12, 1);
  const diasTotales = Math.round((ahora - inicio) / 86400000);
  const hash = await bcrypt.hash('demo123', 10);
  const nombres = { Femenino: ['Ana', 'María', 'Lucía', 'Sofía', 'Valeria', 'Camila', 'Fernanda', 'Daniela', 'Paola', 'Andrea', 'Regina', 'Ximena'], Masculino: ['Carlos', 'Luis', 'Jorge', 'Miguel', 'Diego', 'Andrés', 'Ricardo', 'Emilio'], Otro: ['Alex', 'Sam'] };
  const apellidos = ['García', 'Hernández', 'López', 'Martínez', 'González', 'Pérez', 'Rodríguez', 'Sánchez', 'Ramírez', 'Torres', 'Flores', 'Rivera', 'Gómez', 'Díaz', 'Cruz', 'Morales'];
  const comentarios = ['Excelente atención, salí como nueva.', 'Muy relajante, la sala estaba impecable.', 'Me encantó el masaje, regresaré pronto.', 'Buen servicio, aunque tardaron un poco en atenderme.', 'El ambiente es muy agradable y el personal amable.', 'Precio justo por la calidad.', 'Podrían mejorar la puntualidad.', 'La reservación desde la app fue muy fácil.', 'Increíble experiencia, totalmente recomendable.', 'Me gustaría que hubiera más horarios en fin de semana.'];
  const quitarAcentos = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

  let reservacionesCreadas = 0;
  let serviciosCreados = 0;
  let resenasCreadas = 0;
  const totalClientes = 60;

  for (let i = 1; i <= totalClientes; i++) {
    const genero = elegirPeso([['Femenino', 62], ['Masculino', 34], ['Otro', 4]]);
    const nombre = elegir(nombres[genero]);
    const paterno = elegir(apellidos);
    const materno = elegir(apellidos);
    const nacimiento = new Date(ahora.getFullYear() - elegirPeso([[entre(19, 24), 15], [entre(25, 34), 35], [entre(35, 44), 28], [entre(45, 54), 15], [entre(55, 68), 7]]), entre(0, 11), entre(1, 28));
    const letras = quitarAcentos(`${paterno.slice(0, 2)}${materno[0]}${nombre[0]}`);
    const rfc = `${letras}${String(nacimiento.getFullYear()).slice(2)}${dd(nacimiento.getMonth() + 1)}${dd(nacimiento.getDate())}${quitarAcentos(elegir(['H', 'K', 'M']))}${entre(1, 9)}${elegir(['A', 'B', '3'])}`;
    // Más altas en los meses recientes (el negocio va creciendo)
    const diaAlta = Math.floor(diasTotales * Math.sqrt(aleatorio()));
    const alta = new Date(inicio.getTime() + diaAlta * 86400000 + entre(9, 20) * 3600000);

    const [usuario] = await conexion.query('INSERT INTO usuario SET ?', [{ nombreUsuario: `demo_${i}`, contrasenia: hash, rol: 'Cliente' }]);
    const [persona] = await conexion.query('INSERT INTO persona SET ?', [{ nombre, apellidoPaterno: paterno, apellidoMaterno: materno, genero, rfc, domicilio: 'León, Gto.', telefono: `477${entre(1000000, 9999999)}` }]);
    const [cliente] = await conexion.query('INSERT INTO cliente SET ?', [{ numeroUnico: `${letras}${alta.getTime()}`, correo: `demo${i}@demo.myspa`, idPersona: persona.insertId, idUsuario: usuario.insertId }]);

    const leal = aleatorio() < 0.45;
    const visitas = leal ? entre(3, 9) : entre(1, 2);
    for (let v = 0; v < visitas; v++) {
      const dia = new Date(alta.getTime() + aleatorio() * (ahora.getTime() + 14 * 86400000 - alta.getTime()));
      if (aleatorio() < 0.3 && dia.getDay() >= 1 && dia.getDay() <= 4) dia.setDate(dia.getDate() + (6 - dia.getDay())); // más demanda en fin de semana
      dia.setHours(elegirPeso([[10, 8], [11, 10], [12, 9], [13, 7], [16, 12], [17, 14], [18, 12], [19, 6]]), elegir([0, 30]), 0);
      const fecha = aFechaBd(dia);
      const pasada = dia < ahora;
      const estatus = !pasada ? 'Pendiente' : elegirPeso([['Atendida', 80], ['Cancelada', 12], ['Pendiente', 8]]);
      const canal = elegirPeso([['Web', 48], ['Movil', 32], ['Mostrador', 20]]);
      const [reservacion] = await conexion.query('INSERT INTO reservacion SET ?', [{ fecha, estatus, canal, idCliente: cliente.insertId, idSala: elegir(salas).idSala }]);
      reservacionesCreadas++;
      if (estatus !== 'Atendida') continue;

      const [servicio] = await conexion.query('INSERT INTO servicio SET ?', [{ fecha, idReservacion: reservacion.insertId, idEmpleado: elegir(empleados).idEmpleado }]);
      serviciosCreados++;
      const tratamientosServicio = [];
      for (let t = 0; t < elegirPeso([[1, 60], [2, 32], [3, 8]]); t++) {
        const productosUsados = [...new Map(Array.from({ length: entre(1, 3) }, () => elegir(productos)).map((p) => [p.idProducto, p])).values()];
        const costo = calcularCostoTratamiento(productosUsados);
        // Los primeros tratamientos de la lista son los más populares
        const tratamiento = tratamientos[Math.min(Math.floor(aleatorio() ** 1.6 * tratamientos.length), tratamientos.length - 1)];
        const [st] = await conexion.query('INSERT INTO servicioTratamiento SET ?', [{ costo, idServicio: servicio.insertId, idTratamiento: tratamiento.idTratamiento }]);
        await conexion.query('INSERT INTO servicioTratamientoProducto (idServicioTratamiento, idProducto, precioUso) VALUES ?', [productosUsados.map((p) => [st.insertId, p.idProducto, p.precioUso])]);
        tratamientosServicio.push({ costo });
      }
      await conexion.query('UPDATE servicio SET costo = ? WHERE idServicio = ?', [calcularCostoServicio(tratamientosServicio), servicio.insertId]);

      if (aleatorio() < 0.55) {
        const calificacion = elegirPeso([[5, 46], [4, 34], [3, 12], [2, 5], [1, 3]]);
        const recomendaria = Math.min(10, Math.max(0, calificacion * 2 + entre(-2, 1)));
        const fechaResena = new Date(Math.min(dia.getTime() + entre(2, 48) * 3600000, ahora.getTime()));
        await conexion.query('INSERT INTO resena SET ?', [{ calificacion, recomendaria, comentario: aleatorio() < 0.5 ? elegir(comentarios) : null, fecha: aFechaBd(fechaResena), idServicio: servicio.insertId }]);
        resenasCreadas++;
      }
    }
  }

  // Visitas (web / app) con su duración, e instalaciones de la app
  const eventos = [];
  for (let d = 0; d <= diasTotales; d++) {
    const dia = new Date(inicio.getTime() + d * 86400000);
    if (dia > ahora) break;
    const visitasDia = Math.round((6 + (d / diasTotales) * 22) * (0.7 + aleatorio() * 0.6) * ([0, 6].includes(dia.getDay()) ? 1.3 : 1));
    for (let v = 0; v < visitasDia; v++) {
      dia.setHours(entre(8, 22), entre(0, 59), entre(0, 59));
      if (dia > ahora) continue;
      eventos.push(['Visita', aleatorio() < 0.62 ? 'Web' : 'Movil', aFechaBd(dia), entre(20, 540)]);
    }
    if (aleatorio() < 0.35 + (d / diasTotales) * 0.4) eventos.push(['Instalacion', aleatorio() < 0.7 ? 'Movil' : 'Web', aFechaBd(dia), 0]);
  }
  const [[{ siguiente }]] = await conexion.query('SELECT COALESCE(MAX(idEvento), 0) + 1 AS siguiente FROM evento');
  for (let i = 0; i < eventos.length; i += 1000) {
    await conexion.query('INSERT INTO evento (tipo, plataforma, fecha, duracionSegundos) VALUES ?', [eventos.slice(i, i + 1000)]);
  }
  const [[{ ultimo }]] = await conexion.query('SELECT MAX(idEvento) AS ultimo FROM evento');
  await conexion.query("INSERT INTO objetivo (indicador, meta) VALUES ('demoEventoDesde', ?), ('demoEventoHasta', ?) ON DUPLICATE KEY UPDATE meta = VALUES(meta)", [siguiente, ultimo]);

  // Gasto de publicidad mensual por canal
  const canales = [
    { canal: 'Redes sociales', monto: [450, 800], cpm: 25, ctr: 0.018, conversion: 0.06 },
    { canal: 'PPC', monto: [300, 650], cpm: 60, ctr: 0.045, conversion: 0.08 },
    { canal: 'Display', monto: [150, 300], cpm: 15, ctr: 0.004, conversion: 0.03 },
    { canal: 'Correo', monto: [60, 120], cpm: 120, ctr: 0.06, conversion: 0.05 },
  ];
  const gastos = [];
  for (let m = 0; m <= 12; m++) {
    const mes = new Date(inicio.getFullYear(), inicio.getMonth() + m, 1);
    for (const c of canales) {
      const monto = entre(...c.monto) * (1 + m * 0.03);
      const impresiones = Math.round((monto / c.cpm) * 1000 * (0.8 + aleatorio() * 0.4));
      const clics = Math.round(impresiones * c.ctr * (0.8 + aleatorio() * 0.4));
      gastos.push([c.canal, `${mes.getFullYear()}-${dd(mes.getMonth() + 1)}-01`, monto.toFixed(2), impresiones, clics, Math.round(clics * c.conversion), `${marcaGasto} Campaña ${c.canal.toLowerCase()}`]);
    }
  }
  await conexion.query('INSERT INTO gastoMarketing (canal, fecha, monto, impresiones, clics, conversiones, descripcion) VALUES ?', [gastos]);

  // Competencia (proporcional a las ventas del spa) y DAFO
  const [[{ ventasMes, ticket }]] = await conexion.query('SELECT COALESCE(SUM(costo), 0) / 6 AS ventasMes, COALESCE(AVG(costo), 0) AS ticket FROM servicio WHERE fecha >= ?', [aFechaBd(new Date(ahora.getFullYear(), ahora.getMonth() - 5, 1))]);
  await conexion.query('INSERT INTO competidor (nombre, precioPromedio, calificacion, ventasMensuales, caracteristicas) VALUES ?', [
    competidoresDemo.map((c) => [c.nombre, (Number(ticket) * c.precio).toFixed(2), c.calificacion, (Number(ventasMes) * c.factorVentas).toFixed(2), c.caracteristicas]),
  ]);
  await conexion.query('INSERT INTO dafo (tipo, descripcion) VALUES ?', [dafoDemo]);

  console.log(`Datos demo agregados: ${totalClientes} clientes, ${reservacionesCreadas} reservaciones, ${serviciosCreados} servicios, ${resenasCreadas} reseñas, ${eventos.length} visitas/instalaciones, ${gastos.length} gastos de publicidad.`);
}

try {
  await (process.argv.includes('--borrar') ? borrar() : agregar());
} catch (error) {
  console.error('No se pudieron generar los datos demo:', error.message);
  process.exitCode = 1;
} finally {
  await conexion.end();
}

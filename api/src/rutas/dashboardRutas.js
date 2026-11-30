import { Router } from 'express';
import { conexionBd } from '../config/baseDatos.js';
import { verificarToken, permitirRoles } from '../middlewares/autenticacion.js';
import { ErrorNegocio } from '../utilidades/errores.js';
import { estatusReservacion, roles } from '@myspa/compartido';

/**
 * Dashboard del administrador: KPIs, clientes, marketing, feedback, competencia,
 * tendencias, DAFO y objetivos. Todo se calcula con los datos reales de la base.
 */
export const dashboardRutas = Router();
dashboardRutas.use(verificarToken, permitirRoles(roles.empleado));

export const canalesPublicidad = ['Redes sociales', 'PPC', 'Display', 'Correo', 'Otro'];
const tiposDafo = ['Fortaleza', 'Debilidad', 'Oportunidad', 'Amenaza'];
const indicadores = ['ventasMes', 'clientesNuevosMes', 'tasaConversion', 'tasaRetencion', 'calificacion', 'cuotaMercado'];
const nombresCanalVenta = { Web: 'Web', Movil: 'App móvil', Mostrador: 'Mostrador' };
const diasSemana = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

// ---------- utilidades ----------
const dosDigitos = (numero) => String(numero).padStart(2, '0');
const aFechaBd = (fecha) =>
  `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())} ${dosDigitos(fecha.getHours())}:${dosDigitos(fecha.getMinutes())}:${dosDigitos(fecha.getSeconds())}`;
const deFechaBd = (texto) => new Date(texto.replace(' ', 'T'));
const claveMes = (fecha) => fecha.slice(0, 7);
const enRango = (fecha, desde, hasta) => fecha >= desde && fecha < hasta;
const suma = (lista, valor) => lista.reduce((total, elemento) => total + Number(valor(elemento) ?? 0), 0);
const porcentaje = (parte, total) => (total ? (parte / total) * 100 : null);
const cambio = (actual, anterior) => (anterior ? ((actual - anterior) / anterior) * 100 : null);
const redondear = (numero, decimales = 1) => (numero === null || numero === undefined || Number.isNaN(numero) ? null : Number(numero.toFixed(decimales)));

function agrupar(lista, clave, valor = () => 0) {
  const grupos = new Map();
  for (const elemento of lista) {
    const nombre = clave(elemento) ?? 'Sin dato';
    const grupo = grupos.get(nombre) ?? { nombre, total: 0, cantidad: 0 };
    grupo.total += Number(valor(elemento) ?? 0);
    grupo.cantidad += 1;
    grupos.set(nombre, grupo);
  }
  return [...grupos.values()].sort((a, b) => b.total - a.total || b.cantidad - a.cantidad);
}

function mesesDelPeriodo(inicio, meses) {
  return Array.from({ length: meses }, (_, indice) => {
    const fecha = new Date(inicio.getFullYear(), inicio.getMonth() + indice, 1);
    return `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}`;
  });
}

/** El número único del cliente termina con la marca de tiempo (ms) de su registro. */
function fechaAltaCliente(numeroUnico) {
  const coincidencia = /(\d{13})$/.exec(numeroUnico ?? '');
  return coincidencia ? aFechaBd(new Date(Number(coincidencia[1]))) : null;
}

/** El RFC de persona física trae la fecha de nacimiento (AAMMDD) después de las 4 letras. */
function edadPorRfc(rfc, hoy = new Date()) {
  const coincidencia = /^[A-ZÑ&]{4}(\d{2})(\d{2})(\d{2})/.exec((rfc ?? '').toUpperCase());
  if (!coincidencia) return null;
  const [, anio, mes, dia] = coincidencia.map(Number);
  const anioCompleto = anio + (anio > hoy.getFullYear() % 100 ? 1900 : 2000);
  let edad = hoy.getFullYear() - anioCompleto;
  if (hoy.getMonth() + 1 < mes || (hoy.getMonth() + 1 === mes && hoy.getDate() < dia)) edad -= 1;
  return edad > 0 && edad < 110 ? edad : null;
}

function rangoEdad(edad) {
  if (edad === null) return 'Sin dato';
  if (edad < 25) return '18-24';
  if (edad < 35) return '25-34';
  if (edad < 45) return '35-44';
  if (edad < 55) return '45-54';
  return '55+';
}

/** Regresión lineal simple sobre la serie mensual para proyectar el siguiente mes. */
function proyectar(valores) {
  const n = valores.length;
  if (n < 2) return { pendiente: null, siguiente: null };
  const promedioX = (n - 1) / 2;
  const promedioY = valores.reduce((a, b) => a + b, 0) / n;
  let numerador = 0;
  let denominador = 0;
  valores.forEach((y, x) => { numerador += (x - promedioX) * (y - promedioY); denominador += (x - promedioX) ** 2; });
  const pendiente = numerador / denominador;
  return { pendiente, siguiente: Math.max(0, promedioY + pendiente * (n - promedioX)) };
}

// ---------- GET /api/dashboard?meses=6 ----------
dashboardRutas.get('/', async (peticion, respuesta) => {
  const meses = [1, 3, 6, 12].includes(Number(peticion.query.meses)) ? Number(peticion.query.meses) : 6;
  const ahora = new Date();
  const fechaInicio = new Date(ahora.getFullYear(), ahora.getMonth() - (meses - 1), 1);
  const fechaInicioPrevio = new Date(fechaInicio.getFullYear(), fechaInicio.getMonth() - meses, 1);
  const inicio = aFechaBd(fechaInicio);
  const inicioPrevio = aFechaBd(fechaInicioPrevio);
  const fin = aFechaBd(ahora);
  const listaMeses = mesesDelPeriodo(fechaInicio, meses);

  const [[servicios], [reservaciones], [clientes], [tratamientos], [productos], [eventos], [resenas], [gastos], [competidores], [dafo], [objetivos]] =
    await Promise.all([
      conexionBd.query(`
        SELECT sv.idServicio, sv.fecha, sv.costo, r.idCliente, r.canal, s.nombre AS sala, su.nombre AS sucursal
        FROM servicio sv
        JOIN reservacion r ON r.idReservacion = sv.idReservacion
        JOIN sala s        ON s.idSala = r.idSala
        JOIN sucursal su   ON su.idSucursal = s.idSucursal`),
      conexionBd.query(`
        SELECT r.idReservacion, r.fecha, r.estatus, r.canal, r.idCliente, su.nombre AS sucursal
        FROM reservacion r JOIN sala s ON s.idSala = r.idSala JOIN sucursal su ON su.idSucursal = s.idSucursal`),
      conexionBd.query("SELECT c.idCliente, c.numeroUnico, c.estatus, p.genero, p.rfc, CONCAT_WS(' ', p.nombre, p.apellidoPaterno) AS nombreCliente FROM cliente c JOIN persona p ON p.idPersona = c.idPersona"),
      conexionBd.query(`
        SELECT t.nombre, st.costo, sv.fecha
        FROM servicioTratamiento st JOIN tratamiento t ON t.idTratamiento = st.idTratamiento JOIN servicio sv ON sv.idServicio = st.idServicio
        WHERE sv.fecha >= ?`, [inicioPrevio]),
      conexionBd.query(`
        SELECT pr.nombre, pr.marca, stp.precioUso
        FROM servicioTratamientoProducto stp
        JOIN producto pr ON pr.idProducto = stp.idProducto
        JOIN servicioTratamiento st ON st.idServicioTratamiento = stp.idServicioTratamiento
        JOIN servicio sv ON sv.idServicio = st.idServicio
        WHERE sv.fecha >= ? AND sv.fecha < ?`, [inicio, fin]),
      conexionBd.query(`
        SELECT tipo, plataforma, DATE_FORMAT(fecha, '%Y-%m') AS mes, fecha >= ? AS esActual,
               COUNT(*) AS total, SUM(duracionSegundos) AS segundos, SUM(duracionSegundos > 0) AS conDuracion
        FROM evento WHERE fecha >= ? GROUP BY tipo, plataforma, mes, esActual`, [inicio, inicioPrevio]),
      conexionBd.query(`
        SELECT re.idResena, re.calificacion, re.recomendaria, re.comentario, re.fecha, s.nombre AS sala,
               CONCAT_WS(' ', p.nombre, p.apellidoPaterno) AS nombreCliente
        FROM resena re
        JOIN servicio sv   ON sv.idServicio = re.idServicio
        JOIN reservacion r ON r.idReservacion = sv.idReservacion
        JOIN sala s        ON s.idSala = r.idSala
        JOIN cliente c     ON c.idCliente = r.idCliente
        JOIN persona p     ON p.idPersona = c.idPersona
        WHERE re.fecha >= ? ORDER BY re.fecha DESC`, [inicioPrevio]),
      conexionBd.query('SELECT * FROM gastoMarketing WHERE fecha >= ? ORDER BY fecha DESC, idGasto DESC', [inicioPrevio.slice(0, 10)]),
      conexionBd.query('SELECT * FROM competidor ORDER BY ventasMensuales DESC'),
      conexionBd.query('SELECT * FROM dafo ORDER BY idDafo'),
      conexionBd.query('SELECT * FROM objetivo'),
    ]);

  // ---------- 1. KPIs: ventas ----------
  const serviciosActual = servicios.filter((s) => enRango(s.fecha, inicio, fin));
  const serviciosPrevio = servicios.filter((s) => enRango(s.fecha, inicioPrevio, inicio));
  const ventas = suma(serviciosActual, (s) => s.costo);
  const ventasPrevio = suma(serviciosPrevio, (s) => s.costo);
  const ticketPromedio = serviciosActual.length ? ventas / serviciosActual.length : 0;
  const ticketPrevio = serviciosPrevio.length ? ventasPrevio / serviciosPrevio.length : 0;

  // Conversión de reservaciones: de las que ya pasaron, cuántas se atendieron
  const tasaConversionDe = (desde, hasta) => {
    const pasadas = reservaciones.filter((r) => enRango(r.fecha, desde, hasta));
    return { total: pasadas.length, atendidas: pasadas.filter((r) => r.estatus === estatusReservacion.atendida).length, canceladas: pasadas.filter((r) => r.estatus === estatusReservacion.cancelada).length };
  };
  const conversionActual = tasaConversionDe(inicio, fin);
  const conversionPrevio = tasaConversionDe(inicioPrevio, inicio);
  const tasaConversion = porcentaje(conversionActual.atendidas, conversionActual.total);
  const tasaConversionPrevio = porcentaje(conversionPrevio.atendidas, conversionPrevio.total);

  // Registros (alta de clientes)
  const clientesConAlta = clientes.map((c) => ({ ...c, alta: fechaAltaCliente(c.numeroUnico), edad: edadPorRfc(c.rfc) }));
  const nuevosActual = clientesConAlta.filter((c) => c.alta && enRango(c.alta, inicio, fin));
  const nuevosPrevio = clientesConAlta.filter((c) => c.alta && enRango(c.alta, inicioPrevio, inicio));

  // Engagement
  const sumaEventos = (tipo, actual, plataforma) =>
    suma(eventos.filter((e) => e.tipo === tipo && Boolean(Number(e.esActual)) === actual && (!plataforma || e.plataforma === plataforma)), (e) => e.total);
  const visitas = sumaEventos('Visita', true);
  const visitasPrevio = sumaEventos('Visita', false);
  const eventosVisitaActual = eventos.filter((e) => e.tipo === 'Visita' && Number(e.esActual));
  const segundosPromedio = suma(eventosVisitaActual, (e) => e.conDuracion) ? suma(eventosVisitaActual, (e) => e.segundos) / suma(eventosVisitaActual, (e) => e.conDuracion) : null;

  const ventasPorMes = listaMeses.map((mes) => {
    const delMes = serviciosActual.filter((s) => claveMes(s.fecha) === mes);
    return {
      mes,
      ventas: suma(delMes, (s) => s.costo),
      servicios: delMes.length,
      gasto: suma(gastos.filter((g) => claveMes(g.fecha) === mes), (g) => g.monto),
      visitas: suma(eventos.filter((e) => e.tipo === 'Visita' && e.mes === mes), (e) => e.total),
      clientesNuevos: nuevosActual.filter((c) => claveMes(c.alta) === mes).length,
    };
  });

  const kpis = {
    ventas: { valor: ventas, cambio: redondear(cambio(ventas, ventasPrevio)) },
    servicios: { valor: serviciosActual.length, cambio: redondear(cambio(serviciosActual.length, serviciosPrevio.length)) },
    ticketPromedio: { valor: ticketPromedio, cambio: redondear(cambio(ticketPromedio, ticketPrevio)) },
    clientesNuevos: { valor: nuevosActual.length, cambio: redondear(cambio(nuevosActual.length, nuevosPrevio.length)) },
    tasaConversion: { valor: redondear(tasaConversion), cambio: tasaConversion !== null && tasaConversionPrevio !== null ? redondear(tasaConversion - tasaConversionPrevio) : null },
    visitas: { valor: visitas, cambio: redondear(cambio(visitas, visitasPrevio)) },
  };

  const ventasPorCanal = agrupar(serviciosActual, (s) => nombresCanalVenta[s.canal] ?? s.canal, (s) => s.costo);
  const engagement = {
    visitasWeb: sumaEventos('Visita', true, 'Web'),
    visitasMovil: sumaEventos('Visita', true, 'Movil'),
    instalaciones: sumaEventos('Instalacion', true),
    instalacionesPrevio: sumaEventos('Instalacion', false),
    duracionPromedioSegundos: segundosPromedio === null ? null : Math.round(segundosPromedio),
  };
  const embudo = [
    { etapa: 'Visitas', valor: visitas },
    { etapa: 'Registros', valor: nuevosActual.length },
    { etapa: 'Reservaciones', valor: conversionActual.total },
    { etapa: 'Servicios atendidos', valor: conversionActual.atendidas },
  ];

  // ---------- 2. Clientes ----------
  const clientesPorId = new Map(clientesConAlta.map((c) => [c.idCliente, c]));
  const idsClientesActual = new Set(serviciosActual.map((s) => s.idCliente));
  const idsClientesPrevio = new Set(serviciosPrevio.map((s) => s.idCliente));
  const regresaron = [...idsClientesPrevio].filter((id) => idsClientesActual.has(id)).length;
  const tasaRetencion = porcentaje(regresaron, idsClientesPrevio.size);

  const serviciosPorCliente = agrupar(servicios.filter((s) => s.fecha < fin), (s) => s.idCliente);
  const tasaRecompra = porcentaje(serviciosPorCliente.filter((g) => g.cantidad >= 2).length, serviciosPorCliente.length);

  const clientesActivos = clientesConAlta.filter((c) => c.estatus === 'Activo');
  const demografia = {
    genero: agrupar(clientesActivos, (c) => c.genero).map(({ nombre, cantidad }) => ({ nombre, cantidad })),
    edad: ['18-24', '25-34', '35-44', '45-54', '55+', 'Sin dato']
      .map((rango) => ({ nombre: rango, cantidad: clientesActivos.filter((c) => rangoEdad(c.edad) === rango).length }))
      .filter((rango) => rango.nombre !== 'Sin dato' || rango.cantidad),
    ubicacion: agrupar(
      [...new Map(reservaciones.filter((r) => enRango(r.fecha, inicio, fin)).map((r) => [`${r.idCliente}|${r.sucursal}`, r])).values()],
      (r) => r.sucursal
    ).map(({ nombre, cantidad }) => ({ nombre, cantidad })),
    totalClientes: clientesActivos.length,
    edadPromedio: redondear(suma(clientesActivos.filter((c) => c.edad), (c) => c.edad) / (clientesActivos.filter((c) => c.edad).length || 1), 0) || null,
  };

  // Cohortes: mes del primer servicio -> % de esos clientes que regresan en los meses siguientes
  const primerServicio = new Map();
  for (const servicio of servicios) {
    const mes = claveMes(servicio.fecha);
    if (!primerServicio.has(servicio.idCliente) || mes < primerServicio.get(servicio.idCliente)) primerServicio.set(servicio.idCliente, mes);
  }
  const mesesConServicio = new Map();
  for (const servicio of servicios) {
    if (!mesesConServicio.has(servicio.idCliente)) mesesConServicio.set(servicio.idCliente, new Set());
    mesesConServicio.get(servicio.idCliente).add(claveMes(servicio.fecha));
  }
  const columnasCohorte = Math.min(meses, 6);
  const cohortes = listaMeses.slice(-6).map((mes) => {
    const integrantes = [...primerServicio].filter(([, primero]) => primero === mes).map(([id]) => id);
    const posicion = listaMeses.indexOf(mes);
    const retencion = Array.from({ length: columnasCohorte }, (_, desfase) => {
      const mesObjetivo = listaMeses[posicion + desfase];
      if (!mesObjetivo || !integrantes.length) return null;
      return redondear(porcentaje(integrantes.filter((id) => mesesConServicio.get(id).has(mesObjetivo)).length, integrantes.length), 0);
    });
    return { mes, clientes: integrantes.length, retencion };
  }).filter((cohorte) => cohorte.clientes > 0);

  // Comportamiento
  const serviciosPorClienteActual = agrupar(serviciosActual, (s) => s.idCliente);
  const frecuencia = [
    { nombre: '1 visita', cantidad: serviciosPorClienteActual.filter((g) => g.cantidad === 1).length },
    { nombre: '2 visitas', cantidad: serviciosPorClienteActual.filter((g) => g.cantidad === 2).length },
    { nombre: '3-4 visitas', cantidad: serviciosPorClienteActual.filter((g) => g.cantidad >= 3 && g.cantidad <= 4).length },
    { nombre: '5 o más', cantidad: serviciosPorClienteActual.filter((g) => g.cantidad >= 5).length },
  ];
  const tratamientosActual = tratamientos.filter((t) => enRango(t.fecha, inicio, fin));
  const tratamientosPrevio = tratamientos.filter((t) => enRango(t.fecha, inicioPrevio, inicio));
  const tratamientosPopulares = agrupar(tratamientosActual, (t) => t.nombre, (t) => t.costo)
    .sort((a, b) => b.cantidad - a.cantidad)
    .map((t) => {
      const antes = tratamientosPrevio.filter((p) => p.nombre === t.nombre).length;
      return { ...t, cambio: redondear(cambio(t.cantidad, antes)), nuevo: !antes };
    });
  const productosPopulares = agrupar(productos, (p) => `${p.nombre} · ${p.marca}`, (p) => p.precioUso).sort((a, b) => b.cantidad - a.cantidad).slice(0, 8);

  const reservacionesVigentes = reservaciones.filter((r) => enRango(r.fecha, inicio, fin) && r.estatus !== estatusReservacion.cancelada);
  const porDia = diasSemana.map((nombre, dia) => ({ nombre, cantidad: reservacionesVigentes.filter((r) => deFechaBd(r.fecha).getDay() === dia).length }));
  const horas = reservacionesVigentes.map((r) => deFechaBd(r.fecha).getHours());
  const porHora = horas.length
    ? Array.from({ length: Math.max(...horas) - Math.min(...horas) + 1 }, (_, i) => {
      const hora = Math.min(...horas) + i;
      return { nombre: `${dosDigitos(hora)}:00`, cantidad: horas.filter((h) => h === hora).length };
    })
    : [];

  const clientes_ = {
    demografia,
    tasaRetencion: redondear(tasaRetencion),
    tasaRecompra: redondear(tasaRecompra),
    clientesAtendidos: idsClientesActual.size,
    serviciosPorCliente: redondear(idsClientesActual.size ? serviciosActual.length / idsClientesActual.size : null),
    cohortes,
    frecuencia,
    tratamientosPopulares,
    productosPopulares,
    porDia,
    porHora,
    mejoresClientes: agrupar(serviciosActual, (s) => s.idCliente, (s) => s.costo).slice(0, 5).map((g) => ({
      nombre: clientesPorId.get(g.nombre)?.nombreCliente, numeroUnico: clientesPorId.get(g.nombre)?.numeroUnico, total: g.total, cantidad: g.cantidad,
    })),
  };

  // ---------- 3. Marketing ----------
  const gastosActual = gastos.filter((g) => enRango(g.fecha, inicio.slice(0, 10), fin.slice(0, 10) + '~'));
  const gastoTotal = suma(gastosActual, (g) => g.monto);
  const gastoPrevio = suma(gastos.filter((g) => enRango(g.fecha, inicioPrevio.slice(0, 10), inicio.slice(0, 10))), (g) => g.monto);
  const metricasPorCanal = canalesPublicidad.map((canal) => {
    const delCanal = gastosActual.filter((g) => g.canal === canal);
    const monto = suma(delCanal, (g) => g.monto);
    const impresiones = suma(delCanal, (g) => g.impresiones);
    const clics = suma(delCanal, (g) => g.clics);
    const conversiones = suma(delCanal, (g) => g.conversiones);
    const ingresoAtribuido = conversiones * ticketPromedio;
    return {
      canal, monto, impresiones, clics, conversiones,
      ctr: redondear(porcentaje(clics, impresiones), 2),
      cpc: clics ? redondear(monto / clics, 2) : null,
      cpa: conversiones ? redondear(monto / conversiones, 2) : null,
      ingresoAtribuido,
      roi: monto ? redondear(((ingresoAtribuido - monto) / monto) * 100) : null,
    };
  }).filter((c) => c.monto || c.impresiones);
  const marketing = {
    gastoTotal,
    gastoCambio: redondear(cambio(gastoTotal, gastoPrevio)),
    roi: gastoTotal ? redondear(((ventas - gastoTotal) / gastoTotal) * 100) : null,
    roas: gastoTotal ? redondear(ventas / gastoTotal, 2) : null,
    impresiones: suma(gastosActual, (g) => g.impresiones),
    clics: suma(gastosActual, (g) => g.clics),
    conversiones: suma(gastosActual, (g) => g.conversiones),
    ctr: redondear(porcentaje(suma(gastosActual, (g) => g.clics), suma(gastosActual, (g) => g.impresiones)), 2),
    porCanal: metricasPorCanal,
    gastos: gastosActual.slice(0, 50),
  };

  // ---------- 4. Feedback ----------
  const resenasActual = resenas.filter((r) => enRango(r.fecha, inicio, fin));
  const resenasPrevio = resenas.filter((r) => enRango(r.fecha, inicioPrevio, inicio));
  const promedioCalificacion = resenasActual.length ? suma(resenasActual, (r) => r.calificacion) / resenasActual.length : null;
  const promedioPrevio = resenasPrevio.length ? suma(resenasPrevio, (r) => r.calificacion) / resenasPrevio.length : null;
  const promotores = resenasActual.filter((r) => r.recomendaria >= 9).length;
  const detractores = resenasActual.filter((r) => r.recomendaria <= 6).length;
  const feedback = {
    total: resenasActual.length,
    promedio: redondear(promedioCalificacion, 2),
    cambioPromedio: promedioCalificacion !== null && promedioPrevio !== null ? redondear(promedioCalificacion - promedioPrevio, 2) : null,
    distribucion: [5, 4, 3, 2, 1].map((estrellas) => ({ estrellas, cantidad: resenasActual.filter((r) => r.calificacion === estrellas).length })),
    nps: resenasActual.length ? Math.round(porcentaje(promotores - detractores, resenasActual.length)) : null,
    promotores, detractores, pasivos: resenasActual.length - promotores - detractores,
    satisfaccion: redondear(porcentaje(resenasActual.filter((r) => r.calificacion >= 4).length, resenasActual.length)),
    comentarios: resenasActual.filter((r) => r.comentario).slice(0, 8),
  };

  // ---------- 5. Competencia ----------
  const ventasMensualesPropias = ventas / meses;
  const mercadoTotal = ventasMensualesPropias + suma(competidores, (c) => c.ventasMensuales);
  const cuotaMercado = competidores.length && mercadoTotal ? porcentaje(ventasMensualesPropias, mercadoTotal) : null;
  const competencia = [
    { idCompetidor: null, nombre: 'MySPA', esPropio: true, precioPromedio: ticketPromedio, calificacion: feedback.promedio, ventasMensuales: ventasMensualesPropias, caracteristicas: 'Nosotros' },
    ...competidores.map((c) => ({ ...c, precioPromedio: Number(c.precioPromedio), calificacion: Number(c.calificacion), ventasMensuales: Number(c.ventasMensuales) })),
  ].map((c) => ({ ...c, cuota: competidores.length ? redondear(porcentaje(c.ventasMensuales, mercadoTotal)) : null }));

  // ---------- 6. Tendencias ----------
  const mesesCompletos = ventasPorMes.slice(0, -1).map((m) => m.ventas);
  const { pendiente, siguiente } = proyectar(mesesCompletos.length >= 2 ? mesesCompletos : ventasPorMes.map((m) => m.ventas));
  const ascenso = tratamientosPopulares.filter((t) => t.cambio !== null && t.cambio > 0).sort((a, b) => b.cambio - a.cambio).slice(0, 3);
  const descenso = tratamientosPopulares.filter((t) => t.cambio !== null && t.cambio < 0).sort((a, b) => a.cambio - b.cambio).slice(0, 3);
  const diaFuerte = [...porDia].sort((a, b) => b.cantidad - a.cantidad)[0];
  const horaFuerte = [...porHora].sort((a, b) => b.cantidad - a.cantidad)[0];
  const hallazgos = [
    kpis.ventas.cambio !== null && `Las ventas ${kpis.ventas.cambio >= 0 ? 'crecieron' : 'bajaron'} ${Math.abs(kpis.ventas.cambio)} % contra el periodo anterior.`,
    diaFuerte?.cantidad && `El día con más demanda es ${diaFuerte.nombre}${horaFuerte?.cantidad ? `, sobre todo a las ${horaFuerte.nombre}` : ''}.`,
    ventasPorCanal[0] && `${ventasPorCanal[0].nombre} es el canal que más vende (${Math.round(porcentaje(ventasPorCanal[0].total, ventas) ?? 0)} % de las ventas).`,
    ascenso[0] && `«${ascenso[0].nombre}» está en ascenso: +${ascenso[0].cambio} % de demanda.`,
    descenso[0] && `«${descenso[0].nombre}» pierde demanda (${descenso[0].cambio} %).`,
    metricasPorCanal.length && (() => {
      const mejor = [...metricasPorCanal].filter((c) => c.roi !== null).sort((a, b) => b.roi - a.roi)[0];
      return mejor && `La publicidad en ${mejor.canal} es la más rentable (ROI estimado ${mejor.roi} %).`;
    })(),
    feedback.nps !== null && `NPS de ${feedback.nps}: ${feedback.nps >= 50 ? 'excelente lealtad' : feedback.nps >= 0 ? 'hay más promotores que detractores' : 'hay más detractores que promotores'}.`,
  ].filter(Boolean);
  const tendencias = { proyeccionSiguienteMes: siguiente, pendienteMensual: pendiente, ascenso, descenso, hallazgos };

  // ---------- 7. Objetivos ----------
  const metas = Object.fromEntries(objetivos.map((o) => [o.indicador, Number(o.meta)]));
  const actuales = {
    ventasMes: ventasMensualesPropias,
    clientesNuevosMes: nuevosActual.length / meses,
    tasaConversion,
    tasaRetencion: tasaRetencion ?? tasaRecompra,
    calificacion: promedioCalificacion,
    cuotaMercado,
  };
  const objetivos_ = indicadores.map((indicador) => ({
    indicador,
    meta: metas[indicador] ?? null,
    actual: redondear(actuales[indicador], 2),
    progreso: metas[indicador] && actuales[indicador] !== null ? redondear(porcentaje(actuales[indicador], metas[indicador])) : null,
  }));

  respuesta.json({
    periodo: { meses, inicio, fin, meses_: listaMeses },
    kpis,
    ventasPorMes,
    ventasPorSucursal: agrupar(serviciosActual, (s) => s.sucursal, (s) => s.costo),
    ventasPorSala: agrupar(serviciosActual, (s) => s.sala, (s) => s.costo),
    ventasPorCanal,
    engagement,
    embudo,
    clientes: clientes_,
    marketing,
    feedback,
    competencia: { cuotaMercado: redondear(cuotaMercado), competidores: competencia },
    tendencias,
    dafo,
    objetivos: objetivos_,
  });
});

// ---------- Captura de datos de marketing, competencia, DAFO y objetivos ----------
function numero(valor, nombre, { minimo = 0, maximo = Infinity, entero = false } = {}) {
  const convertido = Number(valor);
  if (valor === '' || valor === null || valor === undefined || !Number.isFinite(convertido) || convertido < minimo || convertido > maximo || (entero && !Number.isInteger(convertido))) {
    throw new ErrorNegocio(`${nombre} no es válido`);
  }
  return convertido;
}
const texto = (valor, nombre, largo, requerido = true) => {
  const limpio = String(valor ?? '').trim();
  if (requerido && !limpio) throw new ErrorNegocio(`${nombre} es obligatorio`);
  return limpio.slice(0, largo) || null;
};

dashboardRutas.post('/gastos', async (peticion, respuesta) => {
  const { canal, fecha } = peticion.body;
  if (!canalesPublicidad.includes(canal)) throw new ErrorNegocio('Selecciona un canal válido');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha ?? '')) throw new ErrorNegocio('La fecha no es válida');
  const datos = {
    canal, fecha,
    monto: numero(peticion.body.monto, 'El monto', { minimo: 0.01 }),
    impresiones: numero(peticion.body.impresiones || 0, 'Las impresiones', { entero: true }),
    clics: numero(peticion.body.clics || 0, 'Los clics', { entero: true }),
    conversiones: numero(peticion.body.conversiones || 0, 'Las conversiones', { entero: true }),
    descripcion: texto(peticion.body.descripcion, 'La descripción', 150, false),
  };
  const [resultado] = await conexionBd.query('INSERT INTO gastoMarketing SET ?', [datos]);
  respuesta.status(201).json({ idGasto: resultado.insertId, ...datos });
});

dashboardRutas.delete('/gastos/:id', async (peticion, respuesta) => {
  await conexionBd.query('DELETE FROM gastoMarketing WHERE idGasto = ?', [peticion.params.id]);
  respuesta.json({ mensaje: 'Gasto eliminado' });
});

dashboardRutas.post('/competidores', async (peticion, respuesta) => {
  const datos = {
    nombre: texto(peticion.body.nombre, 'El nombre', 80),
    precioPromedio: numero(peticion.body.precioPromedio, 'El precio promedio'),
    calificacion: numero(peticion.body.calificacion, 'La calificación', { minimo: 0, maximo: 5 }),
    ventasMensuales: numero(peticion.body.ventasMensuales, 'Las ventas mensuales'),
    caracteristicas: texto(peticion.body.caracteristicas, 'Las características', 250, false),
  };
  const [resultado] = await conexionBd.query('INSERT INTO competidor SET ?', [datos]);
  respuesta.status(201).json({ idCompetidor: resultado.insertId, ...datos });
});

dashboardRutas.delete('/competidores/:id', async (peticion, respuesta) => {
  await conexionBd.query('DELETE FROM competidor WHERE idCompetidor = ?', [peticion.params.id]);
  respuesta.json({ mensaje: 'Competidor eliminado' });
});

dashboardRutas.post('/dafo', async (peticion, respuesta) => {
  if (!tiposDafo.includes(peticion.body.tipo)) throw new ErrorNegocio('Tipo de DAFO no válido');
  const datos = { tipo: peticion.body.tipo, descripcion: texto(peticion.body.descripcion, 'La descripción', 250) };
  const [resultado] = await conexionBd.query('INSERT INTO dafo SET ?', [datos]);
  respuesta.status(201).json({ idDafo: resultado.insertId, ...datos });
});

dashboardRutas.delete('/dafo/:id', async (peticion, respuesta) => {
  await conexionBd.query('DELETE FROM dafo WHERE idDafo = ?', [peticion.params.id]);
  respuesta.json({ mensaje: 'Elemento eliminado' });
});

dashboardRutas.put('/objetivos', async (peticion, respuesta) => {
  const metas = Object.entries(peticion.body?.metas ?? {}).filter(([indicador]) => indicadores.includes(indicador));
  if (!metas.length) throw new ErrorNegocio('No hay metas para guardar');
  const valores = metas.map(([indicador, meta]) => [indicador, numero(meta, `La meta de ${indicador}`)]);
  await conexionBd.query('INSERT INTO objetivo (indicador, meta) VALUES ? ON DUPLICATE KEY UPDATE meta = VALUES(meta)', [valores]);
  respuesta.json({ mensaje: 'Metas guardadas' });
});

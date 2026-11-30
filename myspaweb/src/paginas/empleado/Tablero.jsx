import { useCallback, useEffect, useState } from 'react';
import { formatearFechaBd, formatearMoneda } from '@myspa/compartido';
import { api } from '../../api';
import { useAvisos } from '../../contexto/AvisosContexto';
import { BotonCarga, CargaSeccion, EstadoVacio } from '../../componentes/Cargando';
import VentanaFormulario from '../../componentes/VentanaFormulario';
import { IconoBasura, IconoEditar, IconoMas } from '../../componentes/Iconos';
import { BarrasHorizontales, Dona, Embudo, Estrellas, GraficaColumnas, GraficaLinea, Progreso } from '../../componentes/Graficas';
import { coloresSerie, compacto, monedaCompacta, nombreMes } from '../../formatoGraficas';

const pestanas = [
  { clave: 'resumen', texto: 'Resumen' },
  { clave: 'ventas', texto: 'Ventas y engagement' },
  { clave: 'clientes', texto: 'Clientes' },
  { clave: 'marketing', texto: 'Marketing' },
  { clave: 'feedback', texto: 'Feedback' },
  { clave: 'competencia', texto: 'Competencia' },
  { clave: 'estrategia', texto: 'Tendencias y DAFO' },
];

const periodos = [
  { meses: 1, texto: 'Este mes' },
  { meses: 3, texto: 'Últimos 3 meses' },
  { meses: 6, texto: 'Últimos 6 meses' },
  { meses: 12, texto: 'Últimos 12 meses' },
];

const canalesPublicidad = ['Redes sociales', 'PPC', 'Display', 'Correo', 'Otro'];

const moneda = (valor) => formatearMoneda(valor);
const porciento = (valor, decimales = 1) => (valor === null || valor === undefined ? '—' : `${Number(valor).toFixed(decimales)} %`);
const entero = (valor) => (valor === null || valor === undefined ? '—' : new Intl.NumberFormat('es-MX').format(valor));
const duracion = (segundos) => (segundos === null ? '—' : segundos < 60 ? `${segundos} s` : `${Math.floor(segundos / 60)} min ${segundos % 60} s`);

const definicionObjetivos = {
  ventasMes: { nombre: 'Ventas promedio por mes', formato: moneda },
  clientesNuevosMes: { nombre: 'Clientes nuevos por mes', formato: (v) => (v === null ? '—' : Number(v).toFixed(1)) },
  tasaConversion: { nombre: 'Reservaciones atendidas', formato: porciento },
  tasaRetencion: { nombre: 'Retención de clientes', formato: porciento },
  calificacion: { nombre: 'Calificación promedio', formato: (v) => (v === null ? '—' : `${Number(v).toFixed(2)} / 5`) },
  cuotaMercado: { nombre: 'Participación de mercado', formato: porciento },
};

// Dashboard del administrador (espacio de empleados)
export default function Tablero() {
  const { avisarError } = useAvisos();
  const [meses, setMeses] = useState(6);
  const [pestana, setPestana] = useState('resumen');
  const [recargas, setRecargas] = useState(0);
  const [respuesta, setRespuesta] = useState(null); // { clave, datos }
  const clave = `${meses}-${recargas}`;
  const cargando = respuesta?.clave !== clave;
  const datos = respuesta?.datos ?? null;
  const cargar = useCallback(() => setRecargas((actual) => actual + 1), []);

  useEffect(() => {
    let vigente = true;
    api.dashboard.obtener(meses)
      .then((nuevos) => { if (vigente) setRespuesta({ clave, datos: nuevos }); })
      .catch((error) => {
        if (!vigente) return;
        avisarError('No se pudo cargar el dashboard', error.message);
        setRespuesta((anterior) => ({ clave, datos: anterior?.datos ?? null }));
      });
    return () => { vigente = false; };
  }, [meses, clave, avisarError]);

  const Seccion = { resumen: Resumen, ventas: Ventas, clientes: Clientes, marketing: Marketing, feedback: Feedback, competencia: Competencia, estrategia: Estrategia }[pestana];

  return (
    <section className="tablero">
      <div className="encabezadoPagina">
        <div>
          <h1>Dashboard</h1>
          <p>Rendimiento del spa, clientes y marketing. Los cambios se comparan con el periodo anterior de la misma duración.</p>
        </div>
        <label className="campo selectorPeriodo">
          <span>Periodo</span>
          <select value={meses} onChange={(e) => setMeses(Number(e.target.value))}>
            {periodos.map((p) => <option key={p.meses} value={p.meses}>{p.texto}</option>)}
          </select>
        </label>
      </div>

      <nav className="pestanas" role="tablist">
        {pestanas.map((p) => (
          <button key={p.clave} role="tab" aria-selected={pestana === p.clave} className={pestana === p.clave ? 'activa' : ''} onClick={() => setPestana(p.clave)}>
            {p.texto}
          </button>
        ))}
      </nav>

      {!datos ? (cargando ? <CargaSeccion texto="Calculando indicadores…" /> : <EstadoVacio titulo="No se pudo cargar el dashboard" mensaje="Revisa la conexión con el servidor e inténtalo de nuevo." />) : (
        <div className={cargando ? 'recargando' : ''} key={pestana}>
          <Seccion datos={datos} recargar={cargar} />
        </div>
      )}
    </section>
  );
}

// ---------- piezas comunes ----------
function Kpi({ titulo, valor, cambio, unidadCambio = '%', invertir = false, nota }) {
  const tendencia = cambio === null || cambio === undefined ? null : cambio === 0 ? 'igual' : (cambio > 0) !== invertir ? 'sube' : 'baja';
  return (
    <article className="tarjeta kpi">
      <span className="tituloKpi">{titulo}</span>
      <b className="valorKpi">{valor}</b>
      {tendencia ? (
        <small className={`cambioKpi cambio_${tendencia}`}>
          {cambio > 0 ? '▲' : cambio < 0 ? '▼' : '■'} {Math.abs(cambio)}{unidadCambio === '%' ? ' %' : ` ${unidadCambio}`} vs. periodo anterior
        </small>
      ) : <small className="textoTenue">{nota ?? 'Sin periodo anterior para comparar'}</small>}
    </article>
  );
}

function Panel({ titulo, descripcion, acciones, ancho, children }) {
  return (
    <article className={`tarjeta panel ${ancho ? 'panelAncho' : ''}`}>
      <header className="cabeceraPanel">
        <div>
          <h3>{titulo}</h3>
          {descripcion && <p className="textoTenue">{descripcion}</p>}
        </div>
        {acciones}
      </header>
      {children}
    </article>
  );
}

/** Formulario en modal a partir de una lista de campos sencillos. */
function FormularioModal({ titulo, campos, inicial = {}, alGuardar, alCerrar, textoGuardar = 'Guardar', ...ventana }) {
  const [valores, setValores] = useState(inicial);
  const [guardando, setGuardando] = useState(false);
  const { avisarError } = useAvisos();

  async function enviar(evento) {
    evento.preventDefault();
    setGuardando(true);
    try {
      await alGuardar(valores);
    } catch (error) {
      avisarError('No se pudo guardar', error.message);
      setGuardando(false);
    }
  }

  return (
    <VentanaFormulario titulo={titulo} lema="Dashboard" foto={9} {...ventana} alCerrar={alCerrar} alEnviar={enviar}
      consejos={[...(ventana.consejos ?? []), 'Los campos con * son obligatorios']}
      acciones={(
        <>
          <button type="button" className="botonSecundario" onClick={alCerrar}>Cancelar</button>
          <BotonCarga cargando={guardando} type="submit">{textoGuardar}</BotonCarga>
        </>
      )}>
        <div className="rejillaFormulario">
          {campos.map((campo) => {
            const comun = { id: campo.nombre, required: campo.requerido, value: valores[campo.nombre] ?? '', onChange: (e) => setValores({ ...valores, [campo.nombre]: e.target.value }) };
            return (
              <label key={campo.nombre} className="campo" htmlFor={campo.nombre} style={campo.completo ? { gridColumn: '1 / -1' } : undefined}>
                <span>{campo.etiqueta}{campo.requerido && ' *'}</span>
                {campo.tipo === 'opciones' ? (
                  <select {...comun}><option value="">Selecciona…</option>{campo.opciones.map((o) => <option key={o}>{o}</option>)}</select>
                ) : campo.tipo === 'areaTexto' ? <textarea {...comun} maxLength={campo.largo} /> : (
                  <input {...comun} type={campo.tipo ?? 'text'} min={campo.minimo} max={campo.maximo} step={campo.paso ?? (campo.tipo === 'number' ? 'any' : undefined)} maxLength={campo.largo} />
                )}
              </label>
            );
          })}
        </div>
    </VentanaFormulario>
  );
}

function useEliminar(recargar) {
  const { confirmar, avisarExito, avisarError } = useAvisos();
  return async (titulo, accion) => {
    if (!(await confirmar({ titulo, mensaje: 'Esta acción no se puede deshacer.', textoAceptar: 'Eliminar', peligro: true }))) return;
    try {
      await accion();
      avisarExito('Eliminado');
      recargar();
    } catch (error) {
      avisarError('No se pudo eliminar', error.message);
    }
  };
}

// ---------- 1. Resumen: KPIs, objetivos y hallazgos ----------
function Resumen({ datos, recargar }) {
  const { kpis, ventasPorMes, tendencias, objetivos } = datos;
  const [editando, setEditando] = useState(false);
  const { avisarExito } = useAvisos();

  return (
    <>
      <div className="rejillaKpi">
        <Kpi titulo="Ventas totales" valor={moneda(kpis.ventas.valor)} cambio={kpis.ventas.cambio} />
        <Kpi titulo="Servicios atendidos" valor={entero(kpis.servicios.valor)} cambio={kpis.servicios.cambio} />
        <Kpi titulo="Ticket promedio" valor={moneda(kpis.ticketPromedio.valor)} cambio={kpis.ticketPromedio.cambio} />
        <Kpi titulo="Clientes nuevos (registros)" valor={entero(kpis.clientesNuevos.valor)} cambio={kpis.clientesNuevos.cambio} />
        <Kpi titulo="Reservaciones atendidas" valor={porciento(kpis.tasaConversion.valor)} cambio={kpis.tasaConversion.cambio} unidadCambio="pts" nota="Reservaciones que terminaron en servicio" />
        <Kpi titulo="Visitas web y app" valor={entero(kpis.visitas.valor)} cambio={kpis.visitas.cambio} />
      </div>

      <div className="rejillaPaneles">
        <Panel titulo="Ventas por mes" descripcion="El último punto es la proyección del siguiente mes según la tendencia." ancho>
          <GraficaLinea datos={ventasPorMes.map((m) => ({ etiqueta: nombreMes(m.mes), valor: m.ventas }))} proyeccion={tendencias.proyeccionSiguienteMes} formato={monedaCompacta} etiquetaSerie="Ventas" />
        </Panel>

        <Panel titulo="Objetivos e hitos" descripcion="Indicadores actuales contra la meta establecida."
          acciones={<button className="botonSecundario botonChico" onClick={() => setEditando(true)}><IconoEditar tamanio={15} /> Metas</button>}>
          <ul className="listaObjetivos">
            {objetivos.map((o) => {
              const definicion = definicionObjetivos[o.indicador];
              return (
                <li key={o.indicador}>
                  <div className="filaBarra">
                    <span>{definicion.nombre}</span>
                    <b>{o.progreso === null ? '—' : `${Math.round(o.progreso)} %`}</b>
                  </div>
                  <Progreso valor={o.progreso} />
                  <small className="textoTenue">{definicion.formato(o.actual)} de {definicion.formato(o.meta)}</small>
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel titulo="Hallazgos del periodo" descripcion="Generados a partir de los datos.">
          {tendencias.hallazgos.length ? (
            <ul className="listaHallazgos">{tendencias.hallazgos.map((h) => <li key={h}>{h}</li>)}</ul>
          ) : <p className="textoTenue">Aún no hay suficientes datos para generar hallazgos.</p>}
        </Panel>
      </div>

      {editando && (
        <FormularioModal
          titulo="Metas de los indicadores"
          subtitulo="Define a dónde quieres llevar el spa."
          consejos={['Los porcentajes van de 0 a 100', 'La calificación va de 0 a 5']}
          foto={5}
          campos={objetivos.map((o) => ({
            nombre: o.indicador, etiqueta: definicionObjetivos[o.indicador].nombre, tipo: 'number', requerido: true, minimo: 0,
            maximo: o.indicador === 'calificacion' ? 5 : ['tasaConversion', 'tasaRetencion', 'cuotaMercado'].includes(o.indicador) ? 100 : undefined,
          }))}
          inicial={Object.fromEntries(objetivos.map((o) => [o.indicador, o.meta ?? '']))}
          alCerrar={() => setEditando(false)}
          alGuardar={async (metas) => { await api.dashboard.guardarObjetivos(metas); setEditando(false); avisarExito('Metas guardadas'); recargar(); }}
        />
      )}
    </>
  );
}

// ---------- 1b. Ventas por región / canal y engagement ----------
function Ventas({ datos }) {
  const { ventasPorSucursal, ventasPorSala, ventasPorCanal, engagement, embudo, ventasPorMes } = datos;
  const aBarras = (lista) => lista.map((g) => ({ nombre: g.nombre, valor: g.total, cantidad: g.cantidad }));
  const detalleServicios = (d) => `${d.cantidad} servicio${d.cantidad === 1 ? '' : 's'}`;

  return (
    <>
      <div className="rejillaKpi">
        <Kpi titulo="Visitas web" valor={entero(engagement.visitasWeb)} nota="Sesiones en el navegador" />
        <Kpi titulo="Visitas app móvil" valor={entero(engagement.visitasMovil)} nota="Aperturas de la app" />
        <Kpi titulo="Tiempo de permanencia" valor={duracion(engagement.duracionPromedioSegundos)} nota="Promedio por visita" />
        <Kpi titulo="Instalaciones de la app" valor={entero(engagement.instalaciones)} cambio={engagement.instalacionesPrevio ? Math.round(((engagement.instalaciones - engagement.instalacionesPrevio) / engagement.instalacionesPrevio) * 100) : null} nota="App móvil y web instalada (PWA)" />
      </div>
      <div className="rejillaPaneles">
        <Panel titulo="Ventas por sucursal" descripcion="Ventas por región / ubicación.">
          <BarrasHorizontales datos={aBarras(ventasPorSucursal)} formato={moneda} detalle={detalleServicios} />
        </Panel>
        <Panel titulo="Ventas por canal" descripcion="Dónde se hizo la reservación.">
          <Dona datos={ventasPorCanal.map((g) => ({ nombre: g.nombre, valor: g.total }))} formato={monedaCompacta} titulo="Ventas por canal" />
        </Panel>
        <Panel titulo="Embudo de conversión" descripcion="De la visita al servicio atendido.">
          <Embudo etapas={embudo} />
        </Panel>
        <Panel titulo="Ventas por sala">
          <BarrasHorizontales datos={aBarras(ventasPorSala)} formato={moneda} detalle={detalleServicios} color={coloresSerie[1]} />
        </Panel>
        <Panel titulo="Visitas por mes" descripcion="Web y app móvil.">
          <GraficaColumnas datos={ventasPorMes.map((m) => ({ etiqueta: nombreMes(m.mes), valor: m.visitas }))} etiquetaSerie="Visitas" color={coloresSerie[4]} />
        </Panel>
        <Panel titulo="Clientes nuevos por mes" descripcion="Registros (conversiones).">
          <GraficaColumnas datos={ventasPorMes.map((m) => ({ etiqueta: nombreMes(m.mes), valor: m.clientesNuevos }))} etiquetaSerie="Clientes nuevos" color={coloresSerie[2]} />
        </Panel>
      </div>
    </>
  );
}

// ---------- 2. Análisis de clientes ----------
function Clientes({ datos }) {
  const { clientes } = datos;
  const { demografia } = clientes;
  const conValor = (lista) => lista.map((g) => ({ nombre: g.nombre, valor: g.cantidad, etiqueta: g.nombre }));
  const columnasCohorte = clientes.cohortes[0]?.retencion.length ?? 0;

  return (
    <>
      <div className="rejillaKpi">
        <Kpi titulo="Clientes activos" valor={entero(demografia.totalClientes)} nota={demografia.edadPromedio ? `Edad promedio: ${demografia.edadPromedio} años` : 'Edad calculada con el RFC'} />
        <Kpi titulo="Tasa de retención" valor={porciento(clientes.tasaRetencion)} nota="Clientes del periodo anterior que regresaron" />
        <Kpi titulo="Tasa de recompra" valor={porciento(clientes.tasaRecompra)} nota="Clientes con 2 o más servicios (histórico)" />
        <Kpi titulo="Servicios por cliente" valor={clientes.serviciosPorCliente ?? '—'} nota={`${clientes.clientesAtendidos} clientes atendidos en el periodo`} />
      </div>
      <div className="rejillaPaneles">
        <Panel titulo="Género">
          <Dona datos={conValor(demografia.genero)} titulo="Clientes por género" />
        </Panel>
        <Panel titulo="Edad" descripcion="Calculada con la fecha del RFC.">
          <GraficaColumnas datos={demografia.edad.map((g) => ({ etiqueta: g.nombre, valor: g.cantidad }))} etiquetaSerie="Clientes" color={coloresSerie[2]} />
        </Panel>
        <Panel titulo="Ubicación" descripcion="Clientes distintos que reservaron en cada sucursal.">
          <BarrasHorizontales datos={conValor(demografia.ubicacion)} formato={entero} color={coloresSerie[4]} />
        </Panel>

        <Panel titulo="Análisis de cohortes" descripcion="Mes del primer servicio y % de esos clientes que regresan en los meses siguientes." ancho>
          {clientes.cohortes.some((c) => c.clientes) ? (
            <div className="contenedorTabla">
              <table className="tablaCohortes">
                <thead><tr><th>Cohorte</th><th>Clientes</th>{Array.from({ length: columnasCohorte }, (_, i) => <th key={i}>Mes {i}</th>)}</tr></thead>
                <tbody>
                  {clientes.cohortes.map((c) => (
                    <tr key={c.mes}>
                      <td><b>{nombreMes(c.mes)}</b></td>
                      <td>{c.clientes}</td>
                      {c.retencion.map((valor, i) => (
                        <td key={i} className={valor >= 50 ? 'celdaCohorte celdaOscura' : 'celdaCohorte'} style={valor !== null ? { '--intensidad': valor / 100 } : undefined}>
                          {valor === null ? '' : `${valor} %`}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="textoTenue">Aún no hay servicios en este periodo.</p>}
        </Panel>

        <Panel titulo="Tratamientos más populares" descripcion="Veces realizado e ingresos.">
          <BarrasHorizontales datos={clientes.tratamientosPopulares.slice(0, 8).map((t) => ({ ...t, valor: t.cantidad }))} formato={entero}
            detalle={(t) => `${moneda(t.total)}${t.cambio !== null ? ` · ${t.cambio > 0 ? '+' : ''}${t.cambio} % vs. anterior` : t.nuevo ? ' · nuevo' : ''}`} />
        </Panel>
        <Panel titulo="Productos más usados">
          <BarrasHorizontales datos={clientes.productosPopulares.map((p) => ({ ...p, valor: p.cantidad }))} formato={entero} detalle={(p) => moneda(p.total)} color={coloresSerie[1]} />
        </Panel>
        <Panel titulo="Frecuencia de compra" descripcion="Servicios por cliente en el periodo.">
          <GraficaColumnas datos={clientes.frecuencia.map((f) => ({ etiqueta: f.nombre, valor: f.cantidad }))} etiquetaSerie="Clientes" color={coloresSerie[3]} />
        </Panel>
        <Panel titulo="Reservaciones por día">
          <GraficaColumnas datos={clientes.porDia.map((d) => ({ etiqueta: d.nombre, valor: d.cantidad }))} etiquetaSerie="Reservaciones" />
        </Panel>
        <Panel titulo="Reservaciones por hora">
          {clientes.porHora.length ? <GraficaColumnas datos={clientes.porHora.map((d) => ({ etiqueta: d.nombre, valor: d.cantidad }))} etiquetaSerie="Reservaciones" /> : <p className="textoTenue">Sin reservaciones en este periodo</p>}
        </Panel>
        <Panel titulo="Mejores clientes" descripcion="Por monto gastado en el periodo.">
          {clientes.mejoresClientes.length ? (
            <ol className="listaRanking">
              {clientes.mejoresClientes.map((c) => (
                <li key={c.numeroUnico}><span><b>{c.nombre}</b><small className="textoTenue">{c.cantidad} servicio{c.cantidad === 1 ? '' : 's'}</small></span><b>{moneda(c.total)}</b></li>
              ))}
            </ol>
          ) : <p className="textoTenue">Sin servicios en este periodo</p>}
        </Panel>
      </div>
    </>
  );
}

// ---------- 3. Datos de marketing ----------
function Marketing({ datos, recargar }) {
  const { marketing, ventasPorMes, kpis } = datos;
  const [registrando, setRegistrando] = useState(false);
  const { avisarExito } = useAvisos();
  const eliminar = useEliminar(recargar);

  return (
    <>
      <div className="rejillaKpi">
        <Kpi titulo="Gasto en publicidad" valor={moneda(marketing.gastoTotal)} cambio={marketing.gastoCambio} invertir />
        <Kpi titulo="ROI de marketing" valor={porciento(marketing.roi, 0)} nota={`(Ventas ${monedaCompacta(kpis.ventas.valor)} − gasto) / gasto`} />
        <Kpi titulo="ROAS" valor={marketing.roas === null ? '—' : `${marketing.roas}×`} nota="Pesos vendidos por peso invertido" />
        <Kpi titulo="Impresiones" valor={compacto(marketing.impresiones)} nota={`${compacto(marketing.clics)} clics · CTR ${porciento(marketing.ctr, 2)}`} />
        <Kpi titulo="Conversiones de anuncios" valor={entero(marketing.conversiones)} nota="Reportadas por cada campaña" />
      </div>

      <div className="rejillaPaneles">
        <Panel titulo="Gasto por canal">
          <Dona datos={marketing.porCanal.map((c) => ({ nombre: c.canal, valor: c.monto }))} formato={monedaCompacta} titulo="Gasto por canal" />
        </Panel>
        <Panel titulo="Gasto por mes" ancho>
          <GraficaColumnas datos={ventasPorMes.map((m) => ({ etiqueta: nombreMes(m.mes), valor: m.gasto }))} formato={monedaCompacta} etiquetaSerie="Gasto en publicidad" color={coloresSerie[1]} />
        </Panel>

        <Panel titulo="Rendimiento por canal" descripcion="Ingreso atribuido = conversiones × ticket promedio." ancho>
          {marketing.porCanal.length ? (
            <div className="contenedorTabla">
              <table>
                <thead><tr><th>Canal</th><th>Gasto</th><th>Impresiones</th><th>Clics</th><th>CTR</th><th>CPC</th><th>Conversiones</th><th>CPA</th><th>ROI</th></tr></thead>
                <tbody>
                  {marketing.porCanal.map((c) => (
                    <tr key={c.canal}>
                      <td><b>{c.canal}</b></td>
                      <td>{moneda(c.monto)}</td>
                      <td>{entero(c.impresiones)}</td>
                      <td>{entero(c.clics)}</td>
                      <td>{porciento(c.ctr, 2)}</td>
                      <td>{c.cpc === null ? '—' : moneda(c.cpc)}</td>
                      <td>{entero(c.conversiones)}</td>
                      <td>{c.cpa === null ? '—' : moneda(c.cpa)}</td>
                      <td className={c.roi === null ? '' : c.roi >= 0 ? 'textoPositivo' : 'textoNegativo'}>{porciento(c.roi, 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="textoTenue">Registra el gasto de tus campañas para ver su rendimiento.</p>}
        </Panel>

        <Panel titulo="Gastos registrados" ancho
          acciones={<button className="botonChico" onClick={() => setRegistrando(true)}><IconoMas tamanio={15} /> Registrar gasto</button>}>
          {marketing.gastos.length ? (
            <div className="contenedorTabla">
              <table>
                <thead><tr><th>Fecha</th><th>Canal</th><th>Descripción</th><th>Monto</th><th>Impresiones</th><th>Clics</th><th>Conversiones</th><th /></tr></thead>
                <tbody>
                  {marketing.gastos.map((g) => (
                    <tr key={g.idGasto}>
                      <td>{g.fecha}</td><td>{g.canal}</td><td>{g.descripcion ?? '—'}</td><td>{moneda(g.monto)}</td>
                      <td>{entero(g.impresiones)}</td><td>{entero(g.clics)}</td><td>{entero(g.conversiones)}</td>
                      <td><button className="botonPeligro botonChico" title="Eliminar" onClick={() => eliminar('¿Eliminar este gasto?', () => api.dashboard.eliminarGasto(g.idGasto))}><IconoBasura tamanio={15} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EstadoVacio titulo="Sin gastos en este periodo" mensaje="Registra lo invertido en redes sociales, PPC, display, etc." />}
        </Panel>
      </div>

      {registrando && (
        <FormularioModal
          titulo="Registrar gasto de publicidad"
          subtitulo="Invierte en que más personas conozcan el spa."
          consejos={['Las impresiones, clics y conversiones las reporta cada plataforma', 'Con estos datos se calculan ROI, CTR, CPC y CPA']}
          foto={4}
          inicial={{ fecha: formatearFechaBd().slice(0, 10) }}
          campos={[
            { nombre: 'canal', etiqueta: 'Canal', tipo: 'opciones', opciones: canalesPublicidad, requerido: true },
            { nombre: 'fecha', etiqueta: 'Fecha', tipo: 'date', requerido: true },
            { nombre: 'monto', etiqueta: 'Monto ($)', tipo: 'number', requerido: true, minimo: 0.01 },
            { nombre: 'impresiones', etiqueta: 'Impresiones', tipo: 'number', minimo: 0, paso: 1 },
            { nombre: 'clics', etiqueta: 'Clics', tipo: 'number', minimo: 0, paso: 1 },
            { nombre: 'conversiones', etiqueta: 'Conversiones', tipo: 'number', minimo: 0, paso: 1 },
            { nombre: 'descripcion', etiqueta: 'Descripción / campaña', largo: 150, completo: true },
          ]}
          alCerrar={() => setRegistrando(false)}
          alGuardar={async (valores) => { await api.dashboard.agregarGasto(valores); setRegistrando(false); avisarExito('Gasto registrado'); recargar(); }}
        />
      )}
    </>
  );
}

// ---------- 4. Feedback del cliente ----------
function Feedback({ datos }) {
  const { feedback } = datos;
  return (
    <>
      <div className="rejillaKpi">
        <Kpi titulo="Calificación promedio" valor={feedback.promedio === null ? '—' : <>{feedback.promedio.toFixed(2)} <Estrellas valor={feedback.promedio} tamanio={18} /></>}
          cambio={feedback.cambioPromedio} unidadCambio="pts" nota={`${feedback.total} reseñas`} />
        <Kpi titulo="NPS" valor={feedback.nps ?? '—'} nota="% promotores (9-10) − % detractores (0-6)" />
        <Kpi titulo="Clientes satisfechos" valor={porciento(feedback.satisfaccion, 0)} nota="Calificaron con 4 o 5 estrellas" />
        <Kpi titulo="Reseñas recibidas" valor={entero(feedback.total)} nota="Los clientes califican desde Mis reservaciones" />
      </div>
      <div className="rejillaPaneles">
        <Panel titulo="Distribución de calificaciones">
          <BarrasHorizontales datos={feedback.distribucion.map((d) => ({ nombre: `${d.estrellas} ★`, valor: d.cantidad }))} formato={entero} color={coloresSerie[1]} vacio="Aún no hay reseñas en este periodo" />
        </Panel>
        <Panel titulo="Encuesta: ¿nos recomendarías?" descripcion="Respuestas de 0 a 10.">
          <Dona datos={[
            { nombre: 'Promotores (9-10)', valor: feedback.promotores },
            { nombre: 'Pasivos (7-8)', valor: feedback.pasivos },
            { nombre: 'Detractores (0-6)', valor: feedback.detractores },
          ]} titulo="Resultados de la encuesta" />
        </Panel>
        <Panel titulo="Comentarios recientes" ancho>
          {feedback.comentarios.length ? (
            <ul className="listaComentarios">
              {feedback.comentarios.map((c) => (
                <li key={c.idResena}>
                  <div className="filaBarra"><Estrellas valor={c.calificacion} /><small className="textoTenue">{c.fecha.slice(0, 10)}</small></div>
                  <p>“{c.comentario}”</p>
                  <small className="textoTenue">{c.nombreCliente} · {c.sala}</small>
                </li>
              ))}
            </ul>
          ) : <p className="textoTenue">Aún no hay comentarios en este periodo.</p>}
        </Panel>
      </div>
    </>
  );
}

// ---------- 5. Competencia ----------
/** MySPA + los 3 competidores más grandes; el resto se agrupa en "Otros" (máximo 5 colores). */
function partesMercado([propio, ...competidores]) {
  const partes = [propio, ...competidores.slice(0, 3)].map((c) => ({ nombre: c.nombre, valor: c.ventasMensuales }));
  const resto = competidores.slice(3);
  if (resto.length) partes.push({ nombre: 'Otros', valor: resto.reduce((total, c) => total + c.ventasMensuales, 0) });
  return partes;
}

function Competencia({ datos, recargar }) {
  const { competencia, objetivos } = datos;
  const [agregando, setAgregando] = useState(false);
  const { avisarExito } = useAvisos();
  const eliminar = useEliminar(recargar);
  const metaCuota = objetivos.find((o) => o.indicador === 'cuotaMercado')?.meta;
  const hayCompetidores = competencia.competidores.length > 1;

  return (
    <>
      <div className="rejillaKpi">
        <Kpi titulo="Participación de mercado" valor={porciento(competencia.cuotaMercado)} nota={metaCuota ? `Meta: ${metaCuota} %` : 'Estimada con las ventas de la competencia'} />
        <Kpi titulo="Competidores registrados" valor={competencia.competidores.length - 1} nota="Spas con los que te comparas" />
      </div>
      <div className="rejillaPaneles">
        <Panel titulo="Cuota de mercado" descripcion="Ventas mensuales estimadas.">
          {hayCompetidores ? (
            <Dona datos={partesMercado(competencia.competidores)} formato={monedaCompacta} titulo="Cuota de mercado" />
          ) : <p className="textoTenue">Agrega competidores para estimar tu participación.</p>}
        </Panel>
        <Panel titulo="Análisis comparativo" descripcion="Precios, calificación, ventas y características." ancho
          acciones={<button className="botonChico" onClick={() => setAgregando(true)}><IconoMas tamanio={15} /> Agregar competidor</button>}>
          <div className="contenedorTabla">
            <table>
              <thead><tr><th>Spa</th><th>Precio promedio</th><th>Calificación</th><th>Ventas / mes</th><th>Cuota</th><th>Características</th><th /></tr></thead>
              <tbody>
                {competencia.competidores.map((c) => (
                  <tr key={c.idCompetidor ?? 'propio'} className={c.esPropio ? 'filaPropia' : ''}>
                    <td><b>{c.nombre}</b></td>
                    <td>{moneda(c.precioPromedio)}</td>
                    <td>{c.calificacion === null ? '—' : <><Estrellas valor={c.calificacion} /> {Number(c.calificacion).toFixed(1)}</>}</td>
                    <td>{moneda(c.ventasMensuales)}</td>
                    <td>{porciento(c.cuota)}</td>
                    <td>{c.caracteristicas ?? '—'}</td>
                    <td>{!c.esPropio && <button className="botonPeligro botonChico" title="Eliminar" onClick={() => eliminar(`¿Eliminar a ${c.nombre}?`, () => api.dashboard.eliminarCompetidor(c.idCompetidor))}><IconoBasura tamanio={15} /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {agregando && (
        <FormularioModal
          titulo="Agregar competidor"
          subtitulo="Conoce a tu competencia para posicionarte mejor."
          consejos={['Las ventas mensuales pueden ser una estimación', 'Se usan para calcular tu participación de mercado']}
          foto={1}
          campos={[
            { nombre: 'nombre', etiqueta: 'Nombre del spa', requerido: true, largo: 80 },
            { nombre: 'precioPromedio', etiqueta: 'Precio promedio por servicio ($)', tipo: 'number', requerido: true, minimo: 0 },
            { nombre: 'calificacion', etiqueta: 'Calificación (0 a 5)', tipo: 'number', requerido: true, minimo: 0, maximo: 5, paso: 0.1 },
            { nombre: 'ventasMensuales', etiqueta: 'Ventas mensuales estimadas ($)', tipo: 'number', requerido: true, minimo: 0 },
            { nombre: 'caracteristicas', etiqueta: 'Características', tipo: 'areaTexto', largo: 250, completo: true },
          ]}
          alCerrar={() => setAgregando(false)}
          alGuardar={async (valores) => { await api.dashboard.agregarCompetidor(valores); setAgregando(false); avisarExito('Competidor agregado'); recargar(); }}
        />
      )}
    </>
  );
}

// ---------- 6. Tendencias del mercado y DAFO ----------
const cuadrantesDafo = [
  { tipo: 'Fortaleza', titulo: 'Fortalezas', ayuda: 'Internas · positivas' },
  { tipo: 'Debilidad', titulo: 'Debilidades', ayuda: 'Internas · negativas' },
  { tipo: 'Oportunidad', titulo: 'Oportunidades', ayuda: 'Externas · positivas' },
  { tipo: 'Amenaza', titulo: 'Amenazas', ayuda: 'Externas · negativas' },
];

function Estrategia({ datos, recargar }) {
  const { tendencias, dafo, ventasPorMes } = datos;
  const [agregando, setAgregando] = useState(null);
  const { avisarExito } = useAvisos();
  const eliminar = useEliminar(recargar);
  const ultimoMes = ventasPorMes.at(-1)?.ventas ?? 0;

  return (
    <>
      <div className="rejillaKpi">
        <Kpi titulo="Proyección del siguiente mes" valor={tendencias.proyeccionSiguienteMes === null ? '—' : moneda(tendencias.proyeccionSiguienteMes)} nota="Regresión lineal de las ventas mensuales" />
        <Kpi titulo="Tendencia mensual" valor={tendencias.pendienteMensual === null ? '—' : `${tendencias.pendienteMensual >= 0 ? '+' : '−'}${moneda(Math.abs(tendencias.pendienteMensual))}`} nota="Cuánto cambian las ventas cada mes" />
        <Kpi titulo="Mes en curso" valor={moneda(ultimoMes)} nota="Ventas acumuladas a hoy" />
      </div>
      <div className="rejillaPaneles">
        <Panel titulo="Tratamientos en ascenso" descripcion="Mayor crecimiento de demanda contra el periodo anterior.">
          <ListaTendencia lista={tendencias.ascenso} />
        </Panel>
        <Panel titulo="Tratamientos en descenso" descripcion="Los que más demanda perdieron.">
          <ListaTendencia lista={tendencias.descenso} />
        </Panel>
        <Panel titulo="Hallazgos">
          {tendencias.hallazgos.length ? <ul className="listaHallazgos">{tendencias.hallazgos.map((h) => <li key={h}>{h}</li>)}</ul> : <p className="textoTenue">Aún no hay suficientes datos.</p>}
        </Panel>

        <Panel titulo="Análisis DAFO" descripcion="Fortalezas, debilidades, oportunidades y amenazas del posicionamiento." ancho>
          <div className="rejillaDafo">
            {cuadrantesDafo.map((cuadrante) => (
              <div key={cuadrante.tipo} className={`cuadranteDafo dafo${cuadrante.tipo}`}>
                <header>
                  <div><h3>{cuadrante.titulo}</h3><small>{cuadrante.ayuda}</small></div>
                  <button className="botonSecundario botonChico" title={`Agregar ${cuadrante.tipo.toLowerCase()}`} onClick={() => setAgregando(cuadrante.tipo)}><IconoMas tamanio={15} /></button>
                </header>
                {dafo.filter((d) => d.tipo === cuadrante.tipo).length ? (
                  <ul>
                    {dafo.filter((d) => d.tipo === cuadrante.tipo).map((d) => (
                      <li key={d.idDafo}>
                        <span>{d.descripcion}</span>
                        <button className="botonFantasma botonChico" title="Eliminar" onClick={() => eliminar('¿Eliminar este elemento?', () => api.dashboard.eliminarDafo(d.idDafo))}><IconoBasura tamanio={14} /></button>
                      </li>
                    ))}
                  </ul>
                ) : <p className="textoTenue">Sin elementos todavía.</p>}
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {agregando && (
        <FormularioModal
          titulo={`Agregar ${agregando.toLowerCase()}`}
          subtitulo="Análisis DAFO del posicionamiento del spa."
          consejos={['Fortalezas y debilidades son internas', 'Oportunidades y amenazas vienen del mercado']}
          foto={6}
          campos={[{ nombre: 'descripcion', etiqueta: 'Descripción', tipo: 'areaTexto', requerido: true, largo: 250, completo: true }]}
          alCerrar={() => setAgregando(null)}
          alGuardar={async ({ descripcion }) => { await api.dashboard.agregarDafo({ tipo: agregando, descripcion }); setAgregando(null); avisarExito('Agregado al DAFO'); recargar(); }}
        />
      )}
    </>
  );
}

function ListaTendencia({ lista }) {
  if (!lista.length) return <p className="textoTenue">Sin cambios para comparar todavía.</p>;
  return (
    <ol className="listaRanking">
      {lista.map((t) => (
        <li key={t.nombre}>
          <span><b>{t.nombre}</b><small className="textoTenue">{t.cantidad} veces · {moneda(t.total)}</small></span>
          <b className={t.cambio >= 0 ? 'textoPositivo' : 'textoNegativo'}>{t.cambio > 0 ? '▲ +' : '▼ '}{t.cambio} %</b>
        </li>
      ))}
    </ol>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { formatearFecha, formatearFechaBd, formatearMoneda } from '@myspa/compartido';
import { api } from '../../api';
import { useAvisos } from '../../contexto/AvisosContexto';
import DetalleServicio from '../../componentes/DetalleServicio';
import Paginacion from '../../componentes/Paginacion';
import Logotipo from '../../componentes/Logotipo';
import { BotonCarga, CargaSeccion, EsqueletoTabla, EstadoVacio } from '../../componentes/Cargando';
import { IconoBasura, IconoBrillo, IconoBuscar, IconoCalendario, IconoHoja, IconoMas, IconoMasaje } from '../../componentes/Iconos';
import { fotosSpa, urlFotoSpa } from '../../fotosSpa';

const iniciales = (nombre = '') => nombre.split(' ').map((parte) => parte[0]).slice(0, 2).join('').toUpperCase();
const esDeEsteMes = (fecha) => fecha?.slice(0, 7) === formatearFechaBd().slice(0, 7);

// RF 09 y RF 10 - Servicios y tratamientos en servicios
export default function Servicios() {
  const { avisarExito, avisarError, confirmar } = useAvisos();
  const navegar = useNavigate();
  const [parametros, setParametros] = useSearchParams();
  const idSeleccionado = parametros.get('id');
  const [servicios, setServicios] = useState(null);
  const [buscar, setBuscar] = useState('');
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(8);
  const [servicio, setServicio] = useState(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const primeraCarga = useRef(true);

  const cargar = useCallback(() => api.servicios.listar({ buscar }).then((lista) => {
    setServicios(lista);
    // Si se llegó con ?id=… (desde Reservaciones), abre la página donde está ese servicio
    if (primeraCarga.current && idSeleccionado) {
      const posicion = lista.findIndex((elemento) => String(elemento.idServicio) === idSeleccionado);
      if (posicion >= 0) setPagina(Math.floor(posicion / porPagina) + 1);
    }
    primeraCarga.current = false;
  }).catch((error) => avisarError('No se pudieron cargar los servicios', error.message)), [buscar, idSeleccionado, porPagina, avisarError]);
  useEffect(() => { const t = setTimeout(cargar, 300); return () => clearTimeout(t); }, [cargar]);

  useEffect(() => {
    if (!idSeleccionado) return setServicio(null);
    setCargandoDetalle(true);
    api.servicios.obtenerDetalle(idSeleccionado)
      .then(setServicio)
      .catch((error) => avisarError('No se pudo abrir el servicio', error.message))
      .finally(() => setCargandoDetalle(false));
  }, [idSeleccionado, avisarError]);

  async function quitarTratamiento(tratamiento) {
    const confirmado = await confirmar({
      titulo: `¿Quitar "${tratamiento.nombre}"?`,
      mensaje: `Se restarán ${formatearMoneda(tratamiento.costo)} al costo del servicio.`,
      textoAceptar: 'Sí, quitar',
      peligro: true,
    });
    if (!confirmado) return;
    setServicio(await api.servicios.quitarTratamiento(servicio.idServicio, tratamiento.idServicioTratamiento));
    avisarExito('Tratamiento quitado', 'El costo del servicio se recalculó.');
    cargar();
  }

  async function eliminarServicio() {
    const confirmado = await confirmar({
      titulo: `¿Eliminar el servicio #${servicio.idServicio}?`,
      mensaje: 'Se borrarán también sus tratamientos y productos. Esta acción no se puede deshacer.',
      textoAceptar: 'Sí, eliminar',
      peligro: true,
    });
    if (!confirmado) return;
    await api.servicios.eliminar(servicio.idServicio);
    avisarExito('Servicio eliminado');
    setParametros({});
    cargar();
  }

  const lista = servicios ?? [];
  const totalPaginas = Math.max(1, Math.ceil(lista.length / porPagina));
  const paginaActual = Math.min(pagina, totalPaginas);
  const visibles = lista.slice((paginaActual - 1) * porPagina, paginaActual * porPagina);
  const ingresos = lista.reduce((suma, elemento) => suma + Number(elemento.costo), 0);
  const delMes = lista.filter((elemento) => esDeEsteMes(elemento.fecha));

  return (
    <section>
      <div className="encabezadoPagina">
        <div>
          <h1>Servicios</h1>
          <p>Tratamientos realizados en cada reservación, con sus productos y costos.</p>
        </div>
        <button className="botonSecundario" onClick={() => navegar('/empleado/reservaciones')}><IconoCalendario /> Ir a reservaciones</button>
      </div>

      <div className="resumenServicios">
        <ResumenDato titulo={buscar ? 'Servicios encontrados' : 'Servicios registrados'} valor={servicios ? lista.length : '—'} Icono={IconoMasaje} />
        <ResumenDato titulo="Ingresos" valor={servicios ? formatearMoneda(ingresos) : '—'} Icono={IconoBrillo} />
        <ResumenDato titulo="Ticket promedio" valor={servicios && lista.length ? formatearMoneda(ingresos / lista.length) : '—'} Icono={IconoHoja} />
        <ResumenDato titulo="Este mes" valor={servicios ? `${delMes.length} · ${formatearMoneda(delMes.reduce((s, e) => s + Number(e.costo), 0))}` : '—'} Icono={IconoCalendario} />
      </div>

      <div className="dosColumnas columnasServicios">
        <div className="columnaLista">
          <div className="barraBusqueda">
            <div className="campoBusqueda">
              <IconoBuscar />
              <input placeholder="Buscar por cliente, empleado, sala…" value={buscar} onChange={(e) => { setBuscar(e.target.value); setPagina(1); }} />
            </div>
          </div>
          {!servicios ? <EsqueletoTabla renglones={4} /> : !servicios.length ? (
            <div className="tarjeta"><EstadoVacio titulo={buscar ? 'Sin resultados' : 'Sin servicios'} mensaje={buscar ? `Nada coincide con "${buscar}".` : 'Usa "Atender" en una reservación pendiente.'} Icono={IconoMasaje} /></div>
          ) : (
            <>
              <ul className="listaSeleccion listaServicios" key={`${paginaActual}-${porPagina}`}>
                {visibles.map((elemento) => (
                  <li key={elemento.idServicio} className={String(elemento.idServicio) === idSeleccionado ? 'seleccionado' : ''}
                    onClick={() => setParametros({ id: elemento.idServicio })} data-prueba="servicio">
                    <span className="avatar avatarServicio">{iniciales(elemento.nombreCliente)}</span>
                    <div className="datosServicio">
                      <div className="tituloConEstatus">
                        <b>{elemento.nombreCliente}</b>
                        <span className="costoTratamiento">{formatearMoneda(elemento.costo)}</span>
                      </div>
                      <span className="textoTenue">#{elemento.idServicio} · {formatearFecha(elemento.fecha)}</span>
                      <span className="textoTenue">{elemento.nombreSala} · Atendió {elemento.nombreEmpleado}</span>
                    </div>
                  </li>
                ))}
              </ul>
              <Paginacion pagina={paginaActual} totalElementos={lista.length} porPagina={porPagina} alCambiar={setPagina}
                alCambiarPorPagina={(cantidad) => { setPorPagina(cantidad); setPagina(1); }} />
            </>
          )}
        </div>

        <div>
          {cargandoDetalle ? <div className="tarjeta"><CargaSeccion texto="Abriendo servicio…" /></div> : servicio ? (
            <div className="detalleServicio" key={servicio.idServicio}>
              <DetalleServicio servicio={servicio} alQuitarTratamiento={quitarTratamiento} />
              <AgregarTratamiento idServicio={servicio.idServicio} alAgregar={(detalle) => { setServicio(detalle); cargar(); }} />
              <div className="accionesFila">
                <button className="botonSecundario" onClick={() => setParametros({})}>Cerrar detalle</button>
                <button className="botonPeligro" onClick={eliminarServicio}><IconoBasura /> Eliminar servicio</button>
              </div>
            </div>
          ) : (
            <PanelSinSeleccion recientes={lista.slice(0, 3)} alAbrir={(id) => setParametros({ id })} />
          )}
        </div>
      </div>
    </section>
  );
}

function ResumenDato({ titulo, valor, Icono }) {
  return (
    <div className="tarjeta resumenDato">
      <span className="iconoResumen"><Icono tamanio={18} /></span>
      <div>
        <small>{titulo}</small>
        <b>{valor}</b>
      </div>
    </div>
  );
}

/** Lo que se ve cuando no hay un servicio abierto: foto, logo y accesos a los más recientes. */
function PanelSinSeleccion({ recientes, alAbrir }) {
  return (
    <div className="panelSinSeleccion">
      <div className="portadaServicios" style={{ backgroundImage: `linear-gradient(160deg, rgba(18, 34, 30, .55), rgba(12, 23, 20, .92)), url('${urlFotoSpa(fotosSpa[8], 900, 600)}')` }}>
        <Logotipo tamanio={52} conTexto claro />
        <div>
          <span className="lemaVentana">Maestro-detalle</span>
          <h2>Selecciona un servicio</h2>
          <p>Verás sus tratamientos, los productos utilizados y el costo total. También puedes agregar o quitar tratamientos.</p>
        </div>
      </div>
      {recientes.length > 0 && (
        <div className="tarjeta">
          <h3>Servicios más recientes</h3>
          <ul className="listaRecientes">
            {recientes.map((elemento) => (
              <li key={elemento.idServicio}>
                <button type="button" className="botonFantasma" onClick={() => alAbrir(elemento.idServicio)}>
                  <span className="avatar avatarServicio">{iniciales(elemento.nombreCliente)}</span>
                  <span className="datosServicio">
                    <b>{elemento.nombreCliente}</b>
                    <small className="textoTenue">{formatearFecha(elemento.fecha)} · {elemento.nombreSala}</small>
                  </span>
                  <span className="costoTratamiento">{formatearMoneda(elemento.costo)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="pasosServicio">
        {[
          ['1', 'Atiende una reservación', 'Desde Reservaciones, el botón "Atender" crea el servicio.'],
          ['2', 'Agrega tratamientos', 'Elige el tratamiento y los productos que se usaron.'],
          ['3', 'El costo se calcula solo', 'La suma de los productos da el costo de cada tratamiento.'],
        ].map(([numero, titulo, texto]) => (
          <div key={numero} className="tarjeta pasoServicio">
            <span className="numeroPaso">{numero}</span>
            <b>{titulo}</b>
            <small className="textoTenue">{texto}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

// RF 1001 / 1002 - Agregar tratamiento (buscable) con sus productos
function AgregarTratamiento({ idServicio, alAgregar }) {
  const { avisarExito } = useAvisos();
  const [buscarTratamiento, setBuscarTratamiento] = useState('');
  const [tratamientos, setTratamientos] = useState([]);
  const [productos, setProductos] = useState([]);
  const [idTratamiento, setIdTratamiento] = useState('');
  const [idsProducto, setIdsProducto] = useState([]);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => { api.productos.listar().then(setProductos); }, []);
  useEffect(() => { api.tratamientos.listar({ buscar: buscarTratamiento }).then(setTratamientos); }, [buscarTratamiento]);

  const alternarProducto = (id) =>
    setIdsProducto((actuales) => (actuales.includes(id) ? actuales.filter((x) => x !== id) : [...actuales, id]));

  const costoEstimado = productos.filter((producto) => idsProducto.includes(producto.idProducto)).reduce((suma, producto) => suma + Number(producto.precioUso), 0);

  async function agregar(evento) {
    evento.preventDefault();
    setGuardando(true);
    try {
      alAgregar(await api.servicios.agregarTratamiento(idServicio, { idTratamiento, idsProducto }));
      avisarExito('Tratamiento agregado', `Se sumaron ${formatearMoneda(costoEstimado)} al servicio.`);
      setIdTratamiento('');
      setIdsProducto([]);
      setError('');
    } catch (errorAgregar) {
      setError(errorAgregar.message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form className="tarjeta" onSubmit={agregar}>
      <h3>Agregar tratamiento</h3>
      <div className="rejillaFormulario">
        <div className="campoBusqueda">
          <IconoBuscar />
          <input placeholder="Buscar tratamiento…" value={buscarTratamiento} onChange={(e) => setBuscarTratamiento(e.target.value)} />
        </div>
        <select required value={idTratamiento} onChange={(e) => setIdTratamiento(e.target.value)}>
          <option value="">Selecciona un tratamiento…</option>
          {tratamientos.map((tratamiento) => <option key={tratamiento.idTratamiento} value={tratamiento.idTratamiento}>{tratamiento.nombre}</option>)}
        </select>
      </div>
      <p className="textoTenue">Productos utilizados:</p>
      <div className="listaCasillas">
        {productos.map((producto) => (
          <label key={producto.idProducto} className="casilla">
            <input type="checkbox" checked={idsProducto.includes(producto.idProducto)} onChange={() => alternarProducto(producto.idProducto)} />
            {producto.nombre} <span className="textoTenue">({formatearMoneda(producto.precioUso)})</span>
          </label>
        ))}
      </div>
      {error && <p className="mensajeError">{error}</p>}
      <div className="barraTitulo">
        <span className="textoTenue">Costo del tratamiento: <b className="costoTratamiento">{formatearMoneda(costoEstimado)}</b></span>
        <BotonCarga type="submit" cargando={guardando} disabled={!idTratamiento || !idsProducto.length}><IconoMas /> Agregar al servicio</BotonCarga>
      </div>
    </form>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { estatusReservacion, formatearFecha, formatearMoneda } from '@myspa/compartido';
import { api } from '../../api';
import { useAvisos } from '../../contexto/AvisosContexto';
import DetalleServicio from '../../componentes/DetalleServicio';
import { BotonCarga, CargaSeccion, EstadoVacio } from '../../componentes/Cargando';
import { Estrellas } from '../../componentes/Graficas';
import VentanaFormulario from '../../componentes/VentanaFormulario';
import { IconoBrillo, IconoCalendario, IconoMas, IconoUbicacion } from '../../componentes/Iconos';

// RNF 0104 - Histórico de reservaciones del cliente, cancelación y detalle con costos
export default function MisReservaciones() {
  const { avisarExito, avisarError, confirmar } = useAvisos();
  const [reservaciones, setReservaciones] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const [calificando, setCalificando] = useState(null);

  const cargar = () => api.reservaciones.listarMias().then(setReservaciones).catch((e) => avisarError('No se pudieron cargar', e.message));
  useEffect(() => { cargar(); }, []);

  async function cancelar(reservacion) {
    const confirmado = await confirmar({
      titulo: '¿Cancelar tu reservación?',
      mensaje: `${reservacion.nombreSala} · ${formatearFecha(reservacion.fecha)}. Te enviaremos un correo de confirmación.`,
      textoAceptar: 'Sí, cancelar',
      textoCancelar: 'Conservarla',
      peligro: true,
    });
    if (!confirmado) return;
    try {
      await api.reservaciones.cancelar(reservacion.idReservacion);
      avisarExito('Reservación cancelada', 'Te enviamos un correo con la confirmación.');
      cargar();
    } catch (error) {
      avisarError('No se pudo cancelar', error.message);
    }
  }

  return (
    <section>
      <div className="encabezadoPagina">
        <div>
          <h1>Mis reservaciones</h1>
          <p>Tu historial completo, de la más reciente a la más antigua.</p>
        </div>
        <Link to="/cliente/salas" className="boton"><IconoMas /> Nueva reservación</Link>
      </div>

      {!reservaciones ? <CargaSeccion texto="Cargando tus reservaciones…" /> : !reservaciones.length ? (
        <EstadoVacio titulo="Aún no tienes reservaciones" mensaje="Explora nuestras salas y reserva tu primera sesión." Icono={IconoBrillo} />
      ) : (
        <div className="rejillaTarjetas">
          {reservaciones.map((reservacion) => (
            <article key={reservacion.idReservacion} className="tarjeta tarjetaInteractiva">
              <div className="tituloConEstatus">
                <h3>{reservacion.nombreSala}</h3>
                <span className={`etiqueta etiqueta${reservacion.estatus}`}>{reservacion.estatus}</span>
              </div>
              <span className="textoTenue conIcono"><IconoCalendario tamanio={14} /> {formatearFecha(reservacion.fecha)}</span>
              <span className="textoTenue conIcono"><IconoUbicacion tamanio={14} /> {reservacion.nombreSucursal}</span>
              {reservacion.costoServicio && <b className="costoTratamiento">Total: {formatearMoneda(reservacion.costoServicio)}</b>}
              {reservacion.calificacion && <span className="textoTenue conIcono">Tu calificación: <Estrellas valor={reservacion.calificacion} /></span>}
              <div className="accionesFila">
                {reservacion.idServicio && (
                  <button className="botonSecundario botonChico" onClick={() => api.reservaciones.obtenerDetalle(reservacion.idReservacion).then(setDetalle)}>
                    Ver detalle
                  </button>
                )}
                {reservacion.idServicio && !reservacion.calificacion && (
                  <button className="botonChico" onClick={() => setCalificando(reservacion)}>Calificar</button>
                )}
                {reservacion.estatus === estatusReservacion.pendiente && (
                  <button className="botonPeligro botonChico" onClick={() => cancelar(reservacion)}>Cancelar</button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {calificando && (
        <FormularioCalificacion reservacion={calificando} alCerrar={() => setCalificando(null)}
          alGuardar={() => { setCalificando(null); avisarExito('¡Gracias por tu opinión!', 'Nos ayuda a mejorar tu experiencia.'); cargar(); }} />
      )}

      {detalle?.servicio && (
        <div className="fondoModal" onClick={() => setDetalle(null)}>
          <div className="modal modalAncho" onClick={(e) => e.stopPropagation()}>
            <DetalleServicio servicio={detalle.servicio} />
            <div className="accionesModal"><button onClick={() => setDetalle(null)}>Cerrar</button></div>
          </div>
        </div>
      )}
    </section>
  );
}

/** Dashboard / Feedback: reseña + encuesta de satisfacción del servicio atendido. */
function FormularioCalificacion({ reservacion, alCerrar, alGuardar }) {
  const { avisarError } = useAvisos();
  const [calificacion, setCalificacion] = useState(0);
  const [recomendaria, setRecomendaria] = useState(null);
  const [comentario, setComentario] = useState('');
  const [guardando, setGuardando] = useState(false);

  async function enviar(evento) {
    evento.preventDefault();
    if (!calificacion || recomendaria === null) return avisarError('Faltan datos', 'Elige las estrellas y qué tanto nos recomendarías.');
    setGuardando(true);
    try {
      await api.reservaciones.calificar(reservacion.idReservacion, { calificacion, recomendaria, comentario });
      alGuardar();
    } catch (error) {
      avisarError('No se pudo enviar', error.message);
      setGuardando(false);
    }
  }

  return (
    <VentanaFormulario titulo="¿Cómo fue tu experiencia?" lema="Tu opinión" subtitulo={`${reservacion.nombreSala} · ${formatearFecha(reservacion.fecha)}`}
      foto={5} consejos={['Tu opinión nos ayuda a mejorar', 'Solo toma un minuto']} alCerrar={alCerrar} alEnviar={enviar} etiqueta="formulario-calificacion"
      acciones={(
        <>
          <button type="button" className="botonSecundario" onClick={alCerrar}>Ahora no</button>
          <BotonCarga cargando={guardando} type="submit">Enviar</BotonCarga>
        </>
      )}>
        <div className="campo">
          <span>Calificación *</span>
          <div className="selectorEstrellas" role="radiogroup" aria-label="Calificación">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={calificacion === n} aria-label={`${n} estrellas`}
                className={n <= calificacion ? 'llena' : ''} onClick={() => setCalificacion(n)}>★</button>
            ))}
          </div>
        </div>
        <div className="campo">
          <span>Del 0 al 10, ¿qué tanto nos recomendarías? *</span>
          <div className="escalaRecomendacion" role="radiogroup" aria-label="Recomendación">
            {Array.from({ length: 11 }, (_, n) => (
              <button key={n} type="button" role="radio" aria-checked={recomendaria === n}
                className={recomendaria === n ? 'elegido' : ''} onClick={() => setRecomendaria(n)}>{n}</button>
            ))}
          </div>
        </div>
        <label className="campo" htmlFor="comentario">
          <span>Comentario (opcional)</span>
          <textarea id="comentario" maxLength={500} value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Cuéntanos qué te gustó o qué podemos mejorar" />
        </label>
    </VentanaFormulario>
  );
}

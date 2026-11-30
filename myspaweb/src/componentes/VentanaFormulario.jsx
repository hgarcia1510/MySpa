import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Logotipo from './Logotipo';
import { IconoCheck, IconoX } from './Iconos';
import { fotosSpa, urlFotoSpa } from '../fotosSpa';

/**
 * Ventana (modal) grande y centrada para formularios: a la izquierda un panel de marca
 * con foto del spa, logo, título y consejos; a la derecha el formulario.
 *
 * - alEnviar: si se pasa, la ventana es un <form> y se llama al enviar.
 * - foto: índice del banco de fotos (fotosSpa) o un objeto foto.
 * - consejos: lista corta de textos de ayuda que se muestran en el panel.
 * - acciones: botones del pie (Cancelar / Guardar).
 */
export default function VentanaFormulario({ titulo, subtitulo, lema = 'Experiencia MySPA', foto = 0, consejos = [], acciones, alCerrar, alEnviar, ancho, children, etiqueta }) {
  const fotoElegida = typeof foto === 'number' ? fotosSpa[foto % fotosSpa.length] : foto;
  const [fotoCargada, setFotoCargada] = useState(false);
  const Contenedor = alEnviar ? 'form' : 'div';

  // Cerrar con Escape
  useEffect(() => {
    const alTecla = (evento) => { if (evento.key === 'Escape') alCerrar?.(); };
    document.addEventListener('keydown', alTecla);
    return () => document.removeEventListener('keydown', alTecla);
  }, [alCerrar]);

  // Portal: la ventana se dibuja en <body> para quedar centrada en la pantalla sin importar la página
  return createPortal(
    <div className="fondoModal fondoVentana" onClick={alCerrar}>
      <Contenedor className={`ventana ${ancho ? 'ventanaAncha' : ''}`} role="dialog" aria-modal="true" aria-label={titulo}
        onClick={(e) => e.stopPropagation()} onSubmit={alEnviar} data-prueba={etiqueta}>
        <aside className="ladoMarca">
          <img className={`fotoVentana ${fotoCargada ? 'cargada' : ''}`} src={urlFotoSpa(fotoElegida, 700, 1000)} alt="" onLoad={() => setFotoCargada(true)} />
          <Logotipo tamanio={44} conTexto claro />
          <div className="textoLadoMarca">
            <span className="lemaVentana">{lema}</span>
            <h2>{titulo}</h2>
            {subtitulo && <p>{subtitulo}</p>}
          </div>
          {consejos.length > 0 && (
            <ul className="consejosVentana">
              {consejos.map((consejo) => <li key={consejo}><IconoCheck tamanio={14} /> {consejo}</li>)}
            </ul>
          )}
          <small className="tituloFotoVentana">{fotoElegida.titulo}</small>
        </aside>

        <div className="cuerpoVentana">
          <header className="cabeceraVentana">
            <div>
              <span className="lemaVentana">{lema}</span>
              <h2>{titulo}</h2>
            </div>
            {alCerrar && <button type="button" className="cerrarVentana" onClick={alCerrar} aria-label="Cerrar"><IconoX tamanio={18} /></button>}
          </header>
          <div className="contenidoVentana">{children}</div>
          {acciones && <footer className="pieVentana">{acciones}</footer>}
        </div>
      </Contenedor>
    </div>,
    document.body
  );
}

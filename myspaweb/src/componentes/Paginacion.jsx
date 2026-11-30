import { IconoFlechaIzquierda } from './Iconos';

/** Números de página a mostrar, con "…" cuando son muchas: 1 … 4 5 6 … 18 */
function paginasVisibles(actual, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const cercanas = [actual - 1, actual, actual + 1].filter((p) => p > 1 && p < total);
  return [1, ...(cercanas[0] > 2 ? ['…inicio'] : []), ...cercanas, ...(cercanas.at(-1) < total - 1 ? ['…fin'] : []), total];
}

/**
 * Paginado para listas largas.
 * pagina empieza en 1; porPagina y opcionesPorPagina permiten cambiar cuántos se ven.
 */
export default function Paginacion({ pagina, totalElementos, porPagina, alCambiar, alCambiarPorPagina, opcionesPorPagina = [8, 15, 30] }) {
  const totalPaginas = Math.max(1, Math.ceil(totalElementos / porPagina));
  if (!totalElementos) return null;
  const desde = (pagina - 1) * porPagina + 1;
  const hasta = Math.min(pagina * porPagina, totalElementos);

  return (
    <nav className="paginacion" aria-label="Paginado">
      <span className="textoTenue">Mostrando <b>{desde}–{hasta}</b> de <b>{totalElementos}</b></span>
      <div className="botonesPaginacion">
        <button type="button" className="botonPagina" disabled={pagina <= 1} onClick={() => alCambiar(pagina - 1)} aria-label="Página anterior">
          <IconoFlechaIzquierda tamanio={15} />
        </button>
        {paginasVisibles(pagina, totalPaginas).map((numero) => (typeof numero === 'string' ? (
          <span key={numero} className="puntosPagina">…</span>
        ) : (
          <button key={numero} type="button" className={`botonPagina ${numero === pagina ? 'activa' : ''}`} aria-current={numero === pagina ? 'page' : undefined} onClick={() => alCambiar(numero)}>
            {numero}
          </button>
        )))}
        <button type="button" className="botonPagina" disabled={pagina >= totalPaginas} onClick={() => alCambiar(pagina + 1)} aria-label="Página siguiente">
          <IconoFlechaIzquierda tamanio={15} className="flechaDerecha" />
        </button>
      </div>
      {alCambiarPorPagina && (
        <label className="porPagina">
          <select value={porPagina} onChange={(e) => alCambiarPorPagina(Number(e.target.value))} aria-label="Elementos por página">
            {opcionesPorPagina.map((opcion) => <option key={opcion} value={opcion}>{opcion} por página</option>)}
          </select>
        </label>
      )}
    </nav>
  );
}

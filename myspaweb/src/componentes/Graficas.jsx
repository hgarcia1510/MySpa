import { useLayoutEffect, useRef, useState } from 'react';
import { coloresSerie, compacto } from '../formatoGraficas';

/**
 * Gráficas ligeras en SVG/HTML para el dashboard (sin librerías).
 * Colores por rol en estilosDashboard.css: --serie1…--serie5 (paleta validada para daltonismo).
 */

function useAncho() {
  const referencia = useRef(null);
  const [ancho, setAncho] = useState(0);
  useLayoutEffect(() => {
    if (!referencia.current) return;
    const observador = new ResizeObserver(([entrada]) => setAncho(entrada.contentRect.width));
    observador.observe(referencia.current);
    return () => observador.disconnect();
  }, []);
  return [referencia, ancho];
}

/** Máximo "redondo" para el eje y, y sus marcas. */
function escalaY(maximo, marcas = 4) {
  if (!maximo) return { tope: 1, valores: [0] };
  const paso = 10 ** Math.floor(Math.log10(maximo / marcas));
  const pasoBonito = [1, 2, 2.5, 5, 10].map((m) => m * paso).find((p) => p * marcas >= maximo) ?? paso * 10;
  return { tope: pasoBonito * marcas, valores: Array.from({ length: marcas + 1 }, (_, i) => i * pasoBonito) };
}

function Globo({ x, y, ancho, children }) {
  if (x === null) return null;
  const izquierda = Math.min(Math.max(x, 70), ancho - 70);
  return <div className="globoGrafica" style={{ left: izquierda, top: y }}>{children}</div>;
}

/** Línea de tiempo (una serie) con área suave, cruz al pasar el mouse y punto de proyección opcional. */
export function GraficaLinea({ datos, formato = compacto, proyeccion = null, alto = 240, etiquetaSerie = 'Valor' }) {
  const [referencia, ancho] = useAncho();
  const [activo, setActivo] = useState(null);
  const margen = { arriba: 16, derecha: proyeccion !== null ? 64 : 16, abajo: 28, izquierda: 56 };
  const puntos = proyeccion !== null ? [...datos, { etiqueta: 'Proyección', valor: proyeccion, esProyeccion: true }] : datos;
  const { tope, valores } = escalaY(Math.max(...puntos.map((p) => p.valor), 0));
  const anchoUtil = Math.max(ancho - margen.izquierda - margen.derecha, 10);
  const altoUtil = alto - margen.arriba - margen.abajo;
  const x = (i) => margen.izquierda + (puntos.length === 1 ? anchoUtil / 2 : (i / (puntos.length - 1)) * anchoUtil);
  const y = (valor) => margen.arriba + altoUtil - (valor / tope) * altoUtil;
  const reales = puntos.filter((p) => !p.esProyeccion);
  const trazo = reales.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.valor)}`).join(' ');
  const area = `${trazo} L${x(reales.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const cadaCuanto = Math.ceil(puntos.length / Math.max(Math.floor(anchoUtil / 64), 1));

  return (
    <div className="grafica" ref={referencia} onMouseLeave={() => setActivo(null)}>
      {ancho > 0 && (
        <svg width={ancho} height={alto} role="img" aria-label={`${etiquetaSerie} por mes`}>
          {valores.map((v) => (
            <g key={v}>
              <line x1={margen.izquierda} x2={ancho - margen.derecha} y1={y(v)} y2={y(v)} className="rejillaGrafica" />
              <text x={margen.izquierda - 8} y={y(v)} dy="0.32em" textAnchor="end" className="ejeGrafica">{formato(v)}</text>
            </g>
          ))}
          <path d={area} className="areaGrafica" />
          <path d={trazo} className="lineaGrafica" />
          {proyeccion !== null && reales.length > 0 && (
            <line x1={x(reales.length - 1)} y1={y(reales.at(-1).valor)} x2={x(puntos.length - 1)} y2={y(proyeccion)} className="lineaProyeccion" />
          )}
          {activo !== null && <line x1={x(activo)} x2={x(activo)} y1={margen.arriba} y2={y(0)} className="cruzGrafica" />}
          {puntos.map((p, i) => (
            <circle key={p.etiqueta} cx={x(i)} cy={y(p.valor)} r={activo === i ? 6 : 4} className={p.esProyeccion ? 'puntoProyeccion' : 'puntoGrafica'} />
          ))}
          {puntos.map((p, i) => (i % cadaCuanto === 0 || p.esProyeccion) && (
            <text key={p.etiqueta} x={x(i)} y={alto - 8} textAnchor="middle" className="ejeGrafica">{p.etiqueta}</text>
          ))}
          {puntos.map((p, i) => (
            <rect key={p.etiqueta} x={x(i) - anchoUtil / Math.max(puntos.length - 1, 1) / 2} y={0} width={anchoUtil / Math.max(puntos.length - 1, 1)} height={alto}
              fill="transparent" onMouseEnter={() => setActivo(i)} />
          ))}
        </svg>
      )}
      {activo !== null && (
        <Globo x={x(activo)} y={y(puntos[activo].valor) - 12} ancho={ancho}>
          <small>{puntos[activo].etiqueta}</small>
          <b>{formato(puntos[activo].valor)}</b>
          <span>{puntos[activo].esProyeccion ? 'Estimado por tendencia' : etiquetaSerie}</span>
        </Globo>
      )}
    </div>
  );
}

/** Columnas verticales (una serie) con globo al pasar el mouse. */
export function GraficaColumnas({ datos, formato = compacto, alto = 200, etiquetaSerie = 'Valor', color = coloresSerie[0] }) {
  const [referencia, ancho] = useAncho();
  const [activo, setActivo] = useState(null);
  const margen = { arriba: 12, derecha: 8, abajo: 26, izquierda: 44 };
  const { tope, valores } = escalaY(Math.max(...datos.map((d) => d.valor), 0));
  const anchoUtil = Math.max(ancho - margen.izquierda - margen.derecha, 10);
  const altoUtil = alto - margen.arriba - margen.abajo;
  const banda = anchoUtil / Math.max(datos.length, 1);
  const anchoBarra = Math.min(Math.max(banda - 4, 2), 36);
  const y = (valor) => margen.arriba + altoUtil - (valor / tope) * altoUtil;
  const cadaCuanto = Math.ceil(datos.length / Math.max(Math.floor(anchoUtil / 44), 1));

  return (
    <div className="grafica" ref={referencia} onMouseLeave={() => setActivo(null)}>
      {ancho > 0 && (
        <svg width={ancho} height={alto} role="img" aria-label={etiquetaSerie}>
          {valores.map((v) => (
            <g key={v}>
              <line x1={margen.izquierda} x2={ancho - margen.derecha} y1={y(v)} y2={y(v)} className="rejillaGrafica" />
              <text x={margen.izquierda - 8} y={y(v)} dy="0.32em" textAnchor="end" className="ejeGrafica">{formato(v)}</text>
            </g>
          ))}
          {datos.map((d, i) => {
            const cx = margen.izquierda + banda * i + banda / 2;
            const altura = Math.max(y(0) - y(d.valor), d.valor ? 2 : 0);
            return (
              <g key={d.etiqueta} onMouseEnter={() => setActivo(i)}>
                <rect x={margen.izquierda + banda * i} y={margen.arriba} width={banda} height={altoUtil} fill="transparent" />
                <path d={barraRedondeada(cx - anchoBarra / 2, y(0) - altura, anchoBarra, altura)} fill={color} opacity={activo === null || activo === i ? 1 : 0.45} />
                {i % cadaCuanto === 0 && <text x={cx} y={alto - 8} textAnchor="middle" className="ejeGrafica">{d.etiqueta}</text>}
              </g>
            );
          })}
        </svg>
      )}
      {activo !== null && (
        <Globo x={margen.izquierda + banda * activo + banda / 2} y={y(datos[activo].valor) - 12} ancho={ancho}>
          <small>{datos[activo].etiqueta}</small>
          <b>{formato(datos[activo].valor)}</b>
          <span>{etiquetaSerie}</span>
        </Globo>
      )}
    </div>
  );
}

/** Rectángulo con las esquinas superiores redondeadas (4px) y la base recta. */
function barraRedondeada(x, y, ancho, alto) {
  if (alto <= 0) return '';
  const r = Math.min(4, ancho / 2, alto);
  return `M${x},${y + alto} V${y + r} Q${x},${y} ${x + r},${y} H${x + ancho - r} Q${x + ancho},${y} ${x + ancho},${y + r} V${y + alto} Z`;
}

/** Barras horizontales con nombre y valor visibles (un solo color: es magnitud, no identidad). */
export function BarrasHorizontales({ datos, formato = compacto, detalle, color = coloresSerie[0], vacio = 'Sin datos en este periodo' }) {
  if (!datos.length || datos.every((d) => !d.valor)) return <p className="textoTenue">{vacio}</p>;
  const maximo = Math.max(...datos.map((d) => d.valor));
  return (
    <ul className="barrasHorizontales">
      {datos.map((d) => (
        <li key={d.nombre} title={`${d.nombre}: ${formato(d.valor)}${detalle ? ` · ${detalle(d)}` : ''}`}>
          <div className="filaBarra">
            <span>{d.nombre}</span>
            <b>{formato(d.valor)}</b>
          </div>
          <div className="pistaBarra"><div style={{ width: `${maximo ? (d.valor / maximo) * 100 : 0}%`, background: color }} /></div>
          {detalle && <small className="textoTenue">{detalle(d)}</small>}
        </li>
      ))}
    </ul>
  );
}

/** Dona para partes de un todo (máximo 5 categorías) con leyenda y porcentajes. */
export function Dona({ datos, formato = compacto, titulo }) {
  const [activo, setActivo] = useState(null);
  const total = datos.reduce((t, d) => t + d.valor, 0);
  if (!total) return <p className="textoTenue">Sin datos en este periodo</p>;
  const radio = 52;
  const circunferencia = 2 * Math.PI * radio;
  const separacion = datos.filter((d) => d.valor).length > 1 ? 2 : 0;
  const inicios = datos.map((_, i) => datos.slice(0, i).reduce((t, d) => t + (d.valor / total) * circunferencia, 0));
  const seleccionado = activo !== null ? datos[activo] : null;

  return (
    <div className="dona">
      <svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label={titulo}>
        {datos.map((d, i) => (
          <circle key={d.nombre} cx="70" cy="70" r={radio} fill="none" stroke={coloresSerie[i % coloresSerie.length]} strokeWidth={activo === i ? 20 : 16}
            strokeDasharray={`${Math.max((d.valor / total) * circunferencia - separacion, 0)} ${circunferencia}`} strokeDashoffset={-inicios[i]} transform="rotate(-90 70 70)"
            onMouseEnter={() => setActivo(i)} onMouseLeave={() => setActivo(null)} style={{ transition: 'stroke-width .2s' }} />
        ))}
        <text x="70" y="66" textAnchor="middle" className="valorDona">{seleccionado ? `${Math.round((seleccionado.valor / total) * 100)}%` : formato(total)}</text>
        <text x="70" y="84" textAnchor="middle" className="ejeGrafica">{seleccionado ? seleccionado.nombre : 'Total'}</text>
      </svg>
      <ul className="leyenda">
        {datos.map((d, i) => (
          <li key={d.nombre} onMouseEnter={() => setActivo(i)} onMouseLeave={() => setActivo(null)}>
            <i style={{ background: coloresSerie[i % coloresSerie.length] }} />
            <span>{d.nombre}</span>
            <b>{formato(d.valor)}</b>
            <small>{Math.round((d.valor / total) * 100)}%</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Embudo de conversión: cada etapa muestra su % respecto a la anterior. */
export function Embudo({ etapas }) {
  const maximo = Math.max(...etapas.map((e) => e.valor), 1);
  return (
    <ol className="embudo">
      {etapas.map((etapa, i) => {
        const anterior = etapas[i - 1]?.valor;
        return (
          <li key={etapa.etapa}>
            <div className="filaBarra"><span>{etapa.etapa}</span><b>{compacto(etapa.valor)}</b></div>
            <div className="pistaBarra"><div style={{ width: `${(etapa.valor / maximo) * 100}%`, background: coloresSerie[0], opacity: 1 - i * 0.16 }} /></div>
            {i > 0 && <small className="textoTenue">{anterior ? `${Math.round((etapa.valor / anterior) * 100)} % de la etapa anterior` : '—'}</small>}
          </li>
        );
      })}
    </ol>
  );
}

/** Barra de progreso hacia una meta. */
export function Progreso({ valor }) {
  const acotado = Math.max(0, Math.min(valor ?? 0, 100));
  const estado = valor === null ? 'sinDato' : valor >= 100 ? 'cumplido' : valor >= 70 ? 'cerca' : 'lejos';
  return <div className={`progreso progreso_${estado}`}><div style={{ width: `${acotado}%` }} /></div>;
}

/** Estrellas de calificación (solo lectura). */
export function Estrellas({ valor, tamanio = 15 }) {
  return (
    <span className="estrellas" aria-label={`${valor ?? 0} de 5 estrellas`} style={{ fontSize: tamanio }}>
      {[1, 2, 3, 4, 5].map((n) => <span key={n} className={n <= Math.round(valor ?? 0) ? 'llena' : ''}>★</span>)}
    </span>
  );
}

/** Colores y formatos compartidos por las gráficas del dashboard. */
export const coloresSerie = ['var(--serie1)', 'var(--serie2)', 'var(--serie3)', 'var(--serie4)', 'var(--serie5)'];

const formatoCompacto = new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 });
export const compacto = (valor) => formatoCompacto.format(valor ?? 0);
export const monedaCompacta = (valor) => `$${formatoCompacto.format(valor ?? 0)}`;
const nombresMes = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const nombreMes = (clave) => { const [anio, mes] = clave.split('-'); return `${nombresMes[Number(mes) - 1]} ${anio.slice(2)}`; };

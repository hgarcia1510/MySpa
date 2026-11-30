import { Router } from 'express';
import { conexionBd } from '../config/baseDatos.js';
import { ErrorNegocio } from '../utilidades/errores.js';

/**
 * Dashboard / Engagement - rutas públicas que usan la web y la app para registrar
 * visitas (con la duración de la sesión) e instalaciones de la app.
 */
export const metricasRutas = Router();

const plataformaValida = (plataforma) => (plataforma === 'Movil' ? 'Movil' : 'Web');
const duracionMaxima = 4 * 60 * 60; // 4 h: más que eso es una pestaña olvidada

metricasRutas.post('/visita', async (peticion, respuesta) => {
  const [resultado] = await conexionBd.query('INSERT INTO evento SET ?', [{ tipo: 'Visita', plataforma: plataformaValida(peticion.body?.plataforma) }]);
  respuesta.status(201).json({ idEvento: resultado.insertId });
});

// Se llama varias veces durante la sesión; solo se guarda la duración mayor
metricasRutas.patch('/visita/:id', async (peticion, respuesta) => {
  const duracion = Math.round(Number(peticion.body?.duracionSegundos));
  if (!Number.isFinite(duracion) || duracion < 0) throw new ErrorNegocio('Duración inválida');
  await conexionBd.query(
    "UPDATE evento SET duracionSegundos = GREATEST(duracionSegundos, ?) WHERE idEvento = ? AND tipo = 'Visita'",
    [Math.min(duracion, duracionMaxima), peticion.params.id]
  );
  respuesta.json({ mensaje: 'ok' });
});

metricasRutas.post('/instalacion', async (peticion, respuesta) => {
  await conexionBd.query('INSERT INTO evento SET ?', [{ tipo: 'Instalacion', plataforma: plataformaValida(peticion.body?.plataforma) }]);
  respuesta.status(201).json({ mensaje: 'ok' });
});

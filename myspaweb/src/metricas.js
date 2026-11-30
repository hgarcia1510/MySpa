import { api } from './api';

/**
 * Dashboard / Engagement: registra una visita por sesión del navegador, su duración
 * (tiempo de permanencia) y la instalación de la app (PWA). Si falla, no pasa nada.
 */
export function iniciarMetricas() {
  const inicio = Date.now();
  let idEvento = null;

  const enviarDuracion = () => {
    if (idEvento) api.metricas.registrarDuracion(idEvento, Math.round((Date.now() - inicio) / 1000)).catch(() => {});
  };

  let yaRegistrada = false;
  try { yaRegistrada = Boolean(sessionStorage.getItem('visitaMySpa')); } catch { /* almacenamiento bloqueado */ }

  if (!yaRegistrada) {
    api.metricas.registrarVisita()
      .then(({ idEvento: id }) => {
        idEvento = id;
        try { sessionStorage.setItem('visitaMySpa', String(id)); } catch { /* sin almacenamiento */ }
      })
      .catch(() => {});
    setInterval(enviarDuracion, 30000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') enviarDuracion(); });
  }

  window.addEventListener('appinstalled', () => api.metricas.registrarInstalacion().catch(() => {}));
}

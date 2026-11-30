/**
 * plataforma: 'Web' | 'Movil' — se envía para saber por qué canal llegan las reservaciones.
 * encabezadosExtra: objeto o función que regresa encabezados adicionales (p. ej. X-Origen para la bitácora).
 * urlBase: texto o función (la app móvil permite cambiar la dirección del servidor sin reiniciar).
 */
export function crearClienteApi({ urlBase, obtenerToken, plataforma = 'Web', encabezadosExtra }) {
  const base = () => (typeof urlBase === 'function' ? urlBase() : urlBase);

  async function prepararEncabezados() {
    const token = obtenerToken ? await obtenerToken() : null;
    const extra = typeof encabezadosExtra === 'function' ? encabezadosExtra() : encabezadosExtra;
    return { ...(extra ?? {}), 'X-Plataforma': plataforma, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  }

  async function peticion(ruta, { metodo = 'GET', cuerpo } = {}) {
    const esFormulario = typeof FormData !== 'undefined' && cuerpo instanceof FormData;
    const encabezados = await prepararEncabezados();
    if (cuerpo && !esFormulario) encabezados['Content-Type'] = 'application/json';

    let respuesta;
    try {
      respuesta = await fetch(`${base()}${ruta}`, {
        method: metodo,
        headers: encabezados,
        body: cuerpo ? (esFormulario ? cuerpo : JSON.stringify(cuerpo)) : undefined,
      });
    } catch {
      // Sin internet o servidor apagado (en la PWA, las consultas ya vistas se responden desde la caché)
      const error = new Error(metodo === 'GET'
        ? 'Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.'
        : 'Sin conexión: los cambios solo se pueden guardar cuando vuelvas a estar en línea.');
      error.sinConexion = true;
      throw error;
    }
    const datos = await respuesta.json().catch(() => null);
    if (!respuesta.ok) throw new Error(datos?.mensaje || `Error ${respuesta.status}`);
    return datos;
  }

  /** Descarga un archivo (Blob) de la API, con la sesión. */
  async function descargar(ruta) {
    let respuesta;
    try {
      respuesta = await fetch(`${base()}${ruta}`, { headers: await prepararEncabezados() });
    } catch {
      throw new Error('Sin conexión con el servidor. Revisa tu internet e inténtalo de nuevo.');
    }
    if (!respuesta.ok) throw new Error((await respuesta.json().catch(() => null))?.mensaje || `Error ${respuesta.status}`);
    return respuesta.blob();
  }

  const crearRecurso = (recurso) => ({
    listar: ({ buscar = '', inactivos = false, ...filtros } = {}) => {
      const parametros = new URLSearchParams({ buscar, inactivos: inactivos ? '1' : '0', ...filtros });
      return peticion(`/${recurso}?${parametros}`);
    },
    obtener: (id) => peticion(`/${recurso}/${id}`),
    crear: (datos) => peticion(`/${recurso}`, { metodo: 'POST', cuerpo: datos }),
    actualizar: (id, datos) => peticion(`/${recurso}/${id}`, { metodo: 'PUT', cuerpo: datos }),
    eliminar: (id) => peticion(`/${recurso}/${id}`, { metodo: 'DELETE' }),
  });

  return {
    peticion,
    autenticacion: {
      iniciarSesion: (nombreUsuario, contrasenia) =>
        peticion('/autenticacion/iniciarSesion', { metodo: 'POST', cuerpo: { nombreUsuario, contrasenia } }),
      registrarCliente: (datos) => peticion('/autenticacion/registro', { metodo: 'POST', cuerpo: datos }),
      obtenerMiPerfil: () => peticion('/autenticacion/miPerfil'),
      actualizarMiPerfil: (datos) => peticion('/autenticacion/miPerfil', { metodo: 'PUT', cuerpo: datos }),
      cerrarSesion: () => peticion('/autenticacion/cerrarSesion', { metodo: 'POST' }),
    },
    empleados: crearRecurso('empleados'),
    clientes: crearRecurso('clientes'),
    productos: crearRecurso('productos'),
    sucursales: crearRecurso('sucursales'),
    horarios: crearRecurso('horarios'),
    tratamientos: crearRecurso('tratamientos'),
    salas: {
      ...crearRecurso('salas'),
      obtenerHorarios: (idSala) => peticion(`/salas/${idSala}/horarios`),
      asignarHorarios: (idSala, idsHorario) =>
        peticion(`/salas/${idSala}/horarios`, { metodo: 'PUT', cuerpo: { idsHorario } }),
    },
    reservaciones: {
      ...crearRecurso('reservaciones'),
      cancelar: (idReservacion) => peticion(`/reservaciones/${idReservacion}/cancelar`, { metodo: 'PATCH' }),
      listarMias: () => peticion('/reservaciones/mias'),
      obtenerDetalle: (idReservacion) => peticion(`/reservaciones/${idReservacion}/detalle`),
      calificar: (idReservacion, { calificacion, recomendaria, comentario }) =>
        peticion(`/reservaciones/${idReservacion}/resena`, { metodo: 'POST', cuerpo: { calificacion, recomendaria, comentario } }),
    },
    servicios: {
      ...crearRecurso('servicios'),
      obtenerDetalle: (idServicio) => peticion(`/servicios/${idServicio}/detalle`),
      agregarTratamiento: (idServicio, { idTratamiento, idsProducto }) =>
        peticion(`/servicios/${idServicio}/tratamientos`, {
          metodo: 'POST',
          cuerpo: { idTratamiento, idsProducto },
        }),
      quitarTratamiento: (idServicio, idServicioTratamiento) =>
        peticion(`/servicios/${idServicio}/tratamientos/${idServicioTratamiento}`, { metodo: 'DELETE' }),
    },
    dashboard: {
      obtener: (meses = 6) => peticion(`/dashboard?meses=${meses}`),
      agregarGasto: (datos) => peticion('/dashboard/gastos', { metodo: 'POST', cuerpo: datos }),
      eliminarGasto: (idGasto) => peticion(`/dashboard/gastos/${idGasto}`, { metodo: 'DELETE' }),
      agregarCompetidor: (datos) => peticion('/dashboard/competidores', { metodo: 'POST', cuerpo: datos }),
      eliminarCompetidor: (idCompetidor) => peticion(`/dashboard/competidores/${idCompetidor}`, { metodo: 'DELETE' }),
      agregarDafo: (datos) => peticion('/dashboard/dafo', { metodo: 'POST', cuerpo: datos }),
      eliminarDafo: (idDafo) => peticion(`/dashboard/dafo/${idDafo}`, { metodo: 'DELETE' }),
      guardarObjetivos: (metas) => peticion('/dashboard/objetivos', { metodo: 'PUT', cuerpo: { metas } }),
    },
    bitacora: {
      registrar: ({ accion, detalle, nivel }) => peticion('/bitacora', { metodo: 'POST', cuerpo: { accion, detalle, nivel } }),
      descargar: (formato = 'xlsx') => descargar(`/bitacora/archivo?formato=${formato}`),
    },
    metricas: {
      registrarVisita: () => peticion('/metricas/visita', { metodo: 'POST', cuerpo: { plataforma } }),
      registrarDuracion: (idEvento, duracionSegundos) =>
        peticion(`/metricas/visita/${idEvento}`, { metodo: 'PATCH', cuerpo: { duracionSegundos } }),
      registrarInstalacion: () => peticion('/metricas/instalacion', { metodo: 'POST', cuerpo: { plataforma } }),
    },
  };
}
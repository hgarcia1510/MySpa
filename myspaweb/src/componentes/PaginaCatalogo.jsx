import { useCallback, useEffect, useReducer, useState } from 'react';
import { catalogos, etiquetasColumnas, formatearMoneda } from '@myspa/compartido';
import { api, urlServidor } from '../api';
import { useAvisos } from '../contexto/AvisosContexto';
import { catalogoInicial, catalogoReductor } from '../reductores/catalogoReductor';
import CampoFormulario from './CampoFormulario';
import AsignarHorarios from './AsignarHorarios';
import VentanaFormulario from './VentanaFormulario';
import { BotonCarga, EsqueletoTabla, EstadoVacio } from './Cargando';
import { IconoAlerta, IconoBasura, IconoBuscar, IconoEditar, IconoFrasco, IconoMas, IconoReloj } from './Iconos';
import { fotoParaProducto, urlFotoSpa } from '../fotosSpa';

/** Miniatura de la tabla: foto (propia o de respaldo) o, si no carga, un marcador elegante. */
function MiniaturaTabla({ url, nombre, cuadrada }) {
  const [fallo, setFallo] = useState(false);
  const clase = `miniatura ${cuadrada ? 'miniaturaCuadrada' : ''}`;
  if (url && !fallo) return <img className={clase} src={url} alt={nombre ?? ''} loading="lazy" onError={() => setFallo(true)} />;
  return (
    <div className={`${clase} miniaturaVacia`} title="Sin fotografía">
      {cuadrada ? <IconoFrasco tamanio={22} /> : String(nombre ?? '?')[0]}
    </div>
  );
}

const subtitulos = {
  empleados: 'Personal del spa, sus puestos y accesos al sistema.',
  clientes: 'Clientes registrados y su número único.',
  productos: 'Productos que se usan en los tratamientos y su precio de uso.',
  salas: 'Salas de cada sucursal, sus fotos y horarios.',
  tratamientos: 'Tratamientos que ofrece el spa.',
};

/** Panel de marca de la ventana de alta/edición de cada catálogo. */
const ventanas = {
  empleados: { foto: 8, lema: 'Nuestro equipo', subtitulo: 'Las manos expertas detrás de cada experiencia.', consejos: ['El número de empleado se genera solo a partir del RFC', 'Con su usuario y contraseña entra al sistema', 'Agrega una fotografía para identificarlo'] },
  clientes: { foto: 5, lema: 'Clientes', subtitulo: 'Cada cliente merece una experiencia única.', consejos: ['El número único se genera automáticamente', 'Con su usuario podrá reservar desde la web o la app', 'El correo se usa para avisarle de sus reservaciones'] },
  productos: { foto: 4, lema: 'Productos', subtitulo: 'Lo que consiente la piel en cada tratamiento.', consejos: ['El precio de uso se suma al costo de cada tratamiento', 'Si no subes foto se usa una imagen de respaldo'] },
  salas: { foto: 3, lema: 'Salas', subtitulo: 'Espacios diseñados para desconectarse.', consejos: ['La fotografía se muestra en el catálogo de salas', 'Asigna sus horarios con el botón "Horarios"'] },
  tratamientos: { foto: 7, lema: 'Tratamientos', subtitulo: 'Rituales de bienestar a la medida de cada cliente.', consejos: ['Los productos se eligen al agregarlo a un servicio', 'Una buena descripción ayuda a elegir'] },
};

const singulares = { empleados: 'empleado', clientes: 'cliente', productos: 'producto', salas: 'sala', tratamientos: 'tratamiento' };

/**
 * Pantalla genérica de catálogo: listado, búsqueda por cualquier campo,
 * mostrar inactivos, alta, modificación y eliminación (lógica o física).
 */
export default function PaginaCatalogo({ clave }) {
  const catalogo = catalogos[clave];
  const recursoApi = api[catalogo.recurso];
  const { avisarExito, avisarError, confirmar } = useAvisos();

  const [estado, despachar] = useReducer(catalogoReductor, catalogoInicial);
  const { registros, cargando, guardando, buscar, mostrarInactivos, registroEditado, error, salaHorarios } = estado;

  const cargar = useCallback(async () => {
    try {
      despachar({ tipo: 'cargaExitosa', registros: await recursoApi.listar({ buscar, inactivos: mostrarInactivos }) });
    } catch (errorCarga) {
      despachar({ tipo: 'cargaFallida' });
      avisarError('No se pudo cargar la lista', errorCarga.message);
    }
  }, [recursoApi, buscar, mostrarInactivos, avisarError]);

  useEffect(() => {
    const temporizador = setTimeout(cargar, 300); // búsqueda mientras escribe
    return () => clearTimeout(temporizador);
  }, [cargar]);

  const esAlta = registroEditado && !registroEditado[catalogo.llave];
  const camposVisibles = catalogo.campos.filter((campo) => esAlta || !campo.soloAlta);
  const nombreSingular = singulares[clave] ?? 'registro';

  async function guardar(evento) {
    evento.preventDefault();
    const tieneArchivo = camposVisibles.some((campo) => campo.tipo === 'imagen' && registroEditado[campo.nombre] instanceof File);
    let datos = {};
    for (const campo of camposVisibles) {
      const valor = registroEditado[campo.nombre];
      if (valor === undefined || valor === null) continue;
      if (campo.tipo === 'imagen' && !(valor instanceof File)) continue; // solo se envía si eligió una nueva
      datos[campo.nombre] = valor;
    }
    if (catalogo.conEstatus && !esAlta) datos.estatus = registroEditado.estatus;
    if (tieneArchivo) {
      const formulario = new FormData();
      Object.entries(datos).forEach(([nombre, valor]) => formulario.append(nombre, valor));
      datos = formulario;
    }
    despachar({ tipo: 'guardar' });
    try {
      const resultado = esAlta ? await recursoApi.crear(datos) : await recursoApi.actualizar(registroEditado[catalogo.llave], datos);
      const numeroGenerado = resultado?.numeroEmpleado ?? resultado?.numeroUnico;
      avisarExito(esAlta ? 'Registro creado' : 'Cambios guardados', numeroGenerado ? `Número asignado: ${numeroGenerado}` : 'La información se guardó correctamente.');
      despachar({ tipo: 'guardadoExitoso' });
      cargar();
    } catch (errorGuardar) {
      despachar({ tipo: 'guardadoFallido', mensaje: errorGuardar.message });
    }
  }

  async function eliminar(registro) {
    const nombre = registro.nombre ? `"${registro.nombre}${registro.apellidoPaterno ? ' ' + registro.apellidoPaterno : ''}"` : 'este registro';
    const confirmado = await confirmar({
      titulo: catalogo.conEstatus ? `¿Desactivar ${nombre}?` : `¿Eliminar ${nombre}?`,
      mensaje: catalogo.conEstatus
        ? 'Quedará como Inactivo. Podrás verlo con "Mostrar inactivos" y reactivarlo cuando quieras.'
        : 'Se eliminará definitivamente y no se podrá recuperar.',
      textoAceptar: catalogo.conEstatus ? 'Sí, desactivar' : 'Sí, eliminar',
      peligro: true,
    });
    if (!confirmado) return;
    try {
      await recursoApi.eliminar(registro[catalogo.llave]);
      avisarExito(catalogo.conEstatus ? 'Registro desactivado' : 'Registro eliminado', `${nombre} ya no aparece en la lista de activos.`);
      cargar();
    } catch (errorEliminar) {
      avisarError('No se pudo eliminar', errorEliminar.message);
    }
  }

  // Productos sin foto propia: una foto de spa acorde a su nombre
  const urlRespaldo = (registro) => (clave === 'productos' ? urlFotoSpa(fotoParaProducto(registro), 160, 160) : null);
  const urlImagen = (registro) => (catalogo.imagenTabla && registro?.[catalogo.imagenTabla] ? `${urlServidor}${registro[catalogo.imagenTabla]}` : null);

  function mostrarValor(columna, valor) {
    if (columna === 'precioUso') return formatearMoneda(valor);
    if (columna === 'estatus') return <span className={`etiqueta etiqueta${valor}`}>{valor}</span>;
    if (['horaInicio', 'horaFin'].includes(columna)) return String(valor ?? '').slice(0, 5);
    return valor;
  }

  return (
    <section>
      <div className="encabezadoPagina">
        <div>
          <h1>{catalogo.titulo}</h1>
          <p>{subtitulos[clave]}</p>
        </div>
        <button onClick={() => despachar({ tipo: 'abrirFormulario', registro: {} })}><IconoMas /> Nuevo</button>
      </div>

      <div className="barraBusqueda">
        <div className="campoBusqueda">
          <IconoBuscar />
          <input placeholder="Buscar por cualquier campo…" value={buscar} onChange={(e) => despachar({ tipo: 'buscar', texto: e.target.value })} />
        </div>
        {catalogo.conEstatus && (
          <label className="casilla">
            <input type="checkbox" checked={mostrarInactivos} onChange={(e) => despachar({ tipo: 'mostrarInactivos', valor: e.target.checked })} />
            Mostrar inactivos
          </label>
        )}
      </div>

      {cargando ? (
        <EsqueletoTabla />
      ) : !registros.length ? (
        <div className="contenedorTabla">
          <EstadoVacio titulo={buscar ? 'Sin resultados' : `Aún no hay ${catalogo.titulo.toLowerCase()}`}
            mensaje={buscar ? `Nada coincide con "${buscar}".` : 'Usa el botón "Nuevo" para agregar el primero.'} />
        </div>
      ) : (
        <div className="contenedorTabla">
          <table>
            <thead>
              <tr>
                {catalogo.imagenTabla && <th>{catalogo.imagenCuadrada ? 'Imagen' : 'Foto'}</th>}
                {catalogo.columnas.map((columna) => <th key={columna}>{etiquetasColumnas[columna] ?? columna}</th>)}
                <th />
              </tr>
            </thead>
            <tbody>
              {registros.map((registro) => (
                <tr key={registro[catalogo.llave]} className={registro.estatus === 'Inactivo' ? 'filaInactiva' : ''}>
                  {catalogo.imagenTabla && (
                    <td>
                      <MiniaturaTabla key={urlImagen(registro) ?? 'sinFoto'} url={urlImagen(registro) ?? urlRespaldo(registro)}
                        nombre={registro.nombre} cuadrada={catalogo.imagenCuadrada} />
                    </td>
                  )}
                  {catalogo.columnas.map((columna) => <td key={columna}>{mostrarValor(columna, registro[columna])}</td>)}
                  <td>
                    <div className="accionesFila">
                      {catalogo.conHorarios && (
                        <button className="botonSecundario botonChico" onClick={() => despachar({ tipo: 'abrirHorarios', sala: registro })}><IconoReloj tamanio={15} /> Horarios</button>
                      )}
                      <button className="botonSecundario botonChico" onClick={() => despachar({ tipo: 'abrirFormulario', registro })}><IconoEditar tamanio={15} /> Editar</button>
                      {registro.estatus !== 'Inactivo' && (
                        <button className="botonPeligro botonChico" onClick={() => eliminar(registro)}><IconoBasura tamanio={15} /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {salaHorarios && <AsignarHorarios sala={salaHorarios} alCerrar={() => despachar({ tipo: 'cerrarHorarios' })} />}

      {registroEditado && (
        <VentanaFormulario
          titulo={esAlta ? `Nuevo ${nombreSingular}` : `Editar ${nombreSingular}`}
          {...ventanas[clave]}
          consejos={[...(ventanas[clave]?.consejos ?? []), 'Los campos con * son obligatorios']}
          etiqueta={`formulario-${clave}`}
          alCerrar={() => despachar({ tipo: 'cerrarFormulario' })}
          alEnviar={guardar}
          acciones={(
            <>
              <button type="button" className="botonSecundario" onClick={() => despachar({ tipo: 'cerrarFormulario' })}>Cancelar</button>
              <BotonCarga type="submit" cargando={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</BotonCarga>
            </>
          )}
        >
          <div className="rejillaFormulario">
            {camposVisibles.map((campo) => (
              <CampoFormulario
                key={campo.nombre}
                campo={campo}
                esAlta={esAlta}
                urlActual={campo.tipo === 'imagen' ? urlImagen(registroEditado) : undefined}
                valor={registroEditado[campo.nombre]}
                alCambiar={(valor) => despachar({ tipo: 'cambiarCampo', nombre: campo.nombre, valor })}
              />
            ))}
            {catalogo.conEstatus && !esAlta && (
              <label className="campo">
                <span>Estatus</span>
                <select id="estatus" value={registroEditado.estatus} onChange={(e) => despachar({ tipo: 'cambiarCampo', nombre: 'estatus', valor: e.target.value })}>
                  <option>Activo</option>
                  <option>Inactivo</option>
                </select>
              </label>
            )}
          </div>
          {error && <p className="mensajeError"><IconoAlerta tamanio={16} /> {error}</p>}
        </VentanaFormulario>
      )}
    </section>
  );
}

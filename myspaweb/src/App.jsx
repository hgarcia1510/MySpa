import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { roles } from '@myspa/compartido';
import { useSesion } from './contexto/SesionContexto';
import RutaProtegida from './componentes/RutaProtegida';
import Diseno from './componentes/Diseno';
import PaginaCatalogo from './componentes/PaginaCatalogo';
import IniciarSesion from './paginas/IniciarSesion';
import Registro from './paginas/Registro';
import CatalogoSalas from './paginas/CatalogoSalas';
import Reservaciones from './paginas/empleado/Reservaciones';
import Servicios from './paginas/empleado/Servicios';
import Tablero from './paginas/empleado/Tablero';
import MisReservaciones from './paginas/cliente/MisReservaciones';
import MiPerfil from './paginas/cliente/MiPerfil';
import { PantallaCarga } from './componentes/Cargando';
import { precargarDatos, verificarServidor } from './sinConexion';
import { api } from './api';

const menuEmpleado = [
  { ruta: '/empleado/dashboard', texto: 'Dashboard' },
  { ruta: '/empleado/reservaciones', texto: 'Reservaciones' },
  { ruta: '/empleado/servicios', texto: 'Servicios' },
  { ruta: '/empleado/clientes', texto: 'Clientes' },
  { ruta: '/empleado/empleados', texto: 'Empleados' },
  { ruta: '/empleado/salas', texto: 'Salas' },
  { ruta: '/empleado/tratamientos', texto: 'Tratamientos' },
  { ruta: '/empleado/productos', texto: 'Productos' },
];

/** Nombre legible de cada pantalla para la bitácora. */
const nombresPantalla = {
  '/': 'Inicio', '/salas': 'Catálogo público de salas', '/iniciarSesion': 'Inicio de sesión', '/registro': 'Registro de cliente',
  '/cliente/salas': 'Salas (cliente)', '/cliente/reservaciones': 'Mis reservaciones', '/cliente/perfil': 'Mi perfil',
};

const menuCliente = [
  { ruta: '/cliente/salas', texto: 'Salas' },
  { ruta: '/cliente/reservaciones', texto: 'Mis reservaciones' },
  { ruta: '/cliente/perfil', texto: 'Mi perfil' },
];

export default function App() {
  const { sesion } = useSesion();
  const inicio = sesion?.rol === roles.empleado ? '/empleado/reservaciones' : sesion ? '/cliente/salas' : '/salas';
  const [estadoServidor, setEstadoServidor] = useState('verificando'); // verificando | enLinea | sinConexion
  const [comprobando, setComprobando] = useState(false);

  // Pantalla de carga inicial: verifica que la API responda (mínimo 900 ms para que se aprecie la animación).
  // Si no responde, la app abre igual en modo sin conexión con los datos guardados (PWA).
  useEffect(() => {
    const espera = new Promise((resolver) => setTimeout(resolver, 900));
    Promise.all([verificarServidor(), espera])
      .then(() => setEstadoServidor('enLinea'))
      .catch(() => espera.then(() => setEstadoServidor('sinConexion')));
  }, []);

  const comprobarConexion = useCallback(() => {
    setComprobando(true);
    return verificarServidor()
      .then(() => setEstadoServidor('enLinea'))
      .catch(() => setEstadoServidor('sinConexion'))
      .finally(() => setComprobando(false));
  }, []);

  // Sin conexión: se vuelve a intentar cada 15 s y en cuanto el navegador avisa que regresó el internet
  useEffect(() => {
    const alPerderConexion = () => setEstadoServidor('sinConexion');
    window.addEventListener('online', comprobarConexion);
    window.addEventListener('offline', alPerderConexion);
    const temporizador = estadoServidor === 'sinConexion' ? setInterval(comprobarConexion, 15000) : null;
    return () => {
      window.removeEventListener('online', comprobarConexion);
      window.removeEventListener('offline', alPerderConexion);
      clearInterval(temporizador);
    };
  }, [estadoServidor, comprobarConexion]);

  // En línea: guarda por adelantado los datos de todas las pantallas para poder usarlas sin conexión
  useEffect(() => {
    if (estadoServidor !== 'enLinea') return;
    const temporizador = setTimeout(() => precargarDatos(sesion), 1500);
    return () => clearTimeout(temporizador);
  }, [estadoServidor, sesion]);

  // Bitácora: cada pantalla que se abre en la web
  const { pathname } = useLocation();
  useEffect(() => {
    if (estadoServidor !== 'enLinea') return;
    const nombre = nombresPantalla[pathname] ?? menuEmpleado.find((opcion) => opcion.ruta === pathname)?.texto ?? pathname;
    api.bitacora.registrar({ accion: 'Navegación', detalle: `Abrió la pantalla ${nombre} (${pathname})` }).catch(() => {});
  }, [pathname, estadoServidor]);

  if (estadoServidor === 'verificando') return <PantallaCarga />;

  return (
    <>
      {estadoServidor === 'sinConexion' && (
        <div className="avisoSinConexion" role="status">
          <span>
            {navigator.onLine ? 'No hay conexión con el servidor.' : 'Estás sin internet.'} Estás viendo la última información guardada;
            los cambios se podrán guardar al volver la conexión.
          </span>
          <button className="botonChico" onClick={comprobarConexion} disabled={comprobando}>{comprobando ? 'Comprobando…' : 'Reintentar'}</button>
        </div>
      )}
      <Rutas inicio={inicio} />
    </>
  );
}

function Rutas({ inicio }) {
  return (
    <Routes>
      <Route path="/" element={<Navigate to={inicio} replace />} />
      <Route path="/iniciarSesion" element={<IniciarSesion />} />
      <Route path="/registro" element={<Registro />} />
      <Route path="/salas" element={<Diseno menu={[]}><CatalogoSalas /></Diseno>} />

      {/* RNF 0103 - Espacio de empleados */}
      <Route element={<RutaProtegida rol={roles.empleado}><Diseno menu={menuEmpleado} /></RutaProtegida>}>
        <Route path="/empleado/dashboard" element={<Tablero />} />
        <Route path="/empleado/reservaciones" element={<Reservaciones />} />
        <Route path="/empleado/servicios" element={<Servicios />} />
        {['clientes', 'empleados', 'salas', 'tratamientos', 'productos'].map((clave) => (
          <Route key={clave} path={`/empleado/${clave}`} element={<PaginaCatalogo clave={clave} />} />
        ))}
      </Route>

      {/* RNF 0104 - Espacio de clientes */}
      <Route element={<RutaProtegida rol={roles.cliente}><Diseno menu={menuCliente} /></RutaProtegida>}>
        <Route path="/cliente/salas" element={<CatalogoSalas />} />
        <Route path="/cliente/reservaciones" element={<MisReservaciones />} />
        <Route path="/cliente/perfil" element={<MiPerfil />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

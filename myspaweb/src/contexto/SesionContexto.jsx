import { createContext, useContext, useReducer } from 'react';
import { api } from '../api';
import { sesionReductor } from '../reductores/sesionReductor';
import { borrarDatosGuardados } from '../sinConexion';

const SesionContexto = createContext(null);

export function ProveedorSesion({ children }) {
  const [sesion, despachar] = useReducer(sesionReductor, null, () => JSON.parse(localStorage.getItem('sesionMySpa') ?? 'null'));

  async function iniciarSesion(nombreUsuario, contrasenia) {
    const { token, sesion: nuevaSesion } = await api.autenticacion.iniciarSesion(nombreUsuario, contrasenia);
    borrarDatosGuardados();
    localStorage.setItem('tokenMySpa', token);
    localStorage.setItem('sesionMySpa', JSON.stringify(nuevaSesion));
    despachar({ tipo: 'iniciar', sesion: nuevaSesion });
    return nuevaSesion;
  }

  function cerrarSesion() {
    api.autenticacion.cerrarSesion().catch(() => {}); // queda en la bitácora (lee el token antes de borrarlo)
    localStorage.removeItem('tokenMySpa');
    localStorage.removeItem('sesionMySpa');
    borrarDatosGuardados();
    despachar({ tipo: 'cerrar' });
  }

  return <SesionContexto.Provider value={{ sesion, iniciarSesion, cerrarSesion }}>{children}</SesionContexto.Provider>;
}

export const useSesion = () => useContext(SesionContexto);

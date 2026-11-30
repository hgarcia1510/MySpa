import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ProveedorSesion } from './contexto/SesionContexto';
import { ProveedorAvisos } from './contexto/AvisosContexto';
import App from './App';
import { iniciarMetricas } from './metricas';
import './estilos.css';
import './estilosDashboard.css';
import './estilosVentanas.css';

iniciarMetricas();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ProveedorAvisos>
        <ProveedorSesion>
          <App />
        </ProveedorSesion>
      </ProveedorAvisos>
    </BrowserRouter>
  </StrictMode>
);

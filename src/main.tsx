import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import './styles/app.css';
import { aplicarTema } from './lib/hooks';
import App from './App';
import { escucharErroresDeCarga } from './lib/recarga';
import { vigilarVersion } from './lib/version';
import { AtrapaErrores } from './components/layout/AtrapaErrores';

aplicarTema();
escucharErroresDeCarga();
vigilarVersion();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <AtrapaErrores pantallaCompleta>
        <App />
      </AtrapaErrores>
    </MotionConfig>
  </StrictMode>,
);

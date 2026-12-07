import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { recarregarParaVersaoNova } from './lib/versaoNova.ts';

// Vite avisa quando uma peça da versão antiga não carrega mais (site atualizado): recarrega uma vez.
window.addEventListener('vite:preloadError', (evento) => {
  if (recarregarParaVersaoNova()) evento.preventDefault();
});

createRoot(document.getElementById('root')!).render(<App />);

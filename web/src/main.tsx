import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { seasonOf } from '@panel/core';
import { App } from './App';
import { blockZoomGestures } from './lib/noZoom';
import './styles/mocks.css';
import './styles/motion.css';
import './styles/app.css';

document.documentElement.dataset.season = seasonOf(new Date());
blockZoomGestures();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

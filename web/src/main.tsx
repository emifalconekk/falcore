import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { seasonOf } from '@panel/core';
import { App } from './App';
import './styles/mocks.css';
import './styles/app.css';

document.documentElement.dataset.season = seasonOf(new Date());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

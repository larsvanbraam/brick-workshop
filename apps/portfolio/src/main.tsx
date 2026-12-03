import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './portfolio.css';
import { App } from './App.tsx';
import { greet } from './console.ts';

greet();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

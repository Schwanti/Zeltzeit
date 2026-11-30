/**
 * Composition Root (ADR 0009): Hier werden später Use Cases mit den Adaptern
 * (Dexie, Uhr, ID-Generator, aktueller Nutzer) verbunden. Nur diese Datei
 * darf Adapter und Oberfläche zusammenstecken.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './ui/global.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Element #root fehlt in index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

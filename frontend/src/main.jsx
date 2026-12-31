import '@fontsource-variable/fraunces/opsz.css';
import '@fontsource-variable/inter';
import '@fontsource-variable/source-sans-3';
import '@fontsource-variable/source-serif-4';
import './index.css';
import './look/shell.css';
import './look/content.css';
import './look/paper.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import { ExportProvider } from './components/export/ExportProvider';
import { AuthProvider } from './context/AuthContext';
import { SiteProvider } from './context/SiteContext';
import { ToastProvider } from './context/ToastContext';

createRoot(document.getElementById('root')).render(
  <StrictMode><ErrorBoundary><BrowserRouter><ToastProvider><SiteProvider><AuthProvider><ExportProvider><App /></ExportProvider></AuthProvider></SiteProvider></ToastProvider></BrowserRouter></ErrorBoundary></StrictMode>,
);

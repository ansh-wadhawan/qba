/**
 * main.jsx — Application Entry Point
 *
 * This is the root file that bootstraps the React application.
 * It mounts the <App /> component inside React.StrictMode for
 * development-time checks (double-rendering, deprecation warnings).
 *
 * Global styles are imported here so they apply before any component renders.
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css'; // Global design tokens, resets, and shared styles

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

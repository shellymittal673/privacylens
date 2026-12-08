import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import Login from './views/Login.jsx';
import { getToken } from './auth.js';
import './index.css';

function Root() {
  const [ok, setOk] = useState(!!getToken());
  return ok ? <App /> : <Login onDone={() => setOk(true)} />;
}
createRoot(document.getElementById('root')).render(<React.StrictMode><Root /></React.StrictMode>);

import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import {applyTheme,initialTheme} from './domain/theme';
import './themes.css';
applyTheme(initialTheme(),false);
const root = document.getElementById('root');
if (!root) throw new Error('Application root missing');
createRoot(root).render(<React.StrictMode><App /></React.StrictMode>);

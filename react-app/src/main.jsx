import React from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { ModalProvider } from './context/Modal';

import { UnitsProvider } from './context/Units';
import { ThemeProvider } from './context/Theme';
import { ToastProvider } from './context/Toast';
import App from './App';
import configureStore from './store';
import './index.css';

const store = configureStore();

// React 18+ API (ReactDOM.render was removed in React 19).
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Provider store={store}>
      <ThemeProvider>
      <UnitsProvider>
        <ToastProvider>
          <ModalProvider>
            <App />
          </ModalProvider>
        </ToastProvider>
      </UnitsProvider>
      </ThemeProvider>
    </Provider>
  </React.StrictMode>
);

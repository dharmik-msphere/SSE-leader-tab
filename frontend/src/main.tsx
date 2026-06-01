import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import App from './App.tsx';
import { ReferencePage } from './pages/ReferencePage.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/reference" element={<ReferencePage />} />
      </Routes>
    </BrowserRouter>
    <ToastContainer position="top-right" autoClose={4000} />
  </StrictMode>,
);

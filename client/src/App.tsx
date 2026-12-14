import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { LangProvider } from './i18n';
import Lobby from './Lobby';
import RoomPage from './Room';

function EmbedSync() {
  const loc = useLocation();
  useEffect(() => {
    if (new URLSearchParams(loc.search).get('embed') === '1') {
      document.documentElement.classList.add('embed');
    }
  }, [loc.search]);
  return null;
}

export default function App() {
  return (
    <LangProvider>
      <BrowserRouter>
        <EmbedSync />
        <Routes>
          <Route path="/" element={<Lobby />} />
          <Route path="/r/:code" element={<RoomPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </LangProvider>
  );
}

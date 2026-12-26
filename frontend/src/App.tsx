import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Home } from './pages/Home';
import { GameRoom } from './pages/GameRoom';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/host/:code" element={<GameRoom mode="host" />} />
        <Route path="/play/:code" element={<GameRoom mode="play" />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </BrowserRouter>
  );
}

import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Home } from './pages/Home';
import { GameRoom } from './pages/GameRoom';
import { Profile } from './pages/Profile';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/host/:code" element={<GameRoom mode="host" />} />
        <Route path="/play/:code" element={<GameRoom mode="play" />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </BrowserRouter>
  );
}

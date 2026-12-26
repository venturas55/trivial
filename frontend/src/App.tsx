import { useEffect, useState } from 'react';

type HealthResponse = {
  ok: boolean;
  service: string;
  status: string;
  timestamp: string;
  version: string;
};

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch(`${API_URL}/health`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as HealthResponse;
        setHealth(data);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Error desconocido');
      }
    };
    void load();
  }, []);

  return (
    <main className="page">
      <div className="bg-shape bg-shape-a" />
      <div className="bg-shape bg-shape-b" />
      <section className="card">
        <p className="eyebrow">Fase 1 · Bootstrap</p>
        <h1>TRIVIAL</h1>
        <p className="subtitle">
          Base técnica lista para construir el juego multijugador (tablero TV + móvil).
        </p>

        <div className="grid">
          <div className="panel">
            <h2>Frontend</h2>
            <p>React + Vite funcionando.</p>
            <p className="ok">OK</p>
          </div>
          <div className="panel">
            <h2>Backend</h2>
            <p>API: {API_URL}</p>
            {health ? (
              <p className="ok">OK · {health.status}</p>
            ) : error ? (
              <p className="bad">Sin conexión · {error}</p>
            ) : (
              <p className="muted">Comprobando...</p>
            )}
          </div>
        </div>

        <div className="panel panel-wide">
          <h2>Próximas fases</h2>
          <ul>
            <li>Auth Google + usuarios</li>
            <li>Lobby por QR + tiempo real (Socket.IO)</li>
            <li>Motor de juego + preguntas (The Trivia API / OpenTDB)</li>
            <li>Traducción en backend con caché + estadísticas</li>
          </ul>
          {health && (
            <pre className="health">{JSON.stringify(health, null, 2)}</pre>
          )}
        </div>
      </section>
    </main>
  );
}

import { useCallback, useEffect, useState } from 'react';
import {
  API_URL,
  fetchHealth,
  fetchInfo,
  fetchMe,
  logout,
  type HealthResponse,
  type InfoResponse,
  type MeResponse,
} from './api';

const AUTH_ERRORS: Record<string, string> = {
  google_denied: 'Acceso con Google cancelado.',
  invalid_state: 'Sesión de autorización inválida. Inténtalo de nuevo.',
  missing_id_token: 'Google no devolvió un token de identidad.',
  invalid_identity: 'No se pudo verificar la identidad de Google.',
  oauth_disabled: 'Google OAuth no está habilitado.',
  oauth_failed: 'No se pudo completar el acceso con Google.',
};

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [info, setInfo] = useState<InfoResponse | null>(null);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const params = new URLSearchParams(window.location.search);
  const authError = params.get('auth_error');
  const authOk = params.get('auth') === 'ok';

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [h, i, m] = await Promise.all([fetchHealth(), fetchInfo(), fetchMe()]);
      setHealth(h);
      setInfo(i);
      setMe(m);
      setError(null);
      if (authOk) window.history.replaceState({}, '', window.location.pathname);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error desconocido');
    } finally {
      setLoading(false);
    }
  }, [authOk]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleLogout = async () => {
    await logout();
    setMe(null);
  };

  return (
    <main className="page">
      <div className="bg-shape bg-shape-a" />
      <div className="bg-shape bg-shape-b" />
      <section className="card">
        <p className="eyebrow">Fase 2 · Datos y acceso</p>
        <h1>TRIVIAL</h1>
        <p className="subtitle">
          Autenticación con Google, perfil y base de datos preparados para las partidas.
        </p>

        {(authError || authOk) && (
          <div className={authError ? 'notice bad-box' : 'notice ok-box'}>
            {authError
              ? (AUTH_ERRORS[authError] ?? `Error de acceso: ${authError}`)
              : 'Sesión iniciada correctamente.'}
          </div>
        )}

        <div className="grid">
          <div className="panel">
            <h2>Servicios</h2>
            <p>Frontend: OK</p>
            <p>
              Backend: {health ? (
                <span className="ok">OK · {health.status}</span>
              ) : error ? (
                <span className="bad">Sin conexión · {error}</span>
              ) : (
                <span className="muted">Comprobando...</span>
              )}
            </p>
            <p>
              Base de datos: {health?.db === 'up' ? (
                <span className="ok">Conectada</span>
              ) : (
                <span className="muted">{loading ? 'Comprobando...' : 'No disponible'}</span>
              )}
            </p>
          </div>

          <div className="panel">
            <h2>Cuenta</h2>
            {me ? (
              <>
                <div className="profile">
                  {me.user.avatarUrl && (
                    <img className="avatar" src={me.user.avatarUrl} alt="Avatar" />
                  )}
                  <div>
                    <strong>{me.user.name}</strong>
                    {me.user.email && <p className="muted">{me.user.email}</p>}
                  </div>
                </div>
                <p className="muted">
                  Partidas: {me.stats.gamesPlayed} · Ganadas: {me.stats.gamesWon}
                </p>
                <button className="btn btn-secondary" onClick={handleLogout} type="button">
                  Cerrar sesión
                </button>
              </>
            ) : (
              <>
                <p className="muted">No has iniciado sesión.</p>
                {info?.auth.googleEnabled ? (
                  <a className="btn btn-primary" href={`${API_URL}/api/auth/google`}>
                    Entrar con Google
                  </a>
                ) : (
                  <p className="notice muted-box">
                    Google OAuth pendiente de configurar en <code>.env</code>.
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        <div className="panel panel-wide">
          <h2>Estado de la fase</h2>
          <ul>
            <li>Migración inicial de MariaDB (Prisma)</li>
            <li>Validación de ID token de Google en backend (emisor/audiencia/firma/caducidad)</li>
            <li>Sesión httpOnly con token hasheado en BD</li>
            <li>Perfil e historial protegidos con <code>/api/me</code></li>
            <li>Próximo: sala de espera con QR y sincronización en tiempo real</li>
          </ul>
          {info && <p className="muted">Fase activa: {info.phase}</p>}
        </div>
      </section>
    </main>
  );
}

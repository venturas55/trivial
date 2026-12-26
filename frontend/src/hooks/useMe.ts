import { useCallback, useEffect, useState } from 'react';
import {
  fetchHealth,
  fetchInfo,
  fetchMe,
  type HealthResponse,
  type InfoResponse,
  type MeResponse,
} from '../api';

export function useMe() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [info, setInfo] = useState<InfoResponse | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [h, i, m] = await Promise.all([fetchHealth(), fetchInfo(), fetchMe()]);
      setHealth(h);
      setInfo(i);
      setMe(m);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error desconocido');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { me, setMe, info, health, loading, error, refresh };
}

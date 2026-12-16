import { useNavigate } from 'react-router';
import { useToast } from '../ui/Toast';
import { api, ApiError } from './api';

/** Analizar, Charlar sobre esto and Ver análisis all open the run's one chat; Analizar also writes the analysis. */
export function useRunChat() {
  const navigate = useNavigate();
  const toast = useToast();
  return async (activityId: string, analyze?: { note: string }) => {
    const body = analyze ? { analyze: true, note: analyze.note.trim() } : {};
    try {
      const { id, failed } = await api<{ id: string; failed?: boolean }>(`/activities/${activityId}/chat`, { method: 'POST', body: JSON.stringify(body) });
      if (failed) toast('No se pudo escribir el análisis. Preguntale al coach desde el chat.');
      navigate(`/chat/${id}`);
    } catch (e) {
      toast(e instanceof ApiError && e.status === 503 ? 'La IA todavía no está conectada.' : 'No se pudo abrir la charla. Probá de nuevo.');
    }
  };
}

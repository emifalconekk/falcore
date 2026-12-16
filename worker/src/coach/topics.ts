// Chats opened from a Today or Progress sheet start with the question that sheet raises.
const OPENINGS: Record<string, { title: string; text: string }> = {
  hrv: { title: 'Mi HRV', text: 'Mirá mi HRV de hoy y de las últimas dos semanas. ¿Qué me dice sobre cómo estoy recuperando y qué cambio en el entrenamiento?' },
  fc: { title: 'Mi FC en reposo', text: 'Mirá mi FC en reposo de hoy contra mi promedio. ¿Hay algo que me tenga que preocupar o cambiar?' },
  battery: { title: 'Mi Body Battery', text: 'Mirá mi Body Battery de hoy y de las últimas dos semanas. ¿Me alcanza para lo que tengo planeado?' },
  sueno: { title: 'Mi sueño', text: 'Mirá cómo dormí anoche y las últimas dos semanas. ¿Qué puedo mejorar y cómo afecta al entrenamiento de hoy?' },
  vdot: { title: 'Mi VDOT', text: 'Mirá mi VDOT de hoy y mis metas. ¿Voy bien para llegar y qué tendría que priorizar?' },
  load: { title: 'Mi carga', text: 'Mirá mi carga de entrenamiento de esta semana contra las anteriores. ¿Estoy cargando de más o de menos?' },
  calories: { title: 'Mis calorías', text: 'Mirá las calorías que quemé hoy y las últimas dos semanas. ¿Qué me dicen de cómo me vengo moviendo?' },
  week: { title: 'Mi semana', text: 'Mirá cómo va mi semana de running: lo hecho y lo que falta. ¿Cómo encaro los días que quedan?' },
  lastRun: { title: 'Mi última corrida', text: 'Analizá mi última corrida: ritmo, pulso y carga. ¿Qué salió bien y qué ajusto para la próxima?' },
  race: { title: 'Mi próxima carrera', text: 'Mirá mi próxima carrera, cuánto falta y mi VDOT de hoy. ¿Cómo la encaro desde acá?' },
  weight: { title: 'Mi peso', text: 'Mirá cómo viene mi peso los últimos meses. ¿Va acorde a mi objetivo y qué ajusto?' },
  paceAtHr: { title: 'Mi ritmo a FC fija', text: 'Mirá cómo viene mi ritmo a pulso parecido mes a mes. ¿Está creciendo mi base aeróbica?' },
  predictions: { title: 'Mis predicciones', text: 'Mirá mis predicciones de carrera según mi VDOT. ¿Qué tan cerca estoy de mis metas y qué me acercaría más?' },
  paces: { title: 'Mis ritmos', text: 'Mirá mis ritmos de entrenamiento según mi VDOT. ¿Cómo los uso en cada tipo de sesión?' },
  km: { title: 'Mis km', text: 'Mirá mis km por semana de los últimos meses. ¿Estoy subiendo el volumen a buen ritmo?' },
  steps: { title: 'Mis pasos', text: 'Mirá mis pasos de hoy y de las últimas dos semanas. ¿Me conviene moverme más los días sin corrida?' },
};

export function openingFor(topic: unknown): { title: string; text: string } | null {
  return typeof topic === 'string' && Object.hasOwn(OPENINGS, topic) ? OPENINGS[topic]! : null;
}

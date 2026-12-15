// Chats opened from a Today sheet start with the question that sheet raises.
const OPENINGS: Record<string, { title: string; text: string }> = {
  caminata: { title: 'Caminata', text: 'Me faltan calorías para la meta de hoy. Armame una caminata suave que no me canse para mañana.' },
  hrv: { title: 'Mi HRV', text: 'Mirá mi HRV de hoy y de las últimas dos semanas. ¿Qué me dice sobre cómo estoy recuperando y qué cambio en el entrenamiento?' },
  fc: { title: 'Mi FC en reposo', text: 'Mirá mi FC en reposo de hoy contra mi promedio. ¿Hay algo que me tenga que preocupar o cambiar?' },
  battery: { title: 'Mi Body Battery', text: 'Mirá mi Body Battery de hoy y de las últimas dos semanas. ¿Me alcanza para lo que tengo planeado?' },
  sueno: { title: 'Mi sueño', text: 'Mirá cómo dormí anoche y las últimas dos semanas. ¿Qué puedo mejorar y cómo afecta al entrenamiento de hoy?' },
  vdot: { title: 'Mi VDOT', text: 'Mirá mi VDOT de hoy y mis metas. ¿Voy bien para llegar y qué tendría que priorizar?' },
  load: { title: 'Mi carga', text: 'Mirá mi carga de entrenamiento de esta semana contra las anteriores. ¿Estoy cargando de más o de menos?' },
  calories: { title: 'Mis calorías', text: 'Mirá las calorías que quemé hoy y las últimas dos semanas contra mi meta. ¿Voy bien para mi objetivo de peso?' },
  week: { title: 'Mi semana', text: 'Mirá cómo va mi semana de running: lo hecho y lo que falta. ¿Cómo encaro los días que quedan?' },
  lastRun: { title: 'Mi última corrida', text: 'Analizá mi última corrida: ritmo, pulso y carga. ¿Qué salió bien y qué ajusto para la próxima?' },
  race: { title: 'Mi próxima carrera', text: 'Mirá mi próxima carrera, cuánto falta y mi VDOT de hoy. ¿Cómo la encaro desde acá?' },
  weight: { title: 'Mi peso', text: 'Mirá cómo viene mi peso los últimos meses. ¿Va acorde a mi objetivo y qué ajusto?' },
  steps: { title: 'Mis pasos', text: 'Mirá mis pasos de hoy y de las últimas dos semanas. ¿Me conviene moverme más los días sin corrida?' },
};

export function openingFor(topic: unknown): { title: string; text: string } | null {
  return typeof topic === 'string' && Object.hasOwn(OPENINGS, topic) ? OPENINGS[topic]! : null;
}

// Preguntas diarias para parejas: una distinta cada día, elegida por fecha UTC
// para que ambos miembros vean siempre la misma.
export const QUESTIONS = [
  '¿Cuál fue el primer pensamiento que tuviste sobre mí?',
  '¿Qué canción te recuerda a nosotros?',
  '¿Cuál es tu recuerdo favorito de nuestros mensajes?',
  '¿Qué es lo primero que quieres hacer cuando nos veamos?',
  '¿Qué pequeño gesto mío te alegra el día?',
  '¿Qué lugar del mundo te gustaría conocer conmigo?',
  '¿Qué es lo que más extrañas de estar juntos en persona?',
  '¿Cómo describirías nuestro amor en tres palabras?',
  '¿Qué promesa quieres que cumplamos este año?',
  '¿Cuál fue el momento en que supiste que me querías?',
  '¿Qué plan sencillo te haría feliz este fin de semana?',
  '¿Qué te hace sentir más cerca de mí cuando estamos lejos?',
  '¿Qué comida quieres que cocinemos juntos?',
  '¿Cuál es tu miedo más tonto sobre las relaciones a distancia?',
  '¿Qué parte de tu día querías contarme hoy?',
  '¿Qué serie o película deberíamos ver juntos y por qué?',
  'Si pudiéramos teletransportarnos 1 hora ahora, ¿qué haríamos?',
  '¿Qué es lo que más admiras de mí?',
  '¿Qué detalle nuestro te gustaría repetir mil veces?',
  '¿Qué apodo cariñoso te gustaría que usara más contigo?',
  '¿Qué sueño compartido vamos a cumplir primero?',
  '¿Qué te ayuda cuando la distancia pesa demasiado?',
  '¿Cuál es tu foto favorita de nosotros y por qué?',
  '¿Qué canción te gustaría que bailáramos juntos?',
  '¿Qué palabra te gusta que te diga antes de dormir?',
  '¿Qué te gustaría que hiciéramos más seguido por videollamada?',
  '¿Qué aprendizaje te ha dejado quererme?',
  '¿Qué parte de tu rutina te gustaría compartir conmigo?',
  '¿Cómo imaginas nuestra primera mañana viviendo juntos?',
  '¿Qué es lo que más te enamora de nosotros dos?',
];

export function dayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function questionForDay(key = dayKey()) {
  const days = Math.floor(Date.parse(`${key}T00:00:00Z`) / 86400000);
  const index = ((days % QUESTIONS.length) + QUESTIONS.length) % QUESTIONS.length;
  return { id: index, text: QUESTIONS[index], dateKey: key };
}

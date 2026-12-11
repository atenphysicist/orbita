// Zona habitable y evolución de la vida. Sin DOM: se puede probar con node.

export const ZONA = { min: 170, max: 270 };
const PACIENCIA = 6; // segundos fuera de la zona antes de perder la vida

// La posición en la lista es la etapa; 0 = sin vida.
export const ETAPAS = [
  null,
  { t: 10, emoji: '🌊', nombre: 'agua', dato: 'La vida en la Tierra empezó en el agua hace unos 3.800 millones de años.' },
  { t: 20, emoji: '🦠', nombre: 'microbios', dato: 'Los primeros seres vivos eran tan pequeños que solo se ven con microscopio. ¡En tu cuerpo viven billones!' },
  { t: 35, emoji: '🌿', nombre: 'plantas', dato: 'Las plantas fabrican su alimento con la luz del sol, y de paso nos regalan oxígeno para respirar.' },
  { t: 50, emoji: '🐾', nombre: 'animales', dato: 'Los primeros animales vivían en el mar hace unos 600 millones de años, mucho antes que los dinosaurios.' },
];

// Avanza el reloj de vida de un cuerpo. Devuelve la etapa nueva si cambió, o null.
export function avanzarVida(c, dt) {
  const v = (c.vida ??= { t: 0, fuera: 0, etapa: 0 });
  const r = Math.hypot(c.x, c.y);
  if (r < ZONA.min || r > ZONA.max) {
    v.fuera += dt; // mientras tanto, el reloj queda en pausa
    if (v.fuera < PACIENCIA) return null;
    const tenia = v.etapa;
    v.t = v.etapa = 0;
    return tenia ? 0 : null;
  }
  v.fuera = 0;
  v.t += dt;
  const sigue = ETAPAS[v.etapa + 1];
  if (!sigue || v.t < sigue.t) return null;
  return ++v.etapa;
}

// Explicación simple de por qué murió un planeta, a partir del texto de "cause".
const EXPLICACIONES = [
  ['sol', 'Para orbitar hay que moverse de lado muy rápido: caes hacia el sol, pero siempre pasas de largo. Tu planeta no tenía suficiente velocidad de lado y la gravedad ganó.'],
  ['espacio', 'Iba tan rápido que la gravedad del sol no alcanzó a traerlo de vuelta. Las naves que viajan a otros mundos hacen eso a propósito: superan la "velocidad de escape".'],
  ['supernova', 'Una supernova es la explosión de una estrella gigante. Las de verdad fabrican y reparten elementos como el oxígeno que respiras. ¡Somos polvo de estrellas!'],
  ['agujero', 'En un agujero negro la gravedad es tan fuerte que ni la luz puede salir. Pero no es una aspiradora: solo atrapa lo que se acerca demasiado.'],
  ['fusionó', 'Cuando dos planetas chocan pueden unirse en uno más grande. Así creció la Tierra, y de un choque enorme nació la Luna.'],
  ['llenó', 'El cosmos tenía demasiados planetas y le tocó salir al más antiguo.'],
];

export function explicar(causa = '') {
  // "se fusionó con Sol" habla de otro planeta: se revisa primero
  if (/^se fusionó/.test(causa)) return EXPLICACIONES[4][1];
  return EXPLICACIONES.find(([clave]) => causa.includes(clave))?.[1] ?? '';
}

// Tiempo cósmico: 1 segundo real = 10 millones de años.
export function edadCosmica(segundos) {
  const m = Math.max(0, Math.floor(segundos)) * 10;
  return `${String(m).replace(/\B(?=(\d{3})+$)/g, '.')} millones de años`;
}

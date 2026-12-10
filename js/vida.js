// Zona habitable y evolución de la vida. Sin DOM: se puede probar con node.

export const ZONA = { min: 190, max: 310 };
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

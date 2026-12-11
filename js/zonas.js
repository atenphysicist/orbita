// Las 4 zonas del viaje cósmico: dónde están, qué enseñan y cómo se dibujan.
// Las usan la pantalla grande y el celular.
import { ZONA } from './vida.js?v=6';

const TAU = Math.PI * 2;
export const NEBULOSA = { x: 420, y: -270, r: 120 };
export const CINTURON = { min: 330, max: 400 };
export const R_COMETA = 100; // qué tan cerca del cometa cuenta como encuentro

export const ZONAS = {
  nebulosa: {
    emoji: '🌫️', nombre: 'Nebulosa', entro: 'entró a la Nebulosa', color: '#d58bff',
    datos: [
      'Las estrellas nacen dentro de nubes de gas como esta.',
      'Una nebulosa es una nube enorme de gas y polvo. Cuando la gravedad la aprieta mucho, ¡se enciende una estrella!',
      'Nuestro Sol nació en una nube como esta hace unos 4.600 millones de años.',
    ],
  },
  asteroides: {
    emoji: '☄️', nombre: 'Cinturón de asteroides', entro: 'entró al Cinturón de asteroides', color: '#e0b98a',
    datos: [
      'Entre Marte y Júpiter hay más de un millón de asteroides. Son rocas que sobraron cuando se formaron los planetas.',
      'En el cinturón de verdad las rocas están tan separadas que las naves lo cruzan sin chocar.',
      'Hace 66 millones de años cayó un asteroide gigante a la Tierra, y se extinguieron casi todos los dinosaurios.',
    ],
  },
  habitable: {
    emoji: '🌱', nombre: 'Zona habitable', entro: 'entró a la Zona habitable', color: '#6bffa8',
    datos: [
      'Aquí no hace ni mucho frío ni mucho calor: el agua puede ser líquida. ¡Quédate y quizá aparezca vida!',
      'La Tierra está en la zona habitable del Sol. Por eso tiene ríos y mares.',
      'Los científicos ya conocen planetas de otras estrellas que están en su zona habitable.',
    ],
  },
  cometa: {
    emoji: '🌀', nombre: 'Cometa', entro: 'se cruzó con un Cometa', color: '#9be8ff',
    datos: [
      'Un cometa es una bola de hielo y polvo. Cerca del Sol se calienta y le crece una cola brillante.',
      'La cola de un cometa siempre apunta lejos del Sol, ¡incluso cuando el cometa se va!',
      'El cometa Halley nos visita cada 76 años, más o menos. Volverá en 2061.',
    ],
  },
};

// Ids de las zonas en que está un punto. cometa: {x, y} o null.
export function zonasEn(x, y, cometa) {
  const z = [], r = Math.hypot(x, y);
  if (Math.hypot(x - NEBULOSA.x, y - NEBULOSA.y) < NEBULOSA.r) z.push('nebulosa');
  if (r > CINTURON.min && r < CINTURON.max) z.push('asteroides');
  if (r > ZONA.min && r < ZONA.max) z.push('habitable');
  if (cometa && Math.hypot(x - cometa.x, y - cometa.y) < R_COMETA) z.push('cometa');
  return z;
}

// ---------- Cometa: cruza en línea recta cada 30 s ----------

export const CADA_COMETA = 30, DURA_COMETA = 10;

// Posición en el tiempo t (s), o null si no está pasando. El primero sale a los 10 s.
export function posicionCometa(t, R = 1000) {
  const s = t - 10;
  if (s < 0) return null;
  const n = Math.floor(s / CADA_COMETA), u = (s % CADA_COMETA) / DURA_COMETA;
  if (u > 1) return null;
  const a = 0.5 + n * 2.4, lado = 250 * (n % 2 ? -1 : 1); // cambia de rumbo en cada vuelta
  const c = Math.cos(a), sn = Math.sin(a), d = (u * 2 - 1) * R;
  return { x: c * d - sn * lado, y: sn * d + c * lado };
}

// ---------- Dibujo (en coordenadas del mundo) ----------

let spriteNebulosa = null;
function nebulosa() {
  if (spriteNebulosa) return spriteNebulosa;
  const c = document.createElement('canvas');
  c.width = c.height = 360;
  const g = c.getContext('2d');
  g.globalCompositeOperation = 'lighter';
  const tonos = ['200,90,255', '255,90,170', '90,140,255', '255,160,120'];
  for (let i = 0; i < 34; i++) {
    const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * 100, r = 35 + Math.random() * 45;
    const x = 180 + Math.cos(a) * d, y = 180 + Math.sin(a) * d * 0.85;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${tonos[i % 4]},0.17)`);
    gr.addColorStop(1, `rgba(${tonos[i % 4]},0)`);
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.fillStyle = '#fff';
  for (let i = 0; i < 28; i++) { // estrellas recién nacidas
    const a = Math.random() * TAU, d = Math.random() * 115;
    g.globalAlpha = 0.4 + Math.random() * 0.6;
    g.beginPath(); g.arc(180 + Math.cos(a) * d, 180 + Math.sin(a) * d, 0.7 + Math.random() * 1.6, 0, TAU); g.fill();
  }
  return (spriteNebulosa = c);
}

// Rocas con azar fijo, para que el cinturón se vea igual en todas partes
const rocas = Array.from({ length: 130 }, (_, i) => {
  const f = (k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
  return { a: f(1) * TAU, r: CINTURON.min + f(2) * (CINTURON.max - CINTURON.min), tam: 1.5 + f(3) * 3.5, clara: i % 2 };
});

function letrero(g, texto, x, y, color, tam) {
  g.font = `600 ${tam}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(texto, x, y);
}

export function dibujarZonas(g, t, tamLetra = 15) {
  // Zona habitable
  g.fillStyle = 'rgba(80,255,150,0.08)';
  g.strokeStyle = 'rgba(80,255,150,0.28)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(0, 0, ZONA.max, 0, TAU);
  g.arc(0, 0, ZONA.min, 0, TAU, true);
  g.fill();
  for (const r of [ZONA.min, ZONA.max]) { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }

  // Cinturón de asteroides
  for (const clara of [0, 1]) {
    g.fillStyle = clara ? 'rgba(200,178,150,0.65)' : 'rgba(140,120,102,0.7)';
    g.beginPath();
    for (const k of rocas) {
      if (k.clara !== clara) continue;
      const a = k.a + t * 0.04, x = k.r * Math.cos(a), y = k.r * Math.sin(a);
      g.moveTo(x + k.tam, y);
      g.arc(x, y, k.tam, 0, TAU);
    }
    g.fill();
  }

  // Nebulosa, que respira despacio
  const R = NEBULOSA.r * (1.5 + 0.06 * Math.sin(t * 0.7));
  g.drawImage(nebulosa(), NEBULOSA.x - R, NEBULOSA.y - R, R * 2, R * 2);

  letrero(g, '🌱 Zona habitable', 0, -ZONA.max + tamLetra * 1.2, 'rgba(140,255,190,0.75)', tamLetra);
  letrero(g, '☄️ Asteroides', 0, (CINTURON.min + CINTURON.max) / 2, 'rgba(230,205,175,0.75)', tamLetra);
  letrero(g, '🌫️ Nebulosa', NEBULOSA.x, NEBULOSA.y + NEBULOSA.r * 0.8, 'rgba(230,190,255,0.85)', tamLetra);
}

// La cola apunta siempre lejos del sol, como en los cometas de verdad
export function dibujarCometa(g, { x, y }) {
  const d = Math.hypot(x, y) || 1, ux = x / d, uy = y / d, L = 190;
  const gr = g.createLinearGradient(x, y, x + ux * L, y + uy * L);
  gr.addColorStop(0, 'rgba(170,235,255,0.75)');
  gr.addColorStop(1, 'rgba(90,160,255,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(x - uy * 11, y + ux * 11);
  g.lineTo(x + ux * L - uy * 34, y + uy * L + ux * 34);
  g.lineTo(x + ux * L + uy * 34, y + uy * L - ux * 34);
  g.lineTo(x + uy * 11, y - ux * 11);
  g.fill();
  const h = g.createRadialGradient(x, y, 0, x, y, 34);
  h.addColorStop(0, 'rgba(255,255,255,1)');
  h.addColorStop(0.3, 'rgba(180,240,255,0.8)');
  h.addColorStop(1, 'rgba(120,200,255,0)');
  g.fillStyle = h;
  g.beginPath(); g.arc(x, y, 34, 0, TAU); g.fill();
}

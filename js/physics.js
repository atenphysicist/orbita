// Física pura de ÓRBITA: sin DOM ni red, se puede probar con node.
// Mundo: estrella fija en (0,0); el lado corto de la pantalla mide 1000 unidades.

export const GM = 4e6;              // a r=250 una vuelta dura ~12 s
export const DT = 1 / 120;          // paso fijo del integrador (s)
export const R_SOL = 45;
export const R_ESCAPE = 2500;
export const MAX_CUERPOS = 150;
export const R_PLANETA = 10;        // radio de un planeta de masa 1
const MASA_SOL = 5000;              // en masas de planeta
export const GP = (GM / MASA_SOL) * 0.15; // gravedad planeta-planeta, atenuada
const EPS2_SOL = 8 * 8;             // softening
const EPS2_PLANETA = 12 * 12;
const GM_AGUJERO = 1.5e6;
export const R_AGUJERO = 30;         // lo que toca este radio desaparece
export const ALCANCE_AGUJERO = 350;  // más allá no se siente

export const radioDeMasa = (m) => R_PLANETA * Math.cbrt(m);

// Rapidez de órbita circular a distancia r (incluye el softening).
export function velocidadCircular(r) {
  return Math.sqrt((GM * r * r) / Math.pow(r * r + EPS2_SOL, 1.5));
}

export class Mundo {
  constructor() {
    this.cuerpos = [];
    this.t = 0;
    this.agujeros = []; // {x, y, hasta}
    this.eventos = []; // {tipo:'fusion'|'sol'|'escape'|'limite'|'supernova'|'agujero', cuerpo, en?, x, y}
    this.sucio = true; // hay que recalcular aceleraciones
  }

  // Devuelve el cuerpo creado, o null si los datos no son números válidos.
  agregar({ x, y, vx, vy, masa = 1, ...extra }) {
    const n = [x, y, vx, vy, masa].map(Number);
    if (!n.every(Number.isFinite) || n[4] <= 0) return null;
    if (this.cuerpos.length >= MAX_CUERPOS && extra.escombro) return null;
    const c = {
      ...extra,
      x: n[0], y: n[1], vx: n[2], vy: n[3], ax: 0, ay: 0,
      masa: n[4], r: radioDeMasa(n[4]), nacio: this.t,
    };
    if (this.cuerpos.length >= MAX_CUERPOS) {
      // sale un escombro si hay; si no, el planeta más antiguo
      const i = Math.max(0, this.cuerpos.findIndex((b) => b.escombro));
      const [viejo] = this.cuerpos.splice(i, 1);
      this.eventos.push({ tipo: 'limite', cuerpo: viejo, x: viejo.x, y: viejo.y });
    }
    this.cuerpos.push(c);
    this.sucio = true;
    return c;
  }

  quitar(filtro) {
    const fuera = this.cuerpos.filter(filtro);
    if (fuera.length) {
      this.cuerpos = this.cuerpos.filter((c) => !filtro(c));
      this.sucio = true;
    }
    return fuera;
  }

  aceleraciones() {
    const cs = this.cuerpos, n = cs.length;
    for (let i = 0; i < n; i++) {
      const c = cs[i];
      const d2 = c.x * c.x + c.y * c.y + EPS2_SOL;
      const k = -GM / (d2 * Math.sqrt(d2));
      c.ax = k * c.x;
      c.ay = k * c.y;
      for (const h of this.agujeros) {
        const dx = h.x - c.x, dy = h.y - c.y;
        const q2 = dx * dx + dy * dy + 100, q = Math.sqrt(q2);
        const f = Math.max(0, 1 - q / ALCANCE_AGUJERO);
        c.ax += (GM_AGUJERO * f * dx) / (q2 * q);
        c.ay += (GM_AGUJERO * f * dy) / (q2 * q);
      }
    }
    for (let i = 0; i < n; i++) {
      const a = cs[i];
      for (let j = i + 1; j < n; j++) {
        const b = cs[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy + EPS2_PLANETA;
        const k = GP / (d2 * Math.sqrt(d2));
        a.ax += k * b.masa * dx; a.ay += k * b.masa * dy;
        b.ax -= k * a.masa * dx; b.ay -= k * a.masa * dy;
      }
    }
    this.sucio = false;
  }

  // Un paso leapfrog (kick-drift-kick) + choques.
  paso(dt = DT) {
    if (this.agujeros.some((h) => h.hasta <= this.t)) {
      this.agujeros = this.agujeros.filter((h) => h.hasta > this.t);
      this.sucio = true;
    }
    if (this.sucio) this.aceleraciones();
    const h = dt / 2;
    for (const c of this.cuerpos) {
      c.vx += c.ax * h; c.vy += c.ay * h;
      c.x += c.vx * dt; c.y += c.vy * dt;
    }
    this.aceleraciones();
    for (const c of this.cuerpos) {
      c.vx += c.ax * h; c.vy += c.ay * h;
    }
    this.t += dt;
    this.choques();
  }

  choques() {
    const cs = this.cuerpos;
    let hubo = false;
    for (const c of cs) {
      const r = Math.hypot(c.x, c.y);
      if (r < R_SOL + c.r) this.matar(c, 'sol');
      else if (r > R_ESCAPE) this.matar(c, 'escape');
      else if (this.agujeros.some((h) => Math.hypot(c.x - h.x, c.y - h.y) < R_AGUJERO)) this.matar(c, 'agujero');
      else if (c.caduca <= this.t) c.muerto = true; // escombro que se disipa
      if (c.muerto) hubo = true;
    }
    for (let i = 0; i < cs.length; i++) {
      for (let j = i + 1; j < cs.length; j++) {
        const a = cs[i], b = cs[j];
        if (a.muerto) break;
        if (b.muerto || (a.escombro && b.escombro)) continue;
        const dx = b.x - a.x, dy = b.y - a.y, s = a.r + b.r;
        if (dx * dx + dy * dy < s * s) {
          this.fusionar(a, b);
          hubo = true;
        }
      }
    }
    if (hubo) {
      this.cuerpos = cs.filter((c) => !c.muerto);
      this.sucio = true;
    }
  }

  matar(c, tipo, en) {
    c.muerto = true;
    this.eventos.push({ tipo, cuerpo: c, en, x: c.x, y: c.y });
  }

  // Sobrevive el más masivo (en empate, el más antiguo). Conserva masa y momento.
  fusionar(a, b) {
    const ganaB = a.escombro ? true : b.escombro ? false : b.masa > a.masa;
    const [g, p] = ganaB ? [b, a] : [a, b];
    const m = g.masa + p.masa;
    this.matar(p, 'fusion', g);
    g.x = (g.x * g.masa + p.x * p.masa) / m;
    g.y = (g.y * g.masa + p.y * p.masa) / m;
    g.vx = (g.vx * g.masa + p.vx * p.masa) / m;
    g.vy = (g.vy * g.masa + p.vy * p.masa) / m;
    g.masa = m;
    g.r = radioDeMasa(m);
  }

  // ---------- Poderes ----------

  // El planeta explota: 14 escombros y una onda que empuja a los vecinos.
  supernova(c) {
    this.matar(c, 'supernova');
    this.cuerpos = this.cuerpos.filter((b) => b !== c);
    this.sucio = true;
    const ALCANCE = 400;
    for (const b of this.cuerpos) {
      const dx = b.x - c.x, dy = b.y - c.y, d = Math.hypot(dx, dy) || 1;
      if (d > ALCANCE) continue;
      const dv = 90 * (1 - d / ALCANCE);
      b.vx += (dv * dx) / d;
      b.vy += (dv * dy) / d;
    }
    const n = 14, r = c.r + 14;
    for (let i = 0; i < n; i++) {
      const a = ((i + Math.random() * 0.6) / n) * Math.PI * 2, v = 180 + Math.random() * 140;
      this.agregar({
        x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a),
        vx: c.vx + v * Math.cos(a), vy: c.vy + v * Math.sin(a),
        masa: 0.06, color: i % 2 ? c.color : '#ffb04a', escombro: true, caduca: this.t + 3 + Math.random() * 3,
      });
    }
  }

  // Agujero negro de 15 s. No se abre encima del sol.
  abrirAgujero(x, y, dura = 15) {
    const d = Math.hypot(x, y) || 1, k = Math.max(d, 130) / d;
    const h = { x: (x || (y ? 0 : 1)) * k, y: y * k, desde: this.t, hasta: this.t + dura };
    this.agujeros.push(h);
    this.sucio = true;
    return h;
  }

  // Una roca que viene desde una distancia R y cruza la pantalla en la dirección dada.
  meteorito(angulo, R) {
    const c = Math.cos(angulo), s = Math.sin(angulo);
    const lado = (Math.random() - 0.5) * 1100, v = 480 + Math.random() * 220;
    const giro = (Math.random() - 0.5) * 0.2;
    return this.agregar({
      x: -c * R - s * lado, y: -s * R + c * lado,
      vx: v * Math.cos(angulo + giro), vy: v * Math.sin(angulo + giro),
      masa: 0.15, color: '#ff9b5c', escombro: true, meteorito: true, caduca: this.t + 9,
    });
  }

  // Calma todo: sin agujeros ni rocas, y cada planeta queda en órbita circular.
  bendecir() {
    this.agujeros = [];
    this.cuerpos = this.cuerpos.filter((c) => !c.escombro);
    this.sucio = true;
    for (const c of this.cuerpos) {
      const d = Math.hypot(c.x, c.y) || 1;
      // muy pegado al sol no se puede salvar ahí mismo: se aleja un poco
      const r = Math.max(d, R_SOL + c.r + 30);
      c.x *= r / d; c.y *= r / d;
      const giro = c.x * c.vy - c.y * c.vx < 0 ? -1 : 1; // conserva su sentido
      const v = velocidadCircular(r) * giro;
      c.vx = (-v * c.y) / r; c.vy = (v * c.x) / r;
    }
  }

  energia() {
    const cs = this.cuerpos;
    let e = 0;
    for (let i = 0; i < cs.length; i++) {
      const a = cs[i];
      e += a.masa * ((a.vx * a.vx + a.vy * a.vy) / 2
        - GM / Math.sqrt(a.x * a.x + a.y * a.y + EPS2_SOL));
      for (let j = i + 1; j < cs.length; j++) {
        const b = cs[j], dx = b.x - a.x, dy = b.y - a.y;
        e -= GP * a.masa * b.masa / Math.sqrt(dx * dx + dy * dy + EPS2_PLANETA);
      }
    }
    return e;
  }
}

// ---------- Pronóstico del lanzamiento (solo la gravedad del sol) ----------

// 'sol' | 'escape' | 'orbita', a partir de la elipse de Kepler.
export function pronostico(x, y, vx, vy) {
  const r = Math.hypot(x, y);
  const E = (vx * vx + vy * vy) / 2 - GM / r;
  const L = x * vy - y * vx;
  const e = Math.sqrt(Math.max(0, 1 + (2 * E * L * L) / (GM * GM)));
  const peri = (L * L) / (GM * (1 + e));
  const apo = E < 0 ? (L * L) / (GM * Math.max(1e-9, 1 - e)) : Infinity;
  const choca = peri < R_SOL + R_PLANETA + 3;
  const acercandose = x * vx + y * vy < 0;
  if (apo > R_ESCAPE) return choca && acercandose ? 'sol' : 'escape';
  return choca ? 'sol' : 'orbita';
}

// Puntos [x0,y0,x1,y1,...] de una vuelta como máximo.
export function trayectoria(x, y, vx, vy, segundos = 30) {
  const m = new Mundo();
  const c = m.agregar({ x, y, vx, vy });
  const pts = [x, y];
  if (!c) return pts;
  let giro = 0, antes = Math.atan2(y, x);
  const n = segundos * 60;
  for (let i = 1; i <= n; i++) {
    m.paso(1 / 60);
    if (i % 2 === 0 || c.muerto) pts.push(c.x, c.y);
    if (c.muerto) break;
    const a = Math.atan2(c.y, c.x);
    let d = a - antes;
    if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
    giro += d;
    antes = a;
    if (Math.abs(giro) >= 2 * Math.PI) break;
  }
  return pts;
}

// 6 planetas de prueba en órbitas casi circulares y bien separadas.
export function planetasDePrueba() {
  return [
    // r, ángulo, masa, color, factor de velocidad
    [115, 0.4, 0.6, '#ff7a59', 1.0],
    [168, 2.3, 1.0, '#ffd166', 1.005],
    [224, 4.4, 1.5, '#4dd6ff', 0.995],
    [284, 1.2, 0.8, '#7cff9b', 1.005],
    [346, 3.4, 2.4, '#c58bff', 0.998],
    [410, 5.6, 1.2, '#ff6fb5', 1.003],
  ].map(([r, a, masa, color, f]) => {
    const v = velocidadCircular(r) * f;
    return {
      x: r * Math.cos(a), y: r * Math.sin(a),
      vx: -v * Math.sin(a), vy: v * Math.cos(a),
      masa, color, prueba: true,
    };
  });
}

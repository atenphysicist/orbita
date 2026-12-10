// Física pura de ÓRBITA: sin DOM ni red, se puede probar con node.
// Mundo: estrella fija en (0,0); el lado corto de la pantalla mide 1000 unidades.

export const GM = 4e6;              // a r=250 una vuelta dura ~12 s
export const DT = 1 / 120;          // paso fijo del integrador (s)
export const R_SOL = 45;
export const R_ESCAPE = 2500;
export const MAX_CUERPOS = 150;
export const R_PLANETA = 10;        // radio de un planeta de masa 1
const MASA_SOL = 1000;              // en masas de planeta
export const GP = (GM / MASA_SOL) * 0.15; // gravedad planeta-planeta, atenuada
const EPS2_SOL = 8 * 8;             // softening
const EPS2_PLANETA = 12 * 12;

export const radioDeMasa = (m) => R_PLANETA * Math.cbrt(m);

// Rapidez de órbita circular a distancia r (incluye el softening).
export function velocidadCircular(r) {
  return Math.sqrt((GM * r * r) / Math.pow(r * r + EPS2_SOL, 1.5));
}

export class Mundo {
  constructor() {
    this.cuerpos = [];
    this.t = 0;
    this.eventos = []; // {tipo:'fusion'|'sol'|'escape'|'limite', cuerpo, en?, x, y}
    this.sucio = true; // hay que recalcular aceleraciones
  }

  // Devuelve el cuerpo creado, o null si los datos no son números válidos.
  agregar({ x, y, vx, vy, masa = 1, ...extra }) {
    const n = [x, y, vx, vy, masa].map(Number);
    if (!n.every(Number.isFinite) || n[4] <= 0) return null;
    const c = {
      ...extra,
      x: n[0], y: n[1], vx: n[2], vy: n[3], ax: 0, ay: 0,
      masa: n[4], r: radioDeMasa(n[4]), nacio: this.t,
    };
    if (this.cuerpos.length >= MAX_CUERPOS) {
      const viejo = this.cuerpos.shift(); // sale el más antiguo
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
      if (c.muerto) hubo = true;
    }
    for (let i = 0; i < cs.length; i++) {
      for (let j = i + 1; j < cs.length; j++) {
        const a = cs[i], b = cs[j];
        if (a.muerto) break;
        if (b.muerto) continue;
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
    const [g, p] = b.masa > a.masa ? [b, a] : [a, b];
    const m = g.masa + p.masa;
    this.matar(p, 'fusion', g);
    g.x = (g.x * g.masa + p.x * p.masa) / m;
    g.y = (g.y * g.masa + p.y * p.masa) / m;
    g.vx = (g.vx * g.masa + p.vx * p.masa) / m;
    g.vy = (g.vy * g.masa + p.vy * p.masa) / m;
    g.masa = m;
    g.r = radioDeMasa(m);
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

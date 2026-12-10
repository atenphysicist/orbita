// Ventana en vivo del celular: el cosmos centrado en mi planeta.
// Recibe pocas posiciones por segundo y las suaviza.
import { R_SOL } from './physics.js?v=4';
import { dibujarZonas, dibujarCometa } from './zonas.js?v=4';

const TAU = Math.PI * 2;
const ANCHO = 760;          // unidades del mundo en el lado corto del celular
const PUNTOS_ESTELA = 45;
const LARGO_FLECHA = 120;   // px CSS

const colorSeguro = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#8fd3ff');

export class Vista {
  // faltan(ids): se llama con los planetas de los que aún no sabemos nombre ni color
  constructor(lienzo, faltan) {
    this.lienzo = lienzo;
    this.g = lienzo.getContext('2d');
    this.faltan = faltan;
    this.info = new Map(); // id -> {name, color}
    this.estrellas = Array.from({ length: 130 }, () => [Math.random(), Math.random(), 0.4 + Math.random(), 0.2 + Math.random() * 0.8, 0.15 + Math.random() * 0.45]);
    this.reiniciar();
  }

  reiniciar() {
    this.planetas = new Map(); // id -> {muestras: [{t,x,y}], x, y, estela}
    this.ultimoT = -Infinity;
    this.desfase = null;       // reloj local menos reloj de la tablet
    this.intervalo = 0.2;
    this.llegada = -Infinity;
    this.agujeros = [];
    this.cometa = null;
    this.limites = null;
    this.camara = null;
    this.tEstela = 0;
  }

  ajustar() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const { width, height } = this.lienzo.getBoundingClientRect();
    if (!width) return;
    this.dpr = dpr;
    this.W = this.lienzo.width = Math.round(width * dpr);
    this.H = this.lienzo.height = Math.round(height * dpr);
    this.escala = Math.min(this.W, this.H) / ANCHO;
  }

  // Mensaje "pos": {t, p: [id, x, y, ...], l: [x, y], h: [x, y, ...], k: [x, y]}
  recibir(m, ahora) {
    if (!Number.isFinite(m.t) || !Array.isArray(m.p)) return;
    if (m.t < this.ultimoT - 1 || m.t - this.ultimoT > 5) this.reiniciar(); // la tablet se recargó, o volvemos de una pausa
    if (m.t <= this.ultimoT) return;
    if (this.ultimoT > 0) this.intervalo += (Math.min(1.5, m.t - this.ultimoT) - this.intervalo) * 0.2;
    this.ultimoT = m.t;
    this.llegada = ahora;
    const d = ahora - m.t;
    if (this.desfase === null || d < this.desfase) this.desfase = d;
    else this.desfase += (d - this.desfase) * 0.05;

    this.agujeros = m.h ?? [];
    if (m.k) { // el cometa usa el mismo suavizado que los planetas
      this.cometa ??= { muestras: [] };
      this.cometa.muestras.push({ t: m.t, x: m.k[0], y: m.k[1] });
      if (this.cometa.muestras.length > 5) this.cometa.muestras.shift();
    } else this.cometa = null;
    if (m.l) this.limites = { x: m.l[0], y: m.l[1] };

    const presentes = new Set(), nuevos = [];
    for (let i = 0; i + 2 < m.p.length; i += 3) {
      const id = String(m.p[i]);
      presentes.add(id);
      let p = this.planetas.get(id);
      if (!p) this.planetas.set(id, (p = { muestras: [], estela: [] }));
      p.muestras.push({ t: m.t, x: m.p[i + 1], y: m.p[i + 2] });
      if (p.muestras.length > 5) p.muestras.shift();
      if (!this.info.has(id)) nuevos.push(m.p[i]);
    }
    for (const id of this.planetas.keys()) if (!presentes.has(id)) this.planetas.delete(id);
    if (nuevos.length) this.faltan(nuevos);
  }

  saber({ id, name, color }) {
    this.info.set(String(id), { name: String(name ?? '').slice(0, 20), color: colorSeguro(color) });
  }

  tiene(id) { return this.planetas.has(String(id)); }

  // Posición suavizada de un planeta en el instante t (reloj de la tablet).
  ubicar(p, t) {
    const s = p.muestras, n = s.length - 1;
    if (n === 0 || t <= s[0].t) return [s[0].x, s[0].y];
    if (t >= s[n].t) { // falta dato: sigue derecho un momento
      const a = s[n - 1], b = s[n], k = Math.min(0.4, t - b.t) / (b.t - a.t);
      return [b.x + (b.x - a.x) * k, b.y + (b.y - a.y) * k];
    }
    let i = 0;
    while (t > s[i + 1].t) i++;
    const a = s[i], b = s[i + 1], h = b.t - a.t, u = (t - a.t) / h;
    const pre = s[i - 1] ?? a, pos = s[i + 2] ?? b;
    const eje = (c) => { // curva de Hermite: pasa por las muestras sin esquinas
      const ma = ((b[c] - pre[c]) / (b.t - pre.t)) * h, mb = ((pos[c] - a[c]) / (pos.t - a.t)) * h;
      const u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * ma + (3 * u2 - 2 * u3) * b[c] + (u3 - u2) * mb;
    };
    return [eje('x'), eje('y')];
  }

  // apunte: {dx, dy, listo} en px CSS, o null. Devuelve la posición de mi planeta, o null.
  dibujar(seg, yo, apunte) {
    const { g, W, H } = this;
    if (!W) return null;
    const t = this.desfase === null ? 0 : seg - this.desfase - this.intervalo * 1.2 - 0.08;
    const anotar = seg - this.tEstela > 0.05;
    if (anotar) this.tEstela = seg;

    for (const p of this.planetas.values()) {
      const [x, y] = this.ubicar(p, t);
      if (p.x !== undefined && Math.hypot(x - p.x, y - p.y) > 60) p.estela.length = 0;
      p.x = x; p.y = y;
      if (anotar) {
        p.estela.push(x, y);
        if (p.estela.length > PUNTOS_ESTELA * 2) p.estela.splice(0, 2);
      }
    }
    if (this.cometa) [this.cometa.x, this.cometa.y] = this.ubicar(this.cometa, t);
    const miId = String(yo.id), mio = this.planetas.get(miId);
    if (mio) this.camara = { x: mio.x, y: mio.y };
    const cam = this.camara ?? { x: 0, y: -300 };

    // Fondo: las estrellas se mueven despacio y dan sensación de viaje
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = '#050918';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff';
    const modulo = (a, b) => ((a % b) + b) % b;
    for (const [x, y, r, a, prof] of this.estrellas) {
      g.globalAlpha = a;
      g.fillRect(modulo(x * W - cam.x * this.escala * prof, W), modulo(y * H - cam.y * this.escala * prof, H), r * 1.5 * this.dpr, r * 1.5 * this.dpr);
    }
    g.globalAlpha = 1;

    const e = this.escala;
    g.setTransform(e, 0, 0, e, W / 2 - cam.x * e, H / 2 - cam.y * e);
    this.mundo(seg);
    if (this.cometa) dibujarCometa(g, this.cometa);

    for (const [id, p] of this.planetas) if (id !== miId) this.planeta(p, this.info.get(id), 10);
    if (mio) this.planeta(mio, { name: '', color: colorSeguro(yo.color) }, 15);

    g.setTransform(1, 0, 0, 1, 0, 0);
    if (mio && apunte) this.flecha(apunte);
    if (seg - this.llegada > 4 || !mio) {
      g.fillStyle = 'rgba(238,242,255,0.8)';
      g.font = `600 ${18 * this.dpr}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.fillText(seg - this.llegada > 4 ? 'Esperando la pantalla grande…' : 'Buscando tu planeta…', W / 2, H * 0.6);
    }
    return mio ? { x: mio.x, y: mio.y } : null;
  }

  mundo(seg) {
    const g = this.g;
    dibujarZonas(g, seg, 22);

    // Borde de la pantalla grande: cruzarlo es morir
    if (this.limites) {
      const { x, y } = this.limites;
      g.strokeStyle = 'rgba(255,90,120,0.7)';
      g.lineWidth = 5;
      g.setLineDash([18, 16]);
      g.strokeRect(-x, -y, x * 2, y * 2);
      g.setLineDash([]);
    }

    const s = g.createRadialGradient(0, 0, R_SOL * 0.6, 0, 0, R_SOL * 5);
    s.addColorStop(0, 'rgba(255,205,120,0.95)');
    s.addColorStop(0.25, 'rgba(255,150,60,0.35)');
    s.addColorStop(1, 'rgba(255,110,40,0)');
    g.fillStyle = s;
    g.beginPath(); g.arc(0, 0, R_SOL * 5, 0, TAU); g.fill();
    g.fillStyle = '#fff3d0';
    g.beginPath(); g.arc(0, 0, R_SOL, 0, TAU); g.fill();

    for (let i = 0; i + 1 < this.agujeros.length; i += 2) {
      const [x, y] = [this.agujeros[i], this.agujeros[i + 1]];
      g.fillStyle = 'rgba(176,108,255,0.35)';
      g.beginPath(); g.arc(x, y, 75, 0, TAU); g.fill();
      g.fillStyle = '#000';
      g.strokeStyle = '#ffe3b0';
      g.lineWidth = 3;
      g.beginPath(); g.arc(x, y, 30, 0, TAU); g.fill(); g.stroke();
    }
  }

  planeta(p, info, r) {
    const g = this.g, color = info?.color ?? '#8fd3ff', s = p.estela, n = s.length / 2;
    g.strokeStyle = color;
    g.lineJoin = 'round';
    const tramos = 4;
    for (let k = 0; k < tramos && n > 3; k++) {
      const a = Math.floor((k * n) / tramos), b = Math.min(n - 1, Math.floor(((k + 1) * n) / tramos)), f = (k + 1) / tramos;
      g.globalAlpha = 0.6 * f * f;
      g.lineWidth = r * (0.25 + f);
      g.beginPath();
      g.moveTo(s[a * 2], s[a * 2 + 1]);
      for (let i = a + 1; i <= b; i++) g.lineTo(s[i * 2], s[i * 2 + 1]);
      if (k === tramos - 1) g.lineTo(p.x, p.y);
      g.stroke();
    }
    g.fillStyle = color;
    g.globalAlpha = 0.22;
    g.beginPath(); g.arc(p.x, p.y, r * 2.3, 0, TAU); g.fill();
    g.globalAlpha = 1;
    g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill();
    // Brillo en el lado que mira al sol
    const d = Math.hypot(p.x, p.y) || 1;
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath(); g.arc(p.x - (p.x / d) * r * 0.42, p.y - (p.y / d) * r * 0.42, r * 0.42, 0, TAU); g.fill();
    if (info?.name) {
      g.font = '500 22px system-ui, sans-serif';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillStyle = 'rgba(238,242,255,0.85)';
      g.fillText(info.name, p.x + r + 9, p.y);
    }
  }

  // Flecha desde mi planeta (siempre al centro) hacia donde apunto
  flecha({ dx, dy, listo }) {
    const g = this.g, d = Math.hypot(dx, dy);
    if (d < 12) return;
    const L = Math.min(LARGO_FLECHA, d) * this.dpr, punta = 18 * this.dpr;
    g.save();
    g.translate(this.W / 2, this.H / 2);
    g.rotate(Math.atan2(dy, dx));
    g.strokeStyle = g.fillStyle = listo ? '#ffd27a' : 'rgba(170,175,200,0.7)';
    g.lineWidth = 7 * this.dpr;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(22 * this.dpr, 0); g.lineTo(Math.max(22 * this.dpr, L - punta), 0); g.stroke();
    g.beginPath(); g.moveTo(L + 6 * this.dpr, 0); g.lineTo(L - punta, -punta * 0.8); g.lineTo(L - punta, punta * 0.8); g.closePath(); g.fill();
    g.restore();
  }
}

// Pantalla grande de ÓRBITA: dibuja el cosmos y corre la simulación.
import { bigBang } from './bigbang.js?v=6';
import { ETAPAS, avanzarVida, edadCosmica } from './vida.js?v=6';
import { ZONAS, zonasEn, posicionCometa, dibujarZonas, dibujarCometa } from './zonas.js?v=6';
import { Mundo, DT, R_SOL, R_AGUJERO, planetasDePrueba } from './physics.js?v=6';

const DIOS = location.hash === '#dios';
window.addEventListener('hashchange', () => location.reload());

const log = (...a) => console.log('[ORBITA]', ...a);
const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;

const fondo = $('fondo'), cielo = $('cielo');
const ctxF = fondo.getContext('2d'), ctx = cielo.getContext('2d');

const mundo = new Mundo();
const exploradores = new Set(); // user_id de todos los que han plantado
const vistos = new Set();       // id de los planetas ya agregados
let hayReales = false;
let entrar, insertar, emitir;     // llegan de db.js al conectar

// ---------- Noticias ----------

function noticia(texto) {
  const p = document.createElement('p');
  p.textContent = texto;
  const lista = $('noticias');
  lista.append(p);
  while (lista.children.length > 5) lista.children[0].remove();
  setTimeout(() => p.remove(), 9000);
}

function fraseMuerte(nombre, causa) {
  if (causa.startsWith('se lo tragó')) return `A ${nombre} ${causa}`;
  if (causa.startsWith('el cosmos')) return `${nombre} se fue: ${causa}`;
  return `${nombre} ${causa.charAt(0).toLowerCase()}${causa.slice(1)}`;
}

// ---------- Planetas ----------

planetasDePrueba().forEach((p) => mundo.agregar(p));

// Recibe una fila de la tabla planets. El primer planeta real borra los de prueba.
export function agregarPlaneta(fila, nacidoMs = Date.now()) {
  if (vistos.has(String(fila.id))) return null;
  vistos.add(String(fila.id));
  if (!hayReales) {
    hayReales = true;
    for (const c of mundo.quitar((c) => c.prueba)) destello(c.x, c.y, c.color, 50);
    log('llegó el primer planeta real: se van los de prueba');
  }
  const c = mundo.agregar({
    id: fila.id,
    nacidoMs,
    nombre: String(fila.name ?? '').slice(0, 20),
    color: colorSeguro(fila.color),
    x: fila.x, y: fila.y, vx: fila.vx, vy: fila.vy,
  });
  if (!c) { log('planeta inválido, ignorado', fila); return null; }
  if (fila.user_id) exploradores.add(fila.user_id);
  destello(c.x, c.y, c.color, 120);
  log('nuevo planeta', c.nombre, c.id);
  return c;
}

// ---------- Colores y sprites (se dibujan una vez y se reutilizan) ----------

const SPRITE = 64; // radio en px de los sprites
const sprites = new Map();

function colorSeguro(c) {
  return /^#[0-9a-f]{6}$/i.test(c) ? c : '#8fd3ff';
}

// Mezcla con blanco (k>0) o negro (k<0) y aplica transparencia.
function tono(hex, k, alfa = 1) {
  const v = [1, 3, 5].map((i) => {
    const n = parseInt(hex.slice(i, i + 2), 16);
    return Math.round(k > 0 ? n + (255 - n) * k : n * (1 + k));
  });
  return `rgba(${v},${alfa})`;
}

function lienzo(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function radial(g, x, y, r, paradas) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [p, c] of paradas) gr.addColorStop(p, c);
  return gr;
}

function spritesDe(color) {
  let s = sprites.get(color);
  if (s) return s;
  const R = SPRITE;

  // Esfera: el lado iluminado mira hacia -x (se rota para que apunte al sol)
  const [esfera, g] = lienzo(R * 2);
  const gr = g.createRadialGradient(R * 0.5, R, R * 0.05, R * 0.75, R, R * 1.3);
  gr.addColorStop(0, tono(color, 0.75));
  gr.addColorStop(0.35, tono(color, 0.1));
  gr.addColorStop(0.75, tono(color, -0.5));
  gr.addColorStop(1, tono(color, -0.85));
  g.fillStyle = gr;
  g.beginPath(); g.arc(R, R, R - 1, 0, TAU); g.fill();

  const [halo, h] = lienzo(R * 2);
  h.fillStyle = radial(h, R, R, R, [
    [0, tono(color, 0.2, 0.75)], [0.3, tono(color, 0, 0.35)], [0.6, tono(color, 0, 0.1)], [1, tono(color, 0, 0)],
  ]);
  h.fillRect(0, 0, R * 2, R * 2);

  s = { esfera, halo };
  sprites.set(color, s);
  return s;
}

const [solGlow, solCorona, solDisco] = (() => {
  const [a, g] = lienzo(512);
  g.fillStyle = radial(g, 256, 256, 256, [
    [0, 'rgba(255,225,150,0.95)'], [0.14, 'rgba(255,190,90,0.6)'], [0.3, 'rgba(255,140,50,0.24)'],
    [0.6, 'rgba(255,100,40,0.07)'], [1, 'rgba(255,80,30,0)'],
  ]);
  g.fillRect(0, 0, 512, 512);

  // Rayos irregulares: dos copias girando en sentidos opuestos dan vida a la corona
  const [b, r] = lienzo(512);
  r.translate(256, 256);
  r.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 48; i++) {
    const largo = 110 + Math.random() * 130, ancho = 0.02 + Math.random() * 0.06, ang = Math.random() * TAU;
    r.fillStyle = radial(r, 0, 0, largo, [[0, 'rgba(255,200,110,0.22)'], [0.4, 'rgba(255,160,70,0.1)'], [1, 'rgba(255,120,40,0)']]);
    r.beginPath(); r.moveTo(0, 0); r.arc(0, 0, largo, ang - ancho, ang + ancho); r.fill();
  }

  const [c, d] = lienzo(256);
  d.fillStyle = radial(d, 128, 128, 126, [
    [0, '#ffffff'], [0.45, '#fff6d8'], [0.75, '#ffdf8a'], [0.93, '#ffb547'], [1, '#ff9430'],
  ]);
  d.beginPath(); d.arc(128, 128, 126, 0, TAU); d.fill();
  return [a, b, c];
})();

// ---------- Tamaño de pantalla y fondo ----------

let W = 0, H = 0, cx = 0, cy = 0, escala = 1, dpr = 1;
let calidad = 2; // tope de devicePixelRatio; baja sola si el equipo es lento
let titilantes = [];

function ajustar() {
  dpr = Math.min(window.devicePixelRatio || 1, calidad);
  W = Math.max(1, Math.round(window.innerWidth * dpr));
  H = Math.max(1, Math.round(window.innerHeight * dpr));
  for (const c of [fondo, cielo]) { c.width = W; c.height = H; }
  cx = W / 2; cy = H / 2;
  escala = Math.min(W, H) / 1000;
  if (DIOS) mundo.limites = { x: W / 2 / escala, y: H / 2 / escala };
  pintarFondo();
}

const COLORES_ESTRELLA = ['#ffffff', '#cfe0ff', '#ffe9c9', '#bcd2ff'];

function pintarFondo() {
  const g = ctxF, lado = Math.max(W, H);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.fillStyle = radial(g, cx, cy, lado * 0.75, [[0, '#0d1530'], [0.5, '#070b1c'], [1, '#03050d']]);
  g.fillRect(0, 0, W, H);

  // Nebulosas suaves
  g.globalCompositeOperation = 'lighter';
  for (const [x, y, r, c] of [
    [0.15, 0.75, 0.45, '90,50,190'], [0.85, 0.2, 0.42, '30,100,200'], [0.65, 0.95, 0.35, '190,50,120'],
  ]) {
    g.fillStyle = radial(g, x * W, y * H, r * lado, [[0, `rgba(${c},0.16)`], [0.5, `rgba(${c},0.05)`], [1, `rgba(${c},0)`]]);
    g.fillRect(0, 0, W, H);
  }

  const azar = (lista) => lista[Math.floor(Math.random() * lista.length)];
  const n = Math.round(260 + (W * H) / (dpr * dpr) / 3500);
  for (let i = 0; i < n; i++) {
    g.globalAlpha = 0.15 + Math.random() * 0.55;
    g.fillStyle = azar(COLORES_ESTRELLA);
    g.beginPath();
    g.arc(Math.random() * W, Math.random() * H, (0.3 + Math.random() * 0.7) * dpr, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;

  titilantes = Array.from({ length: 110 }, () => ({
    x: Math.random() * W, y: Math.random() * H,
    r: (0.6 + Math.random() * 1.3) * dpr,
    fase: Math.random() * TAU, vel: 0.6 + Math.random() * 2.4,
    color: azar(COLORES_ESTRELLA),
  }));
}

window.addEventListener('resize', ajustar);
ajustar();
bigBang(titilantes, W, H);

// ---------- Efectos ----------

let efectos = [];

function destello(x, y, color, tam = 60) {
  efectos.push({ x, y, color, tam, t: 0 });
  if (efectos.length > 60) efectos.shift();
}

const CAUSA = {
  sol: 'cayó al sol',
  escape: 'Se perdió en el espacio',
  supernova: 'explotó en una supernova',
  agujero: 'se lo tragó un agujero negro',
  limite: 'el cosmos se llenó y salió el más antiguo',
};

function causaDe(e) {
  if (e.tipo === 'fusion') return e.en.nombre ? `se fusionó con ${e.en.nombre}` : 'se fusionó con otro planeta';
  return CAUSA[e.tipo];
}

function procesarEventos() {
  for (const e of mundo.eventos.splice(0)) {
    const c = e.cuerpo;
    if (e.tipo === 'fusion') destello(e.x, e.y, c.escombro ? c.color : e.en.color, c.escombro ? 30 : 60 + e.en.r * 2);
    if (e.tipo === 'sol') destello(e.x, e.y, '#ffb04a', c.escombro ? 40 : 110);
    if (e.tipo === 'escape' && !c.escombro) destello(e.x, e.y, '#ff7d96', 110);
    if (e.tipo === 'agujero') destello(e.x, e.y, '#b06cff', 60);
    if (e.tipo === 'supernova') { destello(e.x, e.y, c.color, 400); destello(e.x, e.y, '#fff1c9', 220); }
    if (c.escombro || c.prueba) continue;
    const causa = causaDe(e);
    log(c.nombre, causa);
    noticia('💀 ' + fraseMuerte(c.nombre, causa));
    if (DIOS && c.id != null) {
      guardar('records', {
        planet_id: c.id,
        name: c.nombre,
        color: c.color,
        survived_seconds: Math.max(0, Math.round((Date.now() - c.nacidoMs) / 1000)),
        cause: causa,
      });
    }
  }
}

// ---------- Viaje cósmico ----------

let cometa = null;   // {x, y} mientras cruza
let carteles = [];

function recorrerZonas(dt) {
  cometa = posicionCometa(mundo.t, Math.hypot(W, H) / 2 / escala + 60);
  for (const c of mundo.cuerpos) {
    if (c.id == null) continue;
    const zonas = zonasEn(c.x, c.y, cometa);
    for (const id of zonas) if (!c.zonas?.includes(id)) entrarAZona(c, id);
    c.zonas = zonas;
    // Golpes suaves dentro del cinturón, uno cada 2,5 s en promedio
    if (DIOS && zonas.includes('asteroides') && Math.random() < dt / 2.5) {
      const a = Math.random() * TAU, dv = 5 + Math.random() * 8;
      c.vx += dv * Math.cos(a);
      c.vy += dv * Math.sin(a);
      destello(c.x, c.y, '#e0b98a', 32);
    }
  }
}

function entrarAZona(c, id) {
  const visto = (c.visto ??= {});
  if (mundo.t - (visto[id] ?? -1e9) < 20) return; // que no se repita a cada vuelta
  visto[id] = mundo.t;
  const z = ZONAS[id];
  destello(c.x, c.y, z.color, 110);
  carteles.push({ c, texto: `${z.emoji} ${c.nombre}`, color: z.color, t: 0 });
  noticia(`${z.emoji} ${c.nombre} ${z.entro}`);
}

// ---------- Vida ----------

function evolucionar(dt) {
  for (const c of mundo.cuerpos) {
    if (c.escombro) continue;
    const etapa = avanzarVida(c, dt);
    if (etapa === null) continue;
    if (etapa) destello(c.x, c.y, '#6bffa8', 70);
    if (c.id == null) continue;
    log(c.nombre, etapa ? `ahora tiene ${ETAPAS[etapa].nombre}` : 'perdió la vida');
    // Un canal por planeta: el mensaje le llega solo a su dueño
    if (etapa === 2) noticia(`🦠 ¡Vida en el planeta de ${c.nombre}!`);
    else if (etapa) noticia(`${ETAPAS[etapa].emoji} ¡Hay ${ETAPAS[etapa].nombre} en el planeta de ${c.nombre}!`);
    else noticia(`🥀 El planeta de ${c.nombre} perdió la vida`);
    if (DIOS) emitir?.(`orbita-vida-${c.id}`, 'life', { planet_id: c.id, stage: etapa });
  }
}

// ---------- Dibujo ----------

const LARGO_ESTELA = 64; // puntos (x,y) a ~30 por segundo
let relojEstela = 0;

function anotarEstelas(dt) {
  relojEstela += dt;
  if (relojEstela < 1 / 30) return;
  relojEstela %= 1 / 30;
  for (const c of mundo.cuerpos) {
    const e = (c.estela ??= []);
    e.push(c.x, c.y);
    if (e.length > LARGO_ESTELA * 2) e.splice(0, 2);
  }
}

function dibujarEstrellas(t) {
  for (const s of titilantes) {
    ctx.globalAlpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * s.vel + s.fase)) ** 2;
    ctx.fillStyle = s.color;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// La estela se dibuja en pocos tramos, cada vez más anchos y opacos.
function dibujarEstela(c, tramos) {
  const e = c.estela;
  if (!e || e.length < 4) return;
  const n = e.length / 2;
  ctx.strokeStyle = c.color;
  for (let k = 0; k < tramos; k++) {
    const a = Math.floor((k * n) / tramos), b = Math.min(n - 1, Math.floor(((k + 1) * n) / tramos));
    const f = (k + 1) / tramos;
    ctx.globalAlpha = 0.6 * f * f;
    ctx.lineWidth = c.r * (0.25 + 1.05 * f);
    ctx.beginPath();
    ctx.moveTo(e[a * 2], e[a * 2 + 1]);
    for (let i = a + 1; i <= b; i++) ctx.lineTo(e[i * 2], e[i * 2 + 1]);
    if (k === tramos - 1) ctx.lineTo(c.x, c.y);
    ctx.stroke();
  }
}

function sprite(img, x, y, r, ang = 0) {
  if (!ang) { ctx.drawImage(img, x - r, y - r, r * 2, r * 2); return; }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.drawImage(img, -r, -r, r * 2, r * 2);
  ctx.restore();
}

function dibujarSol(t) {
  const pulso = 1 + 0.03 * Math.sin(t * 1.7) + 0.015 * Math.sin(t * 4.1);
  ctx.globalCompositeOperation = 'lighter';
  sprite(solGlow, 0, 0, R_SOL * 6.2 * pulso);
  sprite(solCorona, 0, 0, R_SOL * 4 * pulso, t * 0.05);
  sprite(solCorona, 0, 0, R_SOL * 3.4 / pulso, -t * 0.08 + 1);
  ctx.globalCompositeOperation = 'source-over';
  sprite(solDisco, 0, 0, R_SOL);
}

// Disco de acreción: espirales de luz alrededor de un círculo negro.
const agujeroSprite = (() => {
  const [c, g] = lienzo(384);
  g.fillStyle = radial(g, 192, 192, 192, [[0, 'rgba(190,120,255,0.7)'], [0.45, 'rgba(120,60,220,0.3)'], [1, 'rgba(80,30,160,0)']]);
  g.fillRect(0, 0, 384, 384);
  g.translate(192, 192);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const r = 60 + Math.random() ** 1.6 * 115, a = Math.random() * TAU;
    g.strokeStyle = ['rgba(255,190,120,0.3)', 'rgba(210,150,255,0.3)', 'rgba(255,255,255,0.25)'][i % 3];
    g.lineWidth = 1 + Math.random() * 4;
    g.beginPath(); g.arc(0, 0, r, a, a + 0.5 + Math.random() * 1.6); g.stroke();
  }
  return c;
})();

function dibujarAgujeros(t) {
  for (const h of mundo.agujeros) {
    const k = Math.max(0, Math.min(1, (mundo.t - h.desde) * 2, (h.hasta - mundo.t) * 1.5)); // abre y cierra
    if (!k) continue;
    ctx.globalCompositeOperation = 'lighter';
    sprite(agujeroSprite, h.x, h.y, R_AGUJERO * 4 * k, t * 2.2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(h.x, h.y, R_AGUJERO * k, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ffe3b0';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

function dibujarEfectos(dt) {
  efectos = efectos.filter((e) => (e.t += dt) < 1);
  ctx.globalCompositeOperation = 'lighter';
  for (const e of efectos) {
    const s = 1 - (1 - e.t) ** 3; // rápido al principio
    ctx.globalAlpha = 1 - e.t;
    sprite(spritesDe(e.color).halo, e.x, e.y, e.tam * (0.6 + s));
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 5 * (1 - e.t);
    ctx.beginPath(); ctx.arc(e.x, e.y, e.tam * s, 0, TAU); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

function dibujar(t, dt) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  dibujarEstrellas(t);

  ctx.setTransform(escala, 0, 0, escala, cx, cy);
  dibujarZonas(ctx, t);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  const tramos = mundo.cuerpos.length > 50 ? 4 : 10;
  for (const c of mundo.cuerpos) dibujarEstela(c, tramos);
  ctx.globalAlpha = 1;

  dibujarSol(t);
  dibujarAgujeros(t);
  if (cometa) dibujarCometa(ctx, cometa);

  ctx.globalCompositeOperation = 'lighter';
  for (const c of mundo.cuerpos) sprite(spritesDe(c.color).halo, c.x, c.y, c.r * 3);
  ctx.globalCompositeOperation = 'source-over';
  for (const c of mundo.cuerpos) sprite(spritesDe(c.color).esfera, c.x, c.y, c.r, Math.atan2(c.y, c.x));

  // Nombre al lado; si no cabe a la derecha, va a la izquierda
  ctx.font = '500 20px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(238,242,255,0.9)';
  const borde = W / 2 / escala - 170;
  for (const c of mundo.cuerpos) {
    const emoji = ETAPAS[c.vida?.etapa ?? 0]?.emoji ?? '';
    if (!c.nombre && !emoji) continue;
    const letrero = c.nombre && emoji ? `${c.nombre} ${emoji}` : c.nombre || emoji;
    const izq = c.x > borde;
    ctx.textAlign = izq ? 'right' : 'left';
    ctx.fillText(letrero, c.x + (c.r + 9) * (izq ? -1 : 1), c.y);
  }

  dibujarEfectos(dt);
  dibujarCarteles(dt);
}

// Nombre grande sobre el planeta que acaba de entrar a una zona
function dibujarCarteles(dt) {
  carteles = carteles.filter((k) => (k.t += dt) < 2.5 && !k.c.muerto);
  ctx.font = '700 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const { c, texto, color, t } of carteles) {
    ctx.globalAlpha = Math.min(1, (2.5 - t) * 1.5);
    const medio = ctx.measureText(texto).width / 2 + 10, tope = W / 2 / escala - medio;
    const x = Math.max(-tope, Math.min(tope, c.x));
    const y = Math.max(30 - H / 2 / escala, c.y - c.r - 26 - t * 8);
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(3,5,13,0.8)';
    ctx.strokeText(texto, x, y);
    ctx.fillStyle = color;
    ctx.fillText(texto, x, y);
  }
  ctx.globalAlpha = 1;
}

// ---------- Contador ----------

const contador = $('contador');
const plural = (n, uno, muchos) => `${n} ${n === 1 ? uno : muchos}`;

function actualizarContador() {
  const s = `${plural(mundo.cuerpos.filter((c) => !c.escombro).length, 'planeta', 'planetas')} · ${plural(exploradores.size, 'explorador', 'exploradores')}`;
  if (contador.textContent !== s) contador.textContent = s;
}

// ---------- Poderes ----------

let lluvia = null; // { hasta, proximo, angulo } en tiempo del mundo

function soltarMeteoritos() {
  if (!lluvia) return;
  if (mundo.t > lluvia.hasta) { lluvia = null; return; }
  while (mundo.t >= lluvia.proximo) {
    mundo.meteorito(lluvia.angulo, Math.hypot(W, H) / 2 / escala + 60);
    lluvia.proximo += 0.16;
  }
}

const PODERES = {
  supernova: (planeta) => mundo.supernova(planeta),
  blackhole: (p) => {
    // en pantallas que no son #dios se abre en un lugar al azar
    const a = Math.random() * TAU, { x, y } = p ?? { x: 260 * Math.cos(a), y: 260 * Math.sin(a) };
    const h = mundo.abrirAgujero(x, y);
    destello(h.x, h.y, '#b06cff', 160);
  },
  meteors: () => { lluvia = { hasta: mundo.t + 6, proximo: mundo.t, angulo: Math.random() * TAU }; },
  blessing: () => {
    mundo.ordenar();
    for (const c of mundo.cuerpos) if (!c.escombro) c.estela = []; // sin rayas por el salto
    destello(0, 0, '#ffe9a8', 620);
    for (const c of mundo.cuerpos) if (!c.escombro) destello(c.x, c.y, '#fff1c9', 45);
  },
};

const NOTICIA_PODER = {
  supernova: '💥 Dios desató una Supernova',
  blackhole: '🕳️ Dios abrió un agujero negro',
  meteors: '☄️ Dios lanzó una lluvia de meteoritos',
  blessing: '🌌 Dios puso Orden cósmico',
};

// Poder que llega desde otra pantalla
function poderRemoto(ev) {
  if (NOTICIA_PODER[ev.type]) noticia(NOTICIA_PODER[ev.type]);
  if (ev.type === 'supernova') {
    const c = mundo.cuerpos.find((c) => c.id != null && String(c.id) === String(ev.planet_id));
    if (c) PODERES.supernova(c);
  } else PODERES[ev.type]?.();
}

// Una muerte decidida por la pantalla #dios manda sobre la simulación local.
function muerteRemota(rec) {
  for (const c of mundo.quitar((c) => c.id != null && String(c.id) === String(rec.planet_id))) {
    destello(c.x, c.y, c.color, 90);
    noticia('💀 ' + fraseMuerte(c.nombre, String(rec.cause ?? '')));
  }
}

// Impulso enviado desde un celular: un empujón moderado, máximo uno cada 4 s.
// (dx, dy) apunta hacia donde se empuja; su largo, hasta 1, es la fuerza.
const DV_IMPULSO = 45;

function impulsar({ planet_id, dx, dy }) {
  const c = mundo.cuerpos.find((c) => c.id != null && String(c.id) === String(planet_id));
  const d = Math.hypot(dx, dy), ahora = performance.now();
  if (!c || !(d > 0) || !Number.isFinite(d) || ahora - (c.impulso ?? -1e9) < 3500) return;
  c.impulso = ahora; // 3,5 s: margen para el retraso de la red
  const ux = dx / d, uy = dy / d;
  const dv = DV_IMPULSO * Math.max(0.35, Math.min(1, d));
  c.vx += ux * dv;
  c.vy += uy * dv;
  for (let i = 1; i <= 3; i++) {
    destello(c.x - ux * c.r * 1.6 * i, c.y - uy * c.r * 1.6 * i, i === 1 ? '#fff1c9' : '#ff9b5c', 34 - i * 7);
  }
  log('impulso', c.nombre);
}

let guardar = () => {}; // se activa al conectar; antes de eso no hay planetas reales

function montarPoderes() {
  const barra = document.createElement('nav');
  barra.className = 'poderes';
  const mensaje = document.createElement('p');
  mensaje.id = 'mensaje';
  mensaje.hidden = true;
  document.body.append(barra, mensaje);

  let armado = null, reloj;
  function decir(texto, ms = 0) {
    clearTimeout(reloj);
    mensaje.textContent = texto;
    mensaje.hidden = !texto;
    if (ms) reloj = setTimeout(() => (mensaje.hidden = true), ms);
  }
  function armar(tipo) {
    armado = tipo;
    for (const b of barra.children) b.classList.toggle('activo', b.dataset.tipo === tipo);
  }
  function lanzar(tipo, objetivo) {
    armar(null);
    noticia(NOTICIA_PODER[tipo]);
    PODERES[tipo](objetivo);
    log('poder', tipo, objetivo?.nombre ?? '');
    guardar('events', { type: tipo, planet_id: objetivo?.id ?? null });
    const b = barra.querySelector(`[data-tipo="${tipo}"]`);
    b.disabled = true; // evita el doble toque
    setTimeout(() => (b.disabled = false), 1500);
  }

  guardar = async (tabla, fila) => {
    await entrar();
    const error = await insertar(tabla, fila);
    if (error) decir(`No se pudo guardar en ${tabla}: ${error.message}`, 6000);
  };

  for (const [tipo, texto, pista] of [
    ['supernova', '💥 Supernova', 'Toca el planeta que va a explotar'],
    ['blackhole', '🕳️ Agujero negro', 'Toca dónde abrir el agujero negro'],
    ['meteors', '☄️ Meteoritos'],
    ['blessing', '🌌 Orden cósmico'],
  ]) {
    const b = document.createElement('button');
    b.dataset.tipo = tipo;
    b.textContent = texto;
    b.onclick = () => {
      if (armado === tipo) { armar(null); decir(''); return; } // segundo toque cancela
      if (pista) { armar(tipo); decir(pista); return; }
      decir('');
      lanzar(tipo);
    };
    barra.append(b);
  }

  cielo.addEventListener('pointerdown', (e) => {
    if (!armado) return;
    const x = (e.clientX * dpr - cx) / escala, y = (e.clientY * dpr - cy) / escala;
    if (armado === 'blackhole') { decir(''); lanzar('blackhole', { x, y }); return; }
    let mejor = null, dMin = 90;
    for (const c of mundo.cuerpos) {
      if (c.escombro) continue;
      const d = Math.hypot(c.x - x, c.y - y) - c.r;
      if (d < dMin) { dMin = d; mejor = c; }
    }
    if (!mejor) { decir('Ahí no hay ningún planeta: toca más cerca de uno'); return; }
    decir('');
    lanzar('supernova', mejor);
  });
}
// ---------- Posiciones en vivo para los celulares ----------

// Cada envío cuenta una vez por celular que escucha. El plan gratis de Supabase
// aguanta unos 100 mensajes por segundo: con muchos planetas se envía más lento.
const MENSAJES_POR_SEGUNDO = 90;
let transmitir = null, tPos = 0;

function enviarPosiciones(ms) {
  if (!transmitir) return;
  const p = [];
  for (const c of mundo.cuerpos) if (c.id != null) p.push(c.id, Math.round(c.x), Math.round(c.y));
  const n = p.length / 3;
  const hz = Math.max(1, Math.min(5, MENSAJES_POR_SEGUNDO / (n + 1)));
  if (!n || ms - tPos < 1000 / hz) return;
  tPos = ms;
  const m = { t: Math.round(ms) / 1000, p, l: [Math.round(mundo.limites.x), Math.round(mundo.limites.y)] };
  if (mundo.agujeros.length) m.h = mundo.agujeros.flatMap((h) => [Math.round(h.x), Math.round(h.y)]);
  if (cometa) m.k = [Math.round(cometa.x), Math.round(cometa.y)];
  transmitir('pos', m);
}

// ---------- Conexión con Supabase ----------



// Salón de la fama: los 5 que más vivieron
let fama = [];

function sumarFama(filas) {
  const porId = new Map([...fama, ...filas].map((r) => [String(r.id), r]));
  fama = [...porId.values()]
    .filter((r) => Number.isFinite(Number(r.survived_seconds)))
    .sort((a, b) => b.survived_seconds - a.survived_seconds)
    .slice(0, 5);
  $('fama-lista').replaceChildren(...fama.map((r) => {
    const li = document.createElement('li');
    li.textContent = `${String(r.name ?? '').slice(0, 20)} — ${edadCosmica(r.survived_seconds)}`;
    return li;
  }));
  $('fama').hidden = !fama.length;
}

async function cargarFama(db) {
  const { data, error } = await db.from('records').select().order('survived_seconds', { ascending: false }).limit(5);
  if (error) log('no pude cargar el salón de la fama', error.message);
  else sumarFama(data);
}

async function cargarPlanetas(db) {
  const [p, r] = await Promise.all([
    db.from('planets').select().order('created_at', { ascending: false }).limit(150),
    db.from('records').select('planet_id').order('created_at', { ascending: false }).limit(1000),
  ]);
  if (p.error || r.error) { log('no pude cargar los planetas', (p.error ?? r.error).message); return; }
  const muertos = new Set(r.data.map((f) => String(f.planet_id)));
  const vivos = p.data.filter((f) => !muertos.has(String(f.id))).reverse();
  for (const f of vivos) agregarPlaneta(f, Date.parse(f.created_at));
  log(vivos.length, 'planetas vivos en la base');
}

async function conectar() {
  // Import dinámico: si falla el CDN, el cosmos se sigue viendo.
  const m = await import('./db.js?v=6');
  ({ entrar, insertar, emitir } = m);
  if (DIOS) montarPoderes();
  await entrar();
  const tablas = {
    planets: (f) => {
      const c = agregarPlaneta(f);
      if (c) noticia(`🪐 ${c.nombre} plantó su planeta`);
    },
  };
  tablas.records = (r) => { sumarFama([r]); if (!DIOS) muerteRemota(r); };
  if (!DIOS) tablas.events = poderRemoto;
  m.oir('orbita-impulso', 'impulse', impulsar);
  if (DIOS) transmitir = m.transmisor('orbita');
  cargarPlanetas(m.db);
  cargarFama(m.db);
  // También en cada (re)conexión; "vistos" evita repetidos.
  m.escuchar(tablas, () => { cargarPlanetas(m.db); cargarFama(m.db); });
}
conectar().catch((err) => log('sin conexión con Supabase', err));

// ---------- QR ----------

async function ponerQR() {
  // Relativo a la URL actual: descarta hash, query e index.html, y conserva /orbita/
  const url = new URL('./play.html', location.href).href;
  log('QR apunta a', url);
  try {
    const { default: qrcode } = await import('https://esm.sh/qrcode-generator@1.4.4');
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    const n = qr.getModuleCount(), margen = 3, px = 10, lado = (n + margen * 2) * px;
    const c = $('qr'), g = c.getContext('2d');
    c.width = c.height = lado;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, lado, lado);
    g.fillStyle = '#000';
    for (let f = 0; f < n; f++) {
      for (let k = 0; k < n; k++) {
        if (qr.isDark(f, k)) g.fillRect((k + margen) * px, (f + margen) * px, px, px);
      }
    }
    log('QR listo');
  } catch (err) {
    log('no se pudo cargar el QR, muestro la dirección', err);
    const p = document.createElement('p');
    p.textContent = url.replace(/^https?:\/\//, '');
    p.style.overflowWrap = 'anywhere';
    $('qr').replaceWith(p);
  }
}
ponerQR();

// ---------- Mantener la pantalla encendida ----------

async function noDormir() {
  try { await navigator.wakeLock?.request('screen'); } catch { /* sin permiso: no pasa nada */ }
}
noDormir();
document.addEventListener('visibilitychange', () => { if (!document.hidden) noDormir(); });

// ---------- Bucle principal ----------

let tAntes = 0;
let antes = 0, acumulado = 0, cuadros = 0, inicioMedida = 0;

function bucle(ms) {
  requestAnimationFrame(bucle);
  const dt = Math.min((ms - antes) / 1000, 0.1); // al volver de otra pestaña no salta
  antes = ms;

  acumulado += dt;
  for (let i = 0; acumulado >= DT && i < 12; i++) {
    mundo.paso();
    acumulado -= DT;
  }
  if (acumulado > DT) acumulado = 0; // equipo muy lento: prefiere ir lento a trabarse

  evolucionar(mundo.t - tAntes);
  recorrerZonas(mundo.t - tAntes);
  tAntes = mundo.t;
  soltarMeteoritos();
  procesarEventos();
  anotarEstelas(dt);
  dibujar(ms / 1000, dt);
  enviarPosiciones(ms);
  actualizarContador();
  medir(ms, dt);
}

// Si va a menos de 40 fps, baja la resolución un escalón.
function medir(ms, dt) {
  if (dt >= 0.1 || document.hidden) { cuadros = 0; inicioMedida = ms; return; }
  cuadros++;
  if (ms - inicioMedida < 4000) return;
  const fps = (cuadros * 1000) / (ms - inicioMedida);
  cuadros = 0;
  inicioMedida = ms;
  if (fps < 40 && calidad > 0.75) {
    calidad = Math.max(0.75, Math.min(calidad, dpr) * 0.75);
    log(`${fps.toFixed(0)} fps: bajo la calidad a ${calidad.toFixed(2)}`);
    ajustar();
  }
}

requestAnimationFrame((ms) => {
  antes = inicioMedida = ms;
  requestAnimationFrame(bucle);
});
log('cosmos listo con', mundo.cuerpos.length, 'planetas de prueba');

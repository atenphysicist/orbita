// Pantalla grande de ÓRBITA: dibuja el cosmos y corre la simulación.
import { Mundo, DT, R_SOL, planetasDePrueba } from './physics.js';

const log = (...a) => console.log('[ORBITA]', ...a);
const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;

const fondo = $('fondo'), cielo = $('cielo');
const ctxF = fondo.getContext('2d'), ctx = cielo.getContext('2d');

const mundo = new Mundo();
const exploradores = new Set(); // user_id de todos los que han plantado
let hayReales = false;

// ---------- Planetas ----------

planetasDePrueba().forEach((p) => mundo.agregar(p));

// Recibe una fila de la tabla planets. El primer planeta real borra los de prueba.
export function agregarPlaneta(fila) {
  if (!hayReales) {
    hayReales = true;
    for (const c of mundo.quitar((c) => c.prueba)) destello(c.x, c.y, c.color, 50);
    log('llegó el primer planeta real: se van los de prueba');
  }
  const c = mundo.agregar({
    id: fila.id,
    nombre: String(fila.name ?? '').slice(0, 18),
    color: colorSeguro(fila.color),
    x: fila.x, y: fila.y, vx: fila.vx, vy: fila.vy,
  });
  if (!c) { log('planeta inválido, ignorado', fila); return null; }
  if (fila.user_id) exploradores.add(fila.user_id);
  destello(c.x, c.y, c.color, 70);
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

// ---------- Efectos ----------

let efectos = [];

function destello(x, y, color, tam = 60) {
  efectos.push({ x, y, color, tam, t: 0 });
  if (efectos.length > 60) efectos.shift();
}

const AVISO = { fusion: 'se fusionó', sol: 'cayó al sol', escape: 'escapó al vacío', limite: 'salió por límite de cuerpos' };

function procesarEventos() {
  for (const e of mundo.eventos.splice(0)) {
    const c = e.cuerpo;
    log(c.nombre || 'planeta de prueba', AVISO[e.tipo], `tras ${(mundo.t - c.nacio).toFixed(0)} s`);
    if (e.tipo === 'fusion') destello(e.x, e.y, e.en.color, 60 + e.en.r * 2);
    if (e.tipo === 'sol') destello(e.x, e.y, '#ffb04a', 110);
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
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  const tramos = mundo.cuerpos.length > 50 ? 4 : 10;
  for (const c of mundo.cuerpos) dibujarEstela(c, tramos);
  ctx.globalAlpha = 1;

  dibujarSol(t);

  ctx.globalCompositeOperation = 'lighter';
  for (const c of mundo.cuerpos) sprite(spritesDe(c.color).halo, c.x, c.y, c.r * 3);
  ctx.globalCompositeOperation = 'source-over';
  for (const c of mundo.cuerpos) sprite(spritesDe(c.color).esfera, c.x, c.y, c.r, Math.atan2(c.y, c.x));

  ctx.font = '500 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(238,242,255,0.85)';
  for (const c of mundo.cuerpos) if (c.nombre) ctx.fillText(c.nombre, c.x, c.y + c.r + 20);

  dibujarEfectos(dt);
}

// ---------- Contador ----------

const contador = $('contador');
const plural = (n, uno, muchos) => `${n} ${n === 1 ? uno : muchos}`;

function actualizarContador() {
  const s = `${plural(mundo.cuerpos.length, 'planeta', 'planetas')} · ${plural(exploradores.size, 'explorador', 'exploradores')}`;
  if (contador.textContent !== s) contador.textContent = s;
}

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

  procesarEventos();
  anotarEstelas(dt);
  dibujar(ms / 1000, dt);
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

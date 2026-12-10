// Celular: crear un planeta, lanzarlo como honda y seguir su vida.
import { db, entrar, escuchar, emitir, oir, cerrar } from './db.js?v=3';
import { ETAPAS, explicar } from './vida.js?v=3';
import { ZONAS, zonasEn, dibujarZonas } from './zonas.js?v=3';
import { Vista } from './vista.js?v=3';
import { R_SOL, trayectoria } from './physics.js?v=3';

const log = (...a) => console.log('[ORBITA]', ...a);
const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;

const COLORES = ['#ff5d5d', '#ff9f43', '#ffe066', '#6bff8f', '#4dd6ff', '#6c8cff', '#c58bff', '#ff6fb5'];
const CLAVE = 'orbita.planeta';

let color = COLORES[Math.floor(Math.random() * COLORES.length)];
let mio = null; // { id, name, color, nacido, etapa?, record? }

// ---------- Pantallas y avisos ----------

function ir(pantalla) {
  for (const p of document.querySelectorAll('.pantalla')) p.hidden = p.id !== pantalla;
  scrollTo(0, 0);
  if (pantalla === 'p-lanzar') { ajustarMapa(); reiniciarMapa(); }
  if (pantalla === 'p-vida') { vista.ajustar(); animar(); }
}

let relojAviso;
function avisar(texto, tipo = '', ms = 5000) {
  const a = $('aviso');
  a.textContent = texto;
  a.className = `visible ${tipo}`;
  clearTimeout(relojAviso);
  relojAviso = setTimeout(() => (a.className = tipo), ms);
}

const vibrar = (p) => { try { navigator.vibrate?.(p); } catch { /* iPhone no vibra */ } };
const mss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(mio)); } catch { /* modo privado */ }
}

// ---------- 1. Nombre y color ----------

function elegirColor(c) {
  color = c;
  for (const b of $('colores').children) b.setAttribute('aria-checked', b.dataset.color === c);
  $('bola-crear').style.setProperty('--c', c);
}

const NOMBRES_COLOR = ['rojo', 'naranjo', 'amarillo', 'verde', 'celeste', 'azul', 'morado', 'rosado'];
COLORES.forEach((c, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.color = c;
  b.style.setProperty('--c', c);
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-label', NOMBRES_COLOR[i]);
  b.onclick = () => elegirColor(c);
  $('colores').append(b);
});
elegirColor(color);

const nombre = () => $('nombre').value.trim().slice(0, 20);
const revisarNombre = () => { $('seguir').disabled = !nombre(); };
$('nombre').addEventListener('input', revisarNombre);

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!nombre()) return;
  $('nombre').blur(); // cierra el teclado
  ir('p-lanzar');
});

// ---------- 2. Mapa y honda ----------

const mapa = $('mapa'), ctx = mapa.getContext('2d');
const LADO = 1120;         // unidades del mundo que caben en el lado corto del celular
const R_MIN = R_SOL + 45, R_MAX = 480; // zona donde se puede plantar (visible en la tablet)
const FUERZA = 0.8;        // unidades/s por unidad arrastrada
const V_MAX = 300;
const TIRON_MIN = 22;      // menos que esto no lanza

// Medio ancho y alto visibles en la pantalla grande: 4:3 hasta que ella diga otra cosa.
let limites = { x: 667, y: 500 };
let W = 0, H = 0, escala = 1, estrellas = [];
let planeta = null;        // {x, y} en el mundo
let tiron = null;          // {id, x0, y0, x, y} en el mundo
let enviando = false, pedido = false;

const PRONOSTICOS = {
  orbita: ['Órbita estable', '#6bff8f'],
  sol: ['Va directo al sol', '#ffb04a'],
  escape: ['Se perderá en el espacio', '#ff7d96'],
};

function ajustarMapa() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const { width, height } = mapa.getBoundingClientRect();
  if (!width) return;
  W = mapa.width = Math.round(width * dpr);
  H = mapa.height = Math.round(height * dpr);
  escala = Math.min(W, H) / LADO;
  estrellas = Array.from({ length: 140 }, () => [Math.random() * W, Math.random() * H, (0.4 + Math.random()) * dpr, 0.2 + Math.random() * 0.7]);
  pedirDibujo();
}
addEventListener('resize', () => { if (!$('p-lanzar').hidden) ajustarMapa(); });

function reiniciarMapa() {
  planeta = tiron = null;
  guia('Toca donde quieres poner tu planeta');
  pedirDibujo();
}

function guia(t) { $('guia').textContent = t; }

function aMundo(e) {
  const r = mapa.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * (W / r.width) - W / 2) / escala,
    y: ((e.clientY - r.top) * (H / r.height) - H / 2) / escala,
  };
}

function ubicar({ x, y }) {
  const d = Math.hypot(x, y) || 1;
  const k = Math.min(R_MAX, Math.max(R_MIN, d)) / d;
  planeta = d < 1.5 ? { x: R_MIN, y: 0 } : { x: x * k, y: y * k };
}

// Velocidad de lanzamiento: en sentido contrario al tirón.
function velocidad() {
  if (!tiron) return null;
  const dx = tiron.x0 - tiron.x, dy = tiron.y0 - tiron.y, d = Math.hypot(dx, dy);
  if (d < TIRON_MIN) return null;
  const v = Math.min(V_MAX, d * FUERZA);
  return { vx: (dx / d) * v, vy: (dy / d) * v };
}

mapa.addEventListener('pointerdown', (e) => {
  if (tiron || enviando) return;
  e.preventDefault();
  try { mapa.setPointerCapture(e.pointerId); } catch { /* da igual */ }
  const p = aMundo(e);
  if (!planeta || Math.hypot(p.x - planeta.x, p.y - planeta.y) > 95) ubicar(p);
  tiron = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y };
  guia('Arrastra hacia atrás y suelta');
  pedirDibujo();
});

mapa.addEventListener('pointermove', (e) => {
  if (e.pointerId !== tiron?.id) return;
  Object.assign(tiron, aMundo(e));
  pedirDibujo();
});

mapa.addEventListener('pointerup', (e) => {
  if (e.pointerId !== tiron?.id) return;
  Object.assign(tiron, aMundo(e));
  const v = velocidad();
  tiron = null;
  if (v) plantar(v);
  else guia('Ahora arrastra desde tu planeta, como una honda');
  pedirDibujo();
});

mapa.addEventListener('pointercancel', (e) => {
  if (e.pointerId !== tiron?.id) return;
  tiron = null;
  pedirDibujo();
});

function pedirDibujo() {
  if (pedido) return;
  pedido = true;
  requestAnimationFrame(() => { pedido = false; dibujarMapa(); });
}

function circulo(x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

function dibujarMapa() {
  if (!W) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#060a1a';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  for (const [x, y, r, a] of estrellas) { ctx.globalAlpha = a; circulo(x, y, r); ctx.fill(); }
  ctx.globalAlpha = 1;

  ctx.setTransform(escala, 0, 0, escala, W / 2, H / 2);

  // Zona donde se puede plantar
  ctx.strokeStyle = 'rgba(169,180,214,0.22)';
  ctx.lineWidth = 2;
  for (const r of [R_MIN, 220, 350, R_MAX]) { circulo(0, 0, r); ctx.stroke(); }

  dibujarZonas(ctx, 0, 28);

  // Sol
  const g = ctx.createRadialGradient(0, 0, R_SOL * 0.6, 0, 0, R_SOL * 4);
  g.addColorStop(0, 'rgba(255,200,110,0.85)');
  g.addColorStop(0.3, 'rgba(255,150,60,0.3)');
  g.addColorStop(1, 'rgba(255,110,40,0)');
  ctx.fillStyle = g;
  circulo(0, 0, R_SOL * 4); ctx.fill();
  ctx.fillStyle = '#fff1c9';
  circulo(0, 0, R_SOL); ctx.fill();

  const v = velocidad();
  $('pronostico').hidden = !v;
  if (v && planeta) {
    const { pts, destino } = trayectoria(planeta.x, planeta.y, v.vx, v.vy, limites);
    const [texto, tinta] = PRONOSTICOS[destino];
    $('pronostico').textContent = texto;
    $('pronostico').style.color = tinta;

    ctx.strokeStyle = tinta;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.setLineDash([1, 15]);
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Banda de la honda
    const s = V_MAX / FUERZA, dx = tiron.x - tiron.x0, dy = tiron.y - tiron.y0;
    const k = Math.min(1, s / Math.hypot(dx, dy));
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(planeta.x, planeta.y); ctx.lineTo(planeta.x + dx * k, planeta.y + dy * k); ctx.stroke();
    ctx.fillStyle = '#fff';
    circulo(planeta.x + dx * k, planeta.y + dy * k, 12); ctx.fill();
  }

  if (planeta) {
    const R = 22; // más grande que el real para verlo bajo el dedo
    const h = ctx.createRadialGradient(planeta.x, planeta.y, R * 0.5, planeta.x, planeta.y, R * 2.6);
    h.addColorStop(0, color + 'aa');
    h.addColorStop(1, color + '00');
    ctx.fillStyle = h;
    circulo(planeta.x, planeta.y, R * 2.6); ctx.fill();
    ctx.fillStyle = color;
    circulo(planeta.x, planeta.y, R); ctx.fill();
  }
}

$('volver').onclick = () => { if (!enviando) ir('p-crear'); };

async function plantar({ vx, vy }) {
  enviando = true;
  guia('Plantando…');
  try {
    await entrar(() => avisar('Conectando… un momento'));
    const { data, error } = await db.from('planets')
      .insert({ name: nombre(), color, x: planeta.x, y: planeta.y, vx, vy })
      .select().single();
    if (error) throw error;
    mio = { id: data.id, name: data.name, color: data.color, nacido: Date.now() };
    guardar();
    log('planeta plantado', data.id);
    vibrar(80);
    avisar('¡Planeta plantado!', 'bueno', 3500);
    mostrarVida();
    ponerseAlDia();
  } catch (err) {
    log('no se pudo plantar', err);
    avisar('No se pudo plantar. Revisa tu internet y lanza de nuevo.', 'malo');
    guia('Arrastra desde tu planeta y suelta');
  } finally {
    enviando = false;
  }
}

// ---------- 3. Vida ----------

function mostrarVida() {
  $('vida-nombre').textContent = mio.name;
  tic();
  mostrarEtapa();
  ir('p-vida');
  olvidarTarjetas();
  cargarDesvio(true);
  abrirCanales();
}

function mostrarEtapa() {
  const e = ETAPAS[mio.etapa ?? 0];
  $('etapa').textContent = e ? `${e.emoji} Tu planeta tiene ${e.nombre}` : '🌑 Aún no hay vida';
}

// Ventana en vivo
const vista = new Vista($('vivo'), conocer);
let animando = false;

function animar() {
  if (animando) return;
  animando = true;
  requestAnimationFrame(function cuadro(ms) {
    if ($('p-vida').hidden || !mio) { animando = false; return; }
    const pos = vista.dibujar(ms / 1000, mio, apunte && { ...apunte, listo: !recargando });
    if (pos) revisarZonas(pos, ms);
    requestAnimationFrame(cuadro);
  });
}
addEventListener('resize', () => { if (!$('p-vida').hidden) vista.ajustar(); });

// Nombre y color de los vecinos
const pedidos = new Set();
async function conocer(ids) {
  const faltan = ids.filter((id) => !pedidos.has(id));
  if (!faltan.length) return;
  faltan.forEach((id) => pedidos.add(id));
  const { data, error } = await db.from('planets').select('id, name, color').in('id', faltan);
  if (error) { faltan.forEach((id) => pedidos.delete(id)); return; }
  data.forEach((p) => vista.saber(p));
}

// Tarjetas con datos: de a una, y las que llegan mientras tanto esperan su turno
let cola = [], relojTarjeta = null;

function tarjeta(t) {
  if (cola.length < 2) cola.push(t);
  if (!relojTarjeta) siguienteTarjeta();
}
function siguienteTarjeta() {
  const t = cola.shift();
  if (!t) { relojTarjeta = null; return; }
  $('tarjeta-emoji').textContent = t.emoji;
  $('tarjeta-titulo').textContent = t.titulo;
  $('tarjeta-texto').textContent = t.texto;
  $('tarjeta').style.setProperty('--z', t.color);
  $('tarjeta').classList.add('visible');
  relojTarjeta = setTimeout(() => {
    $('tarjeta').classList.remove('visible');
    relojTarjeta = setTimeout(siguienteTarjeta, 400);
  }, 7000);
}
function olvidarTarjetas() {
  clearTimeout(relojTarjeta);
  relojTarjeta = null;
  cola = [];
  misZonas = [];
  vistas = {};
  $('tarjeta').classList.remove('visible');
}

// Mi celular conoce mi posición: detecta solo en qué zona estoy
let misZonas = [], vistas = {};
const turno = {}; // qué dato toca en cada zona
function revisarZonas({ x, y }, ms) {
  const zonas = zonasEn(x, y, vista.cometa);
  for (const id of zonas) {
    if (misZonas.includes(id) || ms - (vistas[id] ?? -1e9) < 20000) continue;
    vistas[id] = ms;
    const z = ZONAS[id], n = (turno[id] = (turno[id] ?? -1) + 1);
    vibrar(60);
    tarjeta({ emoji: z.emoji, titulo: z.nombre, texto: z.datos[n % z.datos.length], color: z.color });
  }
  misZonas = zonas;
}

let sinVerme = 0;
function alRecibirPos(m) {
  vista.recibir(m, performance.now() / 1000);
  if (vista.limites) limites = vista.limites;
  // Si mi planeta ya no viene en la lista, quizá murió y no nos enteramos
  if (!mio || vista.tiene(mio.id)) sinVerme = 0;
  else if (++sinVerme % 12 === 0) ponerseAlDia();
}

let canales = [], cerrando = Promise.resolve();
function cerrarCanales() {
  const viejos = canales.splice(0);
  if (viejos.length) cerrando = Promise.all(viejos.map(cerrar)).catch(() => {});
}

async function abrirCanales() {
  const { id } = mio;
  await entrar();
  cerrarCanales();
  await cerrando; // no se puede reabrir un canal que se está cerrando
  if (!mio || mio.id !== id || mio.record || canales.length) return;
  vista.reiniciar();
  canales.push(oir('orbita', 'pos', alRecibirPos));
  canales.push(oir(`orbita-vida-${id}`, 'life', ({ planet_id, stage }) => {
    if (!mio || mio.record || String(planet_id) !== String(mio.id)) return;
    if (stage !== 0 && !ETAPAS[stage]) return;
    mio.etapa = stage;
    guardar();
    mostrarEtapa();
    vibrar(stage ? [60, 60, 60] : 150);
    const e = ETAPAS[stage];
    if (e) tarjeta({ emoji: e.emoji, titulo: `¡Tu planeta tiene ${e.nombre}!`, texto: e.dato, color: '#6bffa8' });
    else avisar('Tu planeta salió de la zona habitable y perdió la vida', 'malo');
  }));
}

function tic() {
  if (mio && !mio.record) $('reloj').textContent = mss(Math.max(0, (Date.now() - mio.nacido) / 1000));
}
setInterval(tic, 500);

// Desvío: arrastro para apuntar (flecha) y suelto para empujar mi planeta.
const ESPERA = 4000, TIRO_MIN = 25, TIRO_MAX = 120; // ms y px CSS
let apunte = null; // {id, x0, y0, dx, dy}
let recargando = false, relojDesvio;

function cargarDesvio(listo) {
  const barra = $('carga');
  clearTimeout(relojDesvio);
  recargando = !listo;
  $('desvio-texto').textContent = listo ? '🚀 Arrastra desde tu planeta y suelta' : 'Recargando…';
  barra.style.transition = 'none';
  barra.style.width = listo ? '100%' : '0';
  if (listo) return;
  void barra.offsetWidth; // reinicia la animación
  barra.style.transition = `width ${ESPERA}ms linear`;
  barra.style.width = '100%';
  relojDesvio = setTimeout(() => cargarDesvio(true), ESPERA);
}

const vivo = $('vivo');
vivo.addEventListener('pointerdown', (e) => {
  if (apunte) return;
  e.preventDefault();
  try { vivo.setPointerCapture(e.pointerId); } catch { /* da igual */ }
  apunte = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
});
vivo.addEventListener('pointermove', (e) => {
  if (e.pointerId !== apunte?.id) return;
  apunte.dx = e.clientX - apunte.x0;
  apunte.dy = e.clientY - apunte.y0;
});
vivo.addEventListener('pointercancel', (e) => { if (e.pointerId === apunte?.id) apunte = null; });
vivo.addEventListener('pointerup', async (e) => {
  if (e.pointerId !== apunte?.id) return;
  const { dx, dy } = apunte, d = Math.hypot(dx, dy);
  apunte = null;
  if (d < TIRO_MIN || recargando || !mio || mio.record) return;
  cargarDesvio(false);
  vibrar(40);
  const fuerza = Math.min(1, d / TIRO_MAX) / d; // largo final entre 0,2 y 1
  const tiro = { planet_id: mio.id, dx: +(dx * fuerza).toFixed(3), dy: +(dy * fuerza).toFixed(3) };
  if (!await emitir('orbita-impulso', 'impulse', tiro)) {
    cargarDesvio(true);
    avisar('No llegó el impulso. Prueba otra vez.', 'malo', 2500);
  }
});

// ---------- 4. Muerte ----------

function morir(record) {
  if (!mio || mio.record || String(record.planet_id) !== String(mio.id)) return;
  mio.record = record;
  guardar();
  log('murió', record);
  vibrar([200, 100, 200]);
  mostrarFin();
}

function mostrarFin() {
  apunte = null;
  olvidarTarjetas();
  cerrarCanales();
  const { survived_seconds: s, cause } = mio.record;
  $('bola-fin').style.setProperty('--c', mio.color);
  $('fin-texto').textContent = `Tu planeta ${mio.name} vivió ${mss(s)} — ${cause}`;
  $('sabias-texto').textContent = explicar(cause);
  $('sabias').hidden = !$('sabias-texto').textContent;
  $('aviso').className = '';
  ir('p-fin');
}

$('reencarnar').onclick = () => {
  $('nombre').value = mio?.name ?? '';
  if (COLORES.includes(mio?.color)) elegirColor(mio.color);
  mio = null;
  try { localStorage.removeItem(CLAVE); } catch { /* modo privado */ }
  revisarNombre();
  ir('p-crear');
};

// ---------- Tiempo real ----------

const AVISOS = {
  blackhole: ['¡Se abrió un agujero negro! Durará 15 segundos', 'malo'],
  meteors: ['¡Lluvia de meteoritos! Cruza los dedos', 'malo'],
  blessing: ['🌌 Orden cósmico: ahora orbitas en un círculo perfecto', 'bueno'],
};

function alPoder(ev) {
  if (!mio || mio.record) return;
  let aviso = AVISOS[ev.type];
  if (ev.type === 'supernova') {
    aviso = String(ev.planet_id) === String(mio.id)
      ? ['¡Tu planeta explotó en una supernova!', 'malo']
      : ['¡Supernova! Un planeta explotó y lanza escombros', 'malo'];
  }
  if (!aviso) return;
  vibrar(120);
  avisar(...aviso);
}

// Por si la muerte ocurrió mientras el celular estaba desconectado.
async function ponerseAlDia() {
  if (!mio || mio.record) return;
  const { data, error } = await db.from('records').select().eq('planet_id', mio.id).limit(1);
  if (error) return log('no pude revisar records', error.message);
  if (data[0]) morir(data[0]);
}

document.addEventListener('visibilitychange', () => { if (!document.hidden) ponerseAlDia(); });

// ---------- Inicio ----------

try { mio = JSON.parse(localStorage.getItem(CLAVE)); } catch { /* nada guardado */ }
if (mio?.record) mostrarFin();
else if (mio?.id) mostrarVida();
else { mio = null; ir('p-crear'); }

await entrar();
escuchar({ events: alPoder, records: morir }, ponerseAlDia);

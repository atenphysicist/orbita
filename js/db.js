// Conexión única con Supabase.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

export const db = createClient(SUPABASE_URL, SUPABASE_KEY);

const log = (...a) => console.log('[ORBITA]', ...a);
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Sesión anónima; se guarda en el navegador y se reutiliza. Reintenta hasta lograrlo.
let sesion = null;
export function entrar(alFallar = () => {}) {
  return (sesion ??= (async () => {
    for (let i = 0; ; i++) {
      try {
        const { data } = await db.auth.getSession();
        if (data.session) return data.session.user;
        const { data: nuevo, error } = await db.auth.signInAnonymously();
        if (error) throw error;
        log('sesión anónima lista');
        return nuevo.user;
      } catch (err) {
        log('no pude iniciar sesión, reintento', err.message);
        alFallar(err);
        await esperar(Math.min(2000 * 2 ** i, 15000) + Math.random() * 1000);
      }
    }
  })());
}

// Inserta una fila reintentando; devuelve el error final o null.
export async function insertar(tabla, fila, intentos = 3) {
  let error = null;
  for (let i = 0; i < intentos; i++) {
    ({ error } = await db.from(tabla).insert(fila));
    if (!error) return null;
    log(`error al guardar en ${tabla}:`, error.message);
    await esperar(800 * (i + 1));
  }
  return error;
}

// Escucha los INSERT de varias tablas: { planets: fn, events: fn }.
// alConectar se llama en cada (re)conexión, para ponerse al día con lo perdido.
export function escuchar(tablas, alConectar = () => {}) {
  const canal = db.channel('orbita-' + Math.random().toString(36).slice(2));
  for (const [table, fn] of Object.entries(tablas)) {
    canal.on('postgres_changes', { event: 'INSERT', schema: 'public', table }, (m) => fn(m.new));
  }
  canal.subscribe((estado, err) => {
    log('realtime:', estado, err?.message ?? '');
    if (estado === 'SUBSCRIBED') alConectar();
  });
  return canal;
}

// ---------- Broadcast ----------

// Envía un mensaje por HTTP, sin suscribirse al canal: así cada celular recibe
// solo lo suyo y no los mensajes de todos los demás. Devuelve true si se envió.
export async function emitir(canal, evento, datos) {
  try {
    const { data } = await db.auth.getSession();
    const r = await fetch(`${SUPABASE_URL}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${data.session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ messages: [{ topic: canal, event: evento, payload: datos, private: false }] }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return true;
  } catch (err) {
    log(`no pude emitir ${evento}:`, err.message);
    return false;
  }
}

// Escucha un evento de Broadcast. Devuelve el canal, para poder cerrarlo.
export function oir(canal, evento, fn) {
  return db.channel(canal)
    .on('broadcast', { event: evento }, (m) => fn(m.payload ?? {}))
    .subscribe((estado) => log(`broadcast ${canal}:`, estado));
}

export const cerrar = (canal) => db.removeChannel(canal);

// Se une a un canal para enviar mensajes seguidos por el WebSocket.
export function transmisor(canal) {
  let listo = false;
  const c = db.channel(canal).subscribe((estado) => {
    listo = estado === 'SUBSCRIBED';
    log(`transmisor ${canal}:`, estado);
  });
  return (evento, datos) => { if (listo) c.send({ type: 'broadcast', event: evento, payload: datos }); };
}

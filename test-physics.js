// Correr con: node test-physics.js
import { Mundo, velocidadCircular, planetasDePrueba, radioDeMasa, DT, MAX_CUERPOS } from './js/physics.js';

let fallas = 0;
function ok(cond, texto) {
  console.log(`${cond ? 'OK   ' : 'FALLA'} ${texto}`);
  if (!cond) fallas++;
}
const simular = (m, s) => { for (let i = 0, n = Math.round(s / DT); i < n; i++) m.paso(); };

// 1. Órbita circular: 60 s con menos de 1% de error de energía
{
  let peorE = 0, peorR = 0, vivos = 0;
  for (const r of [100, 250, 450]) {
    const m = new Mundo();
    const c = m.agregar({ x: r, y: 0, vx: 0, vy: velocidadCircular(r) });
    const e0 = m.energia();
    for (let i = 0; i < 60 / DT; i++) {
      m.paso();
      peorE = Math.max(peorE, Math.abs((m.energia() - e0) / e0));
      peorR = Math.max(peorR, Math.abs(Math.hypot(c.x, c.y) / r - 1));
    }
    vivos += m.cuerpos.length;
  }
  ok(vivos === 3, 'órbita circular sobrevive 60 s (r=100, 250, 450)');
  ok(peorE < 0.01, `error máximo de energía ${(peorE * 100).toFixed(5)}% < 1%`);
  ok(peorR < 0.01, `variación máxima del radio ${(peorR * 100).toFixed(4)}% < 1%`);
}

// 2. Fusión: conserva masa y momento, radio ∝ masa^(1/3)
{
  const m = new Mundo();
  m.agregar({ x: 300, y: 0, vx: 10, vy: 5, masa: 1 });
  m.agregar({ x: 305, y: 0, vx: -4, vy: 2, masa: 3 });
  m.choques();
  const c = m.cuerpos[0];
  ok(m.cuerpos.length === 1 && m.eventos[0].tipo === 'fusion' && m.eventos[0].en === c, 'dos planetas que chocan se fusionan');
  ok(c.masa === 4 && Math.abs(c.vx * 4 + 2) < 1e-9 && Math.abs(c.vy * 4 - 11) < 1e-9, 'la fusión conserva masa y momento');
  ok(Math.abs(c.r - radioDeMasa(4)) < 1e-9, 'el radio crece como masa^(1/3)');
}

// 3. Caída al sol y escape
{
  const m = new Mundo();
  m.agregar({ x: 300, y: 0, vx: 0, vy: 0 });
  simular(m, 20);
  ok(m.cuerpos.length === 0 && m.eventos[0]?.tipo === 'sol', 'soltado en reposo cae al sol');
  const n = new Mundo();
  n.agregar({ x: 300, y: 0, vx: 0, vy: 400 });
  simular(n, 30);
  ok(n.cuerpos.length === 0 && n.eventos[0]?.tipo === 'escape', 'lanzado muy rápido escapa al vacío');
}

// 4. Los 6 de prueba no chocan en 10 minutos
{
  const m = new Mundo();
  planetasDePrueba().forEach((p) => m.agregar(p));
  let rMax = 0;
  for (let i = 0; i < 600 / DT; i++) {
    m.paso();
    for (const c of m.cuerpos) rMax = Math.max(rMax, Math.hypot(c.x, c.y) + c.r);
  }
  ok(m.cuerpos.length === 6 && m.eventos.length === 0, 'los 6 planetas de prueba siguen vivos tras 10 min');
  ok(rMax < 500, `siempre dentro de la pantalla (r máx ${rMax.toFixed(0)})`);
}

// 5. Límites
{
  const m = new Mundo();
  for (let i = 0; i < MAX_CUERPOS + 5; i++) m.agregar({ x: 100 + i * 20, y: 0, vx: 0, vy: 0 });
  ok(m.cuerpos.length === MAX_CUERPOS, `nunca hay más de ${MAX_CUERPOS} cuerpos`);
  ok(new Mundo().agregar({ x: 'hola', y: 0, vx: 0, vy: 0 }) === null, 'rechaza datos inválidos');
}

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodo OK');
process.exit(fallas ? 1 : 0);

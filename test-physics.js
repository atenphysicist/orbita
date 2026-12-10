// Correr con: node test-physics.js
import { Mundo, velocidadCircular, planetasDePrueba, radioDeMasa, DT, MAX_CUERPOS, trayectoria } from './js/physics.js';
import { avanzarVida, explicar } from './js/vida.js';
import { zonasEn, posicionCometa, NEBULOSA, ZONAS } from './js/zonas.js';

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

// 6. El pronóstico coincide con la simulación
{
  let malos = 0, total = 0;
  const cuenta = {};
  for (let i = 0; i < 300; i++) {
    const a = i * 2.4, b = i * 1.7, r = 100 + (i * 37) % 380, v = (i * 53) % 300;
    const c = [r * Math.cos(a), r * Math.sin(a), v * Math.cos(b), v * Math.sin(b)];
    const limites = { x: 667, y: 500 };
    const p = trayectoria(...c, limites).destino;
    const m = new Mundo();
    m.limites = limites;
    m.agregar({ x: c[0], y: c[1], vx: c[2], vy: c[3] });
    for (let k = 0; k < 150 * 120 && m.cuerpos.length; k++) m.paso();
    const real = m.eventos[0]?.tipo ?? 'orbita';
    cuenta[p] = (cuenta[p] ?? 0) + 1;
    total++;
    if (p !== real) malos++;
  }
  ok(malos <= total * 0.02, `pronóstico acierta ${total - malos}/${total} ${JSON.stringify(cuenta)}`);
  ok(trayectoria(250, 0, 0, velocidadCircular(250)).pts.length > 300, 'trayectoria predicha de una vuelta');
}

// 6b. Salir de la pantalla mata al instante, menos a las rocas
{
  const m = new Mundo();
  m.limites = { x: 800, y: 500 };
  m.agregar({ x: 0, y: 490, vx: 0, vy: 300 });
  m.agregar({ x: 900, y: 0, vx: 0, vy: 0, masa: 0.1, escombro: true });
  simular(m, 0.2);
  ok(m.eventos.length === 1 && m.eventos[0].tipo === 'escape' && m.cuerpos.length === 1, 'salir de la pantalla mata al planeta, no a las rocas');
}

// 7. Poderes
{
  const m = new Mundo();
  planetasDePrueba().forEach((p) => m.agregar(p));
  const antes = m.cuerpos.map((c) => [c, c.vx, c.vy]);
  m.supernova(m.cuerpos[2]);
  ok(m.eventos[0].tipo === 'supernova' && m.cuerpos.filter((c) => c.escombro).length === 14, 'supernova: muere y deja escombros');
  ok(antes.some(([c, x, y]) => !c.muerto && Math.hypot(c.vx - x, c.vy - y) > 5), 'supernova: empuja a los vecinos');
  simular(m, 10);
  ok(!m.cuerpos.some((c) => c.escombro), 'los escombros desaparecen solos');

  const g = new Mundo();
  g.agregar({ x: 260, y: 0, vx: 0, vy: 0 });
  g.abrirAgujero(300, 0);
  simular(g, 3);
  ok(g.eventos[0]?.tipo === 'agujero', 'agujero negro: se traga lo cercano');
  simular(g, 13);
  ok(g.agujeros.length === 0, 'agujero negro: se cierra a los 15 s');

  for (const n of [1, 6, 11, 40]) {
    const b = new Mundo();
    b.limites = { x: 667, y: 500 };
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = 100 + (i * 61) % 390;
      b.agregar({ x: r * Math.cos(a), y: r * Math.sin(a), vx: i % 2 ? 90 : -60, vy: i * 5 });
    }
    b.meteorito(0, 900);
    b.ordenar();
    ok(b.cuerpos.some((c) => c.meteorito), `orden cósmico (${n}): solo reordena, no borra rocas`);
    b.quitar((c) => c.meteorito);
    simular(b, 30);
    ok(b.cuerpos.length === n, `orden cósmico (${n}): nadie muere en 30 s`);
  }

  const l = new Mundo();
  for (let i = 0; i < MAX_CUERPOS; i++) l.agregar({ x: 100 + i * 20, y: 0, vx: 0, vy: 0 });
  ok(l.agregar({ x: 1, y: 900, vx: 0, vy: 0, masa: 0.1, escombro: true }) === null && l.eventos.length === 0, 'un escombro nunca saca a un planeta');
}

// 8. Zona habitable
{
  const c = { x: 250, y: 0 }, cambios = [];
  const pasar = (s) => { for (let i = 0; i < s * 60; i++) { const e = avanzarVida(c, 1 / 60); if (e !== null) cambios.push(e); } };
  pasar(9); ok(cambios.length === 0, 'vida: nada antes de 10 s');
  pasar(2); c.x = 400; pasar(3); ok(cambios.join() === '1', 'vida: agua a los 10 s, y salir un rato no la borra');
  c.x = 250; pasar(45); ok(cambios.join() === '1,2,3,4', 'vida: llega hasta animales');
  c.x = 400; pasar(10); ok(cambios.join() === '1,2,3,4,0' && c.vida.t === 0, 'vida: se pierde si sale mucho rato');
}

// 9. Toda causa de muerte tiene explicación
ok(['cayó al sol', 'Se perdió en el espacio', 'explotó en una supernova', 'se lo tragó un agujero negro',
  'se fusionó con otro planeta', 'el cosmos se llenó y salió el más antiguo'].every((c) => explicar(c))
  && new Set(['cayó al sol', 'se fusionó con Girasol'].map(explicar)).size === 2, 'cada muerte tiene su explicación');

// 10. Zonas del viaje cósmico
{
  ok(zonasEn(220, 0).join() === 'habitable' && zonasEn(0, 365).join() === 'asteroides'
    && zonasEn(NEBULOSA.x, NEBULOSA.y).join() === 'nebulosa' && zonasEn(300, 0).length === 0
    && zonasEn(300, 0, { x: 310, y: 0 }).join() === 'cometa', 'zonas: detecta las cuatro');
  ok(!posicionCometa(5) && posicionCometa(15) && !posicionCometa(25) && posicionCometa(45), 'cometa: cruza cada 30 s');
  ok(Object.values(ZONAS).every((z) => z.datos.length === 3), 'cada zona tiene sus datos');
}

console.log(fallas ? `\n${fallas} prueba(s) fallaron` : '\nTodo OK');
process.exit(fallas ? 1 : 0);

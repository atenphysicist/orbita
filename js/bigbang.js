// Intro de 4 s: un punto que explota en luz y forma las estrellas.
const DURA = 4, EXPLOTA = 1.2, TAU = Math.PI * 2;

// destinos: [{x, y, r, color}] en píxeles de un lienzo de W x H (las estrellas reales del fondo).
export function bigBang(destinos, W, H) {
  const capa = document.getElementById('bigbang');
  if (!capa) return;
  const lienzo = document.getElementById('bigbang-lienzo');
  lienzo.width = W;
  lienzo.height = H;
  const g = lienzo.getContext('2d');
  const cx = W / 2, cy = H / 2, lado = Math.max(W, H);
  const colores = ['#ffffff', '#cfe0ff', '#ffe0a8', '#ffb56b', '#c9a6ff'];
  const chispas = [...destinos];
  while (chispas.length < 320) {
    chispas.push({ x: Math.random() * W, y: Math.random() * H, r: W / 1400 + Math.random() * W / 900, color: colores[chispas.length % 5] });
  }

  let inicio = null, listo = false;
  function terminar() {
    listo = true;
    capa.remove();
  }
  capa.addEventListener('pointerdown', terminar); // un toque la salta
  setTimeout(terminar, 8000);                     // pase lo que pase, se quita

  function resplandor(r, alfa) {
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, `rgba(255,255,255,${alfa})`);
    gr.addColorStop(0.25, `rgba(255,225,160,${alfa * 0.7})`);
    gr.addColorStop(0.6, `rgba(190,110,255,${alfa * 0.25})`);
    gr.addColorStop(1, 'rgba(80,40,180,0)');
    g.fillStyle = gr;
    g.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  function cuadro(ms) {
    if (listo) return;
    inicio ??= ms;
    const t = (ms - inicio) / 1000;
    if (t >= DURA) { terminar(); return; }
    g.globalAlpha = 1;
    g.clearRect(0, 0, W, H);

    if (t < EXPLOTA) {
      // Un punto que late cada vez más
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      const k = t / EXPLOTA;
      resplandor(lado * (0.015 + 0.03 * k * k) * (1 + 0.2 * Math.sin(t * 30 * k)), 0.4 + 0.6 * k);
    } else {
      const k = (t - EXPLOTA) / (DURA - EXPLOTA); // 0..1
      const sale = 1 - (1 - k) ** 4;              // explosivo y luego frena
      // La oscuridad se abre y deja ver el cosmos
      g.globalAlpha = Math.min(1, (1 - k) * 1.6);
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
      resplandor(lado * (0.1 + 0.8 * sale), (1 - k) ** 2);
      for (const c of chispas) {
        const x = cx + (c.x - cx) * sale, y = cy + (c.y - cy) * sale;
        const cola = 0.09 * (1 - k) ** 2;
        g.strokeStyle = g.fillStyle = c.color;
        g.lineWidth = c.r * 1.4;
        if (cola > 0.004) {
          g.beginPath();
          g.moveTo(x - (c.x - cx) * cola, y - (c.y - cy) * cola);
          g.lineTo(x, y);
          g.stroke();
        }
        g.beginPath(); g.arc(x, y, c.r, 0, TAU); g.fill();
      }
      const blanco = 1 - (t - EXPLOTA) / 0.5; // fogonazo
      if (blanco > 0) {
        g.globalAlpha = blanco;
        g.fillStyle = '#fff';
        g.fillRect(0, 0, W, H);
      }
    }
    requestAnimationFrame(cuadro);
  }
  requestAnimationFrame(cuadro);
}

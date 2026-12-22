// Zoom sur l'aperçu, en plein écran. L'aperçu basse définition s'affiche tout de suite ;
// une version plus nette est calculée une seule fois par ouverture, puis remplace la première.

const NET = 1800;      // agrandissement maximal : petit côté de l'affiche, en px d'écran (texte de 10 px de maquette ≈ 16 px)
const START = 2.5;     // premier agrandissement, par rapport à la feuille entière
const STEP = 1.5, PAD = 16, TAP = 8;

// ui : { box: <dialog>, stage, canvas, out, minus, plus, fit, close, status }
// render(canvas) : dessine la version nette (promesse), ou lève une erreur
export function createZoom(ui, { render }) {
  const { box, stage, canvas } = ui, fingers = new Map();
  let s = 1, x = 0, y = 0, w = 0, h = 0, max = 4, run = 0, moved = false, tap = null, pinched = false;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function measure() {   // feuille entière, centrée
    const W = stage.clientWidth, H = stage.clientHeight, ar = canvas.width / canvas.height;
    w = Math.max(1, Math.min(W - 2 * PAD, (H - 2 * PAD) * ar)); h = w / ar;
    max = Math.max(3, NET / Math.min(w, h));
    canvas.style.width = w + "px"; canvas.style.height = h + "px";
  }
  function draw(smooth = false) {
    const W = stage.clientWidth, H = stage.clientHeight;
    s = clamp(s, 1, max);
    // plus petite que l'écran : centrée ; plus grande : on ne la perd jamais de vue
    const hold = (v, size, room) => size <= room - 2 * PAD ? (room - size) / 2 : clamp(v, room - PAD - size, PAD);
    x = hold(x, w * s, W); y = hold(y, h * s, H);
    canvas.classList.toggle("smooth", smooth);
    canvas.style.transform = `translate(${x}px,${y}px) scale(${s})`;
    stage.classList.toggle("in", s > 1.001);
    ui.out.textContent = Math.round(s * 100) + " %";
    // aria-disabled plutôt que disabled : le bouton garde le focus au clavier quand on atteint la limite
    for (const [b, off] of [[ui.minus, s <= 1.001], [ui.fit, s <= 1.001], [ui.plus, s >= max - .001]]) b.setAttribute("aria-disabled", off);
  }
  // agrandit en gardant sous le doigt (ou la souris) le même point de l'affiche ; px, py : dans la scène
  function zoomTo(n, px = stage.clientWidth / 2, py = stage.clientHeight / 2, smooth = false) {
    n = clamp(n, 1, max);
    x = px - (px - x) * n / s; y = py - (py - y) * n / s; s = n; draw(smooth);
  }
  const local = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const toggle = (px, py) => zoomTo(s > 1.001 ? 1 : START, px, py, true);

  stage.addEventListener("wheel", e => {
    e.preventDefault();
    const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
    zoomTo(s * Math.exp(-clamp(d, -120, 120) * (e.ctrlKey ? .01 : .0025)), ...local(e));
  }, { passive: false });
  stage.addEventListener("pointerdown", e => {
    if (e.button) return;
    stage.setPointerCapture(e.pointerId);
    if (!fingers.size) { moved = pinched = false; }
    fingers.set(e.pointerId, { p: local(e), from: local(e) });
    if (fingers.size > 1) pinched = true;
  });
  stage.addEventListener("pointermove", e => {
    const f = fingers.get(e.pointerId); if (!f) return;
    const p = local(e);
    if (fingers.size === 1) {
      if (!moved && !pinched && Math.hypot(p[0] - f.from[0], p[1] - f.from[1]) < TAP) return;
      moved = true; stage.classList.add("drag");
      x += p[0] - f.p[0]; y += p[1] - f.p[1]; f.p = p; draw();
    } else if (fingers.size === 2) {
      const o = [...fingers.values()].find(v => v !== f).p;
      const mid = a => [(a[0] + o[0]) / 2, (a[1] + o[1]) / 2], gap = a => Math.max(1, Math.hypot(a[0] - o[0], a[1] - o[1]));
      const a = mid(f.p), b = mid(p), n = s * gap(p) / gap(f.p);
      x += b[0] - a[0]; y += b[1] - a[1]; f.p = p; zoomTo(n, ...b);
    }
  });
  const up = e => {
    if (!fingers.delete(e.pointerId) || fingers.size) return;
    stage.classList.remove("drag");
    if (e.type !== "pointerup" || moved || pinched) { tap = null; return; }
    const [px, py] = local(e), now = e.timeStamp;
    if (e.pointerType === "mouse") {   // souris : un clic ; le second clic d'un double-clic ne défait pas le premier
      if (!tap || now - tap.t > 350) { toggle(px, py); tap = { t: now }; } else tap = null;
    } else if (tap && now - tap.t < 350 && Math.hypot(px - tap.px, py - tap.py) < 40) { tap = null; toggle(px, py); }   // doigt : deux touches
    else tap = { t: now, px, py };
  };
  stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);

  ui.plus.addEventListener("click", () => zoomTo(s * STEP, undefined, undefined, true));
  ui.minus.addEventListener("click", () => zoomTo(s / STEP, undefined, undefined, true));
  ui.fit.addEventListener("click", () => zoomTo(1, undefined, undefined, true));
  ui.close.addEventListener("click", () => box.close());
  box.addEventListener("keydown", e => {
    e.stopPropagation();   // les raccourcis de l'éditeur (Ctrl+Z…) ne s'appliquent pas derrière le zoom
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const d = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (d) { x += d[0] * 80; y += d[1] * 80; draw(); }
    else if (e.key === "+" || e.key === "=") zoomTo(s * STEP);
    else if (e.key === "-") zoomTo(s / STEP);
    else if (e.key === "0") zoomTo(1);
    else return;
    e.preventDefault();
  });
  window.addEventListener("resize", () => {   // même point de l'affiche au centre
    if (!box.open) return;
    const u = (stage.clientWidth / 2 - x) / (w * s), v = (stage.clientHeight / 2 - y) / (h * s), wide = w * s;
    measure(); s = clamp(s > 1.001 ? wide / w : 1, 1, max);
    x = stage.clientWidth / 2 - u * w * s; y = stage.clientHeight / 2 - v * h * s; draw();
  });
  box.addEventListener("close", () => {
    run++; fingers.clear(); tap = null; stage.classList.remove("drag");
    canvas.width = canvas.height = 0;   // libère la mémoire (téléphone)
  });

  const copy = src => { canvas.width = src.width; canvas.height = src.height; canvas.getContext("2d").drawImage(src, 0, 0); };
  async function sharpen() {
    const id = ++run, off = document.createElement("canvas");
    ui.status.textContent = "Version plus nette en cours…";
    await new Promise(r => setTimeout(r, 60));   // l'aperçu s'affiche avant le calcul
    try {
      if (id !== run) return;
      await render(off);
      if (id !== run) return;
      copy(off); ui.status.textContent = "";
    } catch (e) { console.warn("Zoom net non calculé", e); if (id === run) ui.status.textContent = "Version nette indisponible : aperçu agrandi."; }
    finally { off.width = off.height = 0; }
  }
  return {
    // src : canvas de l'aperçu ; u, v : point de l'affiche à agrandir (0 à 1)
    open(src, u = .5, v = .5) {
      if (!src.width || box.open) return;
      copy(src); box.showModal(); measure();
      s = Math.min(START, max); x = stage.clientWidth / 2 - u * w * s; y = stage.clientHeight / 2 - v * h * s;
      draw(); sharpen();
    },
    // l'aperçu vient d'être recalculé (altitudes arrivées…) : même cadrage, nouvelle image
    refresh(src) { if (box.open) { copy(src); sharpen(); } },
  };
}

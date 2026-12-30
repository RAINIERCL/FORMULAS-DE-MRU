import { renderLatex } from '../utils/latex.js';

/**
 * Single-Formula Middle-School Post-Run MRU Analysis & Classroom Projector Mode ("Modo Proyectar · Cañón").
 *
 * Designed for 2º y 3º de secundaria students to actually READ and DECIPHER the graph in class:
 *   - Displays ONLY the ONE chosen formula & graph:
 *       'd' -> d(t) Distancia: d = v · t  (Proporción directa · recta / tramos rectos con pendiente = v)
 *       'v' -> v(t) Velocidad: v = 200/t  (Distancia fija 200 m · Proporción inversa · hipérbola)
 *       't' -> t(v) Tiempo:    t = 200/v  (Distancia fija 200 m · Proporción inversa · hipérbola)
 *   - Consolidates rapid speed-stepping clicks into at most 6 clean, decipherable lettered tramos (A, B, C...).
 *   - ZERO label soup covering the line: crisp unobstructed segments, tight textbook graph-paper axes,
 *     compact letter circles (A, B, C...), and ONE spotlighted slope triangle (Δt, Δd) on click/selection.
 *   - Classroom "Modo Reto (Ocultar respuestas)" hides velocities/answers so students calculate them from the graph!
 */
const SECTOR_PALETTE_LIGHT = [
  '#0284c7', // Tramo A: Deep Azure
  '#d97706', // Tramo B: Rich Amber
  '#059669', // Tramo C: Deep Emerald
  '#ea580c', // Tramo D: Vivid Orange
  '#db2777', // Tramo E: Vivid Rose
  '#7c3aed', // Tramo F: Deep Violet
];

const SECTOR_PALETTE_DARK = [
  '#38bdf8', // Tramo A: Bright Cyan
  '#fbbf24', // Tramo B: Bright Amber
  '#34d399', // Tramo C: Bright Emerald
  '#fb923c', // Tramo D: Bright Orange
  '#f472b6', // Tramo E: Bright Rose
  '#a78bfa', // Tramo F: Bright Violet
];

const TRAMO_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const INVERSE_REF_DIST_M = 200;

const FORMULA_CONFIG = {
  d: {
    eyebrow: 'FÓRMULA DE DISTANCIA · PROPORCIÓN DIRECTA',
    title: 'GRÁFICA DE DISTANCIA vs. TIEMPO',
    graphTitle: 'Distancia vs. Tiempo',
    shortLatex: 'd = v \\cdot t',
    zoomHint:
      'Toca cualquier tramo (A, B, C...) para ver su triángulo de pendiente (Δd entre Δt = velocidad). Activa "Modo Reto" para que los alumnos la calculen.',
  },
  v: {
    eyebrow: 'FÓRMULA DE VELOCIDAD · PROPORCIÓN INVERSA (200 m FIJOS)',
    title: 'GRÁFICA DE VELOCIDAD vs. TIEMPO',
    graphTitle: 'Velocidad vs. Tiempo (200 m fijos)',
    shortLatex: 'v = \\frac{200\\,\\text{m}}{t}',
    zoomHint:
      'Para recorrer siempre los mismos 200 m, al bajar el tiempo disponible la velocidad sube: si el tiempo baja a la mitad, necesitas el doble de velocidad.',
  },
  t: {
    eyebrow: 'FÓRMULA DE TIEMPO · PROPORCIÓN INVERSA (200 m FIJOS)',
    title: 'GRÁFICA DE TIEMPO vs. VELOCIDAD',
    graphTitle: 'Tiempo vs. Velocidad (200 m fijos)',
    shortLatex: 't = \\frac{200\\,\\text{m}}{v}',
    zoomHint:
      'Para recorrer siempre los mismos 200 m, al subir la velocidad el tiempo baja: si duplicas la velocidad, tardas exactamente la mitad de tiempo.',
  },
};

function getThemeColors(isLight) {
  if (isLight) {
    return {
      bg: '#ffffff',
      grid: '#cbd5e1',
      gridMinor: '#eef2f6',
      axis: '#020617',
      tickText: '#000000',
      titleD: '#0369a1',
      titleV: '#b45309',
      titleT: '#047857',
      curveD: '#0284c7',
      curveV: '#d97706',
      curveT: '#059669',
      areaD: 'rgba(2, 132, 199, 0.10)',
      constBg: '#f8fafc',
      constBorder: '#0284c7',
      constText: '#0f172a',
      badgeBg: 'rgba(255, 255, 255, 0.97)',
      badgeText: '#0f172a',
      dotStroke: '#ffffff',
      crosshair: '#0f172a',
      rectTextBg: 'rgba(255, 255, 255, 0.94)',
      rectText: '#0f172a',
      texD: '#0369a1',
      texV: '#b45309',
      texT: '#047857',
      texConst: '#be185d',
      policeCurve: '#dc2626',
      policeArea: 'rgba(220, 38, 38, 0.07)',
      catchAccent: '#b91c1c',
      texPolice: '#dc2626',
    };
  }
  return {
    bg: '#081020',
    grid: 'rgba(148, 163, 184, 0.28)',
    gridMinor: 'rgba(148, 163, 184, 0.11)',
    axis: '#ffffff',
    tickText: '#ffffff',
    titleD: '#38bdf8',
    titleV: '#fbbf24',
    titleT: '#34d399',
    curveD: '#38bdf8',
    curveV: '#fbbf24',
    curveT: '#34d399',
    areaD: 'rgba(56, 189, 248, 0.13)',
    constBg: 'rgba(15, 23, 42, 0.92)',
    constBorder: '#38bdf8',
    constText: '#f8fafc',
    badgeBg: 'rgba(15, 23, 42, 0.95)',
    badgeText: '#ffffff',
    dotStroke: '#081020',
    crosshair: '#ffffff',
    rectTextBg: 'rgba(8, 16, 32, 0.92)',
    rectText: '#ffffff',
    texD: '#38bdf8',
    texV: '#fbbf24',
    texT: '#34d399',
    texConst: '#f472b6',
    policeCurve: '#f87171',
    policeArea: 'rgba(248, 113, 113, 0.10)',
    catchAccent: '#fde047',
    texPolice: '#f87171',
  };
}

function getSectorColor(sectorIndex, isLight = false) {
  const palette = isLight ? SECTOR_PALETTE_LIGHT : SECTOR_PALETTE_DARK;
  return palette[(Math.max(1, sectorIndex) - 1) % palette.length];
}

function fmtCleanNum(n) {
  if (!Number.isFinite(n)) return '0';
  return Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1);
}

/**
 * Computes a tight, textbook-clean axis scale with human-friendly round tick intervals
 * (e.g. 165 s -> step 20 s, max 180 s instead of wasting space up to 250 s!).
 */
function computeNiceAxis(rawMax, minTicks = 5, maxTicks = 8) {
  const safeMax = Math.max(1, rawMax * 1.03);
  const niceMultipliers = [1, 1.5, 2, 2.5, 3, 4, 5, 10];
  let best = null;

  for (let exp = -1; exp <= 6; exp++) {
    const base = Math.pow(10, exp);
    for (const m of niceMultipliers) {
      const step = m * base;
      if (step < 1) continue;
      // Avoid ugly steps like 1500 or 3000 when cleaner ones exist; keep 1,2,2.5,5,10,15,20,25,30,50...
      if (exp >= 2 && (m === 1.5 || m === 3 || m === 4)) continue;
      const count = Math.ceil(safeMax / step);
      if (count >= minTicks && count <= maxTicks) {
        const upper = count * step;
        const waste = (upper - rawMax) / Math.max(1, upper);
        if (!best || waste < best.waste) {
          best = { step, count, max: upper, waste };
        }
      }
    }
  }

  if (best) return best;

  // Fallback
  const rawStep = safeMax / 6;
  const pow10 = Math.pow(10, Math.floor(Math.log10(Math.max(1, rawStep))));
  const step = Math.max(1, Math.ceil(rawStep / pow10) * pow10);
  const count = Math.max(4, Math.ceil(safeMax / step));
  return { step, count, max: count * step, waste: 0 };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function rectsOverlap(a, b, gap = 6) {
  return !(
    a.x + a.w + gap <= b.x ||
    b.x + b.w + gap <= a.x ||
    a.y + a.h + gap <= b.y ||
    b.y + b.h + gap <= a.y
  );
}

/**
 * Places coordinate callout badges with guaranteed non-overlapping positions (used for inverse
 * hyperbola graphs with <= 6 discrete points and single-speed direct lines with <= 4 points).
 */
function drawNonOverlappingBadges(ctx, items, bounds, palette, isExpanded, reservedBoxes = []) {
  const fontSize = isExpanded ? 16.5 : 13;
  const padX = isExpanded ? 10 : 8;
  const padY = isExpanded ? 5.5 : 4;
  const boxH = fontSize + padY * 2;
  ctx.font = `800 ${fontSize}px "JetBrains Mono", monospace`;

  const placed = reservedBoxes.filter(Boolean).slice();

  for (const item of items) {
    const textW = ctx.measureText(item.label).width;
    const boxW = Math.ceil(textW + padX * 2);

    const d1 = isExpanded ? 14 : 11;
    const d2 = isExpanded ? 34 : 26;
    const candidates = [
      { x: item.px + d1, y: item.py - boxH - d1 * 0.6 },
      { x: item.px + d1, y: item.py - boxH * 0.5 },
      { x: item.px - boxW - d1, y: item.py - boxH - d1 * 0.6 },
      { x: item.px + d1, y: item.py + d1 * 0.7 },
      { x: item.px - boxW - d1, y: item.py + d1 * 0.7 },
      { x: item.px + d2, y: item.py - boxH - d2 * 0.7 },
      { x: item.px + d2, y: item.py + d2 * 0.6 },
      { x: item.px - boxW * 0.5, y: item.py - boxH - d2 },
    ];

    let chosen = null;
    for (const c of candidates) {
      const clampedX = Math.max(bounds.left + 6, Math.min(bounds.right - boxW - 6, c.x));
      const clampedY = Math.max(bounds.top + 6, Math.min(bounds.bottom - boxH - 6, c.y));
      const box = { x: clampedX, y: clampedY, w: boxW, h: boxH };
      if (!placed.some((p) => rectsOverlap(box, p, isExpanded ? 8 : 5))) {
        chosen = box;
        break;
      }
    }

    if (!chosen) continue; // Better to omit an unplaceable label than overlap and ruin readability!
    placed.push(chosen);

    const cx = Math.max(chosen.x, Math.min(chosen.x + chosen.w, item.px));
    const cy = Math.max(chosen.y, Math.min(chosen.y + chosen.h, item.py));
    const dist = Math.hypot(cx - item.px, cy - item.py);
    if (dist > 7) {
      ctx.save();
      ctx.strokeStyle = item.color;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = isExpanded ? 2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(item.px, item.py);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    drawRoundedRect(ctx, chosen.x, chosen.y, chosen.w, chosen.h, isExpanded ? 8 : 6);
    ctx.fillStyle = palette.badgeBg;
    ctx.fill();
    ctx.lineWidth = item.isSelected ? (isExpanded ? 3 : 2.4) : (isExpanded ? 2 : 1.5);
    ctx.strokeStyle = item.color;
    ctx.stroke();

    ctx.font = `800 ${fontSize}px "JetBrains Mono", monospace`;
    ctx.fillStyle = palette.badgeText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label, chosen.x + chosen.w * 0.5, chosen.y + chosen.h * 0.5 + 0.5);
    ctx.restore();
  }
}

function drawTopCalloutBox(ctx, text, xLeft, yTop, accentColor, palette, isExpanded) {
  const fontSize = isExpanded ? 16.5 : 13;
  ctx.save();
  ctx.font = `800 ${fontSize}px "JetBrains Mono", monospace`;
  const textW = ctx.measureText(text).width;
  const padX = isExpanded ? 14 : 10;
  const padY = isExpanded ? 8 : 6;
  const w = Math.ceil(textW + padX * 2);
  const h = fontSize + padY * 2;

  drawRoundedRect(ctx, xLeft, yTop, w, h, 8);
  ctx.fillStyle = palette.badgeBg;
  ctx.fill();
  ctx.lineWidth = isExpanded ? 2.4 : 1.8;
  ctx.strokeStyle = accentColor;
  ctx.stroke();

  ctx.fillStyle = palette.badgeText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, xLeft + w * 0.5, yTop + h * 0.5 + 0.5);
  ctx.restore();

  return { x: xLeft, y: yTop, w, h };
}

function drawConstantBanner(ctx, text, xRight, yTop, palette, isExpanded) {
  const fontSize = isExpanded ? 16 : 13;
  ctx.save();
  ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", "Inter", -apple-system, sans-serif`;
  const textW = ctx.measureText(text).width;
  const padX = isExpanded ? 13 : 10;
  const padY = isExpanded ? 7 : 5.5;
  const w = Math.ceil(textW + padX * 2);
  const h = fontSize + padY * 2;
  const x = xRight - w;
  const y = yTop;

  drawRoundedRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = palette.constBg;
  ctx.fill();
  ctx.lineWidth = isExpanded ? 2 : 1.5;
  ctx.strokeStyle = palette.constBorder;
  ctx.stroke();

  ctx.fillStyle = palette.constText;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w * 0.5, y + h * 0.5 + 0.5);
  ctx.restore();

  return { x, y, w, h };
}

/**
 * Draws a compact letter circle ('A', 'B', 'C'...) cleanly beside a segment midpoint
 * so the student can refer to each tramo without covering the graph line!
 */
function drawTramoLetterCircle(ctx, x, y, letter, color, isSelected, palette, isExpanded) {
  const r = isSelected ? (isExpanded ? 17 : 13.5) : (isExpanded ? 14 : 11);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = isSelected ? color : palette.badgeBg;
  ctx.fill();
  ctx.lineWidth = isSelected ? (isExpanded ? 3 : 2.4) : (isExpanded ? 2.4 : 2);
  ctx.strokeStyle = color;
  ctx.stroke();

  ctx.font = `800 ${isExpanded ? 15 : 12}px "JetBrains Mono", monospace`;
  ctx.fillStyle = isSelected ? '#ffffff' : color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, x, y + 0.5);
  ctx.restore();
}

export function createPostRunAnalysisModal() {
  const overlayEl = document.getElementById('mru-result-overlay');
  const cardEl = overlayEl?.querySelector('.mru-analysis-card');
  const elEyebrow = document.getElementById('mru-analysis-eyebrow');
  const elTitle = document.getElementById('mru-result-title');
  const elSubtitle = document.getElementById('mru-result-subtitle');
  const elHeroFormula = document.getElementById('mru-analysis-hero-formula');

  const elGraphTitle = document.getElementById('mru-single-graph-title');
  const elGraphEq = document.getElementById('mru-single-graph-eq');
  const mainCanvas = document.getElementById('mru-analysis-canvas-main');
  const inlineSectorChipsEl = document.getElementById('mru-inline-sector-chips');
  const scrubberWrap = document.getElementById('mru-analysis-scrubber-bar');
  const scrubberInput = document.getElementById('mru-analysis-scrubber');
  const scrubberReadout = document.getElementById('mru-analysis-scrub-readout');

  const elTableHeading = document.getElementById('mru-table-heading');
  const elTableHint = document.getElementById('mru-table-hint');
  const elSectorTable = document.getElementById('mru-analysis-sectors');
  const elSimpleLessons = document.getElementById('mru-simple-lessons');

  const btnInlineQuiz = document.getElementById('btn-mru-inline-quiz');
  const btnInlineTheme = document.getElementById('btn-mru-inline-theme');
  const btnExpandGraph = document.getElementById('btn-mru-expand-primary');
  const btnExpandInline = document.getElementById('btn-mru-expand-inline');
  const btnNext = document.getElementById('btn-mru-next');
  const btnRetry = document.getElementById('btn-mru-retry');

  // Classroom Fullscreen Projector Mode ("Modo Proyectar · Cañón")
  const zoomOverlayEl = document.getElementById('mru-graph-zoom-overlay');
  const zoomCardEl = document.getElementById('mru-zoom-card');
  const zoomCanvas = document.getElementById('mru-zoom-canvas');
  const zoomTitleEl = document.getElementById('mru-zoom-title');
  const zoomEqEl = document.getElementById('mru-zoom-eq');
  const zoomHintEl = document.getElementById('mru-zoom-hint');
  const zoomScrubberWrap = document.getElementById('mru-zoom-scrubber-wrap');
  const zoomScrubberInput = document.getElementById('mru-zoom-scrubber');
  const zoomScrubberReadout = document.getElementById('mru-zoom-scrub-readout');
  const zoomSectorChipsEl = document.getElementById('mru-zoom-sector-chips');
  const btnZoomQuiz = document.getElementById('btn-mru-zoom-quiz');
  const btnZoomTheme = document.getElementById('btn-mru-zoom-theme');
  const btnZoomFullscreen = document.getElementById('btn-mru-zoom-fullscreen');
  const btnZoomClose = document.getElementById('btn-mru-zoom-close');

  // Inline + Projector zoom/pin toolbar controls
  const zoomToolbars = {
    main: {
      btnIn: document.getElementById('btn-mru-g-zoom-in'),
      btnOut: document.getElementById('btn-mru-g-zoom-out'),
      btnReset: document.getElementById('btn-mru-g-zoom-reset'),
      btnClearPins: document.getElementById('btn-mru-g-pins-clear'),
      readoutEl: document.getElementById('mru-g-coord-readout'),
    },
    zoom: {
      btnIn: document.getElementById('btn-mru-z-zoom-in'),
      btnOut: document.getElementById('btn-mru-z-zoom-out'),
      btnReset: document.getElementById('btn-mru-z-zoom-reset'),
      btnClearPins: document.getElementById('btn-mru-z-pins-clear'),
      readoutEl: document.getElementById('mru-z-coord-readout'),
    },
  };

  let currentSummary = null;
  let activeFocus = 'd'; // 'd' | 'v' | 't'
  let selectedSectorIdx = -1;
  let scrubTimeS = 0;
  let isZoomOpen = false;
  let isCssFullscreen = false;
  let projectorLightTheme = true; // Crisp White Classroom Paper / Projector default!
  let quizHideAnswers = false; // Classroom "Modo Reto" (hide velocities/answers so students solve from the graph!)

  // Cached hit geometry so clicking directly on a tramo line in the graph selects it!
  let cachedDirectPlot = { main: null, zoom: null };
  // Unified plot metadata for ALL 5 graph modes so pins & hover coordinates work everywhere!
  let cachedPlotMeta = { main: null, zoom: null };

  // Independent vector zoom/pan camera & coordinate pins per canvas ('main' & 'zoom')
  const graphViews = {
    main: { zoom: 1, tx: 0, ty: 0, w: 540, h: 420, dpr: 1, pins: [] },
    zoom: { zoom: 1, tx: 0, ty: 0, w: 720, h: 460, dpr: 1, pins: [] },
  };

  function clampGraphCamera(v) {
    if (v.zoom <= 1.015) {
      v.zoom = 1;
      v.tx = 0;
      v.ty = 0;
      return;
    }
    const minTx = Math.min(0, v.w * (1 - v.zoom));
    const minTy = Math.min(0, v.h * (1 - v.zoom));
    v.tx = Math.max(minTx, Math.min(0, v.tx));
    v.ty = Math.max(minTy, Math.min(0, v.ty));
  }

  function fmtPinVal(val) {
    if (!Number.isFinite(val)) return '0';
    if (Math.abs(val - Math.round(val)) < 0.05) return String(Math.round(val));
    return val.toFixed(1);
  }

  function syncGraphZoomToolbar(key) {
    const tb = zoomToolbars[key];
    const v = graphViews[key];
    const targetCanvas = key === 'zoom' ? zoomCanvas : mainCanvas;
    if (tb) {
      if (tb.btnReset) {
        tb.btnReset.textContent = v.zoom > 1.02 ? `${v.zoom.toFixed(1)}× · 1:1` : '1:1';
        tb.btnReset.classList.toggle('is-active', v.zoom > 1.02);
      }
      if (tb.btnOut) tb.btnOut.disabled = v.zoom <= 1.01;
      if (tb.btnIn) tb.btnIn.disabled = v.zoom >= 7.95;
      if (tb.btnClearPins) {
        tb.btnClearPins.textContent = `📍 Borrar (${v.pins.length})`;
        tb.btnClearPins.disabled = v.pins.length === 0;
      }
    }
    if (targetCanvas) {
      targetCanvas.style.cursor = v.zoom > 1.02 ? 'grab' : 'crosshair';
    }
  }

  function resetGraphView(key, clearPins = false) {
    const v = graphViews[key];
    if (!v) return;
    v.zoom = 1;
    v.tx = 0;
    v.ty = 0;
    if (clearPins) {
      v.pins.length = 0;
      const tb = zoomToolbars[key];
      if (tb && tb.readoutEl) {
        tb.readoutEl.textContent = 'Rueda / 2 dedos = zoom · Arrastra = mover · Clic = punto (x, y)';
      }
    }
    syncGraphZoomToolbar(key);
  }

  function zoomGraphAt(key, factor, anchorScreenX, anchorScreenY) {
    const v = graphViews[key];
    if (!v) return;
    const oldZoom = v.zoom;
    const rawNext = oldZoom * factor;
    const newZoom = rawNext <= 1.03 ? 1 : Math.min(8, rawNext);
    const ax = Number.isFinite(anchorScreenX) ? anchorScreenX : v.w * 0.5;
    const ay = Number.isFinite(anchorScreenY) ? anchorScreenY : v.h * 0.5;
    const worldX = (ax - v.tx) / oldZoom;
    const worldY = (ay - v.ty) / oldZoom;
    v.zoom = newZoom;
    v.tx = ax - worldX * newZoom;
    v.ty = ay - worldY * newZoom;
    clampGraphCamera(v);
    syncGraphZoomToolbar(key);
    drawAllGraphs();
  }

  function panGraphBy(key, dx, dy) {
    const v = graphViews[key];
    if (!v || v.zoom <= 1.01) return;
    v.tx += dx;
    v.ty += dy;
    clampGraphCamera(v);
    drawAllGraphs();
  }

  function screenToGraphData(key, screenX, screenY) {
    const v = graphViews[key];
    const meta = cachedPlotMeta[key];
    if (!v || !meta) return null;
    const wx = (screenX - v.tx) / v.zoom;
    const wy = (screenY - v.ty) / v.zoom;
    const inPlot =
      wx >= meta.padL &&
      wx <= meta.padL + meta.plotW &&
      wy >= meta.padT &&
      wy <= meta.padT + meta.plotH;
    const fracX = (wx - meta.padL) / Math.max(1, meta.plotW);
    const fracY = 1 - (wy - meta.padT) / Math.max(1, meta.plotH);
    const dataX = Math.max(0, fracX * meta.maxX);
    const dataY = Math.max(0, fracY * meta.maxY);
    return { wx, wy, inPlot, dataX, dataY, xUnit: meta.xUnit, yUnit: meta.yUnit };
  }

  function getAxisTickFont(w, isExpanded) {
    const isNarrow = w < 540;
    const px = isExpanded ? (isNarrow ? 18 : 26) : isNarrow ? 14.5 : 18.5;
    return `800 ${px}px "JetBrains Mono", monospace`;
  }

  function updatePostRunPinReadout(key) {
    const tb = zoomToolbars[key];
    const v = graphViews[key];
    if (!tb || !tb.readoutEl || !v) return;
    if (v.pins.length === 0) {
      tb.readoutEl.textContent = 'Rueda / 2 dedos = zoom · Arrastra = mover · Clic = punto (x, y)';
      return;
    }
    const last = v.pins[v.pins.length - 1];
    const idx = v.pins.length;
    if (!quizHideAnswers && v.pins.length >= 2) {
      const prev = v.pins[v.pins.length - 2];
      const dx = last.x - prev.x;
      const dy = last.y - prev.y;
      if (Math.abs(dx) > 0.05) {
        const ratio = dy / dx;
        tb.readoutEl.textContent =
          `📍 P${idx} (${fmtPinVal(last.x)} ${last.xUnit}, ${fmtPinVal(last.y)} ${last.yUnit})` +
          ` · P${idx - 1}→P${idx}: Δ = ${fmtPinVal(dy)} ${last.yUnit} / ${fmtPinVal(dx)} ${last.xUnit} = ${fmtPinVal(ratio)}`;
        return;
      }
    }
    tb.readoutEl.textContent = `📍 P${idx} (${fmtPinVal(last.x)} ${last.xUnit}, ${fmtPinVal(last.y)} ${last.yUnit})`;
  }

  function togglePinOnGraph(key, screenX, screenY) {
    const v = graphViews[key];
    const meta = cachedPlotMeta[key];
    if (!v || !meta) return false;
    const info = screenToGraphData(key, screenX, screenY);
    if (!info || !info.inPlot) return false;

    const hitR = key === 'zoom' ? 28 : 22;
    // Remove existing pin if tapped near it in screen space
    for (let i = v.pins.length - 1; i >= 0; i--) {
      const p = v.pins[i];
      const pwx = meta.padL + (p.x / Math.max(1e-6, meta.maxX)) * meta.plotW;
      const pwy = meta.padT + meta.plotH - (p.y / Math.max(1e-6, meta.maxY)) * meta.plotH;
      const psx = pwx * v.zoom + v.tx;
      const psy = pwy * v.zoom + v.ty;
      if (Math.hypot(screenX - psx, screenY - psy) <= hitR) {
        v.pins.splice(i, 1);
        syncGraphZoomToolbar(key);
        updatePostRunPinReadout(key);
        drawAllGraphs();
        return true;
      }
    }

    const pin = { x: info.dataX, y: info.dataY, xUnit: meta.xUnit, yUnit: meta.yUnit };
    v.pins.push(pin);
    if (v.pins.length > 15) v.pins.shift();
    updatePostRunPinReadout(key);
    syncGraphZoomToolbar(key);
    drawAllGraphs();
    return true;
  }

  function drawPostRunPinsOverlay(targetCanvas, plotKey, isExpanded) {
    const v = graphViews[plotKey];
    const meta = cachedPlotMeta[plotKey];
    if (!targetCanvas || !v || !meta || v.pins.length === 0) return;
    const ctx = targetCanvas.getContext('2d');
    const pal = getThemeColors(projectorLightTheme);

    ctx.save();
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);

    const axisLeftScreen = meta.padL * v.zoom + v.tx;
    const axisBottomScreen = (meta.padT + meta.plotH) * v.zoom + v.ty;
    const isNarrow = v.w < 540;
    const pinFontPx = isExpanded ? (isNarrow ? 17 : 23) : isNarrow ? 14.5 : 17.5;
    const axisTagPx = isExpanded ? (isNarrow ? 13.5 : 17) : isNarrow ? 12 : 14;
    const placedBoxes = [];

    const overlapsAny = (box) =>
      placedBoxes.some(
        (b) =>
          box.x < b.x + b.w + 6 &&
          box.x + box.w + 6 > b.x &&
          box.y < b.y + b.h + 6 &&
          box.y + box.h + 6 > b.y
      );

    for (let i = 0; i < v.pins.length; i++) {
      const pin = v.pins[i];
      const wx = meta.padL + (pin.x / Math.max(1e-6, meta.maxX)) * meta.plotW;
      const wy = meta.padT + meta.plotH - (pin.y / Math.max(1e-6, meta.maxY)) * meta.plotH;
      const sx = wx * v.zoom + v.tx;
      const sy = wy * v.zoom + v.ty;

      if (sx < -20 || sx > v.w + 20 || sy < -20 || sy > v.h + 20) continue;

      const clampedAxisX = Math.max(0, Math.min(v.w, axisLeftScreen));
      const clampedAxisY = Math.min(v.h, Math.max(0, axisBottomScreen));

      // Bold dashed crosshairs to both axes
      ctx.strokeStyle = projectorLightTheme ? 'rgba(217, 119, 6, 0.85)' : 'rgba(250, 204, 21, 0.82)';
      ctx.lineWidth = isExpanded ? 2.4 : 1.7;
      ctx.setLineDash(isExpanded ? [7, 5] : [5, 4]);
      ctx.beginPath();
      ctx.moveTo(sx, clampedAxisY);
      ctx.lineTo(sx, sy);
      ctx.lineTo(clampedAxisX, sy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Highlighted coordinate chips right where crosshairs touch X & Y axes (for latest pin or in fullscreen)
      if (i === v.pins.length - 1 || isExpanded) {
        ctx.font = `800 ${axisTagPx}px "JetBrains Mono", monospace`;
        const xChip = `${fmtPinVal(pin.x)} ${pin.xUnit}`;
        const xW = ctx.measureText(xChip).width + 12;
        const xH = axisTagPx + 10;
        if (clampedAxisY > 18 && clampedAxisY < v.h - 4) {
          const xBx = Math.max(4, Math.min(v.w - xW - 4, sx - xW * 0.5));
          const xBy = Math.min(v.h - xH - 2, clampedAxisY + 4);
          ctx.fillStyle = '#d97706';
          drawRoundedRect(ctx, xBx, xBy, xW, xH, 5);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(xChip, xBx + xW * 0.5, xBy + xH * 0.5);
        }

        const yChip = `${fmtPinVal(pin.y)} ${pin.yUnit}`;
        const yW = ctx.measureText(yChip).width + 12;
        const yH = axisTagPx + 10;
        if (clampedAxisX > 24 && clampedAxisX < v.w - 18) {
          const yBx = Math.max(2, clampedAxisX - yW - 6);
          const yBy = Math.max(4, Math.min(v.h - yH - 4, sy - yH * 0.5));
          ctx.fillStyle = '#d97706';
          drawRoundedRect(ctx, yBx, yBy, yW, yH, 5);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(yChip, yBx + yW * 0.5, yBy + yH * 0.5);
        }
      }

      // Soft halo + bold pin circle
      const dotR = isExpanded ? 10 : 7.5;
      ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
      ctx.beginPath();
      ctx.arc(sx, sy, dotR + (isExpanded ? 7 : 5), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(sx, sy, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.bg;
      ctx.lineWidth = isExpanded ? 3.0 : 2.2;
      ctx.stroke();

      // HUGE, crystal-clear unscaled coordinate badge with smart anti-overlap
      const lbl = `P${i + 1} (${fmtPinVal(pin.x)} ${pin.xUnit}, ${fmtPinVal(pin.y)} ${pin.yUnit})`;
      ctx.font = `800 ${pinFontPx}px "JetBrains Mono", monospace`;
      const tw = ctx.measureText(lbl).width;
      const padX = isExpanded ? 14 : 10;
      const bw = tw + padX * 2;
      const bh = pinFontPx + (isExpanded ? 18 : 14);
      const gap = isExpanded ? 14 : 11;

      const candidates = [
        { x: sx + gap, y: sy - bh - gap * 0.6 },
        { x: sx - bw - gap, y: sy - bh - gap * 0.6 },
        { x: sx + gap, y: sy + gap * 0.8 },
        { x: sx - bw - gap, y: sy + gap * 0.8 },
        { x: sx - bw * 0.5, y: sy - bh - gap * 1.2 },
        { x: sx - bw * 0.5, y: sy + gap * 1.2 },
      ];

      let chosen = null;
      for (const c of candidates) {
        const clampedX = Math.max(6, Math.min(v.w - bw - 6, c.x));
        const clampedY = Math.max(6, Math.min(v.h - bh - 6, c.y));
        const box = { x: clampedX, y: clampedY, w: bw, h: bh };
        if (!overlapsAny(box)) {
          chosen = box;
          break;
        }
      }
      if (!chosen) {
        chosen = {
          x: Math.max(6, Math.min(v.w - bw - 6, sx + gap)),
          y: Math.max(6, Math.min(v.h - bh - 6, sy - bh - gap * 0.6)),
          w: bw,
          h: bh,
        };
      }
      placedBoxes.push(chosen);

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = isExpanded ? 14 : 8;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = projectorLightTheme ? '#0f172a' : 'rgba(9, 14, 28, 0.96)';
      drawRoundedRect(ctx, chosen.x, chosen.y, chosen.w, chosen.h, isExpanded ? 10 : 7);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = isExpanded ? 2.6 : 2.0;
      drawRoundedRect(ctx, chosen.x, chosen.y, chosen.w, chosen.h, isExpanded ? 10 : 7);
      ctx.stroke();

      ctx.fillStyle = '#fef9c3';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, chosen.x + padX, chosen.y + chosen.h * 0.5);
    }

    ctx.restore();
  }

  function setupHiDpiCanvas(canvas, fallbackW = 320, fallbackH = 260) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width > 40 ? Math.round(rect.width) : fallbackW;
    const cssH = rect.height > 40 ? Math.round(rect.height) : fallbackH;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
    }
    const ctx = canvas.getContext('2d');
    const plotKey = canvas === zoomCanvas ? 'zoom' : 'main';
    const v = graphViews[plotKey];
    v.w = cssW;
    v.h = cssH;
    v.dpr = dpr;
    clampGraphCamera(v);
    // Clear whole backing canvas cleanly first before applying zoomed vector transform
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.setTransform(dpr * v.zoom, 0, 0, dpr * v.zoom, dpr * v.tx, dpr * v.ty);
    return { ctx, w: cssW, h: cssH };
  }

  function syncThemeUI() {
    if (zoomCardEl) {
      zoomCardEl.classList.toggle('is-projector-light', projectorLightTheme);
    }
    if (mainCanvas) {
      mainCanvas.classList.toggle('is-graph-light', projectorLightTheme);
    }
    const themeLabel = projectorLightTheme ? 'Fondo Oscuro' : 'Fondo Blanco (Cañón)';
    if (btnZoomTheme) btnZoomTheme.textContent = themeLabel;
    if (btnInlineTheme) btnInlineTheme.textContent = themeLabel;

    const varSym = activeFocus === 't' ? 't' : 'v';
    const quizLabel = quizHideAnswers
      ? `Mostrar respuestas (${varSym})`
      : `Modo Reto (Ocultar ${varSym})`;
    if (btnInlineQuiz) {
      btnInlineQuiz.textContent = quizLabel;
      btnInlineQuiz.classList.toggle('is-active', quizHideAnswers);
    }
    if (btnZoomQuiz) {
      btnZoomQuiz.textContent = quizLabel;
      btnZoomQuiz.classList.toggle('is-active', quizHideAnswers);
    }
  }

  function getPursuitInfo() {
    return currentSummary?.pursuit?.enabled ? currentSummary.pursuit : null;
  }

  /**
   * Consolidates raw sector records into clean, classroom-decipherable tramos (max 6 tramos: A..F).
   * In Pursuit mode, offsets player distances by +headStartM so the Player's line starts at (0, d0)
   * while the Police line starts at (0, 0).
   */
  function getDirectSegments() {
    if (!currentSummary || !currentSummary.sectors.length) return [];
    const pursuit = getPursuitInfo();
    const headStartM = pursuit ? Math.max(0, Math.round(pursuit.headStartM || 0)) : 0;

    // 1. Merge adjacent sectors with identical speed
    let segs = [];
    for (const sec of currentSummary.sectors) {
      const v = Math.max(1, Math.round(sec.speedMs || 20));
      const last = segs[segs.length - 1];
      if (last && last.speedMs === v) {
        last.endTimeS = sec.endTimeS;
        last.endDistM = sec.endDistM;
        last.durationS = Math.max(0.05, last.endTimeS - last.startTimeS);
        last.segmentDistM = Math.max(0, last.endDistM - last.startDistM);
      } else {
        segs.push({
          speedMs: v,
          startTimeS: sec.startTimeS,
          endTimeS: sec.endTimeS,
          durationS: Math.max(0.05, sec.endTimeS - sec.startTimeS),
          startDistM: sec.startDistM,
          endDistM: sec.endDistM,
          segmentDistM: Math.max(0, sec.endDistM - sec.startDistM),
        });
      }
    }

    const totalT = Math.max(1, currentSummary.totalTimeS || segs[segs.length - 1].endTimeS || 1);
    const minMeaningfulDurS = Math.max(1.8, totalT * 0.045);

    const mergeIntoNeighbor = (list, removeIdx) => {
      const cur = list[removeIdx];
      if (list.length <= 1) return list;
      const hasPrev = removeIdx > 0;
      const hasNext = removeIdx < list.length - 1;
      let targetIdx;
      if (hasPrev && hasNext) {
        const diffPrev = Math.abs(list[removeIdx - 1].speedMs - cur.speedMs);
        const diffNext = Math.abs(list[removeIdx + 1].speedMs - cur.speedMs);
        targetIdx = diffPrev <= diffNext ? removeIdx - 1 : removeIdx + 1;
      } else {
        targetIdx = hasPrev ? removeIdx - 1 : removeIdx + 1;
      }
      const target = list[targetIdx];
      if (targetIdx < removeIdx) {
        target.endTimeS = cur.endTimeS;
        target.endDistM = cur.endDistM;
      } else {
        target.startTimeS = cur.startTimeS;
        target.startDistM = cur.startDistM;
      }
      target.durationS = Math.max(0.1, target.endTimeS - target.startTimeS);
      target.segmentDistM = Math.max(0, target.endDistM - target.startDistM);
      target.speedMs = Math.max(1, Math.round(target.segmentDistM / target.durationS));
      list.splice(removeIdx, 1);
      return list;
    };

    // 2. Absorb tiny transient speed-stepping clicks (< minMeaningfulDurS)
    let safety = 0;
    while (segs.length > 1 && safety < 200) {
      safety++;
      let shortestIdx = -1;
      let shortestDur = Infinity;
      for (let i = 0; i < segs.length; i++) {
        if (segs[i].durationS < shortestDur) {
          shortestDur = segs[i].durationS;
          shortestIdx = i;
        }
      }
      if (shortestDur >= minMeaningfulDurS) break;
      segs = mergeIntoNeighbor(segs, shortestIdx);
    }

    // 3. Re-merge adjacent segments that ended up with nearly identical velocities (within 4 m/s)
    const dedup = [];
    for (const seg of segs) {
      const last = dedup[dedup.length - 1];
      if (last && Math.abs(last.speedMs - seg.speedMs) <= 4) {
        last.endTimeS = seg.endTimeS;
        last.endDistM = seg.endDistM;
        last.durationS = Math.max(0.1, last.endTimeS - last.startTimeS);
        last.segmentDistM = Math.max(0, last.endDistM - last.startDistM);
        last.speedMs = Math.max(1, Math.round(last.segmentDistM / last.durationS));
      } else {
        dedup.push(seg);
      }
    }
    segs = dedup;

    // 4. Cap at 6 clear textbook tramos (A..F) by merging shortest/closest pairs
    while (segs.length > 6) {
      let shortestIdx = 0;
      for (let i = 1; i < segs.length; i++) {
        if (segs[i].durationS < segs[shortestIdx].durationS) shortestIdx = i;
      }
      segs = mergeIntoNeighbor(segs, shortestIdx);
    }

    return segs.map((seg, idx) => {
      const letter = TRAMO_LETTERS[idx] || String(idx + 1);
      return {
        ...seg,
        startDistM: seg.startDistM + headStartM,
        endDistM: seg.endDistM + headStartM,
        idx,
        sectorIndex: idx + 1,
        letter,
        label: `Tramo ${letter}`,
        colorLight: getSectorColor(idx + 1, true),
        colorDark: getSectorColor(idx + 1, false),
      };
    });
  }

  function hasMultiSpeedDirectRun() {
    return getDirectSegments().length > 1;
  }

  function evaluatePoliceAtTime(pursuit, tQuery) {
    if (!pursuit) return { d: 0, v: 0 };
    const vDefault = Math.max(1, Math.round(pursuit.policeSpeedMs || 40));
    const pts = Array.isArray(pursuit.policeTraceSamples) ? pursuit.policeTraceSamples : [];
    if (pursuit.variant === 'free' && pts.length >= 2) {
      if (tQuery <= pts[0].t) return { d: Math.round(pts[0].d || 0), v: Math.round(pts[0].v || vDefault) };
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        if (tQuery <= p1.t + 0.0001) {
          const span = Math.max(0.0001, p1.t - p0.t);
          const f = Math.max(0, Math.min(1, (tQuery - p0.t) / span));
          return {
            d: Math.round(p0.d + (p1.d - p0.d) * f),
            v: Math.round(p1.v || p0.v || vDefault),
          };
        }
      }
      const last = pts[pts.length - 1];
      return { d: Math.round(last.d || pursuit.policeEndDistM || 0), v: Math.round(last.v || vDefault) };
    }
    return { d: Math.round(vDefault * Math.max(0, tQuery)), v: vDefault };
  }

  function evaluateAtTime(tQuery) {
    const pursuit = getPursuitInfo();
    const headStartM = pursuit ? Math.max(0, Math.round(pursuit.headStartM || 0)) : 0;

    if (!currentSummary || !currentSummary.sectors.length) {
      return { t: 0, d: headStartM, v: 20, policeD: 0, policeV: 0, gapM: headStartM, sectorIndex: 1, sector: null };
    }
    const segs = getDirectSegments();
    const maxT = Math.max(0.1, currentSummary.totalTimeS || 1);
    const tClamped = Math.max(0, Math.min(maxT, tQuery));
    const polEval = evaluatePoliceAtTime(pursuit, tClamped);
    const policeD = pursuit ? polEval.d : 0;

    if (segs.length <= 1) {
      const vConst = segs[0]?.speedMs || Math.round(currentSummary.avgSpeedMs || 20);
      const tVal = pursuit ? Number(tClamped.toFixed(1)) : Math.round(tClamped);
      const dPlayer = Math.round(headStartM + vConst * tVal);
      const pEval = evaluatePoliceAtTime(pursuit, tVal);
      const pD = pursuit ? pEval.d : 0;
      return {
        t: tVal,
        d: dPlayer,
        v: vConst,
        policeD: pD,
        policeV: pEval.v,
        gapM: Math.round(dPlayer - pD),
        sectorIndex: 1,
        sector: segs[0] || null,
      };
    }

    for (const seg of segs) {
      if (tClamped <= seg.endTimeS + 0.001 || seg === segs[segs.length - 1]) {
        const dtSeg = Math.max(0, tClamped - seg.startTimeS);
        const slope = seg.segmentDistM / Math.max(0.05, seg.durationS);
        const dVal = Math.round(seg.startDistM + slope * dtSeg);
        return {
          t: Number(tClamped.toFixed(1)),
          d: dVal,
          v: seg.speedMs,
          policeD,
          gapM: Math.round(dVal - policeD),
          sectorIndex: seg.sectorIndex,
          sector: seg,
        };
      }
    }
    const last = segs[segs.length - 1];
    const dEnd = Math.round(last.endDistM);
    return {
      t: Number(last.endTimeS.toFixed(1)),
      d: dEnd,
      v: last.speedMs,
      policeD,
      gapM: Math.round(dEnd - policeD),
      sectorIndex: last.sectorIndex,
      sector: last,
    };
  }

  function updateScrubberReadouts() {
    if (!currentSummary || activeFocus !== 'd') return;
    const pursuit = getPursuitInfo();
    const pt = evaluateAtTime(scrubTimeS);
    const multi = hasMultiSpeedDirectRun();
    let html;

    if (pursuit) {
      const gapAbs = Math.max(0, Math.round(pt.d - pt.policeD));
      if (quizHideAnswers) {
        html = `En <strong>t = ${fmtCleanNum(pt.t)} s</strong>: 🔵 Jugador <strong>d = ${pt.d} m</strong> · 🔴 Policía <strong>d = ${pt.policeD} m</strong> · <em>¿Qué velocidad lleva cada auto?</em>`;
      } else {
        html = `En <strong>t = ${fmtCleanNum(pt.t)} s</strong>: 🔵 Jugador <strong>${pt.d} m</strong> (v ≈ ${pt.v} m/s) · 🔴 Policía <strong>${pt.policeD} m</strong> (v = ${pursuit.policeSpeedMs} m/s) · Separación: <strong>${gapAbs} m</strong>`;
      }
    } else if (quizHideAnswers) {
      html = multi
        ? `Punto en la gráfica (${pt.sector?.label || 'Tramo'}): <strong>t = ${fmtCleanNum(pt.t)} s</strong>, <strong>d = ${pt.d} m</strong> · <em>¿Cuál es la velocidad v?</em>`
        : `Punto en la gráfica: <strong>t = ${pt.t} s</strong>, <strong>d = ${pt.d} m</strong> · <em>Calcula v = d / t</em>`;
    } else {
      html = multi
        ? `En <strong>t = ${fmtCleanNum(pt.t)} s</strong> (${pt.sector?.label || 'Tramo'}): <strong>d = ${pt.d} m</strong> · velocidad del tramo <strong>v ≈ ${pt.v} m/s</strong>`
        : `En <strong>t = ${pt.t} s</strong>, con velocidad fija <strong>v = ${pt.v} m/s</strong>: ${renderLatex(`d = ${pt.v} \\cdot ${pt.t} = ${pt.d}\\,\\text{m}`, false)}`;
    }
    if (scrubberReadout) scrubberReadout.innerHTML = html;
    if (zoomScrubberReadout) zoomScrubberReadout.innerHTML = html;
    if (scrubberInput) scrubberInput.value = String(pt.t);
    if (zoomScrubberInput) zoomScrubberInput.value = String(pt.t);
  }

  function getInverseRefDistM() {
    if (!currentSummary) return 200;
    return Math.round(
      currentSummary.soloVelChallenge?.distM || currentSummary.soloBlockDistM || 200
    );
  }

  function getUniqueInverseStages() {
    if (!currentSummary) return [];
    const refDist = getInverseRefDistM();
    const rows = [];
    const seen = new Set();

    // In Solo v=d/t active challenge, plot all completed trials on this distance (plus target point if different!)
    const vc = currentSummary.soloVelChallenge;
    if (vc && Array.isArray(vc.trials) && vc.trials.length > 0) {
      vc.trials.forEach((tr, idx) => {
        const v = Math.max(1, Math.round(tr.speedMs));
        if (!seen.has(v)) {
          seen.add(v);
          const t = refDist / v;
          const letter = TRAMO_LETTERS[rows.length] || String(rows.length + 1);
          rows.push({
            idx,
            sectorIndex: rows.length + 1,
            letter,
            label: `Intento ${letter}`,
            colorLight: getSectorColor(rows.length + 1, true),
            colorDark: getSectorColor(rows.length + 1, false),
            v,
            t,
          });
        }
      });
      return rows;
    }

    currentSummary.sectors.forEach((sec, idx) => {
      const v = Math.max(1, Math.round(sec.speedMs));
      if (!seen.has(v)) {
        seen.add(v);
        const t = refDist / v;
        const letter = TRAMO_LETTERS[rows.length] || String(rows.length + 1);
        rows.push({
          idx,
          sectorIndex: rows.length + 1,
          letter,
          label: `Bloque ${letter}`,
          colorLight: getSectorColor(rows.length + 1, true),
          colorDark: getSectorColor(rows.length + 1, false),
          v,
          t,
        });
      }
    });
    return rows;
  }

  function getZoomLatexFormula() {
    if (!currentSummary) return '';
    const pal = getThemeColors(projectorLightTheme);
    const pursuit = getPursuitInfo();
    const stages = getUniqueInverseStages();
    const activeRow =
      stages.find((r) => r.idx === selectedSectorIdx) || stages[stages.length - 1] || stages[0];

    if (pursuit) {
      const d0 = Math.round(pursuit.headStartM || 200);
      const vP = Math.round(pursuit.policeSpeedMs || 40);
      const tP = fmtCleanNum(INVERSE_REF_DIST_M / Math.max(1, vP));

      if (activeFocus === 'd') {
        const segs = getDirectSegments();
        const focusSeg =
          segs.find((sg) => sg.idx === selectedSectorIdx) || segs[segs.length - 1] || segs[0];
        const vJ = focusSeg ? focusSeg.speedMs : Math.round(currentSummary.avgSpeedMs || 20);
        if (quizHideAnswers) {
          return renderLatex(
            `\\displaystyle \\textcolor{${pal.texD}}{d_J(t)} = ${d0} + \\text{?}\\cdot t \\quad\\text{vs.}\\quad \\textcolor{${pal.texPolice}}{d_P(t)} = \\text{?}\\cdot t`,
            true
          );
        }
        if (segs.length > 1) {
          return renderLatex(
            `\\displaystyle \\textcolor{${pal.texD}}{v_J\\;(${focusSeg.label})} \\approx ${vJ}\\,\\text{m/s} \\quad\\text{vs.}\\quad \\textcolor{${pal.texPolice}}{d_P(t) = ${vP}\\,t}`,
            true
          );
        }
        return renderLatex(
          `\\displaystyle \\textcolor{${pal.texD}}{d_J(t) = ${d0} + ${vJ}\\,t} \\quad\\text{vs.}\\quad \\textcolor{${pal.texPolice}}{d_P(t) = ${vP}\\,t}`,
          true
        );
      }
      if (activeFocus === 'v') {
        const segs = getDirectSegments();
        const vJ =
          segs.length > 0
            ? segs[segs.length - 1].speedMs
            : Math.round(pursuit.playerInitialSpeedMs || 20);
        const ansJ = quizHideAnswers ? '\\text{?}' : `${vJ}\\,\\text{m/s}`;
        const ansP = quizHideAnswers ? '\\text{?}' : `${vP}\\,\\text{m/s}`;
        return renderLatex(
          `\\displaystyle \\textcolor{${pal.texD}}{v_J(t)} = ${ansJ} \\quad\\text{vs.}\\quad \\textcolor{${pal.texPolice}}{v_P(t)} = ${ansP}`,
          true
        );
      }
      const segs = getDirectSegments();
      const vJ =
        segs.length > 0
          ? segs[segs.length - 1].speedMs
          : Math.round(pursuit.playerInitialSpeedMs || 20);
      const ansJ = quizHideAnswers ? '\\text{?}' : `${vJ}`;
      const ansP = quizHideAnswers ? '\\text{?}' : `${vP}`;
      return renderLatex(
        `\\displaystyle \\textcolor{${pal.texD}}{t_J(d)} = \\frac{d - ${d0}}{${ansJ}} \\quad\\text{vs.}\\quad \\textcolor{${pal.texPolice}}{t_P(d)} = \\frac{d}{${ansP}}`,
        true
      );
    }

    if (activeFocus === 'd') {
      const segs = getDirectSegments();
      if (segs.length > 1) {
        const focusSeg =
          segs.find((sg) => sg.idx === selectedSectorIdx) || segs[segs.length - 1];
        const dtStr = fmtCleanNum(focusSeg.durationS);
        const ddStr = String(Math.round(focusSeg.segmentDistM));
        if (quizHideAnswers) {
          return renderLatex(
            `\\displaystyle \\textcolor{${pal.texConst}}{v} = \\frac{\\textcolor{${pal.texD}}{\\Delta d}}{\\textcolor{${pal.texT}}{\\Delta t}} = \\frac{\\textcolor{${pal.texD}}{${ddStr}\\,\\text{m}}}{\\textcolor{${pal.texT}}{${dtStr}\\,\\text{s}}} = \\textcolor{${pal.texConst}}{\\text{?}}`,
            true
          );
        }
        return renderLatex(
          `\\displaystyle \\textcolor{${pal.texConst}}{v} = \\frac{\\textcolor{${pal.texD}}{\\Delta d}}{\\textcolor{${pal.texT}}{\\Delta t}} = \\frac{\\textcolor{${pal.texD}}{${ddStr}\\,\\text{m}}}{\\textcolor{${pal.texT}}{${dtStr}\\,\\text{s}}} \\approx \\textcolor{${pal.texConst}}{${focusSeg.speedMs}\\,\\text{m/s}}`,
          true
        );
      }
      const vConst = Math.round(segs[0]?.speedMs || currentSummary.avgSpeedMs || 20);
      const pt = evaluateAtTime(scrubTimeS);
      if (quizHideAnswers) {
        return renderLatex(
          `\\displaystyle \\textcolor{${pal.texD}}{d} = \\textcolor{${pal.texConst}}{v} \\cdot \\textcolor{${pal.texT}}{t} \\;\\Longrightarrow\\; \\textcolor{${pal.texD}}{${pt.d}\\,\\text{m}} = \\textcolor{${pal.texConst}}{\\text{?}} \\cdot \\textcolor{${pal.texT}}{${pt.t}\\,\\text{s}}`,
          true
        );
      }
      return renderLatex(
        `\\displaystyle \\textcolor{${pal.texD}}{d} = \\textcolor{${pal.texConst}}{v} \\cdot \\textcolor{${pal.texT}}{t} = \\textcolor{${pal.texConst}}{${vConst}} \\cdot \\textcolor{${pal.texT}}{${pt.t}\\,\\text{s}} = \\textcolor{${pal.texD}}{${pt.d}\\,\\text{m}}`,
        true
      );
    }
    if (activeFocus === 'v') {
      const refDist = getInverseRefDistM();
      const vVal = activeRow ? activeRow.v : 20;
      const tVal = activeRow ? fmtCleanNum(activeRow.t) : '10';
      const ans = quizHideAnswers ? '\\text{?}' : `${vVal}\\,\\text{m/s}`;
      return renderLatex(
        `\\displaystyle \\textcolor{${pal.texV}}{v} = \\frac{\\textcolor{${pal.texConst}}{d}}{\\textcolor{${pal.texT}}{t}} = \\frac{\\textcolor{${pal.texConst}}{${refDist}\\,\\text{m}}}{\\textcolor{${pal.texT}}{${tVal}\\,\\text{s}}} = \\textcolor{${pal.texV}}{${ans}}`,
        true
      );
    }
    const refDist = getInverseRefDistM();
    const vVal = activeRow ? activeRow.v : 20;
    const tVal = activeRow ? fmtCleanNum(activeRow.t) : '10';
    const ans = quizHideAnswers ? '\\text{?}' : `${tVal}\\,\\text{s}`;
    return renderLatex(
      `\\displaystyle \\textcolor{${pal.texT}}{t} = \\frac{\\textcolor{${pal.texConst}}{d}}{\\textcolor{${pal.texV}}{v}} = \\frac{\\textcolor{${pal.texConst}}{${refDist}\\,\\text{m}}}{\\textcolor{${pal.texV}}{${vVal}\\,\\text{m/s}}} = \\textcolor{${pal.texT}}{${ans}}`,
      true
    );
  }

  function updateZoomHeaderFormula() {
    if (zoomEqEl && currentSummary) {
      zoomEqEl.innerHTML = getZoomLatexFormula();
    }
  }

  // -------------------------------------------------------------------------
  // GRAPH A: d(t) — DISTANCIA vs TIEMPO (Proporción Directa · Pendiente = v)
  // Zero-clutter classroom graph-paper presentation!
  // -------------------------------------------------------------------------
  function drawDistanceGraph(targetCanvas, isExpanded) {
    const setup = setupHiDpiCanvas(targetCanvas, isExpanded ? 720 : 540, isExpanded ? 460 : 420);
    if (!setup || !currentSummary) return;
    const { ctx, w, h } = setup;
    const pal = getThemeColors(projectorLightTheme);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, w, h);

    const pursuit = getPursuitInfo();
    const headStartM = pursuit ? Math.max(0, Math.round(pursuit.headStartM || 0)) : 0;
    const vPolice = pursuit ? Math.max(1, Math.round(pursuit.policeSpeedMs || 40)) : 0;

    const segs = getDirectSegments();
    const multiSpeed = segs.length > 1;
    const vConst = Math.round(segs[0]?.speedMs || currentSummary.avgSpeedMs || 20);
    const endT = Math.max(1, currentSummary.totalTimeS || 1);
    const playerEndD = multiSpeed
      ? Math.max(100, Math.round(segs[segs.length - 1].endDistM))
      : Math.max(100, Math.round(headStartM + vConst * endT));
    const policeEndD = pursuit
      ? pursuit.variant === 'free' && Number.isFinite(pursuit.policeEndDistM)
        ? Math.max(0, Math.round(pursuit.policeEndDistM))
        : Math.round(vPolice * endT)
      : 0;
    const endD = Math.max(playerEndD, policeEndD);

    // Tight, human-friendly textbook axis scales (fills ~90% of canvas width & height!)
    const xAxis = computeNiceAxis(Math.max(5, Math.ceil(endT)), 5, 8);
    const yAxis = computeNiceAxis(endD, 5, 7);
    const maxT = xAxis.max;
    const maxD = yAxis.max;

    // Measure exact tick label widths FIRST so X and Y numbers NEVER clip on any screen!
    const tickFont = getAxisTickFont(w, isExpanded);
    const tickMarkLen = isExpanded ? 11 : 8;
    const tickGapY = isExpanded ? 10 : 8;
    const tickGapX = isExpanded ? 9 : 7;
    ctx.font = tickFont;

    const yLabels = [];
    let maxYLabelW = 0;
    for (let i = 0; i <= yAxis.count; i++) {
      const lbl = `${Math.round(i * yAxis.step).toLocaleString()} m`;
      yLabels.push(lbl);
      maxYLabelW = Math.max(maxYLabelW, ctx.measureText(lbl).width);
    }
    const xLabels = [];
    let maxXLabelW = 0;
    for (let i = 0; i <= xAxis.count; i++) {
      const lbl = `${Math.round(i * xAxis.step)} s`;
      xLabels.push(lbl);
      maxXLabelW = Math.max(maxXLabelW, ctx.measureText(lbl).width);
    }
    const lastXLabelW = ctx.measureText(xLabels[xLabels.length - 1] || '0 s').width;

    const padL = Math.max(isExpanded ? 142 : 108, Math.ceil(maxYLabelW) + tickMarkLen + tickGapY + 14);
    const padR = Math.max(isExpanded ? 54 : 38, Math.ceil(lastXLabelW * 0.55) + 14);
    const padT = isExpanded ? 64 : 48;
    const padB = isExpanded ? 98 : 78;
    const plotW = Math.max(80, w - padL - padR);
    const plotH = Math.max(80, h - padT - padB);

    const xMap = (t) => padL + (t / maxT) * plotW;
    const yMap = (d) => padT + plotH - (d / maxD) * plotH;

    // Cache plot geometry for click-to-select tramo & coordinate pins!
    const plotKey = isExpanded ? 'zoom' : 'main';
    cachedDirectPlot[plotKey] = {
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      maxT,
      maxD,
      segs,
    };
    cachedPlotMeta[plotKey] = {
      padL,
      padT,
      plotW,
      plotH,
      maxX: maxT,
      maxY: maxD,
      xUnit: 's',
      yUnit: 'm',
    };

    // 1. Subtle minor half-gridlines (classroom graph-paper accuracy!)
    ctx.strokeStyle = pal.gridMinor;
    ctx.lineWidth = 1;
    for (let i = 0; i < yAxis.count; i++) {
      const gy = padT + plotH - ((i + 0.5) / yAxis.count) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
      ctx.stroke();
    }
    for (let i = 0; i < xAxis.count; i++) {
      const gx = padL + ((i + 0.5) / xAxis.count) * plotW;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }

    // 2. Major gridlines
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = isExpanded ? 1.5 : 1.15;
    for (let i = 0; i <= yAxis.count; i++) {
      const gy = padT + plotH - (i / yAxis.count) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
      ctx.stroke();
    }
    for (let i = 0; i <= xAxis.count; i++) {
      const gx = padL + (i / xAxis.count) * plotW;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }

    // 3. Bold high-contrast coordinate axes + physical outward tick marks
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = isExpanded ? 3.2 : 2.5;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    for (let i = 0; i <= yAxis.count; i++) {
      const gy = padT + plotH - (i / yAxis.count) * plotH;
      ctx.moveTo(padL - tickMarkLen, gy);
      ctx.lineTo(padL, gy);
    }
    for (let i = 0; i <= xAxis.count; i++) {
      const gx = padL + (i / xAxis.count) * plotW;
      ctx.moveTo(gx, padT + plotH);
      ctx.lineTo(gx, padT + plotH + tickMarkLen);
    }
    ctx.stroke();

    // 4. Large, unmistakable bold axis tick numbers
    ctx.font = tickFont;
    ctx.fillStyle = pal.tickText;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= yAxis.count; i++) {
      const gy = padT + plotH - (i / yAxis.count) * plotH;
      ctx.fillText(yLabels[i], padL - tickMarkLen - tickGapY, gy);
    }

    const pxPerXTick = plotW / Math.max(1, xAxis.count);
    const xLabelStride = pxPerXTick < maxXLabelW + (isExpanded ? 24 : 16) ? 2 : 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    let lastDrawnXRight = -Infinity;
    for (let i = 0; i <= xAxis.count; i++) {
      const isEdge = i === 0 || i === xAxis.count;
      if (!isEdge && i % xLabelStride !== 0) continue;
      const gx = padL + (i / xAxis.count) * plotW;
      const lbl = xLabels[i];
      const halfW = ctx.measureText(lbl).width * 0.5;
      if (i > 0 && gx - halfW < lastDrawnXRight + 10) continue;
      ctx.fillText(lbl, gx, padT + plotH + tickMarkLen + tickGapX);
      lastDrawnXRight = gx + halfW;
    }

    // 5. Clean bold axis titles (well clear of the tick numbers!)
    const titleFont = isExpanded
      ? '800 20px "Plus Jakarta Sans", "Inter", sans-serif'
      : '800 15px "Plus Jakarta Sans", "Inter", sans-serif';
    ctx.font = titleFont;
    ctx.fillStyle = pal.titleD;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Eje Y: Distancia d (metros)', padL, isExpanded ? 18 : 12);

    ctx.textAlign = 'right';
    ctx.fillText(
      'Eje X: Tiempo t (segundos)',
      padL + plotW,
      padT + plotH + tickMarkLen + (isExpanded ? 46 : 36)
    );

    const reservedBoxes = [];
    const extraBadges = [];

    if (multiSpeed) {
      // -----------------------------------------------------------------------
      // CLEAN PIECEWISE STRAIGHT-LINE GRAPH (A, B, C...) — ZERO LABEL SOUP!
      // -----------------------------------------------------------------------
      const activeSeg =
        selectedSectorIdx >= 0 ? segs.find((sg) => sg.idx === selectedSectorIdx) || null : null;

      // Subtle shaded area under the player's polyline (skip fill in pursuit so 2 lines stay ultra-crisp)
      if (!pursuit) {
        ctx.save();
        ctx.fillStyle = pal.areaD;
        ctx.beginPath();
        ctx.moveTo(xMap(segs[0].startTimeS), yMap(0));
        for (const seg of segs) {
          ctx.lineTo(xMap(seg.startTimeS), yMap(seg.startDistM));
          ctx.lineTo(xMap(seg.endTimeS), yMap(seg.endDistM));
        }
        ctx.lineTo(xMap(segs[segs.length - 1].endTimeS), yMap(0));
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // If ONE tramo is selected, draw ONLY ITS slope right-triangle + axis projection guides!
      if (activeSeg) {
        const segColor = projectorLightTheme ? activeSeg.colorLight : activeSeg.colorDark;
        const x0 = xMap(activeSeg.startTimeS);
        const y0 = yMap(activeSeg.startDistM);
        const x1 = xMap(activeSeg.endTimeS);
        const y1 = yMap(activeSeg.endDistM);

        ctx.save();
        ctx.strokeStyle = segColor;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = isExpanded ? 1.8 : 1.4;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(x0, padT + plotH);
        ctx.lineTo(x0, y0);
        ctx.lineTo(padL, y0);
        ctx.moveTo(x1, padT + plotH);
        ctx.lineTo(x1, y1);
        ctx.lineTo(padL, y1);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = segColor;
        ctx.globalAlpha = projectorLightTheme ? 0.18 : 0.24;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y0);
        ctx.lineTo(x1, y1);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = 0.95;
        ctx.lineWidth = isExpanded ? 2.6 : 2;
        ctx.setLineDash([7, 4]);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.setLineDash([]);

        const legFont = isExpanded
          ? '800 15px "JetBrains Mono", monospace'
          : '800 12px "JetBrains Mono", monospace';
        ctx.font = legFont;
        ctx.globalAlpha = 1;

        const dtLabel = `Δt = ${fmtCleanNum(activeSeg.durationS)} s`;
        const ddLabel = `Δd = ${Math.round(activeSeg.segmentDistM)} m`;
        if (x1 - x0 > 55) {
          const tw = ctx.measureText(dtLabel).width + 12;
          const th = isExpanded ? 24 : 20;
          const bx = (x0 + x1) * 0.5 - tw * 0.5;
          const by = Math.min(padT + plotH - th - 4, y0 + 6);
          drawRoundedRect(ctx, bx, by, tw, th, 5);
          ctx.fillStyle = pal.badgeBg;
          ctx.fill();
          ctx.strokeStyle = segColor;
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = pal.badgeText;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(dtLabel, bx + tw * 0.5, by + th * 0.5 + 0.5);
        }
        if (y0 - y1 > 34) {
          const tw = ctx.measureText(ddLabel).width + 12;
          const th = isExpanded ? 24 : 20;
          const bx = Math.min(padL + plotW - tw - 4, x1 + 8);
          const by = (y0 + y1) * 0.5 - th * 0.5;
          drawRoundedRect(ctx, bx, by, tw, th, 5);
          ctx.fillStyle = pal.badgeBg;
          ctx.fill();
          ctx.strokeStyle = segColor;
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = pal.badgeText;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(ddLabel, bx + tw * 0.5, by + th * 0.5 + 0.5);
        }
        ctx.restore();
      }

      // Draw EVERY Player segment line cleanly
      for (const seg of segs) {
        const segColor = projectorLightTheme ? seg.colorLight : seg.colorDark;
        const isSelected = selectedSectorIdx === seg.idx;
        const dimmed = activeSeg && !isSelected;
        const x0 = xMap(seg.startTimeS);
        const y0 = yMap(seg.startDistM);
        const x1 = xMap(seg.endTimeS);
        const y1 = yMap(seg.endDistM);

        ctx.save();
        ctx.globalAlpha = dimmed ? 0.32 : 1;
        ctx.strokeStyle = segColor;
        ctx.lineWidth = isSelected ? (isExpanded ? 7.5 : 5.6) : (isExpanded ? 5.2 : 4);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        const dotR = isSelected ? (isExpanded ? 8.5 : 6.8) : (isExpanded ? 6.5 : 5.2);
        if (seg.idx === 0) {
          ctx.fillStyle = segColor;
          ctx.beginPath();
          ctx.arc(x0, y0, dotR, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = pal.dotStroke;
          ctx.lineWidth = isExpanded ? 2.6 : 2;
          ctx.stroke();
        }
        ctx.fillStyle = segColor;
        ctx.beginPath();
        ctx.arc(x1, y1, dotR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = pal.dotStroke;
        ctx.lineWidth = isExpanded ? 2.6 : 2;
        ctx.stroke();
        ctx.restore();
      }

      // Draw ONLY compact letter circles (A, B, C...) cleanly beside each segment
      const placedCircles = [];
      for (const seg of segs) {
        const segColor = projectorLightTheme ? seg.colorLight : seg.colorDark;
        const isSelected = selectedSectorIdx === seg.idx;
        const x0 = xMap(seg.startTimeS);
        const y0 = yMap(seg.startDistM);
        const x1 = xMap(seg.endTimeS);
        const y1 = yMap(seg.endDistM);
        const segLenPx = Math.hypot(x1 - x0, y1 - y0);
        if (segLenPx < 18 && !isSelected) continue;

        const mx = (x0 + x1) * 0.5;
        const my = (y0 + y1) * 0.5;
        const dx = x1 - x0;
        const dy = y1 - y0;
        const len = Math.max(1, Math.hypot(dx, dy));
        const nx = dy / len;
        const ny = -dx / len;
        const offset = isExpanded ? 26 : 21;
        let cx = Math.max(padL + 18, Math.min(padL + plotW - 18, mx + nx * offset));
        let cy = Math.max(padT + 18, Math.min(padT + plotH - 18, my + ny * offset));

        const tooClose = placedCircles.some((p) => Math.hypot(p.x - cx, p.y - cy) < (isExpanded ? 32 : 25));
        if (tooClose) {
          cx = Math.max(padL + 18, Math.min(padL + plotW - 18, mx - nx * offset));
          cy = Math.max(padT + 18, Math.min(padT + plotH - 18, my - ny * offset));
        }
        placedCircles.push({ x: cx, y: cy });
        drawTramoLetterCircle(ctx, cx, cy, seg.letter, segColor, isSelected, pal, isExpanded);
      }

      // ONE clean callout pinned in the open top-left corner
      if (activeSeg) {
        const segColor = projectorLightTheme ? activeSeg.colorLight : activeSeg.colorDark;
        const t1s = fmtCleanNum(activeSeg.startTimeS);
        const t2s = fmtCleanNum(activeSeg.endTimeS);
        const d1m = Math.round(activeSeg.startDistM);
        const d2m = Math.round(activeSeg.endDistM);
        const calloutText = quizHideAnswers
          ? `${activeSeg.label}: (${t1s}s, ${d1m}m) → (${t2s}s, ${d2m}m) · ¿Velocidad v = ?`
          : `${activeSeg.label}: v ≈ ${activeSeg.speedMs} m/s  (${d2m - d1m} m ÷ ${fmtCleanNum(activeSeg.durationS)} s)`;
        reservedBoxes.push(drawTopCalloutBox(ctx, calloutText, padL + 12, padT + 10, segColor, pal, isExpanded));
      } else {
        const guideText = pursuit
          ? quizHideAnswers
            ? `MODO RETO · 🔵 Jugador (sale en ${headStartM} m) vs. 🔴 Policía (0 m) · Toca un tramo`
            : `🔵 Jugador (tramos A–${segs[segs.length - 1].letter}, sale en ${headStartM} m) vs. 🔴 Policía (v = ${vPolice} m/s)`
          : quizHideAnswers
            ? 'MODO RETO: Toca un tramo (A, B, C...) para ver sus coordenadas y calcular v'
            : 'Toca cualquier tramo (A, B, C...) para ver su triángulo de pendiente (v = Δd / Δt)';
        reservedBoxes.push(drawTopCalloutBox(ctx, guideText, padL + 12, padT + 10, pal.constBorder, pal, isExpanded));
      }
    } else {
      // -----------------------------------------------------------------------
      // SINGLE CONSTANT-SPEED STRAIGHT LINE from (0, headStartM)
      // -----------------------------------------------------------------------
      const endTPlot = pursuit ? endT : Math.max(1, Math.round(endT));
      const xStart = xMap(0);
      const yStart = yMap(headStartM);
      const xEnd = xMap(endTPlot);
      const yEnd = yMap(headStartM + vConst * endTPlot);

      ctx.save();
      if (!pursuit) {
        ctx.fillStyle = pal.areaD;
        ctx.beginPath();
        ctx.moveTo(xStart, yMap(0));
        ctx.lineTo(xEnd, yMap(0));
        ctx.lineTo(xEnd, yEnd);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = pal.curveD;
      ctx.lineWidth = isExpanded ? 5.5 : 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(xStart, yStart);
      ctx.lineTo(xEnd, yEnd);
      ctx.stroke();

      // Anchor dot at player start (0, headStartM)
      ctx.fillStyle = pal.curveD;
      ctx.beginPath();
      ctx.arc(xStart, yStart, isExpanded ? 7.5 : 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.dotStroke;
      ctx.lineWidth = isExpanded ? 2.6 : 2;
      ctx.stroke();
      ctx.restore();

      const bannerText = pursuit
        ? quizHideAnswers
          ? `MODO RETO · 🔵 Jugador (sale en ${headStartM} m) vs. 🔴 Policía (sale en 0 m)`
          : `🔵 Jugador: d = ${headStartM} + ${vConst}t   vs.   🔴 Policía: d = ${vPolice}t`
        : quizHideAnswers
          ? 'MODO RETO: Lee un punto (t, d) y calcula la velocidad constante v = d / t'
          : `Velocidad constante: v = ${vConst} m/s (Línea recta desde el origen)`;
      const topBox = drawTopCalloutBox(ctx, bannerText, padL + 12, padT + 10, pal.curveD, pal, isExpanded);
      reservedBoxes.push(topBox);

      if (!pursuit) {
        // Plot 3–4 cleanly spaced reference dots on the straight Solo line
        const endTInt = Math.max(1, Math.round(endT));
        const stepT = Math.max(1, Math.round(endTInt / 4));
        const markTimes = [];
        for (let t = stepT; t < endTInt; t += stepT) {
          if (markTimes.length < 3) markTimes.push(t);
        }
        markTimes.push(endTInt);

        for (const tPt of markTimes) {
          const dPt = vConst * tPt;
          const px = xMap(tPt);
          const py = yMap(dPt);

          ctx.save();
          ctx.strokeStyle = pal.curveD;
          ctx.globalAlpha = 0.4;
          ctx.lineWidth = isExpanded ? 1.8 : 1.3;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.moveTo(px, padT + plotH);
          ctx.lineTo(px, py);
          ctx.lineTo(padL, py);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.globalAlpha = 1;
          ctx.fillStyle = pal.curveD;
          ctx.beginPath();
          ctx.arc(px, py, isExpanded ? 8.5 : 6.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = pal.dotStroke;
          ctx.lineWidth = isExpanded ? 3 : 2.2;
          ctx.stroke();
          ctx.restore();

          extraBadges.push({
            px,
            py,
            label: `(${tPt} s, ${dPt} m)`,
            color: pal.curveD,
            isSelected: false,
          });
        }
      } else {
        // In Pursuit mode, show crisp start badge (0 s, d0 m) and end badge for Player
        extraBadges.push({
          px: xStart,
          py: yStart,
          label: `Jugador inicio (0 s, ${headStartM} m)`,
          color: pal.curveD,
          isSelected: false,
        });
        if (!pursuit.caught) {
          ctx.save();
          ctx.fillStyle = pal.curveD;
          ctx.beginPath();
          ctx.arc(xEnd, yEnd, isExpanded ? 7.5 : 5.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = pal.dotStroke;
          ctx.lineWidth = isExpanded ? 2.6 : 2;
          ctx.stroke();
          ctx.restore();
          extraBadges.push({
            px: xEnd,
            py: yEnd,
            label: `Jugador (${fmtCleanNum(endTPlot)} s, ${Math.round(headStartM + vConst * endTPlot)} m)`,
            color: pal.curveD,
            isSelected: false,
          });
        }
      }
    }

    // -------------------------------------------------------------------------
    // PURSUIT MODE SECOND FUNCTION: POLICE LINE d_P(t) + CATCH POINT
    // (Uses real piecewise policeTraceSamples in Persecución Libre so Heat/Turbo slopes show!)
    // -------------------------------------------------------------------------
    if (pursuit) {
      const rawPolicePts =
        pursuit.variant === 'free' && Array.isArray(pursuit.policeTraceSamples) && pursuit.policeTraceSamples.length >= 2
          ? pursuit.policeTraceSamples.map((pt) => ({ t: pt.t, d: pt.d }))
          : [
              { t: 0, d: 0 },
              { t: endT, d: policeEndD },
            ];
      const policePoly = rawPolicePts.slice();
      if (policePoly.length > 0 && policePoly[0].t > 0.01) {
        policePoly.unshift({ t: 0, d: 0 });
      }
      const lastPolPt = policePoly[policePoly.length - 1];
      const targetEndT = pursuit.caught && pursuit.catchPoint ? pursuit.catchPoint.t : endT;
      const targetEndD = pursuit.caught && pursuit.catchPoint ? pursuit.catchPoint.d : policeEndD;
      if (!lastPolPt || Math.abs(lastPolPt.t - targetEndT) > 0.05 || Math.abs(lastPolPt.d - targetEndD) > 2) {
        policePoly.push({ t: targetEndT, d: targetEndD });
      }

      const px0 = xMap(policePoly[0].t);
      const py0 = yMap(policePoly[0].d);
      const px1 = xMap(policePoly[policePoly.length - 1].t);
      const py1 = yMap(policePoly[policePoly.length - 1].d);

      ctx.save();
      ctx.strokeStyle = pal.policeCurve;
      ctx.lineWidth = isExpanded ? 5.6 : 4.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(px0, py0);
      for (let i = 1; i < policePoly.length; i++) {
        ctx.lineTo(xMap(policePoly[i].t), yMap(policePoly[i].d));
      }
      ctx.stroke();

      // Start & end dots for Police
      const pDotR = isExpanded ? 7.5 : 5.6;
      for (const [dx, dy] of [
        [px0, py0],
        [px1, py1],
      ]) {
        ctx.fillStyle = pal.policeCurve;
        ctx.beginPath();
        ctx.arc(dx, dy, pDotR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = pal.dotStroke;
        ctx.lineWidth = isExpanded ? 2.6 : 2;
        ctx.stroke();
      }
      ctx.restore();

      // Compact red 'P' circle cleanly beside the midpoint of Police curve
      const midPt = policePoly[Math.floor(policePoly.length * 0.5)] || { t: endT * 0.5, d: policeEndD * 0.5 };
      const pmx = xMap(midPt.t);
      const pmy = yMap(midPt.d);
      const pdx = px1 - px0;
      const pdy = py1 - py0;
      const plen = Math.max(1, Math.hypot(pdx, pdy));
      const pnx = -pdy / plen;
      const pny = pdx / plen;
      const pOff = isExpanded ? 26 : 21;
      const pcx = Math.max(padL + 18, Math.min(padL + plotW - 18, pmx + pnx * pOff));
      const pcy = Math.max(padT + 18, Math.min(padT + plotH - 18, pmy + pny * pOff));
      drawTramoLetterCircle(ctx, pcx, pcy, 'P', pal.policeCurve, true, pal, isExpanded);

      if (pursuit.caught && pursuit.catchPoint) {
        // HIGHLIGHT EXACT INTERSECTION / CATCH-UP POINT!
        const cx = xMap(pursuit.catchPoint.t);
        const cy = yMap(pursuit.catchPoint.d);

        ctx.save();
        // Dashed drop-lines to both axes so students read (t_alcance, d_alcance) directly!
        ctx.strokeStyle = pal.policeCurve;
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = isExpanded ? 2.2 : 1.6;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(cx, padT + plotH);
        ctx.lineTo(cx, cy);
        ctx.lineTo(padL, cy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Outer target halo
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, isExpanded ? 16 : 12.5, 0, Math.PI * 2);
        ctx.fillStyle = projectorLightTheme ? 'rgba(220, 38, 38, 0.16)' : 'rgba(253, 224, 71, 0.22)';
        ctx.fill();
        ctx.lineWidth = isExpanded ? 3 : 2.2;
        ctx.strokeStyle = pal.catchAccent;
        ctx.stroke();

        // Inner intersection dot
        ctx.beginPath();
        ctx.arc(cx, cy, isExpanded ? 7.5 : 5.8, 0, Math.PI * 2);
        ctx.fillStyle = pal.policeCurve;
        ctx.fill();
        ctx.strokeStyle = pal.dotStroke;
        ctx.lineWidth = isExpanded ? 2.6 : 2;
        ctx.stroke();
        ctx.restore();

        extraBadges.unshift({
          px: cx,
          py: cy,
          label: quizHideAnswers
            ? '★ Intersección (Alcance): (?, ?)'
            : `★ Alcance: (${fmtCleanNum(pursuit.catchPoint.t)} s, ${Math.round(pursuit.catchPoint.d)} m)`,
          color: pal.policeCurve,
          isSelected: true,
        });
      } else {
        // Player escaped: label Police endpoint clearly
        extraBadges.push({
          px: px1,
          py: py1,
          label: quizHideAnswers
            ? `Policía (${fmtCleanNum(endT)} s, ${policeEndD} m)`
            : `Policía (${fmtCleanNum(endT)} s, ${policeEndD} m · ${vPolice} m/s)`,
          color: pal.policeCurve,
          isSelected: false,
        });
      }
    }

    if (extraBadges.length > 0) {
      drawNonOverlappingBadges(
        ctx,
        extraBadges,
        { left: padL, right: padL + plotW, top: padT, bottom: padT + plotH },
        pal,
        isExpanded,
        reservedBoxes
      );
    }

    // 6. Live Scrubber Crosshair Dot (shows BOTH Player & Police dots in Pursuit mode!)
    const pt = evaluateAtTime(scrubTimeS);
    const sx = xMap(pt.t);
    const sy = yMap(pt.d);
    ctx.save();
    ctx.strokeStyle = pal.crosshair;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = isExpanded ? 2 : 1.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(sx, padT);
    ctx.lineTo(sx, padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Player scrubber dot
    ctx.fillStyle = pal.dotStroke;
    ctx.beginPath();
    ctx.arc(sx, sy, isExpanded ? 8.5 : 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.curveD;
    ctx.lineWidth = isExpanded ? 3.2 : 2.6;
    ctx.stroke();

    // Police scrubber dot
    if (pursuit) {
      const psy = yMap(pt.policeD);
      ctx.fillStyle = pal.dotStroke;
      ctx.beginPath();
      ctx.arc(sx, psy, isExpanded ? 8.5 : 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.policeCurve;
      ctx.lineWidth = isExpanded ? 3.2 : 2.6;
      ctx.stroke();
    }
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // GRAPH B: v(t) — VELOCIDAD vs TIEMPO (Proporción Inversa: v = 200 / t)
  // -------------------------------------------------------------------------
  function drawInverseVelocityGraph(targetCanvas, isExpanded) {
    const setup = setupHiDpiCanvas(targetCanvas, isExpanded ? 720 : 540, isExpanded ? 460 : 420);
    if (!setup || !currentSummary) return;
    const { ctx, w, h } = setup;
    const pal = getThemeColors(projectorLightTheme);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, w, h);

    const stages = getUniqueInverseStages();
    const refDist = getInverseRefDistM();
    const maxStageT = stages.reduce((acc, r) => Math.max(acc, r.t), 0);
    const maxStageV = stages.reduce((acc, r) => Math.max(acc, r.v), 0);
    const defaultMinT = refDist >= 1500 ? 80 : refDist >= 800 ? 60 : refDist >= 400 ? 50 : 25;
    const maxT = Math.max(defaultMinT, Math.ceil(maxStageT / 10) * 10);
    const maxV = Math.max(120, Math.ceil((maxStageV + 10) / 20) * 20);
    const divsX = 5;
    const divsY = 6;

    const tickFont = getAxisTickFont(w, isExpanded);
    const tickMarkLen = isExpanded ? 11 : 8;
    const tickGapY = isExpanded ? 10 : 8;
    const tickGapX = isExpanded ? 9 : 7;
    ctx.font = tickFont;

    const maxYLabelW = ctx.measureText(`${maxV} m/s`).width;
    const maxXLabelW = ctx.measureText(`${maxT} s`).width;
    const padL = Math.max(isExpanded ? 142 : 108, Math.ceil(maxYLabelW) + tickMarkLen + tickGapY + 14);
    const padR = Math.max(isExpanded ? 54 : 38, Math.ceil(maxXLabelW * 0.55) + 14);
    const padT = isExpanded ? 64 : 48;
    const padB = isExpanded ? 98 : 78;
    const plotW = Math.max(80, w - padL - padR);
    const plotH = Math.max(80, h - padT - padB);

    const xMap = (t) => padL + (Math.min(t, maxT) / maxT) * plotW;
    const yMap = (v) => padT + plotH - (Math.min(v, maxV) / maxV) * plotH;

    cachedPlotMeta[isExpanded ? 'zoom' : 'main'] = {
      padL,
      padT,
      plotW,
      plotH,
      maxX: maxT,
      maxY: maxV,
      xUnit: 's',
      yUnit: 'm/s',
    };

    // Minor half-gridlines + major gridlines
    ctx.strokeStyle = pal.gridMinor;
    ctx.lineWidth = 1;
    for (let i = 0; i < divsY; i++) {
      const gy = padT + ((i + 0.5) * plotH) / divsY;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
      ctx.stroke();
    }
    for (let i = 0; i < divsX; i++) {
      const gx = padL + ((i + 0.5) * plotW) / divsX;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }

    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = isExpanded ? 1.5 : 1.15;
    for (let i = 0; i <= divsY; i++) {
      const gy = padT + (plotH * i) / divsY;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
      ctx.stroke();
    }
    for (let i = 0; i <= divsX; i++) {
      const gx = padL + (plotW * i) / divsX;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }

    // Thick high-contrast axes + outward tick marks
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = isExpanded ? 3.2 : 2.5;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    for (let i = 0; i <= divsY; i++) {
      const gy = padT + (plotH * i) / divsY;
      ctx.moveTo(padL - tickMarkLen, gy);
      ctx.lineTo(padL, gy);
    }
    for (let i = 0; i <= divsX; i++) {
      const gx = padL + (plotW * i) / divsX;
      ctx.moveTo(gx, padT + plotH);
      ctx.lineTo(gx, padT + plotH + tickMarkLen);
    }
    ctx.stroke();

    // Big bold ticks
    ctx.font = tickFont;
    ctx.fillStyle = pal.tickText;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= divsY; i++) {
      const vTick = Math.round((maxV * (divsY - i)) / divsY);
      ctx.fillText(`${vTick} m/s`, padL - tickMarkLen - tickGapY, padT + (plotH * i) / divsY);
    }
    const pxPerXTick = plotW / divsX;
    const xLabelStride = pxPerXTick < maxXLabelW + (isExpanded ? 24 : 16) ? 2 : 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    let lastDrawnXRight = -Infinity;
    for (let i = 0; i <= divsX; i++) {
      const isEdge = i === 0 || i === divsX;
      if (!isEdge && i % xLabelStride !== 0) continue;
      const gx = padL + (plotW * i) / divsX;
      const lbl = `${Math.round((maxT * i) / divsX)} s`;
      const halfW = ctx.measureText(lbl).width * 0.5;
      if (i > 0 && gx - halfW < lastDrawnXRight + 10) continue;
      ctx.fillText(lbl, gx, padT + plotH + tickMarkLen + tickGapX);
      lastDrawnXRight = gx + halfW;
    }

    // Bold axis titles
    ctx.font = isExpanded
      ? '800 20px "Plus Jakarta Sans", "Inter", sans-serif'
      : '800 15px "Plus Jakarta Sans", "Inter", sans-serif';
    ctx.fillStyle = pal.titleV;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Eje Y: Velocidad v (m/s)', padL, isExpanded ? 18 : 12);
    ctx.textAlign = 'right';
    ctx.fillText(
      'Eje X: Tiempo disponible t (segundos)',
      padL + plotW,
      padT + plotH + tickMarkLen + (isExpanded ? 46 : 36)
    );

    // Constant-area proof rectangle (v · t = 200 m) for selected or latest stage
    const focusRow =
      stages.find((r) => r.idx === selectedSectorIdx) || stages[stages.length - 1] || stages[0];
    const reservedBoxes = [];
    if (focusRow) {
      const rowColor = projectorLightTheme ? focusRow.colorLight : focusRow.colorDark;
      const fx = xMap(focusRow.t);
      const fy = yMap(focusRow.v);
      const rw = fx - padL;
      const rh = padT + plotH - fy;
      ctx.save();
      ctx.fillStyle = rowColor;
      ctx.globalAlpha = projectorLightTheme ? 0.13 : 0.18;
      ctx.fillRect(padL, fy, rw, rh);
      ctx.strokeStyle = rowColor;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = isExpanded ? 2.4 : 1.8;
      ctx.strokeRect(padL, fy, rw, rh);

      const areaLabel = quizHideAnswers
        ? `Área = ? × ${fmtCleanNum(focusRow.t)} s = 200 m`
        : `${focusRow.v} × ${fmtCleanNum(focusRow.t)} = 200 m`;
      if (rw > 96 && rh > 34) {
        ctx.globalAlpha = 1;
        const aFont = isExpanded ? 15.5 : 12.5;
        ctx.font = `800 ${aFont}px "JetBrains Mono", monospace`;
        const tw = ctx.measureText(areaLabel).width + 16;
        const th = aFont + 10;
        const bx = padL + rw * 0.5 - tw * 0.5;
        const by = fy + rh * 0.5 - th * 0.5;
        drawRoundedRect(ctx, bx, by, tw, th, 6);
        ctx.fillStyle = pal.rectTextBg;
        ctx.fill();
        ctx.fillStyle = pal.rectText;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(areaLabel, padL + rw * 0.5, fy + rh * 0.5 + 0.5);
        reservedBoxes.push({ x: bx, y: by, w: tw, h: th });
      }
      ctx.restore();
    }

    // Smooth Hyperbola Curve v = d / t
    ctx.save();
    ctx.strokeStyle = pal.curveV;
    ctx.lineWidth = isExpanded ? 5 : 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    let started = false;
    const minCurveT = Math.max(1.5, refDist / maxV);
    for (let t = minCurveT; t <= maxT; t += 0.2) {
      const vVal = refDist / t;
      if (vVal > maxV) continue;
      const px = xMap(t);
      const py = yMap(vVal);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
    ctx.restore();

    const pursuit = getPursuitInfo();
    const constBanner = drawConstantBanner(
      ctx,
      pursuit
        ? quizHideAnswers
          ? `MODO RETO · 2 autos (d = ${refDist} m fijos) · Calcula v = ${refDist} / t`
          : `2 autos · d = ${refDist} m fijos (🔵 Jugador vs. 🔴 Policía)`
        : quizHideAnswers
          ? `MODO RETO: Distancia fija d = ${refDist} m · Calcula v = ${refDist} / t`
          : `Constante: d = v · t = ${refDist} m fijos`,
      padL + plotW - 10,
      padT + 10,
      pal,
      isExpanded
    );
    reservedBoxes.push(constBanner);

    // Plot every Player stage dot & clean non-overlapping coordinate badges
    const badgeItems = [];
    for (const r of stages) {
      const rowColor = projectorLightTheme ? r.colorLight : r.colorDark;
      const px = xMap(r.t);
      const py = yMap(r.v);
      const isSelected = selectedSectorIdx === r.idx;

      ctx.save();
      ctx.strokeStyle = rowColor;
      ctx.globalAlpha = isSelected ? 0.9 : 0.4;
      ctx.lineWidth = isExpanded ? 1.8 : 1.3;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(px, padT + plotH);
      ctx.lineTo(px, py);
      ctx.lineTo(padL, py);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.globalAlpha = 1;
      ctx.fillStyle = rowColor;
      ctx.beginPath();
      ctx.arc(px, py, isExpanded ? 9 : 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.dotStroke;
      ctx.lineWidth = isExpanded ? 3 : 2.2;
      ctx.stroke();
      ctx.restore();

      badgeItems.push({
        px,
        py,
        label: quizHideAnswers
          ? `${pursuit ? 'Jugador ' : ''}${r.letter}: (${fmtCleanNum(r.t)} s, ?)`
          : `${pursuit ? 'Jugador ' : ''}${r.letter}: (${fmtCleanNum(r.t)} s, ${r.v} m/s)`,
        color: rowColor,
        isSelected,
      });
    }

    // In Pursuit mode, plot the Police car's distinct red diamond marker on the same hyperbola!
    if (pursuit) {
      const vP = Math.max(1, Math.round(pursuit.policeSpeedMs || 40));
      const tP = INVERSE_REF_DIST_M / vP;
      const px = xMap(tP);
      const py = yMap(vP);

      ctx.save();
      ctx.strokeStyle = pal.policeCurve;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = isExpanded ? 2.2 : 1.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(px, padT + plotH);
      ctx.lineTo(px, py);
      ctx.lineTo(padL, py);
      ctx.stroke();
      ctx.setLineDash([]);

      // Red diamond marker for Police
      const dr = isExpanded ? 11 : 8.5;
      ctx.globalAlpha = 1;
      ctx.fillStyle = pal.policeCurve;
      ctx.beginPath();
      ctx.moveTo(px, py - dr);
      ctx.lineTo(px + dr, py);
      ctx.lineTo(px, py + dr);
      ctx.lineTo(px - dr, py);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.dotStroke;
      ctx.lineWidth = isExpanded ? 3 : 2.2;
      ctx.stroke();
      ctx.restore();

      badgeItems.unshift({
        px,
        py,
        label: quizHideAnswers
          ? `Policía P: (${fmtCleanNum(tP)} s, ?)`
          : `Policía P: (${fmtCleanNum(tP)} s, ${vP} m/s)`,
        color: pal.policeCurve,
        isSelected: true,
      });
    }

    drawNonOverlappingBadges(
      ctx,
      badgeItems,
      { left: padL, right: padL + plotW, top: padT, bottom: padT + plotH },
      pal,
      isExpanded,
      reservedBoxes
    );
  }

  // -------------------------------------------------------------------------
  // GRAPH C: t(v) — TIEMPO vs VELOCIDAD (Proporción Inversa: t = 200 / v)
  // -------------------------------------------------------------------------
  function drawInverseTimeGraph(targetCanvas, isExpanded) {
    const setup = setupHiDpiCanvas(targetCanvas, isExpanded ? 720 : 540, isExpanded ? 460 : 420);
    if (!setup || !currentSummary) return;
    const { ctx, w, h } = setup;
    const pal = getThemeColors(projectorLightTheme);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, w, h);

    const stages = getUniqueInverseStages();
    const refDist = getInverseRefDistM();
    const maxStageT = stages.reduce((acc, r) => Math.max(acc, r.t), 0);
    const maxStageV = stages.reduce((acc, r) => Math.max(acc, r.v), 0);
    const defaultMinT = refDist >= 1500 ? 80 : refDist >= 800 ? 60 : refDist >= 400 ? 50 : 25;
    const maxV = Math.max(120, Math.ceil((maxStageV + 10) / 20) * 20);
    const maxT = Math.max(defaultMinT, Math.ceil(maxStageT / 10) * 10);
    const divsX = 6;
    const divsY = 5;

    const tickFont = getAxisTickFont(w, isExpanded);
    const tickMarkLen = isExpanded ? 11 : 8;
    const tickGapY = isExpanded ? 10 : 8;
    const tickGapX = isExpanded ? 9 : 7;
    ctx.font = tickFont;

    const maxYLabelW = ctx.measureText(`${maxT} s`).width;
    const maxXLabelW = ctx.measureText(`${maxV} m/s`).width;
    const padL = Math.max(isExpanded ? 128 : 96, Math.ceil(maxYLabelW) + tickMarkLen + tickGapY + 16);
    const padR = Math.max(isExpanded ? 66 : 48, Math.ceil(maxXLabelW * 0.55) + 14);
    const padT = isExpanded ? 64 : 48;
    const padB = isExpanded ? 98 : 78;
    const plotW = Math.max(80, w - padL - padR);
    const plotH = Math.max(80, h - padT - padB);

    const xMap = (v) => padL + (Math.min(v, maxV) / maxV) * plotW;
    const yMap = (t) => padT + plotH - (Math.min(t, maxT) / maxT) * plotH;

    cachedPlotMeta[isExpanded ? 'zoom' : 'main'] = {
      padL,
      padT,
      plotW,
      plotH,
      maxX: maxV,
      maxY: maxT,
      xUnit: 'm/s',
      yUnit: 's',
    };

    // Minor half-gridlines + major gridlines
    ctx.strokeStyle = pal.gridMinor;
    ctx.lineWidth = 1;
    for (let i = 0; i < divsY; i++) {
      const gy = padT + ((i + 0.5) * plotH) / divsY;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
      ctx.stroke();
    }
    for (let i = 0; i < divsX; i++) {
      const gx = padL + ((i + 0.5) * plotW) / divsX;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }

    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = isExpanded ? 1.5 : 1.15;
    for (let i = 0; i <= divsY; i++) {
      const gy = padT + (plotH * i) / divsY;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
      ctx.stroke();
    }
    for (let i = 0; i <= divsX; i++) {
      const gx = padL + (plotW * i) / divsX;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }

    // Thick axes + outward tick marks
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = isExpanded ? 3.2 : 2.5;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    for (let i = 0; i <= divsY; i++) {
      const gy = padT + (plotH * i) / divsY;
      ctx.moveTo(padL - tickMarkLen, gy);
      ctx.lineTo(padL, gy);
    }
    for (let i = 0; i <= divsX; i++) {
      const gx = padL + (plotW * i) / divsX;
      ctx.moveTo(gx, padT + plotH);
      ctx.lineTo(gx, padT + plotH + tickMarkLen);
    }
    ctx.stroke();

    // Big bold ticks
    ctx.font = tickFont;
    ctx.fillStyle = pal.tickText;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= divsY; i++) {
      const tTick = Math.round((maxT * (divsY - i)) / divsY);
      ctx.fillText(`${tTick} s`, padL - tickMarkLen - tickGapY, padT + (plotH * i) / divsY);
    }
    const pxPerXTick = plotW / divsX;
    const xLabelStride = pxPerXTick < maxXLabelW + (isExpanded ? 24 : 16) ? 2 : 1;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    let lastDrawnXRight = -Infinity;
    for (let i = 0; i <= divsX; i++) {
      const isEdge = i === 0 || i === divsX;
      if (!isEdge && i % xLabelStride !== 0) continue;
      const gx = padL + (plotW * i) / divsX;
      const lbl = `${Math.round((maxV * i) / divsX)} m/s`;
      const halfW = ctx.measureText(lbl).width * 0.5;
      if (i > 0 && gx - halfW < lastDrawnXRight + 10) continue;
      ctx.fillText(lbl, gx, padT + plotH + tickMarkLen + tickGapX);
      lastDrawnXRight = gx + halfW;
    }

    // Bold axis titles
    ctx.font = isExpanded
      ? '800 20px "Plus Jakarta Sans", "Inter", sans-serif'
      : '800 15px "Plus Jakarta Sans", "Inter", sans-serif';
    ctx.fillStyle = pal.titleT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Eje Y: Tiempo t (segundos)', padL, isExpanded ? 18 : 12);
    ctx.textAlign = 'right';
    ctx.fillText(
      'Eje X: Velocidad constante v (m/s)',
      padL + plotW,
      padT + plotH + tickMarkLen + (isExpanded ? 46 : 36)
    );

    // Constant-area proof rectangle (v · t = 200 m)
    const focusRow =
      stages.find((r) => r.idx === selectedSectorIdx) || stages[stages.length - 1] || stages[0];
    const reservedBoxes = [];
    if (focusRow) {
      const rowColor = projectorLightTheme ? focusRow.colorLight : focusRow.colorDark;
      const fx = xMap(focusRow.v);
      const fy = yMap(focusRow.t);
      const rw = fx - padL;
      const rh = padT + plotH - fy;
      ctx.save();
      ctx.fillStyle = rowColor;
      ctx.globalAlpha = projectorLightTheme ? 0.13 : 0.18;
      ctx.fillRect(padL, fy, rw, rh);
      ctx.strokeStyle = rowColor;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = isExpanded ? 2.4 : 1.8;
      ctx.strokeRect(padL, fy, rw, rh);

      const areaLabel = quizHideAnswers
        ? `Área = ${focusRow.v} × ? = 200 m`
        : `${focusRow.v} × ${fmtCleanNum(focusRow.t)} = 200 m`;
      if (rw > 96 && rh > 34) {
        ctx.globalAlpha = 1;
        const aFont = isExpanded ? 15.5 : 12.5;
        ctx.font = `800 ${aFont}px "JetBrains Mono", monospace`;
        const tw = ctx.measureText(areaLabel).width + 16;
        const th = aFont + 10;
        const bx = padL + rw * 0.5 - tw * 0.5;
        const by = fy + rh * 0.5 - th * 0.5;
        drawRoundedRect(ctx, bx, by, tw, th, 6);
        ctx.fillStyle = pal.rectTextBg;
        ctx.fill();
        ctx.fillStyle = pal.rectText;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(areaLabel, padL + rw * 0.5, fy + rh * 0.5 + 0.5);
        reservedBoxes.push({ x: bx, y: by, w: tw, h: th });
      }
      ctx.restore();
    }

    // Smooth Hyperbola Curve t = d / v
    ctx.save();
    ctx.strokeStyle = pal.curveT;
    ctx.lineWidth = isExpanded ? 5 : 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    let started = false;
    const minCurveV = Math.max(6, refDist / maxT);
    for (let v = minCurveV; v <= maxV; v += 0.5) {
      const t = refDist / v;
      if (t > maxT) continue;
      const px = xMap(v);
      const py = yMap(t);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
    ctx.restore();

    const pursuit = getPursuitInfo();
    const constBanner = drawConstantBanner(
      ctx,
      pursuit
        ? quizHideAnswers
          ? `MODO RETO · 2 autos (d = ${refDist} m fijos) · Calcula t = ${refDist} / v`
          : `2 autos · d = ${refDist} m fijos (🔵 Jugador vs. 🔴 Policía)`
        : quizHideAnswers
          ? `MODO RETO: Distancia fija d = ${refDist} m · Calcula t = ${refDist} / v`
          : `Constante: d = v · t = ${refDist} m fijos`,
      padL + plotW - 10,
      padT + 10,
      pal,
      isExpanded
    );
    reservedBoxes.push(constBanner);

    const badgeItems = [];
    for (const r of stages) {
      const rowColor = projectorLightTheme ? r.colorLight : r.colorDark;
      const px = xMap(r.v);
      const py = yMap(r.t);
      const isSelected = selectedSectorIdx === r.idx;

      ctx.save();
      ctx.strokeStyle = rowColor;
      ctx.globalAlpha = isSelected ? 0.9 : 0.4;
      ctx.lineWidth = isExpanded ? 1.8 : 1.3;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(px, padT + plotH);
      ctx.lineTo(px, py);
      ctx.lineTo(padL, py);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.globalAlpha = 1;
      ctx.fillStyle = rowColor;
      ctx.beginPath();
      ctx.arc(px, py, isExpanded ? 9 : 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.dotStroke;
      ctx.lineWidth = isExpanded ? 3 : 2.2;
      ctx.stroke();
      ctx.restore();

      badgeItems.push({
        px,
        py,
        label: quizHideAnswers
          ? `${pursuit ? 'Jugador ' : ''}${r.letter}: (${r.v} m/s, ?)`
          : `${pursuit ? 'Jugador ' : ''}${r.letter}: (${r.v} m/s, ${fmtCleanNum(r.t)} s)`,
        color: rowColor,
        isSelected,
      });
    }

    // In Pursuit mode, plot the Police car's distinct red diamond marker on the same hyperbola!
    if (pursuit) {
      const vP = Math.max(1, Math.round(pursuit.policeSpeedMs || 40));
      const tP = INVERSE_REF_DIST_M / vP;
      const px = xMap(vP);
      const py = yMap(tP);

      ctx.save();
      ctx.strokeStyle = pal.policeCurve;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = isExpanded ? 2.2 : 1.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(px, padT + plotH);
      ctx.lineTo(px, py);
      ctx.lineTo(padL, py);
      ctx.stroke();
      ctx.setLineDash([]);

      const dr = isExpanded ? 11 : 8.5;
      ctx.globalAlpha = 1;
      ctx.fillStyle = pal.policeCurve;
      ctx.beginPath();
      ctx.moveTo(px, py - dr);
      ctx.lineTo(px + dr, py);
      ctx.lineTo(px, py + dr);
      ctx.lineTo(px - dr, py);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.dotStroke;
      ctx.lineWidth = isExpanded ? 3 : 2.2;
      ctx.stroke();
      ctx.restore();

      badgeItems.unshift({
        px,
        py,
        label: quizHideAnswers
          ? `Policía P: (${vP} m/s, ?)`
          : `Policía P: (${vP} m/s, ${fmtCleanNum(tP)} s)`,
        color: pal.policeCurve,
        isSelected: true,
      });
    }

    drawNonOverlappingBadges(
      ctx,
      badgeItems,
      { left: padL, right: padL + plotW, top: padT, bottom: padT + plotH },
      pal,
      isExpanded,
      reservedBoxes
    );
  }

  // -------------------------------------------------------------------------
  // PURSUIT GRAPH B: v(t) — 2 FUNCIONES EN EL MISMO PLANO (v_J(t) vs v_P(t))
  // -------------------------------------------------------------------------
  function drawPursuitVelocityGraph(targetCanvas, isExpanded) {
    const setup = setupHiDpiCanvas(targetCanvas, isExpanded ? 720 : 540, isExpanded ? 460 : 420);
    if (!setup || !currentSummary) return;
    const { ctx, w, h } = setup;
    const pal = getThemeColors(projectorLightTheme);
    const pursuit = getPursuitInfo();
    if (!pursuit) return;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, w, h);

    const segs = getDirectSegments();
    const vPolice = Math.max(1, Math.round(pursuit.policeSpeedMs || 40));
    const endT = Math.max(1, currentSummary.totalTimeS || 1);
    let peakV = Math.max(vPolice, 40);
    for (const seg of segs) {
      if (seg.speedMs > peakV) peakV = seg.speedMs;
    }

    const xAxis = computeNiceAxis(Math.max(5, Math.ceil(endT)), 5, 8);
    const yAxis = computeNiceAxis(Math.max(50, peakV * 1.15), 5, 7);
    const maxT = xAxis.max;
    const maxV = yAxis.max;

    const tickFont = getAxisTickFont(w, isExpanded);
    const tickMarkLen = isExpanded ? 11 : 8;
    const tickGapY = isExpanded ? 10 : 8;
    const tickGapX = isExpanded ? 9 : 7;
    ctx.font = tickFont;

    const maxYLabelW = ctx.measureText(`${Math.round(maxV)} m/s`).width;
    const maxXLabelW = ctx.measureText(`${Math.round(maxT)} s`).width;
    const padL = Math.max(isExpanded ? 142 : 108, Math.ceil(maxYLabelW) + tickMarkLen + tickGapY + 14);
    const padR = Math.max(isExpanded ? 54 : 38, Math.ceil(maxXLabelW * 0.55) + 14);
    const padT = isExpanded ? 64 : 48;
    const padB = isExpanded ? 98 : 78;
    const plotW = Math.max(80, w - padL - padR);
    const plotH = Math.max(80, h - padT - padB);

    const xMap = (t) => padL + (Math.min(t, maxT) / maxT) * plotW;
    const yMap = (v) => padT + plotH - (Math.min(v, maxV) / maxV) * plotH;

    cachedPlotMeta[isExpanded ? 'zoom' : 'main'] = {
      padL,
      padT,
      plotW,
      plotH,
      maxX: maxT,
      maxY: maxV,
      xUnit: 's',
      yUnit: 'm/s',
    };

    // Gridlines
    ctx.strokeStyle = pal.gridMinor;
    ctx.lineWidth = 1;
    for (let i = 0; i < yAxis.count; i++) {
      const gy = padT + plotH - ((i + 0.5) / yAxis.count) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
      ctx.stroke();
    }
    for (let i = 0; i < xAxis.count; i++) {
      const gx = padL + ((i + 0.5) / xAxis.count) * plotW;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = isExpanded ? 1.5 : 1.15;
    for (let i = 0; i <= yAxis.count; i++) {
      const gy = padT + plotH - (i / yAxis.count) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
      ctx.stroke();
    }
    for (let i = 0; i <= xAxis.count; i++) {
      const gx = padL + (i / xAxis.count) * plotW;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }

    // Thick axes + outward tick marks
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = isExpanded ? 3.2 : 2.5;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    for (let i = 0; i <= yAxis.count; i++) {
      const gy = padT + plotH - (i / yAxis.count) * plotH;
      ctx.moveTo(padL - tickMarkLen, gy);
      ctx.lineTo(padL, gy);
    }
    for (let i = 0; i <= xAxis.count; i++) {
      const gx = padL + (i / xAxis.count) * plotW;
      ctx.moveTo(gx, padT + plotH);
      ctx.lineTo(gx, padT + plotH + tickMarkLen);
    }
    ctx.stroke();

    // Bold axis tick numbers
    ctx.font = tickFont;
    ctx.fillStyle = pal.tickText;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= yAxis.count; i++) {
      const gy = padT + plotH - (i / yAxis.count) * plotH;
      ctx.fillText(`${Math.round(i * yAxis.step)} m/s`, padL - tickMarkLen - tickGapY, gy);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const pxPerXTick = plotW / Math.max(1, xAxis.count);
    const xStride = pxPerXTick < maxXLabelW + (isExpanded ? 24 : 16) ? 2 : 1;
    let lastDrawnXRight = -Infinity;
    for (let i = 0; i <= xAxis.count; i++) {
      const isEdge = i === 0 || i === xAxis.count;
      if (!isEdge && i % xStride !== 0) continue;
      const gx = padL + (i / xAxis.count) * plotW;
      const lbl = `${Math.round(i * xAxis.step)} s`;
      const halfW = ctx.measureText(lbl).width * 0.5;
      if (i > 0 && gx - halfW < lastDrawnXRight + 10) continue;
      ctx.fillText(lbl, gx, padT + plotH + tickMarkLen + tickGapX);
      lastDrawnXRight = gx + halfW;
    }

    // Bold axis titles
    ctx.font = isExpanded
      ? '800 20px "Plus Jakarta Sans", "Inter", sans-serif'
      : '800 15px "Plus Jakarta Sans", "Inter", sans-serif';
    ctx.fillStyle = pal.titleV;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Eje Y: Velocidad v (m/s)', padL, isExpanded ? 18 : 12);
    ctx.textAlign = 'right';
    ctx.fillText(
      'Eje X: Tiempo t (segundos)',
      padL + plotW,
      padT + plotH + tickMarkLen + (isExpanded ? 46 : 36)
    );

    // Function 2 (Red): Police v_P(t) = constant horizontal line
    ctx.save();
    const yPol = yMap(vPolice);
    ctx.strokeStyle = pal.policeCurve;
    ctx.lineWidth = isExpanded ? 5.2 : 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(xMap(0), yPol);
    ctx.lineTo(xMap(endT), yPol);
    ctx.stroke();
    ctx.fillStyle = pal.policeCurve;
    ctx.beginPath();
    ctx.arc(xMap(endT), yPol, isExpanded ? 8.5 : 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.dotStroke;
    ctx.lineWidth = isExpanded ? 2.6 : 2;
    ctx.stroke();
    ctx.restore();

    // Function 1 (Cyan): Player v_J(t) — constant horizontal or piecewise steps!
    ctx.save();
    ctx.strokeStyle = pal.curveD;
    ctx.lineWidth = isExpanded ? 5.8 : 4.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (segs.length > 0) {
      for (let i = 0; i < segs.length; i++) {
        const sg = segs[i];
        const x0 = xMap(sg.startTimeS);
        const x1 = xMap(sg.endTimeS);
        const yv = yMap(sg.speedMs);
        if (i === 0) ctx.moveTo(x0, yv);
        else ctx.lineTo(x0, yv);
        ctx.lineTo(x1, yv);
      }
    } else {
      const vJ = Math.round(pursuit.playerInitialSpeedMs || currentSummary.avgSpeedMs || 20);
      ctx.moveTo(xMap(0), yMap(vJ));
      ctx.lineTo(xMap(endT), yMap(vJ));
    }
    ctx.stroke();
    const lastSeg = segs[segs.length - 1];
    const lastVJ = lastSeg ? lastSeg.speedMs : Math.round(pursuit.playerInitialSpeedMs || 20);
    ctx.fillStyle = pal.curveD;
    ctx.beginPath();
    ctx.arc(xMap(endT), yMap(lastVJ), isExpanded ? 8.5 : 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.dotStroke;
    ctx.lineWidth = isExpanded ? 2.6 : 2;
    ctx.stroke();
    ctx.restore();

    // Crisp Legend Banner
    const reservedBoxes = [];
    reservedBoxes.push(
      drawTopCalloutBox(
        ctx,
        quizHideAnswers
          ? 'MODO RETO · 🔵 Jugador v_J(t) vs. 🔴 Policía v_P(t) · Lee ambas velocidades'
          : `🔵 Jugador v_J (${segs.length > 1 ? 'Libre · varios tramos' : `${lastVJ} m/s fija`})  vs.  🔴 Policía v_P = ${vPolice} m/s`,
        padL + 12,
        padT + 10,
        pal.constBorder,
        pal,
        isExpanded
      )
    );

    const badgeItems = [
      {
        px: xMap(endT),
        py: yPol,
        label: quizHideAnswers ? 'Policía: v_P = ? m/s' : `Policía: v_P = ${vPolice} m/s`,
        color: pal.policeCurve,
        isSelected: true,
      },
      {
        px: xMap(endT),
        py: yMap(lastVJ),
        label: quizHideAnswers ? 'Jugador: v_J = ? m/s' : `Jugador: v_J = ${lastVJ} m/s`,
        color: pal.curveD,
        isSelected: true,
      },
    ];
    drawNonOverlappingBadges(
      ctx,
      badgeItems,
      { left: padL, right: padL + plotW, top: padT, bottom: padT + plotH },
      pal,
      isExpanded,
      reservedBoxes
    );
  }

  // -------------------------------------------------------------------------
  // PURSUIT GRAPH C: t(d) — 2 FUNCIONES EN EL MISMO PLANO (t_J(d) vs t_P(d))
  // -------------------------------------------------------------------------
  function drawPursuitTimeGraph(targetCanvas, isExpanded) {
    const setup = setupHiDpiCanvas(targetCanvas, isExpanded ? 720 : 540, isExpanded ? 460 : 420);
    if (!setup || !currentSummary) return;
    const { ctx, w, h } = setup;
    const pal = getThemeColors(projectorLightTheme);
    const pursuit = getPursuitInfo();
    if (!pursuit) return;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, w, h);

    const headStartM = Math.max(0, Math.round(pursuit.headStartM || 0));
    const vPolice = Math.max(1, Math.round(pursuit.policeSpeedMs || 40));
    const segs = getDirectSegments();
    const endT = Math.max(1, currentSummary.totalTimeS || 1);
    const playerEndD = Math.max(headStartM + 50, Math.round(pursuit.playerEndDistM || headStartM + 200));
    const policeEndD = Math.round(pursuit.policeEndDistM || vPolice * endT);
    const maxDistRaw = Math.max(playerEndD, policeEndD, 200);

    const xAxis = computeNiceAxis(maxDistRaw, 5, 8);
    const yAxis = computeNiceAxis(Math.max(5, Math.ceil(endT)), 5, 7);
    const maxD = xAxis.max;
    const maxT = yAxis.max;

    const tickFont = getAxisTickFont(w, isExpanded);
    const tickMarkLen = isExpanded ? 11 : 8;
    const tickGapY = isExpanded ? 10 : 8;
    const tickGapX = isExpanded ? 9 : 7;
    ctx.font = tickFont;

    const maxYLabelW = ctx.measureText(`${Math.round(maxT)} s`).width;
    const maxXLabelW = ctx.measureText(`${Math.round(maxD).toLocaleString()} m`).width;
    const padL = Math.max(isExpanded ? 128 : 96, Math.ceil(maxYLabelW) + tickMarkLen + tickGapY + 14);
    const padR = Math.max(isExpanded ? 66 : 48, Math.ceil(maxXLabelW * 0.55) + 14);
    const padT = isExpanded ? 64 : 48;
    const padB = isExpanded ? 98 : 78;
    const plotW = Math.max(80, w - padL - padR);
    const plotH = Math.max(80, h - padT - padB);

    const xMap = (d) => padL + (Math.min(d, maxD) / maxD) * plotW;
    const yMap = (t) => padT + plotH - (Math.min(t, maxT) / maxT) * plotH;

    cachedPlotMeta[isExpanded ? 'zoom' : 'main'] = {
      padL,
      padT,
      plotW,
      plotH,
      maxX: maxD,
      maxY: maxT,
      xUnit: 'm',
      yUnit: 's',
    };

    // Gridlines
    ctx.strokeStyle = pal.gridMinor;
    ctx.lineWidth = 1;
    for (let i = 0; i < yAxis.count; i++) {
      const gy = padT + plotH - ((i + 0.5) / yAxis.count) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
      ctx.stroke();
    }
    for (let i = 0; i < xAxis.count; i++) {
      const gx = padL + ((i + 0.5) / xAxis.count) * plotW;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = isExpanded ? 1.5 : 1.15;
    for (let i = 0; i <= yAxis.count; i++) {
      const gy = padT + plotH - (i / yAxis.count) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
      ctx.stroke();
    }
    for (let i = 0; i <= xAxis.count; i++) {
      const gx = padL + (i / xAxis.count) * plotW;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }

    // Thick axes + outward tick marks
    ctx.strokeStyle = pal.axis;
    ctx.lineWidth = isExpanded ? 3.2 : 2.5;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    for (let i = 0; i <= yAxis.count; i++) {
      const gy = padT + plotH - (i / yAxis.count) * plotH;
      ctx.moveTo(padL - tickMarkLen, gy);
      ctx.lineTo(padL, gy);
    }
    for (let i = 0; i <= xAxis.count; i++) {
      const gx = padL + (i / xAxis.count) * plotW;
      ctx.moveTo(gx, padT + plotH);
      ctx.lineTo(gx, padT + plotH + tickMarkLen);
    }
    ctx.stroke();

    // Bold axis tick numbers
    ctx.font = tickFont;
    ctx.fillStyle = pal.tickText;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= yAxis.count; i++) {
      const gy = padT + plotH - (i / yAxis.count) * plotH;
      ctx.fillText(`${Math.round(i * yAxis.step)} s`, padL - tickMarkLen - tickGapY, gy);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const pxPerXTick = plotW / Math.max(1, xAxis.count);
    const xStride = pxPerXTick < maxXLabelW + (isExpanded ? 24 : 16) ? 2 : 1;
    let lastDrawnXRight = -Infinity;
    for (let i = 0; i <= xAxis.count; i++) {
      const isEdge = i === 0 || i === xAxis.count;
      if (!isEdge && i % xStride !== 0) continue;
      const gx = padL + (i / xAxis.count) * plotW;
      const lbl = `${Math.round(i * xAxis.step).toLocaleString()} m`;
      const halfW = ctx.measureText(lbl).width * 0.5;
      if (i > 0 && gx - halfW < lastDrawnXRight + 10) continue;
      ctx.fillText(lbl, gx, padT + plotH + tickMarkLen + tickGapX);
      lastDrawnXRight = gx + halfW;
    }

    // Bold axis titles
    ctx.font = isExpanded
      ? '800 20px "Plus Jakarta Sans", "Inter", sans-serif'
      : '800 15px "Plus Jakarta Sans", "Inter", sans-serif';
    ctx.fillStyle = pal.titleT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('Eje Y: Tiempo t (segundos)', padL, isExpanded ? 18 : 12);
    ctx.textAlign = 'right';
    ctx.fillText(
      'Eje X: Distancia d (metros)',
      padL + plotW,
      padT + plotH + tickMarkLen + (isExpanded ? 46 : 36)
    );

    // Function 2 (Red): Police t_P(d) = d / v_P from (0, 0) to (policeEndD, endT)
    ctx.save();
    ctx.strokeStyle = pal.policeCurve;
    ctx.lineWidth = isExpanded ? 5.2 : 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(xMap(0), yMap(0));
    ctx.lineTo(xMap(policeEndD), yMap(endT));
    ctx.stroke();
    ctx.fillStyle = pal.policeCurve;
    ctx.beginPath();
    ctx.arc(xMap(policeEndD), yMap(endT), isExpanded ? 8.5 : 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.dotStroke;
    ctx.lineWidth = isExpanded ? 2.6 : 2;
    ctx.stroke();
    ctx.restore();

    // Function 1 (Cyan): Player t_J(d) starting from (headStartM, 0)
    ctx.save();
    ctx.strokeStyle = pal.curveD;
    ctx.lineWidth = isExpanded ? 5.8 : 4.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (segs.length > 0) {
      ctx.moveTo(xMap(segs[0].startDistM), yMap(segs[0].startTimeS));
      for (const sg of segs) {
        ctx.lineTo(xMap(sg.endDistM), yMap(sg.endTimeS));
      }
    } else {
      ctx.moveTo(xMap(headStartM), yMap(0));
      ctx.lineTo(xMap(playerEndD), yMap(endT));
    }
    ctx.stroke();
    ctx.fillStyle = pal.curveD;
    ctx.beginPath();
    ctx.arc(xMap(headStartM), yMap(0), isExpanded ? 7.5 : 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(xMap(playerEndD), yMap(endT), isExpanded ? 8.5 : 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pal.dotStroke;
    ctx.lineWidth = isExpanded ? 2.6 : 2;
    ctx.stroke();
    ctx.restore();

    const reservedBoxes = [];
    const badgeItems = [];
    reservedBoxes.push(
      drawTopCalloutBox(
        ctx,
        quizHideAnswers
          ? `MODO RETO · 🔵 Jugador t_J(d) (sale en ${headStartM} m) vs. 🔴 Policía t_P(d) = d / v_P`
          : `🔵 Jugador t_J(d) (sale en ${headStartM} m) vs. 🔴 Policía t_P(d) = d / ${vPolice}`,
        padL + 12,
        padT + 10,
        pal.constBorder,
        pal,
        isExpanded
      )
    );

    if (pursuit.caught && pursuit.catchPoint) {
      const cx = xMap(pursuit.catchPoint.d);
      const cy = yMap(pursuit.catchPoint.t);
      ctx.save();
      ctx.strokeStyle = pal.catchAccent;
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = isExpanded ? 2.2 : 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, padT + plotH);
      ctx.lineTo(cx, cy);
      ctx.lineTo(padL, cy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(cx, cy, isExpanded ? 11 : 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.policeCurve;
      ctx.lineWidth = isExpanded ? 3.2 : 2.4;
      ctx.stroke();
      ctx.restore();

      badgeItems.push({
        px: cx,
        py: cy,
        label: quizHideAnswers
          ? '★ Alcance: (d = ?, t = ?)'
          : `★ Alcance: (${Math.round(pursuit.catchPoint.d)} m, ${fmtCleanNum(pursuit.catchPoint.t)} s)`,
        color: pal.policeCurve,
        isSelected: true,
      });
    } else {
      badgeItems.push(
        {
          px: xMap(playerEndD),
          py: yMap(endT),
          label: `Jugador: (${playerEndD} m, ${fmtCleanNum(endT)} s)`,
          color: pal.curveD,
          isSelected: true,
        },
        {
          px: xMap(policeEndD),
          py: yMap(endT),
          label: `Policía: (${policeEndD} m, ${fmtCleanNum(endT)} s)`,
          color: pal.policeCurve,
          isSelected: true,
        }
      );
    }

    drawNonOverlappingBadges(
      ctx,
      badgeItems,
      { left: padL, right: padL + plotW, top: padT, bottom: padT + plotH },
      pal,
      isExpanded,
      reservedBoxes
    );
  }

  function drawActiveGraphOn(targetCanvas, isExpanded) {
    if (!targetCanvas || !currentSummary) return;
    const pursuit = getPursuitInfo();
    if (activeFocus === 'd') {
      drawDistanceGraph(targetCanvas, isExpanded);
    } else if (activeFocus === 'v') {
      if (pursuit) drawPursuitVelocityGraph(targetCanvas, isExpanded);
      else drawInverseVelocityGraph(targetCanvas, isExpanded);
    } else {
      if (pursuit) drawPursuitTimeGraph(targetCanvas, isExpanded);
      else drawInverseTimeGraph(targetCanvas, isExpanded);
    }
    const plotKey = isExpanded ? 'zoom' : 'main';
    drawPostRunPinsOverlay(targetCanvas, plotKey, isExpanded);
  }

  function drawAllGraphs() {
    syncThemeUI();
    drawActiveGraphOn(mainCanvas, false);
    if (isZoomOpen) {
      drawActiveGraphOn(zoomCanvas, true);
      updateZoomHeaderFormula();
    }
    updateScrubberReadouts();
  }

  function buildSoloVelVerdictHtml(vc) {
    if (!vc) return '';
    const diffT = vc.actualTimeS - vc.targetTimeS;
    const isExact = vc.reachedGoal && Math.abs(diffT) <= 0.5;
    if (!vc.reachedGoal) {
      return (
        `<div class="mru-pred-verdict is-miss">` +
          `<div class="mru-verdict-head">❌ ¡PERDISTE! · CARRERA INCOMPLETA</div>` +
          `<div class="mru-verdict-body">Meta era <strong>${vc.distM} m en ${vc.targetTimeS} s</strong> (necesitabas <strong>v = ${vc.requiredSpeedMs} m/s</strong>).</div>` +
        `</div>`
      );
    }
    if (isExact) {
      return (
        `<div class="mru-pred-verdict is-ok">` +
          `<div class="mru-verdict-head">🏆 ¡GANASTE! · ¡CÁLCULO EXACTO CON v = d / t!</div>` +
          `<div class="mru-verdict-body">Pusiste <strong>v = ${vc.studentSpeedMs} m/s</strong> y cruzaste los <strong>${vc.distM} m</strong> justo en <strong>${fmtCleanNum(vc.actualTimeS)} s</strong> (meta: ${vc.targetTimeS} s).</div>` +
        `</div>`
      );
    }
    const tooSlow = diffT > 0;
    return (
      `<div class="mru-pred-verdict is-miss">` +
        `<div class="mru-verdict-head">❌ ¡PERDISTE! · ${tooSlow ? 'TE FALTÓ VELOCIDAD' : 'TE PASASTE DE VELOCIDAD'}</div>` +
        `<div class="mru-verdict-body">Con <strong>${vc.studentSpeedMs} m/s</strong> tardaste <strong>${fmtCleanNum(vc.actualTimeS)} s</strong> (meta: <strong>${vc.targetTimeS} s</strong>). Con v = ${vc.distM} / ${vc.targetTimeS} necesitabas <strong>${vc.requiredSpeedMs} m/s</strong>.</div>` +
      `</div>`
    );
  }

  function buildPredictionVerdictHtml(pursuit) {
    if (!pursuit || pursuit.variant !== 'guided') return '';

    const d0 = Math.round(pursuit.headStartM || 200);
    const vJ = Math.round(pursuit.playerInitialSpeedMs || 20);
    const vP = Math.round(pursuit.policeSpeedMs || 40);

    // Special active challenge for Pursuit v = d/t: did the student's police speed catch at t_meta?
    if (pursuit.velChallenge) {
      const vc = pursuit.velChallenge;
      const caught = Boolean(pursuit.caught && pursuit.catchPoint);
      const tReal = caught ? pursuit.catchPoint.t : null;
      const isExact = caught && Math.abs(tReal - vc.targetTimeS) <= 0.6;
      if (isExact) {
        return (
          `<div class="mru-pred-verdict is-ok">` +
            `<div class="mru-verdict-head">🏆 ¡GANASTE! · ¡ACERTASTE TU CÁLCULO CON v = d / t!</div>` +
            `<div class="mru-verdict-body">Asignaste <strong>v_P = ${vc.studentPoliceSpeedMs} m/s</strong> y la patrulla te alcanzó justo en <strong>t = ${fmtCleanNum(tReal)} s</strong> (<strong>d = ${Math.round(pursuit.catchPoint.d)} m</strong>).</div>` +
          `</div>`
        );
      }
      if (caught && tReal < vc.targetTimeS - 0.6) {
        return (
          `<div class="mru-pred-verdict is-miss">` +
            `<div class="mru-verdict-head">❌ ¡PERDISTE! · TE EQUIVOCASTE EN TU CÁLCULO (MUY RÁPIDA)</div>` +
            `<div class="mru-verdict-body">Con <strong>${vc.studentPoliceSpeedMs} m/s</strong> te alcanzó antes, en <strong>t = ${fmtCleanNum(tReal)} s</strong> (la meta era <strong>${vc.targetTimeS} s</strong> en ${vc.targetDistM} m).</div>` +
            `<div class="mru-verdict-formula">Cálculo exacto: v_P = ${vc.targetDistM} m / ${vc.targetTimeS} s = <strong>${vc.requiredPoliceSpeedMs} m/s</strong></div>` +
          `</div>`
        );
      }
      if (caught && tReal > vc.targetTimeS + 0.6) {
        return (
          `<div class="mru-pred-verdict is-miss">` +
            `<div class="mru-verdict-head">❌ ¡PERDISTE! · TE EQUIVOCASTE EN TU CÁLCULO (MUY LENTA)</div>` +
            `<div class="mru-verdict-body">Con <strong>${vc.studentPoliceSpeedMs} m/s</strong> la patrulla te alcanzó tarde, hasta <strong>t = ${fmtCleanNum(tReal)} s</strong> (la meta era <strong>${vc.targetTimeS} s</strong> en ${vc.targetDistM} m).</div>` +
            `<div class="mru-verdict-formula">Cálculo exacto: v_P = ${vc.targetDistM} m / ${vc.targetTimeS} s = <strong>${vc.requiredPoliceSpeedMs} m/s</strong></div>` +
          `</div>`
        );
      }
      return (
        `<div class="mru-pred-verdict is-miss">` +
          `<div class="mru-verdict-head">❌ ¡PERDISTE! · TE EQUIVOCASTE EN TU CÁLCULO (MUY LENTA)</div>` +
          `<div class="mru-verdict-body">Con <strong>${vc.studentPoliceSpeedMs} m/s</strong> la patrulla nunca logró alcanzarte para llegar a <strong>${vc.targetDistM} m</strong> en <strong>${vc.targetTimeS} s</strong>.</div>` +
          `<div class="mru-verdict-formula">Cálculo exacto: v_P = ${vc.targetDistM} m / ${vc.targetTimeS} s = <strong>${vc.requiredPoliceSpeedMs} m/s</strong></div>` +
        `</div>`
      );
    }

    const pred = pursuit.prediction || { distM: null, timeS: null, neverCatch: false };
    const hasPred = Boolean(pred.neverCatch || pred.distM !== null || pred.timeS !== null);
    const theo = pursuit.theoreticalCatch;
    const realCatch = pursuit.caught && pursuit.catchPoint ? pursuit.catchPoint : theo;
    const formulaExpl =
      realCatch && vP > vJ
        ? `Cálculo real: t = d₀ / (v_P − v_J) = ${d0} / (${vP} − ${vJ}) = <strong>${fmtCleanNum(realCatch.t)} s</strong> · d = ${vP} · ${fmtCleanNum(realCatch.t)} = <strong>${Math.round(realCatch.d)} m</strong>`
        : `Como v_J (${vJ} m/s) ≥ v_P (${vP} m/s), la patrulla nunca logra recortar los ${d0} m de ventaja.`;

    if (!hasPred) {
      return (
        `<div class="mru-pred-verdict is-neutral">` +
          `<div class="mru-verdict-head">ℹ️ NO ANOTASTE UN PRONÓSTICO ANTES DE CORRER</div>` +
          `<div class="mru-verdict-body">${
            realCatch
              ? `La patrulla te alcanzó en <strong>d = ${Math.round(realCatch.d)} m</strong> (en <strong>t = ${fmtCleanNum(realCatch.t)} s</strong>). Anota tu cálculo en el Menú Principal para comprobar si aciertas.`
              : `La patrulla nunca pudo alcanzarte. Anota tu pronóstico en el Menú Principal en la próxima carrera.`
          }</div>` +
          `<div class="mru-verdict-formula">${formulaExpl}</div>` +
        `</div>`
      );
    }

    if (pred.neverCatch) {
      const correct = !realCatch;
      return (
        `<div class="mru-pred-verdict ${correct ? 'is-ok' : 'is-miss'}">` +
          `<div class="mru-verdict-head">${correct ? '🏆 ¡GANASTE! · ¡ACERTASTE TU PRONÓSTICO!' : '❌ ¡PERDISTE! · NO SE CUMPLIÓ TU PRONÓSTICO'}</div>` +
          `<div class="mru-verdict-body">` +
            `Dijiste <strong>"Nunca me alcanza"</strong> · ` +
            (realCatch
              ? `¡Sí te alcanzó! La patrulla te atrapó en <strong>d = ${Math.round(realCatch.d)} m</strong> (en <strong>t = ${fmtCleanNum(realCatch.t)} s</strong>).`
              : `¡Exacto! Como v_J ≥ v_P, la patrulla nunca logra recortar tu ventaja.`) +
          `</div>` +
          `<div class="mru-verdict-formula">${formulaExpl}</div>` +
        `</div>`
      );
    }

    const parts = [];
    let isHit = true;
    if (pred.distM !== null) {
      if (realCatch) {
        const realD = Math.round(realCatch.d);
        const diffD = Math.abs(Math.round(pred.distM) - realD);
        const pctD = diffD / Math.max(1, realD);
        if (pctD > 0.06 && diffD > 15) isHit = false;
        parts.push(
          diffD === 0
            ? `Dijiste <strong>${Math.round(pred.distM)} m</strong> y la patrulla te alcanzó exactamente en <strong>${realD} m</strong> (t = ${fmtCleanNum(realCatch.t)} s).`
            : `Dijiste <strong>${Math.round(pred.distM)} m</strong>, pero la patrulla te alcanzó en <strong>${realD} m</strong> (t = ${fmtCleanNum(realCatch.t)} s). Diferencia: <strong>${diffD} m</strong>.`
        );
      } else {
        isHit = false;
        parts.push(`Dijiste <strong>${Math.round(pred.distM)} m</strong>, pero la patrulla <strong>nunca te alcanza</strong> porque tu auto es igual o más rápido.`);
      }
    }
    if (pred.timeS !== null) {
      if (realCatch) {
        const diffT = Math.abs(pred.timeS - realCatch.t);
        if (diffT > 0.8 && diffT / Math.max(1, realCatch.t) > 0.06) isHit = false;
        parts.push(
          diffT < 0.25
            ? `Dijiste <strong>${fmtCleanNum(pred.timeS)} s</strong> y la patrulla te alcanzó justo en <strong>${fmtCleanNum(realCatch.t)} s</strong> (d = ${Math.round(realCatch.d)} m).`
            : `Dijiste <strong>${fmtCleanNum(pred.timeS)} s</strong>, pero la patrulla te alcanzó en <strong>${fmtCleanNum(realCatch.t)} s</strong> (d = ${Math.round(realCatch.d)} m). Diferencia: <strong>${fmtCleanNum(diffT)} s</strong>.`
        );
      } else {
        isHit = false;
        parts.push(`Dijiste <strong>${fmtCleanNum(pred.timeS)} s</strong>, pero la patrulla <strong>nunca te alcanza</strong>.`);
      }
    }

    return (
      `<div class="mru-pred-verdict ${isHit ? 'is-ok' : 'is-miss'}">` +
        `<div class="mru-verdict-head">${isHit ? '🏆 ¡GANASTE! · ¡ACERTASTE TU PRONÓSTICO!' : '❌ ¡PERDISTE! · NO SE CUMPLIÓ TU PRONÓSTICO'}</div>` +
        `<div class="mru-verdict-body">${parts.join(' ')}</div>` +
        `<div class="mru-verdict-formula">${formulaExpl}</div>` +
      `</div>`
    );
  }

  // -------------------------------------------------------------------------
  // GENUINE KATEX HERO FORMULA WITH CLEAN WHOLE NUMBERS (RESPECTS MODO RETO)
  // -------------------------------------------------------------------------
  function renderHeroLatexFormula() {
    if (!elHeroFormula || !currentSummary) return;
    const s = currentSummary;
    const pursuit = getPursuitInfo();
    const stages = getUniqueInverseStages();
    const activeRow =
      stages.find((r) => r.idx === selectedSectorIdx) || stages[stages.length - 1] || stages[0];

    if (pursuit) {
      const d0 = Math.round(pursuit.headStartM || 200);
      const vP = Math.round(pursuit.policeSpeedMs || 40);
      const predBanner = buildPredictionVerdictHtml(pursuit);

      if (activeFocus === 'd') {
        const segs = getDirectSegments();
        const focusSeg =
          segs.find((sg) => sg.idx === selectedSectorIdx) || segs[segs.length - 1] || segs[0];
        const vJ = focusSeg ? focusSeg.speedMs : Math.round(s.avgSpeedMs || 20);
        let tex;
        if (quizHideAnswers) {
          tex =
            `\\displaystyle \\textcolor{#38bdf8}{d_J(t)} = ${d0} + \\text{?}\\cdot t` +
            ` \\quad\\text{vs.}\\quad ` +
            `\\textcolor{#f87171}{d_P(t)} = \\text{?}\\cdot t`;
        } else if (segs.length > 1) {
          tex =
            `\\displaystyle \\textcolor{#38bdf8}{v_J\\;(${focusSeg.label})} \\approx ${vJ}\\,\\text{m/s}` +
            ` \\quad\\text{vs.}\\quad ` +
            `\\textcolor{#f87171}{d_P(t) = ${vP}\\,t}`;
        } else {
          tex =
            `\\displaystyle \\textcolor{#38bdf8}{d_J(t) = ${d0} + ${vJ}\\,t}` +
            ` \\quad\\text{vs.}\\quad ` +
            `\\textcolor{#f87171}{d_P(t) = ${vP}\\,t}`;
        }
        const statusPill =
          pursuit.caught && pursuit.catchPoint
            ? quizHideAnswers
              ? '★ Modo Reto: lee el punto de intersección (t, d) directamente en la gráfica'
              : `★ Punto de Alcance (Intersección): t = ${fmtCleanNum(pursuit.catchPoint.t)} s · d = ${Math.round(pursuit.catchPoint.d)} m`
            : `🚀 Escapaste: Jugador terminó en ${pursuit.playerEndDistM} m vs. Policía en ${pursuit.policeEndDistM} m`;
        elHeroFormula.innerHTML =
          predBanner +
          `<div class="katex-hero-math">${renderLatex(tex, true)}</div>` +
          `<div class="ltx-legend">` +
            `<span class="ltx-tag-const">🔵 Jugador sale con d₀ = ${d0} m · 🔴 Policía sale en 0 m</span>` +
            `<span class="ltx-tag-change">${statusPill}</span>` +
          `</div>`;
        return;
      }

      if (activeFocus === 'v') {
        const segs = getDirectSegments();
        const vJ = segs.length > 0 ? segs[segs.length - 1].speedMs : Math.round(pursuit.playerInitialSpeedMs || 20);
        const ansJ = quizHideAnswers ? '\\text{?}' : `${vJ}\\,\\text{m/s}`;
        const ansP = quizHideAnswers ? '\\text{?}' : `${vP}\\,\\text{m/s}`;
        const tex =
          `\\displaystyle \\textcolor{#38bdf8}{v_J(t)} = ${ansJ}` +
          ` \\quad\\text{vs.}\\quad ` +
          `\\textcolor{#f87171}{v_P(t)} = ${ansP}`;
        elHeroFormula.innerHTML =
          predBanner +
          `<div class="katex-hero-math">${renderLatex(tex, true)}</div>` +
          `<div class="ltx-legend">` +
            `<span class="ltx-tag-const">🔵 Función v_J(t) del Jugador vs. 🔴 Función v_P(t) del Policía en el mismo plano</span>` +
            `<span class="ltx-tag-change">${pursuit.variant === 'free' ? 'Modo Libre: cada escalón muestra cuándo aceleraste o frenaste' : 'Velocidades fijas: dos rectas horizontales paralelas'}</span>` +
          `</div>`;
        return;
      }

      const segs = getDirectSegments();
      const vJ = segs.length > 0 ? segs[segs.length - 1].speedMs : Math.round(pursuit.playerInitialSpeedMs || 20);
      const ansJ = quizHideAnswers ? '\\text{?}' : `${vJ}`;
      const ansP = quizHideAnswers ? '\\text{?}' : `${vP}`;
      const tex =
        `\\displaystyle \\textcolor{#38bdf8}{t_J(d)} = \\frac{d - ${d0}}{${ansJ}}` +
        ` \\quad\\text{vs.}\\quad ` +
        `\\textcolor{#f87171}{t_P(d)} = \\frac{d}{${ansP}}`;
      const statusPillT =
        pursuit.caught && pursuit.catchPoint
          ? `★ Intersección: en d = ${Math.round(pursuit.catchPoint.d)} m ambos llevaron t = ${fmtCleanNum(pursuit.catchPoint.t)} s`
          : `🔵 Jugador (${pursuit.playerEndDistM} m) vs. 🔴 Policía (${pursuit.policeEndDistM} m) en t = ${fmtCleanNum(s.totalTimeS)} s`;
      elHeroFormula.innerHTML =
        predBanner +
        `<div class="katex-hero-math">${renderLatex(tex, true)}</div>` +
        `<div class="ltx-legend">` +
          `<span class="ltx-tag-const">🔵 Función t_J(d) (sale en ${d0} m) vs. 🔴 Función t_P(d) (sale en 0 m)</span>` +
          `<span class="ltx-tag-change">${statusPillT}</span>` +
        `</div>`;
      return;
    }

    if (activeFocus === 'd') {
      const segs = getDirectSegments();
      if (segs.length > 1) {
        const focusSeg =
          segs.find((sg) => sg.idx === selectedSectorIdx) || segs[segs.length - 1];
        const dtStr = fmtCleanNum(focusSeg.durationS);
        const ddStr = String(Math.round(focusSeg.segmentDistM));
        if (quizHideAnswers) {
          const tex =
            `\\displaystyle \\textcolor{#f472b6}{v} = \\frac{\\textcolor{#38bdf8}{\\Delta d}}{\\textcolor{#34d399}{\\Delta t}} ` +
            `\\;\\Longrightarrow\\; \\frac{\\textcolor{#38bdf8}{${ddStr}\\,\\text{m}}}{\\textcolor{#34d399}{${dtStr}\\,\\text{s}}} = \\textcolor{#f472b6}{\\text{?}}`;
          elHeroFormula.innerHTML =
            `<div class="katex-hero-math">${renderLatex(tex, true)}</div>` +
            `<div class="ltx-legend">` +
              `<span class="ltx-tag-const">Modo Reto · ${focusSeg.label}: pide a los alumnos calcular la velocidad con la gráfica</span>` +
            `</div>`;
        } else {
          const tex =
            `\\displaystyle \\textcolor{#f472b6}{v} = \\frac{\\textcolor{#38bdf8}{\\Delta d}}{\\textcolor{#34d399}{\\Delta t}} ` +
            `\\;\\Longrightarrow\\; \\frac{\\textcolor{#38bdf8}{${ddStr}\\,\\text{m}}}{\\textcolor{#34d399}{${dtStr}\\,\\text{s}}} \\approx \\textcolor{#f472b6}{${focusSeg.speedMs}\\,\\text{m/s}}`;
          elHeroFormula.innerHTML =
            `<div class="katex-hero-math">${renderLatex(tex, true)}</div>` +
            `<div class="ltx-legend">` +
              `<span class="ltx-tag-const">${focusSeg.label}: velocidad constante v ≈ ${focusSeg.speedMs} m/s</span>` +
              `<span class="ltx-tag-change">Resumen limpio en ${segs.length} tramos (A–${segs[segs.length - 1].letter}): recta más empinada = mayor velocidad</span>` +
            `</div>`;
        }
      } else {
        const vConst = Math.round(segs[0]?.speedMs || s.avgSpeedMs || 20);
        const tInt = Math.max(1, Math.round(s.totalTimeS));
        const dVal = vConst * tInt;
        if (quizHideAnswers) {
          const tex =
            `\\displaystyle \\textcolor{#f472b6}{v} = \\frac{\\textcolor{#38bdf8}{d}}{\\textcolor{#34d399}{t}} ` +
            `\\;\\Longrightarrow\\; \\frac{\\textcolor{#38bdf8}{${dVal}\\,\\text{m}}}{\\textcolor{#34d399}{${tInt}\\,\\text{s}}} = \\textcolor{#f472b6}{\\text{?}}`;
          elHeroFormula.innerHTML =
            `<div class="katex-hero-math">${renderLatex(tex, true)}</div>` +
            `<div class="ltx-legend">` +
              `<span class="ltx-tag-const">Modo Reto · Calcula la velocidad constante a partir de la gráfica</span>` +
            `</div>`;
        } else {
          const tex =
            `\\displaystyle \\textcolor{#38bdf8}{d} = \\textcolor{#f472b6}{v} \\cdot \\textcolor{#34d399}{t} ` +
            `\\;\\Longrightarrow\\; \\textcolor{#f472b6}{${vConst}\\,\\text{m/s}} \\cdot \\textcolor{#34d399}{${tInt}\\,\\text{s}} = \\textcolor{#38bdf8}{${dVal}\\,\\text{m}}`;
          elHeroFormula.innerHTML =
            `<div class="katex-hero-math">${renderLatex(tex, true)}</div>` +
            `<div class="ltx-legend">` +
              `<span class="ltx-tag-const">Constante: v = ${vConst} m/s (siempre fija)</span>` +
              `<span class="ltx-tag-change">Al subir t ↑, subió d ↑ igual (Proporción directa)</span>` +
            `</div>`;
        }
      }
    } else if (activeFocus === 'v') {
      const refDist = getInverseRefDistM();
      const vVal = activeRow ? activeRow.v : 20;
      const tVal = activeRow ? fmtCleanNum(activeRow.t) : '10';
      const label = activeRow ? activeRow.label : 'Intento A';
      const ansTex = quizHideAnswers ? '\\text{?}' : `${vVal}\\,\\text{m/s}`;
      const tex =
        `\\displaystyle \\textcolor{#fbbf24}{v} = \\frac{\\textcolor{#f472b6}{d}}{\\textcolor{#34d399}{t}} ` +
        `\\;\\Longrightarrow\\; \\frac{\\textcolor{#f472b6}{${refDist}\\,\\text{m}}}{\\textcolor{#34d399}{${tVal}\\,\\text{s}}} = \\textcolor{#fbbf24}{${ansTex}}`;
      elHeroFormula.innerHTML =
        `<div class="katex-hero-math">${renderLatex(tex, true)}</div>` +
        `<div class="ltx-legend">` +
          `<span class="ltx-tag-const">Constante: d = ${refDist} m fijos (${label})</span>` +
          `<span class="ltx-tag-change">Entre menos tiempo tienes para ${refDist} m, mayor velocidad necesitas</span>` +
        `</div>` +
        buildSoloVelVerdictHtml(s.soloVelChallenge);
    } else {
      const refDist = getInverseRefDistM();
      const vVal = activeRow ? activeRow.v : 20;
      const tVal = activeRow ? fmtCleanNum(activeRow.t) : '10';
      const label = activeRow ? activeRow.label : 'Bloque A';
      const ansTex = quizHideAnswers ? '\\text{?}' : `${tVal}\\,\\text{s}`;
      const tex =
        `\\displaystyle \\textcolor{#34d399}{t} = \\frac{\\textcolor{#f472b6}{d}}{\\textcolor{#fbbf24}{v}} ` +
        `\\;\\Longrightarrow\\; \\frac{\\textcolor{#f472b6}{${refDist}\\,\\text{m}}}{\\textcolor{#fbbf24}{${vVal}\\,\\text{m/s}}} = \\textcolor{#34d399}{${ansTex}}`;
      elHeroFormula.innerHTML =
        `<div class="katex-hero-math">${renderLatex(tex, true)}</div>` +
        `<div class="ltx-legend">` +
          `<span class="ltx-tag-const">Constante: d = ${refDist} m fijos (${label})</span>` +
          `<span class="ltx-tag-change">Al subir la velocidad v ↑, bajó el tiempo t ↓ (Proporción inversa)</span>` +
        `</div>`;
    }
  }

  // -------------------------------------------------------------------------
  // SIMPLE MIDDLE-SCHOOL TABLE & PLAIN-LANGUAGE EXPLANATION
  // -------------------------------------------------------------------------
  function renderTableAndLessons() {
    if (!currentSummary) return;
    const s = currentSummary;
    const pursuit = getPursuitInfo();

    if (pursuit) {
      const d0 = Math.round(pursuit.headStartM || 200);
      const vP = Math.round(pursuit.policeSpeedMs || 40);
      const tP = INVERSE_REF_DIST_M / Math.max(1, vP);

      if (activeFocus === 'd') {
        const segs = getDirectSegments();
        if (elTableHeading) elTableHeading.textContent = 'Comparación: Jugador vs. Policía (2 funciones)';
        if (elTableHint) {
          elTableHint.textContent =
            segs.length > 1
              ? 'Toca cualquier tramo del Jugador para ver su triángulo de pendiente'
              : 'Compara el punto de partida (ordenada al origen) y la inclinación (pendiente) de cada recta';
        }
        if (elSectorTable) {
          const policeRow = `
            <div class="mru-simple-row">
              <span><i class="mru-sector-swatch" style="background:#f87171"></i> Policía (P)</span>
              <span>0 → ${fmtCleanNum(s.totalTimeS)} s</span>
              <span class="is-eq">0 → ${pursuit.policeEndDistM} m</span>
              <strong class="is-ans">${quizHideAnswers ? '? m/s' : `${vP} m/s`}</strong>
            </div>`;
          const playerRows = segs
            .map((sg) => {
              const activeCls = selectedSectorIdx === sg.idx ? ' is-selected' : '';
              const vText = quizHideAnswers ? '? m/s' : `${sg.speedMs} m/s`;
              const clickable = segs.length > 1 ? ' is-clickable' : '';
              return `
                <button type="button" class="mru-simple-row${clickable}${activeCls}" data-analysis-sector="${sg.idx}">
                  <span><i class="mru-sector-swatch" style="background:${sg.colorDark}"></i> Jugador (${sg.label})</span>
                  <span>${fmtCleanNum(sg.startTimeS)} → ${fmtCleanNum(sg.endTimeS)} s</span>
                  <span class="is-eq">${Math.round(sg.startDistM)} → ${Math.round(sg.endDistM)} m</span>
                  <strong class="is-ans">${vText}</strong>
                </button>`;
            })
            .join('');
          elSectorTable.innerHTML =
            `<div class="mru-simple-head"><span>Auto / Función</span><span>Tiempo (t)</span><span>Posición (d)</span><span>Velocidad (v)</span></div>` +
            playerRows +
            policeRow;

          if (segs.length > 1) {
            elSectorTable.querySelectorAll('[data-analysis-sector]').forEach((btn) => {
              btn.addEventListener('click', (e) => {
                e.stopPropagation();
                selectSectorIndex(Number(btn.dataset.analysisSector));
              });
            });
          }
        }

        if (elSimpleLessons) {
          const catchLesson =
            pursuit.caught && pursuit.catchPoint
              ? quizHideAnswers
                ? 'Las dos rectas se cruzaron en un punto: <strong>ese punto de intersección</strong> indica el instante exacto y la distancia donde el Policía te alcanzó.'
                : `Las dos rectas se cruzaron en <strong>t = ${fmtCleanNum(pursuit.catchPoint.t)} s</strong> y <strong>d = ${Math.round(pursuit.catchPoint.d)} m</strong>: en ese instante ambos autos estuvieron exactamente en el mismo lugar.`
              : `Las rectas <strong>no se cruzaron</strong> porque aceleraste o mantuviste ventaja: terminaste en <strong>${pursuit.playerEndDistM} m</strong> mientras el Policía iba en <strong>${pursuit.policeEndDistM} m</strong>.`;
          elSimpleLessons.innerHTML = `
            <div class="mru-lesson-card">
              <div class="mru-lesson-q">1. ¿Por qué no salen del mismo punto?</div>
              <p class="mru-lesson-a">El <strong>Jugador</strong> sale con ventaja en el eje Y (${renderLatex(`d_0 = ${d0}\\,\\text{m}`, false)}), mientras que el <strong>Policía</strong> arranca desde el origen (${renderLatex('0\\,\\text{m}', false)}).</p>
            </div>
            <div class="mru-lesson-card">
              <div class="mru-lesson-q">2. ¿Quién tiene la recta más empinada?</div>
              <p class="mru-lesson-a">La inclinación (pendiente) de cada recta es su velocidad. Si el Policía va más rápido (${renderLatex('v_P > v_J', false)}), su recta roja es más empinada y recorta tu ventaja cada segundo.</p>
            </div>
            <div class="mru-lesson-card is-highlight">
              <div class="mru-lesson-q">3. ¿Qué significa el punto donde se cruzan?</div>
              <p class="mru-lesson-a">${catchLesson}</p>
            </div>`;
        }
        return;
      }

      // Pursuit mode for 'v' (v_J(t) vs v_P(t)) or 't' (t_J(d) vs t_P(d))
      const segs = getDirectSegments();
      const isVel = activeFocus === 'v';
      const lastPlayerSpeed =
        segs.length > 0
          ? segs[segs.length - 1].speedMs
          : Math.round(pursuit.playerInitialSpeedMs || 20);
      const tTotal = fmtCleanNum(s.totalTimeS);

      if (elTableHeading) {
        elTableHeading.textContent = isVel
          ? 'Comparación: Velocidad vs. Tiempo — v_J(t) vs. v_P(t)'
          : 'Comparación: Tiempo vs. Distancia — t_J(d) vs. t_P(d)';
      }
      if (elTableHint) {
        elTableHint.textContent = isVel
          ? 'Dos funciones de velocidad en el mismo plano (t, v): quien va más arriba recorre más metros por segundo'
          : 'Dos funciones de tiempo en el mismo plano (d, t): el punto donde se cruzan indica el alcance';
      }

      if (elSectorTable) {
        const policeRow = isVel
          ? `<div class="mru-simple-row">
              <span><i class="mru-sector-swatch" style="background:#f87171"></i> Policía · v_P(t)</span>
              <span>0 → ${tTotal} s</span>
              <strong class="is-ans">${quizHideAnswers ? '? m/s' : `${vP} m/s`}</strong>
              <span class="is-eq">${pursuit.policeEndDistM} m</span>
            </div>`
          : `<div class="mru-simple-row">
              <span><i class="mru-sector-swatch" style="background:#f87171"></i> Policía · t_P(d)</span>
              <span>0 → ${pursuit.policeEndDistM} m</span>
              <strong class="is-ans">${tTotal} s</strong>
              <span class="is-eq">${quizHideAnswers ? '? m/s' : `${vP} m/s`}</span>
            </div>`;
        const playerRows = segs
          .map((sg) => {
            const activeCls = selectedSectorIdx === sg.idx ? ' is-selected' : '';
            const clickable = segs.length > 1 ? ' is-clickable' : '';
            if (isVel) {
              return `
                <button type="button" class="mru-simple-row${clickable}${activeCls}" data-analysis-sector="${sg.idx}">
                  <span><i class="mru-sector-swatch" style="background:${sg.colorDark}"></i> Jugador (${sg.label})</span>
                  <span>${fmtCleanNum(sg.startTimeS)} → ${fmtCleanNum(sg.endTimeS)} s</span>
                  <strong class="is-ans">${quizHideAnswers ? '? m/s' : `${sg.speedMs} m/s`}</strong>
                  <span class="is-eq">+${Math.round(sg.segmentDistM)} m</span>
                </button>`;
            }
            return `
              <button type="button" class="mru-simple-row${clickable}${activeCls}" data-analysis-sector="${sg.idx}">
                <span><i class="mru-sector-swatch" style="background:${sg.colorDark}"></i> Jugador (${sg.label})</span>
                <span>${Math.round(sg.startDistM)} → ${Math.round(sg.endDistM)} m</span>
                <strong class="is-ans">${fmtCleanNum(sg.startTimeS)} → ${fmtCleanNum(sg.endTimeS)} s</strong>
                <span class="is-eq">${quizHideAnswers ? '? m/s' : `${sg.speedMs} m/s`}</span>
              </button>`;
          })
          .join('');
        elSectorTable.innerHTML =
          (isVel
            ? `<div class="mru-simple-head"><span>Auto / Función</span><span>Tiempo (t)</span><span>Velocidad (v)</span><span>Avance</span></div>`
            : `<div class="mru-simple-head"><span>Auto / Función</span><span>Posición (d)</span><span>Tiempo (t)</span><span>Velocidad</span></div>`) +
          playerRows +
          policeRow;

        if (segs.length > 1) {
          elSectorTable.querySelectorAll('[data-analysis-sector]').forEach((btn) => {
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              selectSectorIndex(Number(btn.dataset.analysisSector));
            });
          });
        }
      }

      if (elSimpleLessons) {
        if (isVel) {
          elSimpleLessons.innerHTML = `
            <div class="mru-lesson-card">
              <div class="mru-lesson-q">1. ¿Por qué se ven rectas horizontales?</div>
              <p class="mru-lesson-a">En el MRU, mientras la velocidad no cambia, su altura en el eje Y permanece constante. La línea roja del <strong>Policía</strong> siempre se mantiene en ${quizHideAnswers ? 'su velocidad fija' : renderLatex(`v_P = ${vP}\\,\\text{m/s}`, false)}.</p>
            </div>
            <div class="mru-lesson-card">
              <div class="mru-lesson-q">2. ¿Quién recorta la ventaja?</div>
              <p class="mru-lesson-a">${
                quizHideAnswers
                  ? 'Compara cuál línea está más arriba en el eje Y: mientras la roja esté arriba de la azul, la distancia entre ambos se achica.'
                  : `Tu velocidad final fue <strong>${lastPlayerSpeed} m/s</strong> vs. <strong>${vP} m/s</strong> del Policía. Siempre que ${renderLatex('v_P > v_J', false)}, el Policía se acerca ${Math.max(0, vP - lastPlayerSpeed)} m cada segundo.`
              }</p>
            </div>
            <div class="mru-lesson-card is-highlight">
              <div class="mru-lesson-q">3. ¿Qué representa el área bajo cada línea?</div>
              <p class="mru-lesson-a">El rectángulo debajo de cada curva (${renderLatex('v \\cdot t', false)}) es exactamente la <strong>distancia recorrida</strong> por ese auto durante la persecución.</p>
            </div>`;
        } else {
          const catchDescT =
            pursuit.caught && pursuit.catchPoint
              ? quizHideAnswers
                ? 'Las dos rectas se cruzan en el instante y metro exactos del alcance: léelo directamente en los ejes.'
                : `Las dos funciones se cruzaron en <strong>d = ${Math.round(pursuit.catchPoint.d)} m</strong> y <strong>t = ${fmtCleanNum(pursuit.catchPoint.t)} s</strong>.`
              : `Las rectas no llegaron a cruzarse: terminaste en <strong>${pursuit.playerEndDistM} m</strong> mientras el Policía iba en <strong>${pursuit.policeEndDistM} m</strong>.`;
          elSimpleLessons.innerHTML = `
            <div class="mru-lesson-card">
              <div class="mru-lesson-q">1. ¿Por qué el Jugador no empieza en 0 m?</div>
              <p class="mru-lesson-a">En el instante ${renderLatex('t = 0\\,\\text{s}', false)}, el <strong>Jugador</strong> arranca en el eje X con ventaja (${renderLatex(`d_0 = ${d0}\\,\\text{m}`, false)}), mientras el <strong>Policía</strong> parte desde ${renderLatex('(0\\,\\text{m},\\;0\\,\\text{s})', false)}.</p>
            </div>
            <div class="mru-lesson-card">
              <div class="mru-lesson-q">2. ¿Cuál recta es menos inclinada?</div>
              <p class="mru-lesson-a">Como aquí graficamos ${renderLatex('t = d / v', false)}, <strong>mayor velocidad significa una recta más acostada</strong> (tarda menos segundos en avanzar cada metro).</p>
            </div>
            <div class="mru-lesson-card is-highlight">
              <div class="mru-lesson-q">3. ¿Qué indica el cruce de ambas funciones?</div>
              <p class="mru-lesson-a">${catchDescT}</p>
            </div>`;
        }
      }
      return;
    }

    if (activeFocus === 'd') {
      const segs = getDirectSegments();
      if (segs.length > 1) {
        if (elTableHeading) elTableHeading.textContent = 'Tramos principales de tu gráfica';
        if (elTableHint) elTableHint.textContent = 'Toca cualquier tramo para ver su triángulo de pendiente en la gráfica';
        if (elSectorTable) {
          elSectorTable.innerHTML =
            `<div class="mru-simple-head"><span>Tramo</span><span>Tiempo (Δt)</span><span>Avance (Δd)</span><span>Velocidad (v)</span></div>` +
            segs
              .map((sg) => {
                const activeCls = selectedSectorIdx === sg.idx ? ' is-selected' : '';
                const vText = quizHideAnswers ? '? m/s' : `${sg.speedMs} m/s`;
                return `
                  <button type="button" class="mru-simple-row is-clickable${activeCls}" data-analysis-sector="${sg.idx}">
                    <span><i class="mru-sector-swatch" style="background:${sg.colorDark}"></i> ${sg.label}</span>
                    <span>${fmtCleanNum(sg.startTimeS)} → ${fmtCleanNum(sg.endTimeS)} s (${fmtCleanNum(sg.durationS)} s)</span>
                    <span class="is-eq">${Math.round(sg.segmentDistM)} m</span>
                    <strong class="is-ans">${vText}</strong>
                  </button>`;
              })
              .join('');

          elSectorTable.querySelectorAll('[data-analysis-sector]').forEach((btn) => {
            btn.addEventListener('click', (e) => {
              e.stopPropagation();
              selectSectorIndex(Number(btn.dataset.analysisSector));
            });
          });
        }

        const minSeg = segs.reduce((a, b) => (b.speedMs < a.speedMs ? b : a), segs[0]);
        const maxSeg = segs.reduce((a, b) => (b.speedMs > a.speedMs ? b : a), segs[0]);
        if (elSimpleLessons) {
          elSimpleLessons.innerHTML = `
            <div class="mru-lesson-card">
              <div class="mru-lesson-q">1. ¿Cómo leer cada tramo (${segs[0].letter}–${segs[segs.length - 1].letter})?</div>
              <p class="mru-lesson-a">Cada línea recta representa un tramo donde avanzaste a velocidad constante. Toma los extremos del tramo en los ejes y calcula ${renderLatex('v = \\frac{\\Delta d}{\\Delta t}', false)}.</p>
            </div>
            <div class="mru-lesson-card">
              <div class="mru-lesson-q">2. ¿Dónde fuiste más rápido y más lento?</div>
              <p class="mru-lesson-a">${
                quizHideAnswers
                  ? 'Observa la inclinación de cada tramo: la recta <strong>más empinada</strong> es donde ibas más rápido, y la <strong>más acostada</strong> donde ibas más lento.'
                  : `Tu recta más acostada fue el <strong>${minSeg.label} (${minSeg.speedMs} m/s)</strong> y la más empinada fue el <strong>${maxSeg.label} (${maxSeg.speedMs} m/s)</strong>.`
              }</p>
            </div>
            <div class="mru-lesson-card is-highlight">
              <div class="mru-lesson-q">3. Regla clave · La pendiente es la velocidad</div>
              <p class="mru-lesson-a">En cualquier gráfica Distancia–Tiempo, <strong>entre más empinada sube la recta, mayor es la velocidad</strong> (${renderLatex('v = \\frac{\\Delta d}{\\Delta t}', false)}).</p>
            </div>`;
        }
      } else {
        const vConst = Math.round(segs[0]?.speedMs || s.avgSpeedMs || 20);
        const endT = Math.max(4, Math.round(s.totalTimeS));
        if (elTableHeading) elTableHeading.textContent = 'Tus datos de Distancia y Tiempo';
        if (elTableHint) {
          elTableHint.textContent = quizHideAnswers
            ? 'Modo Reto: usa t y d para encontrar la velocidad v'
            : `Velocidad constante v = ${vConst} m/s en toda la carrera`;
        }

        const stepT = Math.max(1, Math.round(endT / 4));
        const tList = [stepT, stepT * 2, stepT * 3, endT].filter(
          (val, pos, arr) => val > 0 && arr.indexOf(val) === pos
        );
        if (elSectorTable) {
          elSectorTable.innerHTML =
            `<div class="mru-simple-head"><span>Tiempo (t)</span><span>Velocidad (v)</span><span>Operación</span><span>Distancia (d)</span></div>` +
            tList
              .map(
                (tVal) => `
                <div class="mru-simple-row">
                  <span>${tVal} s</span>
                  <span>${quizHideAnswers ? '? m/s' : `${vConst} m/s`}</span>
                  <span class="is-eq">${quizHideAnswers ? renderLatex(`\\frac{${vConst * tVal}}{${tVal}} = ?`, false) : renderLatex(`${vConst} \\cdot ${tVal}`, false)}</span>
                  <strong class="is-ans">${vConst * tVal} m</strong>
                </div>`
              )
              .join('');
        }

        if (elSimpleLessons) {
          const t1 = tList[0] || 2;
          const t2 = t1 * 2;
          elSimpleLessons.innerHTML = `
            <div class="mru-lesson-card">
              <div class="mru-lesson-q">1. ¿Qué se mantuvo constante?</div>
              <p class="mru-lesson-a">${
                quizHideAnswers
                  ? 'La <strong>velocidad fue siempre constante</strong>: divide cualquier distancia entre su tiempo para descubrirla.'
                  : `Tu <strong>velocidad nunca cambió: siempre fue ${renderLatex(`v = ${vConst}\\,\\text{m/s}`, false)}</strong>. Cada segundo avanzaste exactamente ${vConst} metros.`
              }</p>
            </div>
            <div class="mru-lesson-card">
              <div class="mru-lesson-q">2. ¿Qué cambió mientras jugabas?</div>
              <p class="mru-lesson-a">En <strong>${t1} s</strong> recorriste <strong>${vConst * t1} m</strong>, y al doble de tiempo (<strong>${t2} s</strong>) recorriste exactamente el doble: <strong>${vConst * t2} m</strong>.</p>
            </div>
            <div class="mru-lesson-card is-highlight">
              <div class="mru-lesson-q">3. Conclusión · Proporción Directa</div>
              <p class="mru-lesson-a">Con velocidad constante, <strong>distancia y tiempo son directamente proporcionales</strong> y su gráfica siempre es una <strong>línea recta inclinada</strong> que sale del origen (0, 0).</p>
            </div>`;
        }
      }
    } else if (activeFocus === 'v') {
      const refDist = getInverseRefDistM();
      const rowsData = getUniqueInverseStages();
      if (elTableHeading) elTableHeading.textContent = `Tus intentos en ${refDist} m (Velocidad vs. Tiempo)`;
      if (elTableHint) elTableHint.textContent = `Toca cualquier punto para resaltar su rectángulo de área ${refDist} m`;

      if (elSectorTable) {
        elSectorTable.innerHTML =
          `<div class="mru-simple-head"><span>Intento (${refDist} m)</span><span>Tiempo (t)</span><span>Velocidad</span><span>Producto v·t</span></div>` +
          rowsData
            .map((r) => {
              const activeCls = selectedSectorIdx === r.idx ? ' is-selected' : '';
              return `
                <button type="button" class="mru-simple-row is-clickable${activeCls}" data-analysis-sector="${r.idx}">
                  <span><i class="mru-sector-swatch" style="background:${r.colorDark}"></i> ${r.label}</span>
                  <span>${fmtCleanNum(r.t)} s</span>
                  <strong class="is-ans">${quizHideAnswers ? '? m/s' : `${r.v} m/s`}</strong>
                  <span class="is-eq">${quizHideAnswers ? `d = ${refDist} m` : renderLatex(`${r.v} \\cdot ${fmtCleanNum(r.t)} = ${refDist}`, false)}</span>
                </button>`;
            })
            .join('');

        elSectorTable.querySelectorAll('[data-analysis-sector]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            selectSectorIndex(Number(btn.dataset.analysisSector));
          });
        });
      }

      const r1 = rowsData[0] || { t: refDist / 20, v: 20 };
      const r2 = rowsData.length >= 2 ? rowsData[rowsData.length - 1] : { t: r1.t / 2, v: r1.v * 2 };
      if (elSimpleLessons) {
        elSimpleLessons.innerHTML = `
          <div class="mru-lesson-card">
            <div class="mru-lesson-q">1. ¿Qué distancia elegiste fija?</div>
            <p class="mru-lesson-a">La <strong>distancia fija fue ${renderLatex(`d = ${refDist}\\,\\text{m}`, false)}</strong>. En cualquier punto de la curva, ${renderLatex(`v \\cdot t = ${refDist}\\,\\text{m}`, false)}.</p>
          </div>
          <div class="mru-lesson-card">
            <div class="mru-lesson-q">2. ¿Cómo se calcula la velocidad necesaria?</div>
            <p class="mru-lesson-a">${
              quizHideAnswers
                ? `Divide la distancia fija (${refDist} m) entre el tiempo objetivo para encontrar la velocidad exacta.`
                : `Para hacer ${refDist} m en <strong>${fmtCleanNum(r1.t)} s</strong> necesitas <strong>${r1.v} m/s</strong>, y en <strong>${fmtCleanNum(r2.t)} s</strong> necesitas <strong>${r2.v} m/s</strong>.`
            }</p>
          </div>
          <div class="mru-lesson-card is-highlight">
            <div class="mru-lesson-q">3. Conclusión · Proporción Inversa</div>
            <p class="mru-lesson-a">Con distancia fija (${refDist} m), <strong>si bajas el tiempo a la mitad, la velocidad sube al doble</strong> (prueba otro tiempo objetivo para ver más puntos sobre la misma curva).</p>
          </div>`;
      }
    } else {
      const refDist = getInverseRefDistM();
      const rowsData = getUniqueInverseStages();
      if (elTableHeading) elTableHeading.textContent = `Tus bloques de ${refDist} m (Tiempo vs. Velocidad)`;
      if (elTableHint) elTableHint.textContent = `Toca cualquier bloque para resaltar su rectángulo de área ${refDist} m`;

      if (elSectorTable) {
        elSectorTable.innerHTML =
          `<div class="mru-simple-head"><span>Bloque (${refDist} m)</span><span>Velocidad (v ↑)</span><span>Tiempo (t ↓)</span><span>Producto v·t</span></div>` +
          rowsData
            .map((r) => {
              const activeCls = selectedSectorIdx === r.idx ? ' is-selected' : '';
              return `
                <button type="button" class="mru-simple-row is-clickable${activeCls}" data-analysis-sector="${r.idx}">
                  <span><i class="mru-sector-swatch" style="background:${r.colorDark}"></i> ${r.label}</span>
                  <span>${r.v} m/s</span>
                  <strong class="is-ans">${quizHideAnswers ? '? s' : `${fmtCleanNum(r.t)} s`}</strong>
                  <span class="is-eq">${quizHideAnswers ? `d = ${refDist} m` : renderLatex(`${r.v} \\cdot ${fmtCleanNum(r.t)} = ${refDist}`, false)}</span>
                </button>`;
            })
            .join('');

        elSectorTable.querySelectorAll('[data-analysis-sector]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            selectSectorIndex(Number(btn.dataset.analysisSector));
          });
        });
      }

      const r1 = rowsData[0] || { v: 10, t: refDist / 10 };
      const r2 = rowsData.length >= 2 ? rowsData[rowsData.length - 1] : { v: r1.v * 2, t: r1.t / 2 };
      if (elSimpleLessons) {
        elSimpleLessons.innerHTML = `
          <div class="mru-lesson-card">
            <div class="mru-lesson-q">1. ¿Qué se mantuvo constante?</div>
            <p class="mru-lesson-a">Cada bloque midió exactamente ${renderLatex(`d = ${refDist}\\,\\text{m}`, false)}. En cada uno, ${renderLatex(`v \\cdot t = ${refDist}\\,\\text{m}`, false)}.</p>
          </div>
          <div class="mru-lesson-card">
            <div class="mru-lesson-q">2. ¿Qué pasó al subir tu velocidad?</div>
            <p class="mru-lesson-a">${
              quizHideAnswers
                ? `Mientras más rápido vas, menos segundos tardas en completar los mismos ${refDist} m.`
                : `A <strong>${r1.v} m/s</strong> tardaste <strong>${fmtCleanNum(r1.t)} s</strong>, pero a <strong>${r2.v} m/s</strong> solo tardaste <strong>${fmtCleanNum(r2.t)} s</strong>.`
            }</p>
          </div>
          <div class="mru-lesson-card is-highlight">
            <div class="mru-lesson-q">3. Conclusión · Proporción Inversa</div>
            <p class="mru-lesson-a">Con distancia fija (${refDist} m), <strong>tiempo y velocidad son inversamente proporcionales</strong>: si duplicas la velocidad, el tiempo se reduce a la mitad (hipérbola).</p>
          </div>`;
      }
    }
  }

  function renderSectorChipsInto(containerEl, useLightSwatches) {
    if (!containerEl || !currentSummary) return;

    if (activeFocus === 'd') {
      const segs = getDirectSegments();
      if (segs.length <= 1) {
        containerEl.innerHTML = '';
        return;
      }
      const allActive = selectedSectorIdx === -1 ? ' is-active' : '';
      const chips = [
        `<button type="button" class="mru-zoom-chip${allActive}" data-zoom-sec="-1">Todos los tramos</button>`,
      ];
      segs.forEach((sg) => {
        const act = selectedSectorIdx === sg.idx ? ' is-active' : '';
        const swatchColor = useLightSwatches ? sg.colorLight : sg.colorDark;
        const speedTxt = quizHideAnswers ? '? m/s' : `${sg.speedMs} m/s`;
        chips.push(
          `<button type="button" class="mru-zoom-chip${act}" data-zoom-sec="${sg.idx}">` +
            `<span class="mru-sector-swatch" style="background:${swatchColor}"></span>` +
            `${sg.label} · ${speedTxt}` +
            `</button>`
        );
      });
      containerEl.innerHTML = chips.join('');
      containerEl.querySelectorAll('[data-zoom-sec]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          selectSectorIndex(Number(btn.dataset.zoomSec));
        });
      });
      return;
    }

    const stages = getUniqueInverseStages();
    if (stages.length <= 1) {
      containerEl.innerHTML = '';
      return;
    }
    const allActive = selectedSectorIdx === -1 ? ' is-active' : '';
    const chips = [
      `<button type="button" class="mru-zoom-chip${allActive}" data-zoom-sec="-1">Todos los puntos</button>`,
    ];
    stages.forEach((r) => {
      const act = selectedSectorIdx === r.idx ? ' is-active' : '';
      const swatchColor = useLightSwatches ? r.colorLight : r.colorDark;
      const label =
        activeFocus === 'v'
          ? `${r.label} · ${fmtCleanNum(r.t)} s → ${quizHideAnswers ? '?' : `${r.v} m/s`}`
          : `${r.label} · ${r.v} m/s → ${quizHideAnswers ? '?' : `${fmtCleanNum(r.t)} s`}`;
      chips.push(
        `<button type="button" class="mru-zoom-chip${act}" data-zoom-sec="${r.idx}">` +
          `<span class="mru-sector-swatch" style="background:${swatchColor}"></span>` +
          label +
          `</button>`
      );
    });
    containerEl.innerHTML = chips.join('');
    containerEl.querySelectorAll('[data-zoom-sec]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectSectorIndex(Number(btn.dataset.zoomSec));
      });
    });
  }

  function renderAllSectorChips() {
    renderSectorChipsInto(inlineSectorChipsEl, false);
    renderSectorChipsInto(zoomSectorChipsEl, projectorLightTheme);
  }

  function selectSectorIndex(idx) {
    if (!currentSummary) return;
    selectedSectorIdx = idx === -1 ? -1 : selectedSectorIdx === idx ? -1 : idx;
    if (activeFocus === 'd' && selectedSectorIdx >= 0) {
      const segs = getDirectSegments();
      const hit = segs.find((s) => s.idx === selectedSectorIdx);
      if (hit) {
        scrubTimeS = Number(((hit.startTimeS + hit.endTimeS) * 0.5).toFixed(1));
      }
    }
    renderHeroLatexFormula();
    renderTableAndLessons();
    renderAllSectorChips();
    drawAllGraphs();
  }

  function toggleQuizMode() {
    quizHideAnswers = !quizHideAnswers;
    syncThemeUI();
    renderHeroLatexFormula();
    renderTableAndLessons();
    renderAllSectorChips();
    drawAllGraphs();
  }

  function toggleProjectorTheme() {
    projectorLightTheme = !projectorLightTheme;
    syncThemeUI();
    renderAllSectorChips();
    drawAllGraphs();
  }

  function syncFullscreenBtnLabel() {
    if (!btnZoomFullscreen) return;
    const inFs = Boolean(document.fullscreenElement || isCssFullscreen);
    btnZoomFullscreen.textContent = inFs ? '✕ Salir Pantalla Completa' : '⤢ Pantalla Completa';
    btnZoomFullscreen.classList.toggle('is-active', inFs);
  }

  async function toggleNativeFullscreen() {
    const currentlyFs = Boolean(document.fullscreenElement || isCssFullscreen);
    if (!currentlyFs) {
      isCssFullscreen = true;
      if (zoomOverlayEl) zoomOverlayEl.classList.add('is-css-fullscreen');
      if (zoomCardEl) zoomCardEl.classList.add('is-css-fullscreen');
      try {
        const target = zoomOverlayEl || document.documentElement;
        if (target && target.requestFullscreen) {
          await target.requestFullscreen();
        }
      } catch (_err) {
        // Safe CSS fullscreen fallback when embedded inside an iframe or iOS Safari
      }
    } else {
      isCssFullscreen = false;
      if (zoomOverlayEl) zoomOverlayEl.classList.remove('is-css-fullscreen');
      if (zoomCardEl) zoomCardEl.classList.remove('is-css-fullscreen');
      try {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
      } catch (_err) {
        // Ignore exit errors
      }
    }
    syncFullscreenBtnLabel();
    requestAnimationFrame(() => drawAllGraphs());
  }

  function openZoomGraph() {
    if (!zoomOverlayEl || !currentSummary) return;
    isZoomOpen = true;
    // Carry over any coordinate pins placed on the inline graph into fullscreen view
    graphViews.zoom.pins = graphViews.main.pins.map((p) => ({ ...p }));
    resetGraphView('zoom', false);

    const cfg = FORMULA_CONFIG[activeFocus] || FORMULA_CONFIG.d;
    const pursuit = getPursuitInfo();
    if (zoomTitleEl) {
      zoomTitleEl.textContent = pursuit
        ? `Persecución · ${cfg.graphTitle} (Jugador vs. Policía)`
        : cfg.graphTitle;
    }
    if (zoomHintEl) {
      zoomHintEl.textContent = pursuit
        ? activeFocus === 'd'
          ? '🔵 Línea azul/tramos = Jugador (sale con ventaja d₀) · 🔴 Línea roja = Policía (sale en 0 m). El cruce marca el punto de alcance.'
          : activeFocus === 'v'
            ? '🔵 Función v_J(t) del Jugador vs. 🔴 Función v_P(t) del Policía sobre el mismo plano (Tiempo vs. Velocidad).'
            : '🔵 Función t_J(d) del Jugador (sale en d₀) vs. 🔴 Función t_P(d) del Policía (sale en 0 m). El cruce marca el punto de alcance.'
        : cfg.zoomHint;
    }
    if (zoomScrubberWrap) {
      zoomScrubberWrap.classList.toggle('hidden', activeFocus !== 'd');
    }
    syncThemeUI();
    syncFullscreenBtnLabel();
    syncGraphZoomToolbar('zoom');
    updateZoomHeaderFormula();
    renderAllSectorChips();
    zoomOverlayEl.classList.remove('hidden');
    requestAnimationFrame(() => drawAllGraphs());
  }

  function closeZoomGraph() {
    isZoomOpen = false;
    isCssFullscreen = false;
    if (zoomOverlayEl) zoomOverlayEl.classList.remove('is-css-fullscreen');
    if (zoomCardEl) zoomCardEl.classList.remove('is-css-fullscreen');
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    syncFullscreenBtnLabel();
    if (zoomOverlayEl) zoomOverlayEl.classList.add('hidden');
  }

  /**
   * Clicking directly on a tramo on the graph selects that tramo (for multi-speed runs)
   * even when zoomed & panned!
   */
  function pickSegmentFromCanvasClick(canvasEl, clientX, clientY, plotKey) {
    const plot = cachedDirectPlot[plotKey];
    const v = graphViews[plotKey];
    if (!plot || !v || !plot.segs || plot.segs.length <= 1) return -1;
    const rect = canvasEl.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const mx = (sx - v.tx) / v.zoom;
    const my = (sy - v.ty) / v.zoom;
    if (mx < plot.padL || mx > plot.padL + plot.plotW || my < plot.padT || my > plot.padT + plot.plotH) {
      return -1;
    }
    const xMap = (t) => plot.padL + (t / plot.maxT) * plot.plotW;
    const yMap = (d) => plot.padT + plot.plotH - (d / plot.maxD) * plot.plotH;

    let bestIdx = -1;
    let bestDist = 34 / v.zoom; // generous hit tolerance in world coordinates
    for (const seg of plot.segs) {
      const x0 = xMap(seg.startTimeS);
      const y0 = yMap(seg.startDistM);
      const x1 = xMap(seg.endTimeS);
      const y1 = yMap(seg.endDistM);
      const dx = x1 - x0;
      const dy = y1 - y0;
      const lenSq = Math.max(1, dx * dx + dy * dy);
      const proj = Math.max(0, Math.min(1, ((mx - x0) * dx + (my - y0) * dy) / lenSq));
      const px = x0 + proj * dx;
      const py = y0 + proj * dy;
      const dist = Math.hypot(mx - px, my - py);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = seg.idx;
      }
    }
    return bestIdx;
  }

  const resultTabBtns = Array.from(document.querySelectorAll('[data-rtab]'));
  const resultTabPanels = Array.from(document.querySelectorAll('[data-rtab-panel]'));
  let activeResultTab = 'graph';

  function setResultTab(tabName) {
    const next = tabName === 'table' || tabName === 'lessons' ? tabName : 'graph';
    activeResultTab = next;
    for (const btn of resultTabBtns) {
      const isAct = btn.dataset.rtab === next;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    }
    for (const panel of resultTabPanels) {
      panel.classList.toggle('is-active', panel.dataset.rtabPanel === next);
    }
    if (next === 'graph' && currentSummary) {
      requestAnimationFrame(() => drawAllGraphs());
    }
  }

  for (const btn of resultTabBtns) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setResultTab(btn.dataset.rtab);
    });
  }

  /**
   * Attaches natural Mouse Wheel Zoom, Mobile 2-Finger Pinch-to-Zoom, Drag Pan,
   * Double-Click 1:1 Reset, Live Hover Coordinates, Tap-to-Pin (x, y), and working
   * Zoom Toolbar buttons to a post-run graph canvas ('main' or 'zoom').
   */
  function attachInteractiveGraphControls(canvasEl, plotKey) {
    if (!canvasEl) return;
    const tb = zoomToolbars[plotKey];

    if (tb) {
      if (tb.btnIn) {
        tb.btnIn.addEventListener('click', (e) => {
          e.stopPropagation();
          const v = graphViews[plotKey];
          zoomGraphAt(plotKey, 1.35, v.w * 0.5, v.h * 0.5);
        });
      }
      if (tb.btnOut) {
        tb.btnOut.addEventListener('click', (e) => {
          e.stopPropagation();
          const v = graphViews[plotKey];
          zoomGraphAt(plotKey, 1 / 1.35, v.w * 0.5, v.h * 0.5);
        });
      }
      if (tb.btnReset) {
        tb.btnReset.addEventListener('click', (e) => {
          e.stopPropagation();
          resetGraphView(plotKey, false);
          drawAllGraphs();
        });
      }
      if (tb.btnClearPins) {
        tb.btnClearPins.addEventListener('click', (e) => {
          e.stopPropagation();
          graphViews[plotKey].pins.length = 0;
          if (tb.readoutEl) {
            tb.readoutEl.textContent = 'Rueda / 2 dedos = zoom · Arrastra = mover · Clic = punto (x, y)';
          }
          syncGraphZoomToolbar(plotKey);
          drawAllGraphs();
        });
      }
    }

    const activePointers = new Map();
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    let totalMove = 0;
    let isPinching = false;
    let lastPinchDist = 0;
    let lastPinchMidX = 0;
    let lastPinchMidY = 0;

    canvasEl.addEventListener(
      'wheel',
      (e) => {
        if (!currentSummary) return;
        e.preventDefault();
        e.stopPropagation();
        const rect = canvasEl.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
        zoomGraphAt(plotKey, factor, mx, my);
      },
      { passive: false }
    );

    canvasEl.addEventListener('dblclick', (e) => {
      if (!currentSummary) return;
      e.preventDefault();
      e.stopPropagation();
      resetGraphView(plotKey, false);
      drawAllGraphs();
    });

    canvasEl.addEventListener('pointerdown', (e) => {
      if (!currentSummary) return;
      e.stopPropagation();
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        canvasEl.setPointerCapture(e.pointerId);
      } catch (_err) {
        // Ignore capture errors
      }

      if (activePointers.size === 1) {
        downX = e.clientX;
        downY = e.clientY;
        lastX = e.clientX;
        lastY = e.clientY;
        totalMove = 0;
        isPinching = false;
        if (graphViews[plotKey].zoom > 1.02) {
          canvasEl.style.cursor = 'grabbing';
        }
      } else if (activePointers.size === 2) {
        isPinching = true;
        const pts = Array.from(activePointers.values());
        lastPinchDist = Math.max(8, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        lastPinchMidX = (pts[0].x + pts[1].x) * 0.5;
        lastPinchMidY = (pts[0].y + pts[1].y) * 0.5;
      }
    });

    canvasEl.addEventListener('pointermove', (e) => {
      if (!currentSummary) return;
      const rect = canvasEl.getBoundingClientRect();

      if (!activePointers.has(e.pointerId)) {
        // Passive desktop hover: show live (x, y) coordinates in the toolbar readout!
        if (e.pointerType === 'mouse' && tb && tb.readoutEl) {
          const info = screenToGraphData(plotKey, e.clientX - rect.left, e.clientY - rect.top);
          if (info && info.inPlot) {
            tb.readoutEl.textContent = `Cursor: (${fmtPinVal(info.dataX)} ${info.xUnit}, ${fmtPinVal(info.dataY)} ${info.yUnit}) · Rueda = zoom · Clic = fijar punto`;
          }
        }
        return;
      }

      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointers.size >= 2) {
        e.preventDefault();
        const pts = Array.from(activePointers.values());
        const dist = Math.max(8, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        if (lastPinchDist > 0) {
          const ratio = dist / lastPinchDist;
          if (Math.abs(ratio - 1) > 0.004) {
            zoomGraphAt(plotKey, ratio, midX - rect.left, midY - rect.top);
          }
          const mdx = midX - lastPinchMidX;
          const mdy = midY - lastPinchMidY;
          if (graphViews[plotKey].zoom > 1.01 && (Math.abs(mdx) > 0.5 || Math.abs(mdy) > 0.5)) {
            panGraphBy(plotKey, mdx, mdy);
          }
        }
        lastPinchDist = dist;
        lastPinchMidX = midX;
        lastPinchMidY = midY;
        return;
      }

      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      totalMove += Math.hypot(dx, dy);
      lastX = e.clientX;
      lastY = e.clientY;

      if (graphViews[plotKey].zoom > 1.02 && totalMove > 3) {
        e.preventDefault();
        panGraphBy(plotKey, dx, dy);
      }
    });

    const handleEnd = (e) => {
      const had = activePointers.has(e.pointerId);
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) lastPinchDist = 0;
      if (activePointers.size === 1) {
        const rem = Array.from(activePointers.values())[0];
        lastX = rem.x;
        lastY = rem.y;
      }
      if (activePointers.size === 0) {
        canvasEl.style.cursor = graphViews[plotKey].zoom > 1.02 ? 'grab' : 'crosshair';
        if (had && !isPinching && totalMove < 9 && Math.hypot(e.clientX - downX, e.clientY - downY) < 9) {
          const rect = canvasEl.getBoundingClientRect();
          if (activeFocus === 'd' && hasMultiSpeedDirectRun()) {
            const hitIdx = pickSegmentFromCanvasClick(canvasEl, e.clientX, e.clientY, plotKey);
            if (hitIdx >= 0) {
              selectSectorIndex(hitIdx);
            }
          }
          togglePinOnGraph(plotKey, e.clientX - rect.left, e.clientY - rect.top);
        }
        isPinching = false;
      }
    };

    canvasEl.addEventListener('pointerup', handleEnd);
    canvasEl.addEventListener('pointercancel', handleEnd);
    syncGraphZoomToolbar(plotKey);
  }

  attachInteractiveGraphControls(mainCanvas, 'main');
  attachInteractiveGraphControls(zoomCanvas, 'zoom');

  if (btnInlineQuiz) {
    btnInlineQuiz.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleQuizMode();
    });
  }
  if (btnZoomQuiz) {
    btnZoomQuiz.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleQuizMode();
    });
  }
  if (btnInlineTheme) {
    btnInlineTheme.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleProjectorTheme();
    });
  }
  if (btnExpandGraph) {
    btnExpandGraph.addEventListener('click', (e) => {
      e.stopPropagation();
      openZoomGraph();
    });
  }
  if (btnExpandInline) {
    btnExpandInline.addEventListener('click', (e) => {
      e.stopPropagation();
      openZoomGraph();
    });
  }
  if (btnZoomTheme) {
    btnZoomTheme.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleProjectorTheme();
    });
  }
  if (btnZoomFullscreen) {
    btnZoomFullscreen.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleNativeFullscreen();
    });
  }
  if (btnZoomClose) {
    btnZoomClose.addEventListener('click', (e) => {
      e.stopPropagation();
      closeZoomGraph();
    });
  }
  if (zoomOverlayEl) {
    zoomOverlayEl.addEventListener('click', (e) => {
      if (e.target === zoomOverlayEl) closeZoomGraph();
    });
  }

  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && isCssFullscreen && zoomOverlayEl && zoomOverlayEl.classList.contains('hidden')) {
      isCssFullscreen = false;
    }
    syncFullscreenBtnLabel();
    if (isZoomOpen) requestAnimationFrame(() => drawAllGraphs());
  });

  if (scrubberInput) {
    scrubberInput.addEventListener('input', () => {
      scrubTimeS = Number(scrubberInput.value) || 0;
      drawAllGraphs();
    });
  }
  if (zoomScrubberInput) {
    zoomScrubberInput.addEventListener('input', () => {
      scrubTimeS = Number(zoomScrubberInput.value) || 0;
      drawAllGraphs();
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && isZoomOpen) {
      e.preventDefault();
      closeZoomGraph();
    }
  });

  window.addEventListener('resize', () => {
    if (overlayEl && !overlayEl.classList.contains('hidden') && currentSummary) {
      drawAllGraphs();
    }
  });

  if (typeof ResizeObserver !== 'undefined') {
    let resizeRaf = 0;
    const ro = new ResizeObserver(() => {
      if (!overlayEl || overlayEl.classList.contains('hidden') || !currentSummary) return;
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        drawAllGraphs();
      });
    });
    if (mainCanvas) ro.observe(mainCanvas);
    if (zoomCanvas) ro.observe(zoomCanvas);
  }

  function show(summary, startSectorChoice = 1, learningFocus = 'd') {
    if (!overlayEl || !summary) return;
    currentSummary = summary;
    activeFocus = FORMULA_CONFIG[learningFocus] ? learningFocus : summary.learningFocus || 'd';
    selectedSectorIdx = -1;
    quizHideAnswers = false;
    scrubTimeS = Math.max(1, Math.round(summary.totalTimeS || 1));
    resetGraphView('main', true);
    resetGraphView('zoom', true);
    closeZoomGraph();

    const cfg = FORMULA_CONFIG[activeFocus];
    const pursuit = getPursuitInfo();

    if (cardEl) cardEl.classList.toggle('is-fail', Boolean(summary.crashed || pursuit?.caught));
    if (elEyebrow) {
      elEyebrow.textContent = pursuit
        ? `MODO PERSECUCIÓN · 2 FUNCIONES (JUGADOR vs. POLICÍA) · ${cfg.graphTitle.toUpperCase()}`
        : cfg.eyebrow;
    }
    if (elTitle) {
      elTitle.textContent = pursuit
        ? pursuit.caught
          ? '🚨 ¡TE ALCANZÓ LA POLICÍA! · FIN DE LA CARRERA'
          : `🏁 FIN DE LA PERSECUCIÓN · ${cfg.graphTitle.toUpperCase()}`
        : cfg.title;
    }
    if (elSubtitle) {
      if (pursuit) {
        if (pursuit.caught && pursuit.catchPoint) {
          elSubtitle.textContent = `La patrulla te alcanzó en d = ${Math.round(pursuit.catchPoint.d)} m (en t = ${fmtCleanNum(pursuit.catchPoint.t)} s). Revisa tu pronóstico arriba y el cruce de las 2 gráficas.`;
        } else {
          const gapFinal = Math.max(0, Math.round(pursuit.playerEndDistM - pursuit.policeEndDistM));
          elSubtitle.textContent = `¡La patrulla no te alcanzó! Terminaste en ${pursuit.playerEndDistM} m vs. Policía en ${pursuit.policeEndDistM} m (ventaja de ${gapFinal} m).`;
        }
      } else {
        elSubtitle.textContent = `Recorriste ${summary.totalDistanceM.toLocaleString()} m en ${Math.round(summary.totalTimeS)} s. Toca un tramo (A, B, C...) o activa "Modo Reto" para que los alumnos descifren la gráfica.`;
      }
    }
    if (elGraphTitle) {
      elGraphTitle.textContent = pursuit ? `${cfg.graphTitle} (Jugador vs. Policía)` : cfg.graphTitle;
    }
    if (elGraphEq) {
      elGraphEq.innerHTML = pursuit
        ? renderLatex(
            activeFocus === 'd'
              ? `d_J = ${Math.round(pursuit.headStartM)} + v_J t \\;\\text{ vs. }\\; d_P = ${Math.round(pursuit.policeSpeedMs)}t`
              : cfg.shortLatex,
            false
          )
        : renderLatex(cfg.shortLatex, false);
    }

    if (scrubberWrap) {
      scrubberWrap.classList.toggle('hidden', activeFocus !== 'd');
    }

    const maxTVal = String(Math.max(1, Number(summary.totalTimeS.toFixed(1))));
    if (scrubberInput) {
      scrubberInput.min = '0';
      scrubberInput.max = maxTVal;
      scrubberInput.step = pursuit ? '0.5' : '1';
      scrubberInput.value = String(Math.min(Number(maxTVal), scrubTimeS));
    }
    if (zoomScrubberInput) {
      zoomScrubberInput.min = '0';
      zoomScrubberInput.max = maxTVal;
      zoomScrubberInput.step = pursuit ? '0.5' : '1';
      zoomScrubberInput.value = String(Math.min(Number(maxTVal), scrubTimeS));
    }

    if (btnNext) btnNext.textContent = 'Jugar de Nuevo';
    if (btnRetry) btnRetry.textContent = '🏠 Menú Principal';

    syncThemeUI();
    renderHeroLatexFormula();
    renderTableAndLessons();
    renderAllSectorChips();

    setResultTab('graph');
    overlayEl.classList.remove('hidden');
    requestAnimationFrame(() => drawAllGraphs());
  }

  function hide() {
    closeZoomGraph();
    if (overlayEl) overlayEl.classList.add('hidden');
  }

  return {
    show,
    hide,
    openZoomGraph,
    closeZoomGraph,
  };
}

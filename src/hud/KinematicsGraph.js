/**
 * Zero-dependency Canvas 2D real-time kinematics & proportionality graph.
 * Supports two pedagogical views:
 *   1. "direct"  -> Segmented live graph of d(t), v(t), t(t) with dropdown variable selector
 *                   (1, 2, or all 3 variables) + reference lines of previous MRU runs to show
 *                   direct proportionality d = v * t (linear slope m = v).
 *   2. "inverse" -> Hyperbolic graph of Time vs Speed (t = d / v) for fixed track distance d,
 *                   highlighting inverse proportionality (doubling v halves t; v * t = d constant)
 *                   with live preview point and completed student trial points.
 */
export function createKinematicsGraph() {
  const panelEl = document.getElementById('kinematics-panel');
  const canvas = document.getElementById('kinematics-canvas');
  const btnMenu = document.getElementById('btn-kinematics-menu');
  const menuPopover = document.getElementById('kinematics-menu-popover');
  const menuSummaryEl = document.getElementById('kinematics-menu-summary');
  const btnFullscreen = document.getElementById('btn-kinematics-fullscreen');
  const btnClear = document.getElementById('btn-kinematics-clear');
  const btnToggle = document.getElementById('btn-kinematics-toggle');
  const btnToggleLabel = document.getElementById('kinematics-toggle-label');
  const btnZoomIn = document.getElementById('btn-kin-zoom-in');
  const btnZoomOut = document.getElementById('btn-kin-zoom-out');
  const btnZoomReset = document.getElementById('btn-kin-zoom-reset');
  const btnPinsClear = document.getElementById('btn-kin-pins-clear');
  const pinHintEl = document.getElementById('kin-pin-hint');
  const readoutEl = document.getElementById('kinematics-readout');
  const slopeEl = document.getElementById('kinematics-slope');
  const trialsListEl = document.getElementById('kinematics-trials-list');

  const tabDirectBtn = document.getElementById('btn-kin-tab-direct');
  const tabInverseBtn = document.getElementById('btn-kin-tab-inverse');
  const tabsWrap = panelEl ? panelEl.querySelector('.kin-tabs') : null;
  const dropdownWrap = document.getElementById('kinematics-dropdown-wrap');

  const chkDistance = document.getElementById('chk-var-distance');
  const chkSpeed = document.getElementById('chk-var-speed');
  const chkTime = document.getElementById('chk-var-time');
  const presetButtons = Array.from(document.querySelectorAll('[data-kin-preset]'));

  if (!panelEl || !canvas) {
    return {
      update() {},
      reset() {},
      setVisible() {},
      recordTrial() {},
      setLabContext() {},
      setGraphMode() {},
      setLearningFocus() {},
    };
  }

  const ctx = canvas.getContext('2d');
  const STORAGE_KEY = 'desk_racer_kinematics_vars_v2';

  const COLORS = {
    distance: '#ffaa44',
    distanceGlow: 'rgba(255, 170, 68, 0.25)',
    playerPursuit: '#38bdf8',
    playerPursuitGlow: 'rgba(56, 189, 248, 0.26)',
    police: '#f87171',
    policeGlow: 'rgba(248, 113, 113, 0.28)',
    speed: '#00e5ff',
    speedGlow: 'rgba(0, 229, 255, 0.24)',
    time: '#32d74b',
    timeGlow: 'rgba(50, 215, 75, 0.22)',
    inverseCurve: '#38bdf8',
    inverseGlow: 'rgba(56, 189, 248, 0.24)',
    trialDot: '#ffaa44',
    ghostLine: 'rgba(255, 190, 102, 0.36)',
    grid: 'rgba(226, 232, 240, 0.14)',
    axis: 'rgba(226, 232, 240, 0.85)',
    text: '#ffffff',
    textMuted: '#e2e8f0',
  };

  const selected = {
    distance: true,
    speed: true,
    time: true,
  };

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      const nextD = Boolean(saved.distance);
      const nextV = Boolean(saved.speed);
      const nextT = Boolean(saved.time);
      if (nextD || nextV || nextT) {
        selected.distance = nextD;
        selected.speed = nextV;
        selected.time = nextT;
      }
    }
  } catch (_e) {
    // Ignore storage errors
  }

  let graphMode = 'direct'; // 'direct' | 'inverse'
  let activeFocus = 'd'; // 'd' | 'v' | 't'
  let inverseTarget = 't'; // 't' (t = d/v) | 'v' (v = d/t)
  let trackMode = 'straight'; // 'straight' | 'circuit'
  let fixedDistanceM = 200;
  let targetSpeedMs = 20;
  let missionTarget = null; // { targetTimeS, targetDistanceM, hidePreview }
  let chaseMode = 'solo'; // 'solo' | 'pursuit'
  let raceModality = 'solo'; // 'solo' | 'pursuit_guided' | 'pursuit_free'
  let pursuitHeadStartM = 200;
  let policeSpeedMs = 40;

  let isCollapsed = false;
  let isFullscreen = false;
  let isMenuOpen = false;
  let baseTime = 0;
  let baseDist = 0;
  let hasBaseline = false;

  // Interactive zoom, pan, and click/tap coordinate pin state (works with mouse wheel + mobile 2-finger pinch!)
  const view = {
    zoom: 1, // 1..10
    panX: 0, // normalized [0 .. 1 - 1/zoom]
    panY: 0, // normalized [0 .. 1 - 1/zoom]
    pins: [], // [{ x, y, xUnit, yUnit }]
    plot: null, // updated on every draw()
  };

  const points = [];
  const completedTrials = []; // [{ id, distanceM, speedMs, timeS }]
  let livePoint = { t: 0, d: 0, v: 0, kmh: 0, pd: 0, pv: 40, caught: false };
  let lastSampleTime = -1;
  let lastSampleSpeed = 0;
  let lastDrawMs = 0;
  let canvasCssW = 340;
  let canvasCssH = 148;
  let lastDpr = 1;

  const SAMPLE_INTERVAL_S = 0.25;
  const SPEED_DELTA_TRIGGER = 1.6;
  const MAX_POINTS = 240;

  function fmtAxisNum(val, span) {
    if (!Number.isFinite(val)) return '0';
    if (Math.abs(val) < 1e-4) return '0';
    if (span < 4) return Number(val.toFixed(2)).toString();
    if (span < 30 && Math.abs(val - Math.round(val)) > 0.06) return Number(val.toFixed(1)).toString();
    return String(Math.round(val));
  }

  function fmtCoordNum(val) {
    if (!Number.isFinite(val)) return '0';
    if (Math.abs(val - Math.round(val)) < 0.05) return String(Math.round(val));
    return val.toFixed(1);
  }

  function computeZoomedAxis(fullMin, fullMax, panNorm) {
    const fullSpan = Math.max(1e-6, fullMax - fullMin);
    const visSpan = fullSpan / view.zoom;
    const maxPan = Math.max(0, 1 - 1 / view.zoom);
    const clampedPan = Math.max(0, Math.min(maxPan, panNorm));
    const min = fullMin + clampedPan * fullSpan;
    return { min, max: min + visSpan, span: visSpan };
  }

  function syncZoomUI() {
    if (btnZoomReset) {
      btnZoomReset.textContent = view.zoom > 1.02 ? `${view.zoom.toFixed(1)}× · 1:1` : '1:1';
      btnZoomReset.classList.toggle('is-active', view.zoom > 1.02);
    }
    if (btnZoomOut) {
      btnZoomOut.disabled = view.zoom <= 1.01;
    }
    if (btnZoomIn) {
      btnZoomIn.disabled = view.zoom >= 9.95;
    }
    if (btnPinsClear) {
      btnPinsClear.textContent = `📍 Borrar (${view.pins.length})`;
      btnPinsClear.classList.toggle('hidden', view.pins.length === 0);
    }
    if (canvas) {
      canvas.style.cursor = view.zoom > 1.02 ? 'grab' : 'crosshair';
    }
  }

  function resetView(clearPins = false) {
    view.zoom = 1;
    view.panX = 0;
    view.panY = 0;
    if (clearPins) {
      view.pins.length = 0;
      if (pinHintEl) pinHintEl.textContent = 'Rueda / 2 dedos = zoom · Clic = punto';
    }
    syncZoomUI();
  }

  function zoomAtFraction(factor, anchorFracX = 0.5, anchorFracY = 0.5) {
    const oldZoom = view.zoom;
    const rawNext = oldZoom * factor;
    const newZoom = rawNext <= 1.03 ? 1 : Math.min(10, rawNext);
    const fx = Math.max(0, Math.min(1, anchorFracX));
    const fy = Math.max(0, Math.min(1, anchorFracY));
    const dataFracX = view.panX + fx / oldZoom;
    const dataFracY = view.panY + fy / oldZoom;
    view.zoom = newZoom;
    if (newZoom <= 1.001) {
      view.panX = 0;
      view.panY = 0;
    } else {
      const maxPan = Math.max(0, 1 - 1 / newZoom);
      view.panX = Math.max(0, Math.min(maxPan, dataFracX - fx / newZoom));
      view.panY = Math.max(0, Math.min(maxPan, dataFracY - fy / newZoom));
    }
    syncZoomUI();
    draw();
  }

  function panByPixels(dxPx, dyPx) {
    if (view.zoom <= 1.001 || !view.plot) return;
    const maxPan = Math.max(0, 1 - 1 / view.zoom);
    const dPanX = -(dxPx / Math.max(40, view.plot.plotW)) / view.zoom;
    const dPanY = (dyPx / Math.max(40, view.plot.plotH)) / view.zoom;
    view.panX = Math.max(0, Math.min(maxPan, view.panX + dPanX));
    view.panY = Math.max(0, Math.min(maxPan, view.panY + dPanY));
    draw();
  }

  function clientToPlotFraction(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const pl = view.plot;
    if (!pl) return { mx, my, inPlot: false, fracX: 0.5, fracY: 0.5 };
    const fracX = (mx - pl.padL) / Math.max(1, pl.plotW);
    const fracY = 1 - (my - pl.padT) / Math.max(1, pl.plotH);
    const inPlot = mx >= pl.padL && mx <= pl.padL + pl.plotW && my >= pl.padT && my <= pl.padT + pl.plotH;
    return {
      mx,
      my,
      inPlot,
      fracX: Math.max(0, Math.min(1, fracX)),
      fracY: Math.max(0, Math.min(1, fracY)),
    };
  }

  function drawRoundedBox(x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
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

  function getChartMetrics(w, h, hasRightAxis = false) {
    if (isFullscreen) {
      const isNarrow = w < 640;
      const axisFontPx = isNarrow ? 16 : 22;
      const pinFontPx = isNarrow ? 16 : 21;
      const padL = isNarrow ? 82 : 116;
      const padR = hasRightAxis ? (isNarrow ? 64 : 90) : isNarrow ? 24 : 38;
      const padT = isNarrow ? 26 : 36;
      const padB = isNarrow ? 46 : 60;
      return {
        padL,
        padR,
        padT,
        padB,
        plotW: Math.max(80, w - padL - padR),
        plotH: Math.max(80, h - padT - padB),
        yDivs: isNarrow ? 4 : 5,
        xDivs: isNarrow ? 4 : 6,
        axisFontPx,
        pinFontPx,
        tickLen: isNarrow ? 7 : 10,
        tickGap: isNarrow ? 10 : 14,
      };
    }
    const padL = 62;
    const padR = hasRightAxis ? 46 : 18;
    const padT = 16;
    const padB = 32;
    return {
      padL,
      padR,
      padT,
      padB,
      plotW: Math.max(40, w - padL - padR),
      plotH: Math.max(40, h - padT - padB),
      yDivs: 3,
      xDivs: 4,
      axisFontPx: 12,
      pinFontPx: 12.5,
      tickLen: 5,
      tickGap: 7,
    };
  }

  function updatePinHintSummary() {
    if (!pinHintEl) return;
    if (view.pins.length === 0) {
      pinHintEl.textContent = 'Rueda / 2 dedos = zoom · Clic = punto';
      return;
    }
    const last = view.pins[view.pins.length - 1];
    const idx = view.pins.length;
    if (view.pins.length >= 2) {
      const prev = view.pins[view.pins.length - 2];
      const dx = last.x - prev.x;
      const dy = last.y - prev.y;
      if (Math.abs(dx) > 0.05) {
        const slope = dy / dx;
        pinHintEl.textContent =
          `📍 P${idx} (${fmtCoordNum(last.x)}${last.xUnit}, ${fmtCoordNum(last.y)}${last.yUnit})` +
          ` · Δ = ${fmtCoordNum(dy)}${last.yUnit} / ${fmtCoordNum(dx)}${last.xUnit} = ${fmtCoordNum(slope)}`;
        return;
      }
    }
    pinHintEl.textContent = `📍 P${idx} (${fmtCoordNum(last.x)}${last.xUnit}, ${fmtCoordNum(last.y)}${last.yUnit})`;
  }

  function togglePinAtClient(clientX, clientY) {
    const pl = view.plot;
    if (!pl) return;
    const { mx, my, inPlot, fracX, fracY } = clientToPlotFraction(clientX, clientY);
    if (!inPlot) return;

    const hitRadius = isFullscreen ? 26 : 18;
    // Remove existing pin if tapped near it
    for (let i = view.pins.length - 1; i >= 0; i--) {
      const p = view.pins[i];
      const px = pl.xMap(p.x);
      const py = pl.yMap(p.y);
      if (Math.hypot(mx - px, my - py) <= hitRadius) {
        view.pins.splice(i, 1);
        syncZoomUI();
        updatePinHintSummary();
        draw();
        return;
      }
    }

    const dataX = pl.viewXMin + fracX * (pl.viewXMax - pl.viewXMin);
    const dataY = pl.viewYMin + fracY * (pl.viewYMax - pl.viewYMin);
    const pin = { x: dataX, y: dataY, xUnit: pl.xUnit, yUnit: pl.yUnit };
    view.pins.push(pin);
    if (view.pins.length > 12) view.pins.shift();
    updatePinHintSummary();
    syncZoomUI();
    draw();
  }

  function drawPinsOverlay(pl) {
    if (!pl || view.pins.length === 0) return;
    const { padL, padT, plotW, plotH, xMap, yMap, pinFontPx = 12.5 } = pl;
    const rightEdge = padL + plotW;
    const bottomEdge = padT + plotH;
    const placedBoxes = [];

    const overlapsAny = (box) =>
      placedBoxes.some(
        (b) =>
          box.x < b.x + b.w + 4 &&
          box.x + box.w + 4 > b.x &&
          box.y < b.y + b.h + 4 &&
          box.y + box.h + 4 > b.y
      );

    ctx.save();
    for (let i = 0; i < view.pins.length; i++) {
      const pin = view.pins[i];
      const px = xMap(pin.x);
      const py = yMap(pin.y);
      if (px < padL - 2 || px > rightEdge + 2 || py < padT - 2 || py > bottomEdge + 2) continue;

      // Dashed guide crosshairs to both axes
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
      ctx.lineWidth = isFullscreen ? 2.0 : 1.25;
      ctx.setLineDash(isFullscreen ? [6, 5] : [3, 3]);
      ctx.beginPath();
      ctx.moveTo(px, bottomEdge);
      ctx.lineTo(px, py);
      ctx.lineTo(padL, py);
      ctx.stroke();
      ctx.setLineDash([]);

      // Soft outer halo + crisp pin dot
      const dotR = isFullscreen ? 8.5 : 5.2;
      ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
      ctx.beginPath();
      ctx.arc(px, py, dotR + (isFullscreen ? 6 : 3.5), 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(px, py, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = isFullscreen ? 2.6 : 1.8;
      ctx.stroke();

      // Big high-contrast numbered coordinate badge
      const lbl = `P${i + 1} (${fmtCoordNum(pin.x)}${pin.xUnit}, ${fmtCoordNum(pin.y)}${pin.yUnit})`;
      ctx.font = `800 ${pinFontPx}px "JetBrains Mono", monospace`;
      const tw = ctx.measureText(lbl).width;
      const padX = isFullscreen ? 12 : 7;
      const bw = tw + padX * 2;
      const bh = isFullscreen ? pinFontPx + 16 : pinFontPx + 10;
      const gap = isFullscreen ? 12 : 8;

      const candidates = [
        { x: px + gap, y: py - bh - gap * 0.6 },
        { x: px - bw - gap, y: py - bh - gap * 0.6 },
        { x: px + gap, y: py + gap * 0.7 },
        { x: px - bw - gap, y: py + gap * 0.7 },
        { x: px - bw * 0.5, y: py - bh - gap * 1.1 },
        { x: px - bw * 0.5, y: py + gap * 1.1 },
      ];

      let chosen = null;
      for (const c of candidates) {
        const clampedX = Math.max(padL + 3, Math.min(rightEdge - bw - 3, c.x));
        const clampedY = Math.max(padT + 3, Math.min(bottomEdge - bh - 3, c.y));
        const box = { x: clampedX, y: clampedY, w: bw, h: bh };
        if (!overlapsAny(box)) {
          chosen = box;
          break;
        }
      }
      if (!chosen) {
        chosen = {
          x: Math.max(padL + 3, Math.min(rightEdge - bw - 3, px + gap)),
          y: Math.max(padT + 3, Math.min(bottomEdge - bh - 3, py - bh - gap * 0.6)),
          w: bw,
          h: bh,
        };
      }
      placedBoxes.push(chosen);

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = isFullscreen ? 12 : 6;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = 'rgba(8, 13, 26, 0.96)';
      drawRoundedBox(chosen.x, chosen.y, chosen.w, chosen.h, isFullscreen ? 9 : 6);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = isFullscreen ? 2.4 : 1.5;
      drawRoundedBox(chosen.x, chosen.y, chosen.w, chosen.h, isFullscreen ? 9 : 6);
      ctx.stroke();

      ctx.fillStyle = '#fef9c3';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, chosen.x + padX, chosen.y + chosen.h * 0.5);
    }
    ctx.restore();
  }

  function syncFullscreenButton() {
    if (!btnFullscreen) return;
    btnFullscreen.textContent = isFullscreen ? '✕ Salir' : '⤢ Pantalla Completa';
    btnFullscreen.title = isFullscreen
      ? 'Salir de pantalla completa'
      : 'Ver gráfica en pantalla completa';
    btnFullscreen.classList.toggle('is-active', isFullscreen);
  }

  function setFullscreen(nextFs) {
    const target = Boolean(nextFs);
    if (isFullscreen === target) return;
    isFullscreen = target;
    if (isFullscreen && isCollapsed) {
      setCollapsed(false);
    }
    panelEl.classList.toggle('is-fullscreen', isFullscreen);
    document.body.classList.toggle('is-kinematics-fullscreen', isFullscreen);
    syncFullscreenButton();

    try {
      if (isFullscreen) {
        if (!document.fullscreenElement && panelEl.requestFullscreen) {
          panelEl.requestFullscreen().catch(() => {});
        }
      } else if (document.fullscreenElement === panelEl && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch (_err) {
      // Safe CSS fullscreen fallback inside iframes
    }

    requestAnimationFrame(() => {
      resizeCanvas();
      draw();
    });
  }

  function saveSelection() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(selected));
    } catch (_e) {
      // Ignore storage errors
    }
  }

  function getActiveCount() {
    return (selected.distance ? 1 : 0) + (selected.speed ? 1 : 0) + (selected.time ? 1 : 0);
  }

  function getTrialsForCurrentDistance() {
    const exact = completedTrials.filter((tr) => tr.distanceM === fixedDistanceM);
    return exact.length > 0 ? exact : completedTrials;
  }

  function renderTrialsStrip() {
    if (!trialsListEl) return;
    const relevant = getTrialsForCurrentDistance();
    if (graphMode !== 'inverse' || relevant.length === 0) {
      trialsListEl.classList.add('hidden');
      trialsListEl.innerHTML = '';
      return;
    }

    trialsListEl.classList.remove('hidden');
    const latest = relevant.slice(-4);
    trialsListEl.innerHTML = latest
      .map(
        (tr) =>
          `<div class="kin-trial-row"><span>v=${tr.speedMs} m/s</span><span>t=${tr.timeS.toFixed(1)}s</span><span>d=${tr.distanceM}m</span></div>`
      )
      .join('');
  }

  function syncMenuUI() {
    if (chkDistance) chkDistance.checked = selected.distance;
    if (chkSpeed) chkSpeed.checked = selected.speed;
    if (chkTime) chkTime.checked = selected.time;

    const names = [];
    if (selected.distance) names.push('d');
    if (selected.speed) names.push('v');
    if (selected.time) names.push('t');

    if (menuSummaryEl) {
      menuSummaryEl.textContent = `Variables: ${names.join('·')}`;
    }

    for (const btn of presetButtons) {
      const p = btn.dataset.kinPreset;
      const active =
        (p === 'all' && selected.distance && selected.speed && selected.time) ||
        (p === 'dv' && selected.distance && selected.speed && !selected.time) ||
        (p === 'd' && selected.distance && !selected.speed && !selected.time) ||
        (p === 'v' && !selected.distance && selected.speed && !selected.time) ||
        (p === 't' && !selected.distance && !selected.speed && selected.time);
      btn.classList.toggle('is-active', active);
    }

    const isPursuit = trackMode === 'straight' && chaseMode === 'pursuit';
    const titleEl = panelEl.querySelector('.kinematics-title');
    if (titleEl) {
      titleEl.textContent = isPursuit
        ? 'Gráfica · Tú vs. Policía (2 funciones)'
        : 'Gráfica · MRU';
    }
    if (tabsWrap) {
      tabsWrap.classList.toggle('hidden', isPursuit);
    }
    if (btnClear) {
      btnClear.classList.toggle('hidden', isPursuit);
    }
    if (tabDirectBtn) {
      tabDirectBtn.classList.toggle('is-active', graphMode === 'direct');
      tabDirectBtn.setAttribute('aria-selected', graphMode === 'direct' ? 'true' : 'false');
    }
    if (tabInverseBtn) {
      tabInverseBtn.classList.toggle('is-active', graphMode === 'inverse');
      tabInverseBtn.setAttribute('aria-selected', graphMode === 'inverse' ? 'true' : 'false');
      tabInverseBtn.textContent = inverseTarget === 'v' ? 'Inversa: v = d/t' : 'Inversa: t = d/v';
    }
    if (dropdownWrap) {
      dropdownWrap.classList.toggle('hidden', isPursuit || graphMode === 'inverse');
    }
    if (isPursuit || graphMode === 'inverse') {
      setMenuOpen(false);
    }

    renderTrialsStrip();
    updateReadouts();
    draw();
  }

  function setMenuOpen(open) {
    isMenuOpen = Boolean(open);
    if (menuPopover) {
      menuPopover.classList.toggle('hidden', !isMenuOpen);
    }
    if (btnMenu) {
      btnMenu.setAttribute('aria-expanded', isMenuOpen ? 'true' : 'false');
    }
  }

  function setGraphMode(mode) {
    const next = mode === 'inverse' ? 'inverse' : 'direct';
    if (graphMode !== next) {
      graphMode = next;
      resetView(true);
    }
    syncMenuUI();
  }

  function setLearningFocus(focus, expandPanel = true) {
    activeFocus = focus === 'v' || focus === 't' ? focus : 'd';
    resetView(true);
    if (activeFocus === 't') {
      graphMode = 'inverse';
      inverseTarget = 't';
      selected.distance = false;
      selected.speed = false;
      selected.time = true;
    } else if (activeFocus === 'v') {
      graphMode = 'inverse';
      inverseTarget = 'v';
      selected.distance = false;
      selected.speed = true;
      selected.time = false;
    } else {
      // default 'd' -> Distance vs Time linear direct proportionality
      graphMode = 'direct';
      selected.distance = true;
      selected.speed = false;
      selected.time = false;
    }
    saveSelection();
    if (expandPanel && isCollapsed) {
      setCollapsed(false);
    }
    syncMenuUI();
    resizeCanvas();
    draw();
  }

  function setLabContext({
    mode,
    distanceM,
    speedMs,
    target,
    chaseMode: nextChase,
    raceModality: nextModality,
    pursuitHeadStartM: nextHeadStart,
    policeSpeedMs: nextPoliceSpeed,
  }) {
    if (mode) trackMode = mode;
    if (distanceM) fixedDistanceM = Math.max(20, Math.round(distanceM));
    if (speedMs) targetSpeedMs = Math.max(1, Number(speedMs));
    if (target !== undefined) missionTarget = target;
    if (nextModality) {
      raceModality = nextModality;
      chaseMode = nextModality === 'solo' ? 'solo' : 'pursuit';
    } else if (nextChase) {
      chaseMode = nextChase === 'pursuit' ? 'pursuit' : 'solo';
      if (chaseMode === 'solo') raceModality = 'solo';
    }
    if (nextHeadStart !== undefined && Number.isFinite(Number(nextHeadStart))) {
      pursuitHeadStartM = Math.max(0, Math.round(Number(nextHeadStart)));
    }
    if (nextPoliceSpeed !== undefined && Number.isFinite(Number(nextPoliceSpeed))) {
      policeSpeedMs = Math.max(1, Math.round(Number(nextPoliceSpeed)));
    }
    syncMenuUI();
  }

  function recordTrial(trial) {
    if (!trial || trial.crashed || !trial.speedMs || !trial.timeS) return;
    const distVal = trial.distanceM;
    const idx = completedTrials.findIndex(
      (t) => t.distanceM === distVal && t.speedMs === trial.speedMs
    );
    if (idx >= 0) {
      completedTrials.splice(idx, 1);
    }
    completedTrials.push({
      id: trial.id || completedTrials.length + 1,
      distanceM: distVal,
      speedMs: trial.speedMs,
      timeS: trial.timeS,
    });
    if (completedTrials.length > 12) {
      completedTrials.shift();
    }
    renderTrialsStrip();
    updateReadouts();
    if (!isCollapsed) draw();
  }

  function toggleVariable(key, nextChecked) {
    const currentlyActive = getActiveCount();
    if (!nextChecked && currentlyActive <= 1 && selected[key]) {
      syncMenuUI();
      return;
    }
    selected[key] = Boolean(nextChecked);
    saveSelection();
    syncMenuUI();
  }

  function applyPreset(preset) {
    if (preset === 'all') {
      selected.distance = true;
      selected.speed = true;
      selected.time = true;
    } else if (preset === 'dv') {
      selected.distance = true;
      selected.speed = true;
      selected.time = false;
    } else if (preset === 'd') {
      selected.distance = true;
      selected.speed = false;
      selected.time = false;
    } else if (preset === 'v') {
      selected.distance = false;
      selected.speed = true;
      selected.time = false;
    } else if (preset === 't') {
      selected.distance = false;
      selected.speed = false;
      selected.time = true;
    }
    saveSelection();
    syncMenuUI();
  }

  function setCollapsed(collapsed) {
    isCollapsed = Boolean(collapsed);
    panelEl.classList.toggle('is-collapsed', isCollapsed);
    if (isCollapsed) {
      setMenuOpen(false);
    }
    if (btnToggle) {
      btnToggle.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
    }
    if (btnToggleLabel) {
      btnToggleLabel.textContent = isCollapsed ? 'Ver gráfica' : 'Ocultar';
    }
    if (!isCollapsed) {
      resizeCanvas();
      draw();
    }
  }

  function resizeCanvas() {
    if (!canvas || isCollapsed) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(200, Math.round(rect.width || 320));
    const h = Math.max(104, Math.round(rect.height || 144));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w !== canvasCssW || h !== canvasCssH || dpr !== lastDpr) {
      canvasCssW = w;
      canvasCssH = h;
      lastDpr = dpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
  }

  function reset(physicsState, clearTrials = false) {
    points.length = 0;
    lastSampleTime = -1;
    lastSampleSpeed = 0;
    if (clearTrials) {
      completedTrials.length = 0;
    }
    if (physicsState) {
      if (physicsState.raceModality) {
        raceModality = physicsState.raceModality;
      }
      if (physicsState.chaseMode) {
        chaseMode = physicsState.chaseMode === 'pursuit' ? 'pursuit' : 'solo';
      }
      if (physicsState.pursuitHeadStartM) {
        pursuitHeadStartM = physicsState.pursuitHeadStartM;
      }
      if (physicsState.policeSpeedMs) {
        policeSpeedMs = physicsState.policeSpeedMs;
      }
      baseTime = physicsState.telemetryTime || 0;
      baseDist = physicsState.totalDistanceM || 0;
      hasBaseline = true;
    } else {
      baseTime = 0;
      baseDist = 0;
      hasBaseline = false;
    }
    const startD = trackMode === 'straight' && chaseMode === 'pursuit' ? pursuitHeadStartM : 0;
    livePoint = { t: 0, d: startD, v: targetSpeedMs, kmh: targetSpeedMs * 3.6, pd: 0, pv: policeSpeedMs, caught: false };
    renderTrialsStrip();
    updateReadouts();
    draw();
  }

  function updateReadouts() {
    const isPursuit = trackMode === 'straight' && chaseMode === 'pursuit';

    if (isPursuit) {
      const gapNow = Math.max(0, Math.round(livePoint.d - livePoint.pd));
      const vJNow = Math.round(livePoint.t > 0.05 ? livePoint.v || targetSpeedMs : targetSpeedMs);
      const vPNow = Math.round(policeSpeedMs);
      if (readoutEl) {
        if (activeFocus === 'v') {
          readoutEl.innerHTML = [
            `<span class="kin-val" style="color:#38bdf8">v_J = ${vJNow} m/s</span>`,
            `<span class="kin-val" style="color:#f87171">v_P = ${vPNow} m/s</span>`,
            `<span class="kin-val kin-val-t">t = ${livePoint.t.toFixed(1)} s</span>`,
          ].join('<span class="kin-sep" aria-hidden="true">·</span>');
        } else if (activeFocus === 't') {
          readoutEl.innerHTML = [
            `<span class="kin-val" style="color:#38bdf8">Jugador ${Math.round(livePoint.d)} m</span>`,
            `<span class="kin-val" style="color:#f87171">Policía ${Math.round(livePoint.pd)} m</span>`,
            `<span class="kin-val kin-val-t">t = ${livePoint.t.toFixed(1)} s</span>`,
          ].join('<span class="kin-sep" aria-hidden="true">·</span>');
        } else {
          readoutEl.innerHTML = [
            `<span class="kin-val" style="color:#38bdf8">Jugador ${Math.round(livePoint.d)} m</span>`,
            `<span class="kin-val" style="color:#f87171">Policía ${Math.round(livePoint.pd)} m</span>`,
            `<span class="kin-val kin-val-t">t = ${livePoint.t.toFixed(1)} s</span>`,
          ].join('<span class="kin-sep" aria-hidden="true">·</span>');
        }
      }
      if (slopeEl) {
        if (activeFocus === 'v') {
          slopeEl.textContent =
            raceModality === 'pursuit_free'
              ? `2 funciones v(t) · Cambia tu v con ↑/↓ · Ventaja: ${gapNow} m`
              : `2 funciones v(t) fijas · Jugador ${vJNow} vs Policía ${vPNow} m/s`;
        } else if (activeFocus === 't') {
          slopeEl.textContent = `2 funciones t(d) = d/v · Menor pendiente = auto más rápido · Ventaja: ${gapNow} m`;
        } else {
          slopeEl.textContent = `2 funciones d(t) · Ventaja: ${gapNow} m · v_J=${vJNow} vs v_P=${vPNow} m/s`;
        }
      }
      return;
    }

    if (graphMode === 'inverse') {
      const predT = fixedDistanceM / Math.max(1, targetSpeedMs);
      const tClean = Math.abs(predT - Math.round(predT)) < 0.05 ? String(Math.round(predT)) : predT.toFixed(1);

      if (inverseTarget === 'v') {
        if (readoutEl) {
          readoutEl.innerHTML = [
            `<span class="kin-val kin-val-d">🔒 d = ${fixedDistanceM} m</span>`,
            `<span class="kin-val kin-val-t">t = ${tClean} s</span>`,
            `<span class="kin-val kin-val-v">v = ${fixedDistanceM}/${tClean} = ${targetSpeedMs} m/s</span>`,
          ].join('<span class="kin-sep" aria-hidden="true">·</span>');
        }
        if (slopeEl) {
          slopeEl.textContent = `Inversa: v = ${fixedDistanceM} / t · Al bajar t ↓, sube v ↑`;
        }
      } else {
        if (readoutEl) {
          readoutEl.innerHTML = [
            `<span class="kin-val kin-val-d">🔒 d = ${fixedDistanceM} m</span>`,
            `<span class="kin-val kin-val-v">v = ${targetSpeedMs} m/s</span>`,
            `<span class="kin-val kin-val-t">t = ${fixedDistanceM}/${targetSpeedMs} = ${tClean} s</span>`,
          ].join('<span class="kin-sep" aria-hidden="true">·</span>');
        }
        if (slopeEl) {
          slopeEl.textContent = `Inversa: t = ${fixedDistanceM} / v · Al subir v ↑, baja t ↓`;
        }
      }
      return;
    }

    if (readoutEl) {
      const parts = [];
      if (selected.distance) {
        parts.push(`<span class="kin-val kin-val-d">d ${livePoint.d.toFixed(1)} m</span>`);
      }
      if (selected.speed) {
        parts.push(
          `<span class="kin-val kin-val-v">v ${livePoint.v.toFixed(1)} m/s (${Math.round(livePoint.kmh)} km/h)</span>`
        );
      }
      if (selected.time) {
        parts.push(`<span class="kin-val kin-val-t">t ${livePoint.t.toFixed(1)} s</span>`);
      }
      readoutEl.innerHTML = parts.join('<span class="kin-sep" aria-hidden="true">·</span>');
    }

    if (slopeEl) {
      if (trackMode === 'straight') {
        if (livePoint.t > 0.05) {
          slopeEl.textContent = `Pendiente actual: v = ${Math.round(targetSpeedMs)} m/s · Cambia con ↑/↓ o clic`;
        } else {
          slopeEl.textContent = `Directa: d = ${Math.round(targetSpeedMs)}·t · Pulsa Iniciar para graficar`;
        }
      } else if (points.length >= 1) {
        const prev = points[points.length - 1];
        const dtSeg = Math.max(0.05, livePoint.t - prev.t);
        const ddSeg = livePoint.d - prev.d;
        const slope = ddSeg / dtSeg;
        const dvSeg = livePoint.v - prev.v;
        const accel = dvSeg / dtSeg;

        let motionTag = 'En reposo';
        if (livePoint.v > 0.8) {
          if (Math.abs(accel) < 1.35) {
            motionTag = 'Lineal (v constante)';
          } else if (accel > 0) {
            motionTag = 'Acelerando';
          } else {
            motionTag = 'Frenando';
          }
        }
        slopeEl.textContent = `m = Δd/Δt = ${slope.toFixed(1)} m/s · ${motionTag}`;
      } else {
        slopeEl.textContent = 'd = v · t · Conduce para trazar segmentos';
      }
    }
  }

  function update(st) {
    if (!st) return;

    const isStraightState =
      st.mode === 'straight' || st.chaseMode !== undefined || st.raceModality !== undefined;
    if (isStraightState) {
      trackMode = 'straight';
      fixedDistanceM = st.soloBlockDistM || st.sectorLengthM || fixedDistanceM;
      targetSpeedMs = st.targetSpeedMs || targetSpeedMs;
      if (st.raceModality) raceModality = st.raceModality;
      chaseMode = st.chaseMode === 'pursuit' ? 'pursuit' : 'solo';
      if (st.pursuitHeadStartM !== undefined) pursuitHeadStartM = st.pursuitHeadStartM;
      if (st.policeSpeedMs !== undefined) policeSpeedMs = st.policeSpeedMs;
    } else {
      trackMode = 'circuit';
      chaseMode = 'solo';
      raceModality = 'solo';
    }

    const isPursuit = trackMode === 'straight' && chaseMode === 'pursuit';
    const rawT = st.telemetryTime || 0;
    const rawD = st.totalDistanceM || 0;
    const vMs = st.scaleSpeedMs || (rawT > 0.01 ? targetSpeedMs : 0);
    const vKmh = st.scaleSpeedKmh || vMs * 3.6;
    const policeD = isPursuit ? Math.max(0, st.policeDistM || 0) : 0;

    if (hasBaseline && rawT < baseTime - 0.02) {
      baseTime = 0;
      baseDist = 0;
      points.length = 0;
      lastSampleTime = -1;
      lastSampleSpeed = 0;
    }

    if (!hasBaseline) {
      baseTime = rawT;
      baseDist = rawD;
      hasBaseline = true;
    }

    const t = Math.max(0, rawT - baseTime);
    const relD = Math.max(0, rawD - baseDist);
    const d = isPursuit ? pursuitHeadStartM + relD : relD;

    livePoint.t = t;
    livePoint.d = d;
    livePoint.v = vMs > 0.1 ? vMs : targetSpeedMs;
    livePoint.kmh = vKmh;
    livePoint.pd = policeD;
    livePoint.pv = policeSpeedMs;
    livePoint.caught = Boolean(st.policeCaught);

    if (t > 0.01) {
      if (points.length === 0) {
        points.push({ t: 0, d: isPursuit ? pursuitHeadStartM : 0, v: targetSpeedMs, pd: 0, pv: policeSpeedMs });
        lastSampleTime = 0;
        lastSampleSpeed = targetSpeedMs;
      }

      const dtSinceSample = t - lastSampleTime;
      const dvSinceSample = Math.abs(livePoint.v - lastSampleSpeed);
      if (
        dtSinceSample >= SAMPLE_INTERVAL_S ||
        (dtSinceSample >= 0.08 && dvSinceSample >= SPEED_DELTA_TRIGGER)
      ) {
        points.push({ t, d, v: livePoint.v, pd: policeD, pv: policeSpeedMs });
        if (points.length > MAX_POINTS) {
          points.shift();
        }
        lastSampleTime = t;
        lastSampleSpeed = livePoint.v;
      }
    }

    const now = performance.now();
    if (now - lastDrawMs >= 33) {
      lastDrawMs = now;
      updateReadouts();
      if (!isCollapsed) {
        draw();
      }
    }
  }

  function drawSegmentedSeries(series, xMap, yMap, color, glowColor, dashed, showNodes) {
    if (series.length < 2) return;

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (dashed) {
      ctx.setLineDash([5, 4]);
    }

    ctx.strokeStyle = glowColor;
    ctx.lineWidth = dashed ? 4.0 : 5.2;
    ctx.beginPath();
    for (let i = 0; i < series.length; i++) {
      const px = xMap(series[i].t);
      const py = yMap(series[i].val);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = dashed ? 1.8 : 2.2;
    ctx.beginPath();
    for (let i = 0; i < series.length; i++) {
      const px = xMap(series[i].t);
      const py = yMap(series[i].val);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    if (showNodes) {
      const stride = series.length > 40 ? Math.ceil(series.length / 32) : 1;
      ctx.fillStyle = color;
      for (let i = 0; i < series.length; i += stride) {
        const px = xMap(series[i].t);
        const py = yMap(series[i].val);
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const last = series[series.length - 1];
    const lx = xMap(last.t);
    const ly = yMap(last.val);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.restore();
  }

  function drawInverseChart(w, h) {
    const m = getChartMetrics(w, h, false);
    const { padL, padT, plotW, plotH, yDivs, xDivs, axisFontPx, pinFontPx, tickLen, tickGap } = m;

    const isVelMode = inverseTarget === 'v';
    const trials = getTrialsForCurrentDistance();
    let maxTrialV = targetSpeedMs;
    let maxTrialT = fixedDistanceM / Math.max(1, targetSpeedMs);
    for (let i = 0; i < trials.length; i++) {
      if (trials[i].speedMs > maxTrialV) maxTrialV = trials[i].speedMs;
      if (trials[i].timeS > maxTrialT) maxTrialT = trials[i].timeS;
    }
    const vMax = Math.max(120, Math.ceil((maxTrialV + 10) / 24) * 24);
    const defaultMaxT =
      fixedDistanceM >= 1500 ? 84 : fixedDistanceM >= 800 ? 60 : fixedDistanceM >= 400 ? 48 : 24;
    const rawMaxT = Math.max(defaultMaxT, maxTrialT);
    const tMax = Math.ceil(rawMaxT / 12) * 12;

    // In v-mode: X = t (0..tMax s), Y = v (0..vMax m/s) -> v = d / t
    // In t-mode: X = v (0..vMax m/s), Y = t (0..tMax s) -> t = d / v
    const xFullMax = isVelMode ? tMax : vMax;
    const yFullMax = isVelMode ? vMax : tMax;
    const xUnit = isVelMode ? 's' : 'm/s';
    const yUnit = isVelMode ? 'm/s' : 's';
    const xDom = computeZoomedAxis(0, xFullMax, view.panX);
    const yDom = computeZoomedAxis(0, yFullMax, view.panY);

    const xMap = (xVal) => padL + ((xVal - xDom.min) / xDom.span) * plotW;
    const yMap = (yVal) => padT + plotH - ((yVal - yDom.min) / yDom.span) * plotH;

    view.plot = {
      padL,
      padT,
      plotW,
      plotH,
      viewXMin: xDom.min,
      viewXMax: xDom.max,
      viewYMin: yDom.min,
      viewYMax: yDom.max,
      xUnit,
      yUnit,
      xMap,
      yMap,
      pinFontPx,
    };

    // Grid
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = isFullscreen ? 1.3 : 1;
    for (let i = 0; i <= yDivs; i++) {
      const gy = padT + (plotH * i) / yDivs;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
      ctx.stroke();
    }
    for (let i = 0; i <= xDivs; i++) {
      const gx = padL + (plotW * i) / xDivs;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }

    // Crisp Axes + Physical Tick Marks
    ctx.strokeStyle = COLORS.axis;
    ctx.lineWidth = isFullscreen ? 2.6 : 1.6;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    for (let i = 0; i <= yDivs; i++) {
      const gy = padT + (plotH * i) / yDivs;
      ctx.moveTo(padL - tickLen, gy);
      ctx.lineTo(padL, gy);
    }
    for (let i = 0; i <= xDivs; i++) {
      const gx = padL + (plotW * i) / xDivs;
      ctx.moveTo(gx, padT + plotH);
      ctx.lineTo(gx, padT + plotH + tickLen);
    }
    ctx.stroke();

    // Bold High-Contrast Axis Numbers (dynamically updated with zoom!)
    ctx.font = `800 ${axisFontPx}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= yDivs; i++) {
      const gy = padT + (plotH * i) / yDivs;
      const val = yDom.max - (yDom.span * i) / yDivs;
      ctx.fillStyle = i === 0 ? (isVelMode ? '#fde047' : '#4ade80') : '#ffffff';
      const numStr = fmtAxisNum(val, yDom.span);
      const txt = isVelMode ? (i === yDivs ? `${numStr} m/s` : numStr) : `${numStr}s`;
      ctx.fillText(txt, padL - tickGap, gy);
    }

    ctx.textBaseline = 'top';
    for (let i = 0; i <= xDivs; i++) {
      const gx = padL + (plotW * i) / xDivs;
      const val = xDom.min + (xDom.span * i) / xDivs;
      ctx.textAlign = i === 0 ? 'left' : i === xDivs ? 'right' : 'center';
      ctx.fillStyle = i === xDivs ? (isVelMode ? '#4ade80' : '#38bdf8') : '#ffffff';
      const numStr = fmtAxisNum(val, xDom.span);
      const txt = isVelMode ? `${numStr}s` : i === xDivs ? `${numStr}m/s` : numStr;
      ctx.fillText(txt, gx, padT + plotH + tickGap);
    }

    const curveColor = isVelMode ? '#fbbf24' : '#34d399';
    const curveGlow = isVelMode ? 'rgba(251, 191, 36, 0.25)' : 'rgba(52, 211, 153, 0.25)';

    // Clip all plotted curves & dots cleanly inside the plot region
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, plotW, plotH);
    ctx.clip();

    // Smooth inverse proportionality hyperbola
    const drawCurve = (strokeStyle, lineWidth) => {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      let started = false;
      const samples = 160;
      const xStart = Math.max(0.5, xDom.min);
      const xEnd = xDom.max;
      const step = Math.max(0.05, (xEnd - xStart) / samples);
      for (let x = xStart; x <= xEnd + step * 0.5; x += step) {
        const yVal = fixedDistanceM / x;
        if (yVal > yFullMax * 1.4) continue;
        const px = xMap(x);
        const py = yMap(yVal);
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
    };

    ctx.save();
    drawCurve(curveGlow, 5);
    drawCurve(curveColor, 2.2);

    // Formula label in upper-right clear region
    ctx.fillStyle = isVelMode ? '#fde68a' : '#a7f3d0';
    ctx.font = isFullscreen
      ? '700 13px "JetBrains Mono", monospace'
      : '700 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(
      isVelMode ? `v = ${fixedDistanceM} / t` : `t = ${fixedDistanceM} / v`,
      padL + plotW - 4,
      padT + 4
    );
    ctx.restore();

    // Live guide crosshair for current stage speed/time
    const curT = fixedDistanceM / Math.max(1, targetSpeedMs);
    if (curT <= tMax && targetSpeedMs <= vMax) {
      const cx = isVelMode ? xMap(curT) : xMap(targetSpeedMs);
      const cy = isVelMode ? yMap(targetSpeedMs) : yMap(curT);

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, padT + plotH);
      ctx.lineTo(cx, cy);
      ctx.lineTo(padL, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = curveColor;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // In Pursuit mode, plot the Police car's reference dot on the same hyperbola!
    if (trackMode === 'straight' && chaseMode === 'pursuit') {
      const polT = fixedDistanceM / Math.max(1, policeSpeedMs);
      if (polT <= tMax && policeSpeedMs <= vMax) {
        const px = isVelMode ? xMap(polT) : xMap(policeSpeedMs);
        const py = isVelMode ? yMap(policeSpeedMs) : yMap(polT);
        ctx.save();
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px, padT + plotH);
        ctx.lineTo(px, py);
        ctx.lineTo(padL, py);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = COLORS.police;
        ctx.beginPath();
        ctx.arc(px, py, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = '#fca5a5';
        ctx.font = '800 9px "JetBrains Mono", monospace';
        ctx.textAlign = px > padL + plotW * 0.65 ? 'right' : 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText('Policía', px + (px > padL + plotW * 0.65 ? -7 : 7), py - 4);
        ctx.restore();
      }
    }

    // Plot completed experimental stages on the hyperbola!
    for (let i = 0; i < trials.length; i++) {
      const tr = trials[i];
      if (tr.timeS > tMax || tr.speedMs > vMax) continue;
      const px = isVelMode ? xMap(tr.timeS) : xMap(tr.speedMs);
      const py = isVelMode ? yMap(tr.speedMs) : yMap(tr.timeS);

      ctx.save();
      ctx.fillStyle = COLORS.trialDot;
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#ffd27d';
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = px > padL + plotW * 0.68 ? 'right' : 'left';
      ctx.textBaseline = 'bottom';
      const tStr = Math.round(tr.timeS);
      const lbl = isVelMode ? `(${tStr}s, ${tr.speedMs})` : `(${tr.speedMs}, ${tStr}s)`;
      ctx.fillText(lbl, px + (px > padL + plotW * 0.68 ? -6 : 6), py - 4);
      ctx.restore();
    }

    ctx.restore(); // end plot clip
    drawPinsOverlay(view.plot);
  }

  function drawDirectChart(w, h) {
    const hasRightSpeed = Boolean(selected.speed && (selected.distance || selected.time));
    const m = getChartMetrics(w, h, hasRightSpeed);
    const { padL, padT, plotW, plotH, yDivs, xDivs, axisFontPx, pinFontPx, tickLen, tickGap } = m;

    const isPursuit = trackMode === 'straight' && chaseMode === 'pursuit';
    const allPts = points.length > 0 ? [...points, livePoint] : [];
    const relevantTrials = trackMode === 'straight' && !isPursuit ? getTrialsForCurrentDistance() : [];

    // Time domain (X-axis)
    const tMin = allPts.length > 0 ? allPts[0].t : 0;
    let tLast = allPts.length > 0 ? allPts[allPts.length - 1].t : 0;
    if (trackMode === 'straight') {
      if (isPursuit) {
        const catchT =
          policeSpeedMs > targetSpeedMs
            ? pursuitHeadStartM / Math.max(1, policeSpeedMs - targetSpeedMs)
            : 12;
        tLast = Math.max(tLast, Math.min(24, Math.max(10, catchT * 1.15)));
      } else {
        const expectedT = fixedDistanceM / Math.max(1, targetSpeedMs);
        tLast = Math.max(tLast, expectedT);
        for (const tr of relevantTrials) {
          if (tr.timeS > tLast) tLast = tr.timeS;
        }
      }
    }
    const tSpan = Math.max(8, tLast - tMin);
    const tMax = tMin + tSpan;

    // Y-axis domains
    const dMin = isPursuit ? 0 : allPts.length > 0 ? allPts[0].d : 0;
    let dMax = isPursuit
      ? Math.max(pursuitHeadStartM + targetSpeedMs * Math.min(14, tSpan), policeSpeedMs * Math.min(14, tSpan), 400)
      : trackMode === 'straight'
        ? fixedDistanceM
        : dMin + 80;
    let vMax = trackMode === 'straight' ? Math.max(40, Math.ceil((Math.max(targetSpeedMs, policeSpeedMs) + 5) / 10) * 10) : 32;
    for (let i = 0; i < allPts.length; i++) {
      if (allPts[i].d > dMax) dMax = allPts[i].d * 1.12;
      if (isPursuit && allPts[i].pd > dMax) dMax = allPts[i].pd * 1.12;
      if (allPts[i].v > vMax) vMax = Math.ceil(allPts[i].v / 10) * 10;
    }

    const xDom = computeZoomedAxis(tMin, tMax, view.panX);
    const dDom = computeZoomedAxis(dMin, dMax, view.panY);
    const vDom = computeZoomedAxis(0, vMax, view.panY);
    const tYDom = computeZoomedAxis(tMin, tMax, view.panY);

    const xMap = (tVal) => padL + ((tVal - xDom.min) / xDom.span) * plotW;
    const yDist = (dVal) => padT + plotH - ((dVal - dDom.min) / dDom.span) * plotH;
    const ySpeed = (vVal) => padT + plotH - ((vVal - vDom.min) / vDom.span) * plotH;
    const yTime = (tVal) => padT + plotH - ((tVal - tYDom.min) / tYDom.span) * plotH;

    const primaryYDom = selected.distance ? dDom : selected.speed ? vDom : tYDom;
    const primaryYUnit = selected.distance ? 'm' : selected.speed ? 'm/s' : 's';
    const primaryYMap = selected.distance ? yDist : selected.speed ? ySpeed : yTime;
    view.plot = {
      padL,
      padT,
      plotW,
      plotH,
      viewXMin: xDom.min,
      viewXMax: xDom.max,
      viewYMin: primaryYDom.min,
      viewYMax: primaryYDom.max,
      xUnit: 's',
      yUnit: primaryYUnit,
      xMap,
      yMap: primaryYMap,
      pinFontPx,
    };

    // Grid
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = isFullscreen ? 1.3 : 1;
    for (let i = 0; i <= yDivs; i++) {
      const gy = padT + (plotH * i) / yDivs;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
      ctx.stroke();
    }
    for (let i = 0; i <= xDivs; i++) {
      const gx = padL + (plotW * i) / xDivs;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }

    // Crisp Axes + Physical Tick Marks
    ctx.strokeStyle = COLORS.axis;
    ctx.lineWidth = isFullscreen ? 2.6 : 1.6;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    for (let i = 0; i <= yDivs; i++) {
      const gy = padT + (plotH * i) / yDivs;
      ctx.moveTo(padL - tickLen, gy);
      ctx.lineTo(padL, gy);
    }
    for (let i = 0; i <= xDivs; i++) {
      const gx = padL + (plotW * i) / xDivs;
      ctx.moveTo(gx, padT + plotH);
      ctx.lineTo(gx, padT + plotH + tickLen);
    }
    ctx.stroke();

    // Left Y-axis bold high-contrast ticks (updated dynamically when zoomed!)
    ctx.font = `800 ${axisFontPx}px "JetBrains Mono", monospace`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    if (selected.distance) {
      const accent = isPursuit ? COLORS.playerPursuit : COLORS.distance;
      for (let i = 0; i <= yDivs; i++) {
        const gy = padT + (plotH * i) / yDivs;
        const val = dDom.max - (dDom.span * i) / yDivs;
        ctx.fillStyle = i === 0 ? accent : '#ffffff';
        const numStr = fmtAxisNum(val, dDom.span);
        const txt = i === 0 || i === yDivs ? `${numStr}m` : numStr;
        ctx.fillText(txt, padL - tickGap, gy);
      }
    } else if (selected.speed) {
      for (let i = 0; i <= yDivs; i++) {
        const gy = padT + (plotH * i) / yDivs;
        const val = vDom.max - (vDom.span * i) / yDivs;
        ctx.fillStyle = i === 0 ? COLORS.speed : '#ffffff';
        const numStr = fmtAxisNum(val, vDom.span);
        ctx.fillText(i === yDivs ? `${numStr}m/s` : numStr, padL - tickGap, gy);
      }
    } else {
      for (let i = 0; i <= yDivs; i++) {
        const gy = padT + (plotH * i) / yDivs;
        const val = tYDom.max - (tYDom.span * i) / yDivs;
        ctx.fillStyle = i === 0 ? COLORS.time : '#ffffff';
        ctx.fillText(`${fmtAxisNum(val, tYDom.span)}s`, padL - tickGap, gy);
      }
    }

    // Right Y-axis ticks when speed is combined
    if (hasRightSpeed) {
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS.speed;
      ctx.fillText(`${fmtAxisNum(vDom.max, vDom.span)}`, padL + plotW + 8, padT);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('m/s', padL + plotW + 8, padT + plotH * 0.5);
      ctx.fillText(`${fmtAxisNum(vDom.min, vDom.span)}`, padL + plotW + 8, padT + plotH);
    }

    // Bottom X-axis bold ticks (Tiempo t) — never clipped on left or right
    ctx.textBaseline = 'top';
    for (let i = 0; i <= xDivs; i++) {
      const gx = padL + (plotW * i) / xDivs;
      const tVal = xDom.min + (xDom.span * i) / xDivs;
      const label = `${fmtAxisNum(tVal, xDom.span)}s`;
      ctx.textAlign = i === 0 ? 'left' : i === xDivs ? 'right' : 'center';
      ctx.fillStyle = i === xDivs && selected.time ? COLORS.time : '#ffffff';
      ctx.fillText(label, gx, padT + plotH + tickGap);
    }

    // Clip all series & guides cleanly inside plot box
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, plotW, plotH);
    ctx.clip();

    // On Straight MRU Solo track, draw subtle dashed comparison lines of previously completed runs
    if (trackMode === 'straight' && !isPursuit && selected.distance && relevantTrials.length > 0) {
      ctx.save();
      ctx.strokeStyle = COLORS.ghostLine;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      for (const tr of relevantTrials) {
        const x0 = xMap(0);
        const y0 = yDist(0);
        const x1 = xMap(tr.timeS);
        const y1 = yDist(tr.distanceM);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 206, 130, 0.85)';
        ctx.font = '600 8.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`${tr.speedMs}m/s`, Math.min(x1 + 3, padL + plotW - 32), y1 + 10);
      }
      ctx.restore();
    }

    // Draw live series
    if (allPts.length >= 2) {
      if (selected.time) {
        drawSegmentedSeries(
          allPts.map((p) => ({ t: p.t, val: p.t })),
          xMap,
          yTime,
          COLORS.time,
          COLORS.timeGlow,
          true,
          false
        );
      }
      if (selected.speed) {
        drawSegmentedSeries(
          allPts.map((p) => ({ t: p.t, val: p.v })),
          xMap,
          ySpeed,
          COLORS.speed,
          COLORS.speedGlow,
          false,
          true
        );
      }
      if (selected.distance) {
        if (isPursuit) {
          // Draw BOTH Player (blue, starting at d0) AND Police (red, starting at 0)
          drawSegmentedSeries(
            allPts.map((p) => ({ t: p.t, val: p.d })),
            xMap,
            yDist,
            COLORS.playerPursuit,
            COLORS.playerPursuitGlow,
            false,
            false
          );
          drawSegmentedSeries(
            allPts.map((p) => ({ t: p.t, val: p.pd || 0 })),
            xMap,
            yDist,
            COLORS.police,
            COLORS.policeGlow,
            false,
            false
          );
          // Compact legend in top-left
          ctx.save();
          ctx.font = '700 8.5px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillStyle = COLORS.playerPursuit;
          ctx.fillText(`━ Jugador (sale en ${pursuitHeadStartM}m)`, padL + 6, padT + 3);
          ctx.fillStyle = COLORS.police;
          ctx.fillText(`━ Policía (${policeSpeedMs} m/s)`, padL + 6, padT + 14);
          ctx.restore();
        } else {
          drawSegmentedSeries(
            allPts.map((p) => ({ t: p.t, val: p.d })),
            xMap,
            yDist,
            COLORS.distance,
            COLORS.distanceGlow,
            false,
            true
          );
        }
      }
    } else {
      // Preview guide lines before run starts
      ctx.save();
      const showPreview = trackMode === 'straight' && !(missionTarget && missionTarget.hidePreview);
      if (showPreview && selected.distance) {
        if (isPursuit) {
          // Player preview line from (0, headStartM)
          const pEndD = Math.min(dMax, pursuitHeadStartM + targetSpeedMs * tSpan);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(xMap(0), yDist(pursuitHeadStartM));
          ctx.lineTo(xMap(tMax), yDist(pEndD));
          ctx.stroke();

          // Police preview line from (0, 0)
          const polEndD = Math.min(dMax, policeSpeedMs * tSpan);
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
          ctx.beginPath();
          ctx.moveTo(xMap(0), yDist(0));
          ctx.lineTo(xMap(tMax), yDist(polEndD));
          ctx.stroke();
        } else {
          const expT = fixedDistanceM / Math.max(1, targetSpeedMs);
          ctx.strokeStyle = 'rgba(255, 170, 68, 0.34)';
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(xMap(0), yDist(0));
          ctx.lineTo(xMap(expT), yDist(fixedDistanceM));
          ctx.stroke();
        }
      }
      if (showPreview && selected.speed) {
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.28)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(padL, ySpeed(targetSpeedMs));
        ctx.lineTo(padL + plotW, ySpeed(targetSpeedMs));
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.fillStyle = COLORS.textMuted;
      ctx.font = isFullscreen ? '500 14px "Inter", sans-serif' : '500 10.5px "Inter", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        isPursuit
          ? '¡Arranca! Azul = Tú · Rojo = Policía'
          : trackMode === 'straight'
            ? 'Arranca (W / Espacio) y esquiva con A / D'
            : 'Acelera para graficar segmentos',
        padL + plotW * 0.5,
        padT + plotH * 0.52
      );
      ctx.restore();
    }

    // Mission target ring marker on Direct chart
    if (
      trackMode === 'straight' &&
      !isPursuit &&
      selected.distance &&
      missionTarget &&
      missionTarget.targetTimeS &&
      missionTarget.targetDistanceM &&
      !missionTarget.hideTargetDot
    ) {
      const tx = xMap(missionTarget.targetTimeS);
      const ty = yDist(missionTarget.targetDistanceM);
      if (tx >= padL && tx <= padL + plotW && ty >= padT && ty <= padT + plotH) {
        ctx.save();
        ctx.strokeStyle = '#32d74b';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(tx, ty, 5.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(50, 215, 75, 0.25)';
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore(); // end plot clip
    drawPinsOverlay(view.plot);
  }

  /**
   * Dedicated 2-Function Cartesian Plane for Pursuit Modes (Guided & Free):
   * Always plots BOTH Player (Cyan #38bdf8) AND Police (Red #f87171) functions
   * on the exact same Cartesian plane across all 3 formulas:
   *   - 'd' -> d(t): X = t (s), Y = d (m) — d_J(t) vs d_P(t)
   *   - 'v' -> v(t): X = t (s), Y = v (m/s) — v_J(t) vs v_P(t)
   *   - 't' -> t(d): X = d (m), Y = t (s) — t_J(d) vs t_P(d)
   */
  function drawPursuitTwoFunctionsChart(w, h) {
    const m = getChartMetrics(w, h, false);
    const { padL, padT, plotW, plotH, yDivs, xDivs, axisFontPx, pinFontPx, tickLen, tickGap } = m;

    const allPts = points.length > 0 ? [...points, livePoint] : [];
    const hideSpoiler = raceModality === 'pursuit_guided';

    // Determine axis domains per active formula
    let xMin = 0;
    let xMax = 12;
    let yMin = 0;
    let yMax = 400;
    let xUnit = 's';
    let yUnit = 'm';
    let legendPlayer = `━ Jugador (${Math.round(targetSpeedMs)} m/s)`;
    let legendPolice = `━ Policía (${Math.round(policeSpeedMs)} m/s)`;

    if (activeFocus === 'v') {
      const tLast = allPts.length > 0 ? allPts[allPts.length - 1].t : 0;
      xMax = Math.max(10, Math.ceil(Math.max(10, tLast * 1.15) / 2) * 2);
      let maxV = Math.max(60, targetSpeedMs + 15, policeSpeedMs + 15);
      for (let i = 0; i < allPts.length; i++) {
        if (allPts[i].v > maxV) maxV = allPts[i].v + 10;
      }
      yMax = Math.ceil(maxV / 20) * 20;
      xUnit = 's';
      yUnit = 'm/s';
      legendPlayer = `━ v_J (${Math.round(livePoint.t > 0.05 ? livePoint.v : targetSpeedMs)} m/s)`;
      legendPolice = `━ v_P (${Math.round(policeSpeedMs)} m/s)`;
    } else if (activeFocus === 't') {
      let maxD = Math.max(pursuitHeadStartM + 300, 500);
      let maxT = 12;
      for (let i = 0; i < allPts.length; i++) {
        if (allPts[i].d > maxD) maxD = allPts[i].d * 1.12;
        if (allPts[i].pd > maxD) maxD = allPts[i].pd * 1.12;
        if (allPts[i].t > maxT) maxT = allPts[i].t * 1.15;
      }
      xMax = Math.ceil(maxD / 100) * 100;
      yMax = Math.max(10, Math.ceil(maxT / 2) * 2);
      xUnit = 'm';
      yUnit = 's';
      legendPlayer = `━ t_J(d) · sale ${pursuitHeadStartM}m`;
      legendPolice = `━ t_P(d) · sale 0m`;
    } else {
      // activeFocus === 'd': Distancia (Y) vs Tiempo (X)
      const tLast = allPts.length > 0 ? allPts[allPts.length - 1].t : 0;
      xMax = Math.max(10, Math.ceil(Math.max(10, tLast * 1.15) / 2) * 2);
      let maxD = Math.max(pursuitHeadStartM + targetSpeedMs * 8, policeSpeedMs * 8, 400);
      for (let i = 0; i < allPts.length; i++) {
        if (allPts[i].d > maxD) maxD = allPts[i].d * 1.12;
        if (allPts[i].pd > maxD) maxD = allPts[i].pd * 1.12;
      }
      yMax = Math.ceil(maxD / 100) * 100;
      xUnit = 's';
      yUnit = 'm';
      legendPlayer = `━ Jugador d_J (${pursuitHeadStartM}m)`;
      legendPolice = `━ Policía d_P (${policeSpeedMs} m/s)`;
    }

    const xDom = computeZoomedAxis(xMin, xMax, view.panX);
    const yDom = computeZoomedAxis(yMin, yMax, view.panY);

    const xMap = (xVal) => padL + ((xVal - xDom.min) / xDom.span) * plotW;
    const yMap = (yVal) => padT + plotH - ((yVal - yDom.min) / yDom.span) * plotH;

    view.plot = {
      padL,
      padT,
      plotW,
      plotH,
      viewXMin: xDom.min,
      viewXMax: xDom.max,
      viewYMin: yDom.min,
      viewYMax: yDom.max,
      xUnit,
      yUnit,
      xMap,
      yMap,
      pinFontPx,
    };

    // Grid
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = isFullscreen ? 1.3 : 1;
    for (let i = 0; i <= yDivs; i++) {
      const gy = padT + (plotH * i) / yDivs;
      ctx.beginPath();
      ctx.moveTo(padL, gy);
      ctx.lineTo(padL + plotW, gy);
      ctx.stroke();
    }
    for (let i = 0; i <= xDivs; i++) {
      const gx = padL + (plotW * i) / xDivs;
      ctx.beginPath();
      ctx.moveTo(gx, padT);
      ctx.lineTo(gx, padT + plotH);
      ctx.stroke();
    }

    // Crisp Axes + Tick Marks
    ctx.strokeStyle = COLORS.axis;
    ctx.lineWidth = isFullscreen ? 2.6 : 1.6;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    for (let i = 0; i <= yDivs; i++) {
      const gy = padT + (plotH * i) / yDivs;
      ctx.moveTo(padL - tickLen, gy);
      ctx.lineTo(padL, gy);
    }
    for (let i = 0; i <= xDivs; i++) {
      const gx = padL + (plotW * i) / xDivs;
      ctx.moveTo(gx, padT + plotH);
      ctx.lineTo(gx, padT + plotH + tickLen);
    }
    ctx.stroke();

    // Bold High-Contrast Y & X Axis Numbers (dynamically updated with zoom!)
    ctx.font = `800 ${axisFontPx}px "JetBrains Mono", monospace`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (let i = 0; i <= yDivs; i++) {
      const gy = padT + (plotH * i) / yDivs;
      const val = yDom.max - (yDom.span * i) / yDivs;
      ctx.fillStyle = i === 0 ? COLORS.playerPursuit : '#ffffff';
      const numStr = fmtAxisNum(val, yDom.span);
      const txt = i === 0 || i === yDivs ? `${numStr}${yUnit}` : numStr;
      ctx.fillText(txt, padL - tickGap, gy);
    }

    ctx.textBaseline = 'top';
    for (let i = 0; i <= xDivs; i++) {
      const gx = padL + (plotW * i) / xDivs;
      const xVal = xDom.min + (xDom.span * i) / xDivs;
      const lbl = `${fmtAxisNum(xVal, xDom.span)}${xUnit}`;
      ctx.textAlign = i === 0 ? 'left' : i === xDivs ? 'right' : 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(lbl, gx, padT + plotH + tickGap);
    }

    // Clip all plotted curves & markers cleanly inside plot box
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, plotW, plotH);
    ctx.clip();

    // Helper to stroke a generic (x, y) series cleanly with bold dual-function clarity
    const drawXYSeries = (xyPts, color, glowColor) => {
      if (xyPts.length < 2) return;
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = isFullscreen ? 8.2 : 6.2;
      ctx.beginPath();
      for (let i = 0; i < xyPts.length; i++) {
        const px = xMap(xyPts[i].x);
        const py = yMap(xyPts[i].y);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = isFullscreen ? 4.0 : 3.0;
      ctx.beginPath();
      for (let i = 0; i < xyPts.length; i++) {
        const px = xMap(xyPts[i].x);
        const py = yMap(xyPts[i].y);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Start dot
      const first = xyPts[0];
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(xMap(first.x), yMap(first.y), isFullscreen ? 5.0 : 3.4, 0, Math.PI * 2);
      ctx.fill();

      // Current position dot
      const last = xyPts[xyPts.length - 1];
      const lx = xMap(last.x);
      const ly = yMap(last.y);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(lx, ly, isFullscreen ? 6.0 : 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    };

    if (allPts.length >= 2) {
      if (activeFocus === 'v') {
        drawXYSeries(
          allPts.map((p) => ({ x: p.t, y: p.v })),
          COLORS.playerPursuit,
          COLORS.playerPursuitGlow
        );
        drawXYSeries(
          allPts.map((p) => ({ x: p.t, y: p.pv || policeSpeedMs })),
          COLORS.police,
          COLORS.policeGlow
        );
      } else if (activeFocus === 't') {
        drawXYSeries(
          allPts.map((p) => ({ x: p.d, y: p.t })),
          COLORS.playerPursuit,
          COLORS.playerPursuitGlow
        );
        drawXYSeries(
          allPts.map((p) => ({ x: p.pd || 0, y: p.t })),
          COLORS.police,
          COLORS.policeGlow
        );
        if (livePoint.caught) {
          const cx = xMap(livePoint.pd);
          const cy = yMap(livePoint.t);
          ctx.save();
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(cx, cy, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }
      } else {
        // activeFocus === 'd'
        drawXYSeries(
          allPts.map((p) => ({ x: p.t, y: p.d })),
          COLORS.playerPursuit,
          COLORS.playerPursuitGlow
        );
        drawXYSeries(
          allPts.map((p) => ({ x: p.t, y: p.pd || 0 })),
          COLORS.police,
          COLORS.policeGlow
        );
        if (livePoint.caught) {
          const cx = xMap(livePoint.t);
          const cy = yMap(livePoint.pd);
          ctx.save();
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(cx, cy, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }
      }
    } else {
      // Pre-start visual (in Guided mode, avoid spoiling exact intersection line; show starting dots!)
      ctx.save();
      if (!hideSpoiler) {
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.6;
        if (activeFocus === 'v') {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
          ctx.beginPath();
          ctx.moveTo(xMap(0), yMap(targetSpeedMs));
          ctx.lineTo(xMap(xMax), yMap(targetSpeedMs));
          ctx.stroke();
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.6)';
          ctx.beginPath();
          ctx.moveTo(xMap(0), yMap(policeSpeedMs));
          ctx.lineTo(xMap(xMax), yMap(policeSpeedMs));
          ctx.stroke();
        } else if (activeFocus === 't') {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
          ctx.beginPath();
          ctx.moveTo(xMap(pursuitHeadStartM), yMap(0));
          ctx.lineTo(xMap(xMax), yMap((xMax - pursuitHeadStartM) / Math.max(1, targetSpeedMs)));
          ctx.stroke();
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.6)';
          ctx.beginPath();
          ctx.moveTo(xMap(0), yMap(0));
          ctx.lineTo(xMap(xMax), yMap(xMax / Math.max(1, policeSpeedMs)));
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
          ctx.beginPath();
          ctx.moveTo(xMap(0), yMap(pursuitHeadStartM));
          ctx.lineTo(xMap(xMax), yMap(pursuitHeadStartM + targetSpeedMs * xMax));
          ctx.stroke();
          ctx.strokeStyle = 'rgba(248, 113, 113, 0.6)';
          ctx.beginPath();
          ctx.moveTo(xMap(0), yMap(0));
          ctx.lineTo(xMap(xMax), yMap(policeSpeedMs * xMax));
          ctx.stroke();
        }
        ctx.setLineDash([]);
      } else {
        // Guided mode: draw starting positions of BOTH cars cleanly without spoiling the answer!
        const pStart =
          activeFocus === 'v'
            ? { x: 0, y: targetSpeedMs }
            : activeFocus === 't'
              ? { x: pursuitHeadStartM, y: 0 }
              : { x: 0, y: pursuitHeadStartM };
        const polStart =
          activeFocus === 'v'
            ? { x: 0, y: policeSpeedMs }
            : { x: 0, y: 0 };
        ctx.fillStyle = COLORS.playerPursuit;
        ctx.beginPath();
        ctx.arc(xMap(pStart.x), yMap(pStart.y), 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = COLORS.police;
        ctx.beginPath();
        ctx.arc(xMap(polStart.x), yMap(polStart.y), 4.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = COLORS.textMuted;
      ctx.font = isFullscreen ? '600 14px "Inter", sans-serif' : '600 10.5px "Inter", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        hideSpoiler ? '¡Arranca para comprobar tu pronóstico!' : '¡Arranca! Azul = Tú · Rojo = Policía',
        padL + plotW * 0.5,
        padT + plotH * 0.54
      );
      ctx.restore();
    }

    ctx.restore(); // end plot clip

    // Always-visible 2-function legend in upper-left of plot (high contrast, big in fullscreen!)
    ctx.save();
    const legFontPx = isFullscreen ? (w < 640 ? 14 : 18) : 10.5;
    ctx.font = `800 ${legFontPx}px "JetBrains Mono", monospace`;
    const maxLegTxt = Math.max(ctx.measureText(legendPlayer).width, ctx.measureText(legendPolice).width);
    const legW = Math.min(Math.ceil(maxLegTxt) + (isFullscreen ? 26 : 16), plotW - 10);
    const legH = isFullscreen ? legFontPx * 2 + 20 : 32;
    ctx.fillStyle = 'rgba(8, 14, 28, 0.9)';
    drawRoundedBox(padL + 6, padT + 4, legW, legH, isFullscreen ? 8 : 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
    ctx.lineWidth = isFullscreen ? 1.5 : 1;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = COLORS.playerPursuit;
    ctx.fillText(legendPlayer, padL + (isFullscreen ? 16 : 12), padT + (isFullscreen ? 10 : 7));
    ctx.fillStyle = COLORS.police;
    ctx.fillText(legendPolice, padL + (isFullscreen ? 16 : 12), padT + (isFullscreen ? 14 + legFontPx : 19));
    ctx.restore();

    drawPinsOverlay(view.plot);
  }

  function draw() {
    if (!ctx || isCollapsed) return;
    resizeCanvas();

    const w = canvasCssW;
    const h = canvasCssH;
    ctx.save();
    ctx.setTransform(lastDpr, 0, 0, lastDpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (trackMode === 'straight' && chaseMode === 'pursuit') {
      drawPursuitTwoFunctionsChart(w, h);
    } else if (graphMode === 'inverse') {
      drawInverseChart(w, h);
    } else {
      drawDirectChart(w, h);
    }

    ctx.restore();
  }

  // Event listeners
  if (tabDirectBtn) {
    tabDirectBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setGraphMode('direct');
    });
  }
  if (tabInverseBtn) {
    tabInverseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setGraphMode('inverse');
    });
  }

  if (btnFullscreen) {
    btnFullscreen.addEventListener('click', (e) => {
      e.stopPropagation();
      setFullscreen(!isFullscreen);
    });
  }

  if (btnZoomIn) {
    btnZoomIn.addEventListener('click', (e) => {
      e.stopPropagation();
      zoomAtFraction(1.35, 0.5, 0.5);
    });
  }
  if (btnZoomOut) {
    btnZoomOut.addEventListener('click', (e) => {
      e.stopPropagation();
      zoomAtFraction(1 / 1.35, 0.5, 0.5);
    });
  }
  if (btnZoomReset) {
    btnZoomReset.addEventListener('click', (e) => {
      e.stopPropagation();
      resetView(false);
      draw();
    });
  }
  if (btnPinsClear) {
    btnPinsClear.addEventListener('click', (e) => {
      e.stopPropagation();
      view.pins.length = 0;
      if (pinHintEl) pinHintEl.textContent = 'Rueda / 2 dedos = zoom · Clic = punto';
      syncZoomUI();
      draw();
    });
  }

  // Direct Mouse Wheel Zoom + Mobile 2-Finger Pinch Zoom + Drag Pan + Tap-to-Pin on live canvas!
  const activePointers = new Map();
  let dragStartX = 0;
  let dragStartY = 0;
  let lastDragX = 0;
  let lastDragY = 0;
  let dragMoved = 0;
  let wasPinchGesture = false;
  let lastPinchDist = 0;
  let lastPinchMidX = 0;
  let lastPinchMidY = 0;

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      const { fracX, fracY } = clientToPlotFraction(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      zoomAtFraction(factor, fracX, fracY);
    },
    { passive: false }
  );

  canvas.addEventListener('dblclick', (e) => {
    e.preventDefault();
    e.stopPropagation();
    resetView(false);
    draw();
  });

  canvas.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (_err) {
      // Ignore capture errors
    }

    if (activePointers.size === 1) {
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      dragMoved = 0;
      wasPinchGesture = false;
      if (view.zoom > 1.02) canvas.style.cursor = 'grabbing';
    } else if (activePointers.size === 2) {
      wasPinchGesture = true;
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.max(8, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      lastPinchMidX = (pts[0].x + pts[1].x) * 0.5;
      lastPinchMidY = (pts[0].y + pts[1].y) * 0.5;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size >= 2) {
      e.preventDefault();
      const pts = Array.from(activePointers.values());
      const dist = Math.max(8, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;
      if (lastPinchDist > 0) {
        const ratio = dist / lastPinchDist;
        const { fracX, fracY } = clientToPlotFraction(midX, midY);
        if (Math.abs(ratio - 1) > 0.004) {
          zoomAtFraction(ratio, fracX, fracY);
        }
        const mdx = midX - lastPinchMidX;
        const mdy = midY - lastPinchMidY;
        if (view.zoom > 1.01 && (Math.abs(mdx) > 0.5 || Math.abs(mdy) > 0.5)) {
          panByPixels(mdx, mdy);
        }
      }
      lastPinchDist = dist;
      lastPinchMidX = midX;
      lastPinchMidY = midY;
      return;
    }

    const dx = e.clientX - lastDragX;
    const dy = e.clientY - lastDragY;
    dragMoved += Math.hypot(dx, dy);
    lastDragX = e.clientX;
    lastDragY = e.clientY;

    if (view.zoom > 1.02 && dragMoved > 3) {
      e.preventDefault();
      panByPixels(dx, dy);
    }
  });

  const handlePointerEnd = (e) => {
    const hadPointer = activePointers.has(e.pointerId);
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) {
      lastPinchDist = 0;
    }
    if (activePointers.size === 1) {
      const rem = Array.from(activePointers.values())[0];
      lastDragX = rem.x;
      lastDragY = rem.y;
    }
    if (activePointers.size === 0) {
      canvas.style.cursor = view.zoom > 1.02 ? 'grab' : 'crosshair';
      if (hadPointer && !wasPinchGesture && dragMoved < 8 && Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) < 8) {
        togglePinAtClient(e.clientX, e.clientY);
      }
      wasPinchGesture = false;
    }
  };

  canvas.addEventListener('pointerup', handlePointerEnd);
  canvas.addEventListener('pointercancel', handlePointerEnd);

  if (btnMenu) {
    btnMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      setMenuOpen(!isMenuOpen);
    });
  }

  if (menuPopover) {
    menuPopover.addEventListener('click', (e) => {
      e.stopPropagation();
    });
  }

  if (chkDistance) {
    chkDistance.addEventListener('change', () => toggleVariable('distance', chkDistance.checked));
  }
  if (chkSpeed) {
    chkSpeed.addEventListener('change', () => toggleVariable('speed', chkSpeed.checked));
  }
  if (chkTime) {
    chkTime.addEventListener('change', () => toggleVariable('time', chkTime.checked));
  }

  for (const btn of presetButtons) {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      applyPreset(btn.dataset.kinPreset);
    });
  }

  if (btnClear) {
    btnClear.addEventListener('click', (e) => {
      e.stopPropagation();
      if (graphMode === 'inverse') {
        completedTrials.length = 0;
        renderTrialsStrip();
      } else {
        baseTime += livePoint.t;
        baseDist += livePoint.d;
        points.length = 0;
        lastSampleTime = -1;
        lastSampleSpeed = 0;
        livePoint = { t: 0, d: 0, v: livePoint.v, kmh: livePoint.kmh };
      }
      resetView(true);
      updateReadouts();
      draw();
    });
  }

  if (btnToggle) {
    btnToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isFullscreen) {
        setFullscreen(false);
        return;
      }
      setCollapsed(!isCollapsed);
    });
  }

  document.addEventListener('pointerdown', (e) => {
    if (!isMenuOpen) return;
    if (
      menuPopover &&
      !menuPopover.contains(e.target) &&
      btnMenu &&
      !btnMenu.contains(e.target)
    ) {
      setMenuOpen(false);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && isFullscreen) {
      e.preventDefault();
      setFullscreen(false);
    }
  });

  document.addEventListener('fullscreenchange', () => {
    if (isFullscreen && !document.fullscreenElement && !panelEl.classList.contains('is-fullscreen')) {
      setFullscreen(false);
    } else if (isFullscreen) {
      requestAnimationFrame(() => {
        resizeCanvas();
        draw();
      });
    }
  });

  window.addEventListener('resize', () => {
    if (!isCollapsed) {
      resizeCanvas();
      draw();
    }
  });

  syncZoomUI();
  syncFullscreenButton();
  syncMenuUI();
  resizeCanvas();
  draw();

  return {
    update,
    reset,
    recordTrial,
    setLabContext,
    setGraphMode,
    setLearningFocus,
    setFullscreen,
    setVisible(visible) {
      if (!visible && isFullscreen) {
        setFullscreen(false);
      }
      panelEl.classList.toggle('hidden', !visible);
      if (visible && !isCollapsed) {
        resizeCanvas();
        draw();
      }
    },
  };
}

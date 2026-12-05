import { EXPORT_SIZES, PRESETS } from './presets.js';
import { renderNeonStage } from './neon-stage.js';
import { GlassRenderer } from './glass-renderer.js';

const initialPreset = PRESETS[0];

const state = {
  presetId: initialPreset.id,
  text: initialPreset.defaultText,
  primary: initialPreset.primary,
  accent: initialPreset.accent,
  bgTop: initialPreset.bgTop,
  bgBottom: initialPreset.bgBottom,
  isLight: initialPreset.isLight,
  frost: 0.24,
  refraction: 1.05,
  bloom: 1.0,
  tubeWidth: 1.0,
  flicker: 0.2,
  chromatic: 0.75,
  glassScale: 0.64,
  glassX: 0.5,
  glassY: 0.5,
  glassW: 0.64,
  glassH: 0.64,
  sizeId: EXPORT_SIZES[0].id,
};

const glCanvas = document.getElementById('glCanvas');
const canvasFrame = document.getElementById('canvasFrame');
const stageCanvas = document.createElement('canvas');

let renderer = null;
try {
  renderer = new GlassRenderer(glCanvas);
} catch {
  glCanvas.hidden = true;
  const fallback = document.createElement('div');
  fallback.className = 'webgl-fallback';
  fallback.innerHTML =
    '<strong>このブラウザは WebGL2 に未対応です</strong><p>最新の Chrome / Edge / Firefox / Safari などの対応ブラウザで開いてお試しください。</p>';
  canvasFrame.appendChild(fallback);
}

const els = {
  brandDot: document.getElementById('brandDot'),
  signText: document.getElementById('signText'),
  emptyHint: document.getElementById('emptyHint'),
  presetGrid: document.getElementById('presetGrid'),
  sizeSelect: document.getElementById('sizeSelect'),
  randomBtn: document.getElementById('randomBtn'),
  exportBtn: document.getElementById('exportBtn'),
  resetGlassBtn: document.getElementById('resetGlassBtn'),
  frostRange: document.getElementById('frostRange'),
  frostVal: document.getElementById('frostVal'),
  refractionRange: document.getElementById('refractionRange'),
  refractionVal: document.getElementById('refractionVal'),
  chromaticRange: document.getElementById('chromaticRange'),
  chromaticVal: document.getElementById('chromaticVal'),
  bloomRange: document.getElementById('bloomRange'),
  bloomVal: document.getElementById('bloomVal'),
  tubeRange: document.getElementById('tubeRange'),
  tubeVal: document.getElementById('tubeVal'),
  flickerRange: document.getElementById('flickerRange'),
  flickerVal: document.getElementById('flickerVal'),
  glassScaleRange: document.getElementById('glassScaleRange'),
  glassScaleVal: document.getElementById('glassScaleVal'),
};

function getExportSize() {
  return EXPORT_SIZES.find((s) => s.id === state.sizeId) || EXPORT_SIZES[0];
}

function updateGlassDimensions() {
  const { width, height } = getExportSize();
  const aspect = width / height;
  if (aspect > 1.1) {
    state.glassW = state.glassScale;
    state.glassH = Math.min(0.86, state.glassScale * 0.92);
  } else {
    state.glassW = state.glassScale;
    state.glassH = state.glassScale;
  }
}

function syncCanvasResolution() {
  const { width, height } = getExportSize();
  // プレビューは高精細を保ちつつ描画負荷を抑えるため長辺最大 960px に調整
  const scale = Math.min(1, 960 / Math.max(width, height));
  const previewW = Math.round(width * scale);
  const previewH = Math.round(height * scale);

  if (glCanvas.width !== previewW || glCanvas.height !== previewH) {
    glCanvas.width = previewW;
    glCanvas.height = previewH;
    stageCanvas.width = previewW;
    stageCanvas.height = previewH;
  }
  updateGlassDimensions();
}

function applyPreset(preset, forceReplaceText = false) {
  state.presetId = preset.id;
  state.primary = preset.primary;
  state.accent = preset.accent;
  state.bgTop = preset.bgTop;
  state.bgBottom = preset.bgBottom;
  state.isLight = preset.isLight;

  const isDefaultOrEmpty =
    !state.text.trim() || PRESETS.some((p) => p.defaultText === state.text);
  if (forceReplaceText || isDefaultOrEmpty) {
    state.text = preset.defaultText;
    els.signText.value = state.text;
    els.emptyHint.hidden = state.text.trim().length > 0;
  }

  document.documentElement.style.setProperty('--accent', preset.primary);
  document.documentElement.style.setProperty('--accent-2', preset.accent);

  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.presetId === preset.id);
  });
}

function syncUiFromState() {
  els.signText.value = state.text;
  els.emptyHint.hidden = state.text.trim().length > 0;

  els.frostRange.value = String(state.frost);
  els.frostVal.textContent = `${Math.round(state.frost * 100)}%`;

  els.refractionRange.value = String(state.refraction);
  els.refractionVal.textContent = state.refraction.toFixed(2);

  els.chromaticRange.value = String(state.chromatic);
  els.chromaticVal.textContent = `${Math.round(state.chromatic * 100)}%`;

  els.bloomRange.value = String(state.bloom);
  els.bloomVal.textContent = state.bloom.toFixed(2);

  els.tubeRange.value = String(state.tubeWidth);
  els.tubeVal.textContent = state.tubeWidth.toFixed(2);

  els.flickerRange.value = String(state.flicker);
  els.flickerVal.textContent = `${Math.round(state.flicker * 100)}%`;

  els.glassScaleRange.value = String(state.glassScale);
  els.glassScaleVal.textContent = `${Math.round(state.glassScale * 100)}%`;
}

function buildPresets() {
  PRESETS.forEach((preset) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.dataset.presetId = preset.id;

    const swatch = document.createElement('span');
    swatch.className = 'preset-swatch';
    swatch.style.background = `linear-gradient(135deg, ${preset.primary}, ${preset.accent})`;
    swatch.style.boxShadow = `0 0 8px ${preset.primary}`;

    const label = document.createElement('span');
    label.textContent = preset.name;

    btn.append(swatch, label);
    btn.addEventListener('click', () => applyPreset(preset, false));
    els.presetGrid.appendChild(btn);
  });
}

function buildSizeOptions() {
  EXPORT_SIZES.forEach((size) => {
    const opt = document.createElement('option');
    opt.value = size.id;
    opt.textContent = size.label;
    els.sizeSelect.appendChild(opt);
  });
  els.sizeSelect.value = state.sizeId;
}

function bindEvents() {
  els.signText.addEventListener('input', () => {
    state.text = els.signText.value;
    els.emptyHint.hidden = state.text.trim().length > 0;
  });

  const bindSlider = (input, key, formatFn) => {
    input.addEventListener('input', () => {
      state[key] = parseFloat(input.value);
      if (key === 'glassScale') updateGlassDimensions();
      formatFn();
    });
  };

  bindSlider(els.frostRange, 'frost', () => {
    els.frostVal.textContent = `${Math.round(state.frost * 100)}%`;
  });
  bindSlider(els.refractionRange, 'refraction', () => {
    els.refractionVal.textContent = state.refraction.toFixed(2);
  });
  bindSlider(els.chromaticRange, 'chromatic', () => {
    els.chromaticVal.textContent = `${Math.round(state.chromatic * 100)}%`;
  });
  bindSlider(els.bloomRange, 'bloom', () => {
    els.bloomVal.textContent = state.bloom.toFixed(2);
  });
  bindSlider(els.tubeRange, 'tubeWidth', () => {
    els.tubeVal.textContent = state.tubeWidth.toFixed(2);
  });
  bindSlider(els.flickerRange, 'flicker', () => {
    els.flickerVal.textContent = `${Math.round(state.flicker * 100)}%`;
  });
  bindSlider(els.glassScaleRange, 'glassScale', () => {
    els.glassScaleVal.textContent = `${Math.round(state.glassScale * 100)}%`;
  });

  els.sizeSelect.addEventListener('change', () => {
    state.sizeId = els.sizeSelect.value;
    syncCanvasResolution();
  });

  els.resetGlassBtn.addEventListener('click', () => {
    state.glassX = 0.5;
    state.glassY = 0.5;
  });

  els.randomBtn.addEventListener('click', () => {
    const pick = PRESETS[Math.floor(Math.random() * PRESETS.length)];
    state.frost = Number((0.12 + Math.random() * 0.38).toFixed(2));
    state.refraction = Number((0.75 + Math.random() * 0.85).toFixed(2));
    state.chromatic = Number((0.35 + Math.random() * 0.65).toFixed(2));
    state.bloom = Number((0.75 + Math.random() * 0.7).toFixed(2));
    state.flicker = Number((Math.random() * 0.45).toFixed(2));
    applyPreset(pick, false);
    syncUiFromState();
  });

  els.exportBtn.addEventListener('click', exportPng);

  // ガラス板のドラッグ移動
  let dragging = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  const getPointerNorm = (e) => {
    const rect = glCanvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  glCanvas.addEventListener('pointerdown', (e) => {
    const pt = getPointerNorm(e);
    dragging = true;
    dragOffsetX = state.glassX - pt.x;
    dragOffsetY = state.glassY - pt.y;
    glCanvas.setPointerCapture(e.pointerId);
  });

  glCanvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const pt = getPointerNorm(e);
    state.glassX = Math.max(0.1, Math.min(0.9, pt.x + dragOffsetX));
    state.glassY = Math.max(0.1, Math.min(0.9, pt.y + dragOffsetY));
  });

  const endDrag = () => {
    dragging = false;
  };
  glCanvas.addEventListener('pointerup', endDrag);
  glCanvas.addEventListener('pointercancel', endDrag);
}

function exportPng() {
  if (!renderer) return;
  const { width, height, id } = getExportSize();
  const prevW = glCanvas.width;
  const prevH = glCanvas.height;

  // フル解像度で一時レンダリングして PNG 出力
  glCanvas.width = width;
  glCanvas.height = height;
  stageCanvas.width = width;
  stageCanvas.height = height;

  renderNeonStage(stageCanvas, state, 0);
  renderer.render(stageCanvas, state);

  glCanvas.toBlob((blob) => {
    // プレビュー解像度へ即座に復帰
    glCanvas.width = prevW;
    glCanvas.height = prevH;
    stageCanvas.width = prevW;
    stageCanvas.height = prevH;

    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `neon-through-glass-${id}-${width}x${height}.png`;
    a.click();
    URL.revokeObjectURL(url);
  }, 'image/png');
}

function startLoop() {
  if (!renderer) {
    els.exportBtn.disabled = true;
    return;
  }
  const start = performance.now();
  const frame = (now) => {
    const elapsedSec = (now - start) / 1000;
    renderNeonStage(stageCanvas, state, elapsedSec);
    renderer.render(stageCanvas, state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

buildPresets();
buildSizeOptions();
applyPreset(initialPreset, true);
syncCanvasResolution();
syncUiFromState();
bindEvents();
startLoop();

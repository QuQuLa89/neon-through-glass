function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * 安定した疑似乱数（背景のボケ玉配置用）
 */
function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * 後ろのステージ（夜景・ボケ玉・ネオンフレーム・ネオンサイン文字）を 2D Canvas に描画する
 */
export function renderNeonStage(canvas, state, timeSec) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const minDim = Math.min(w, h);

  // 1. 背景グラデーション
  const bgGrad = ctx.createLinearGradient(0, 0, w * 0.35, h);
  bgGrad.addColorStop(0, state.bgTop);
  bgGrad.addColorStop(1, state.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // 2. 環境のネオン反射（背景の淡いオーラ）
  const glowLeft = ctx.createRadialGradient(w * 0.25, h * 0.45, 0, w * 0.25, h * 0.45, w * 0.55);
  glowLeft.addColorStop(0, rgba(state.primary, 0.22));
  glowLeft.addColorStop(1, rgba(state.primary, 0));
  ctx.fillStyle = glowLeft;
  ctx.fillRect(0, 0, w, h);

  const glowRight = ctx.createRadialGradient(w * 0.78, h * 0.55, 0, w * 0.78, h * 0.55, w * 0.5);
  glowRight.addColorStop(0, rgba(state.accent, 0.22));
  glowRight.addColorStop(1, rgba(state.accent, 0));
  ctx.fillStyle = glowRight;
  ctx.fillRect(0, 0, w, h);

  // 3. 街灯・ネオン街のボケ玉（ガラスの縁で屈折したときに映える光源）
  const rand = seededRandom(42);
  for (let i = 0; i < 18; i++) {
    const bx = rand() * w;
    const by = rand() * h;
    const br = minDim * (0.025 + rand() * 0.085);
    const color = i % 3 === 0 ? state.accent : state.primary;
    const alpha = 0.06 + rand() * 0.14;
    const bokeh = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    bokeh.addColorStop(0, rgba(color, alpha * 1.4));
    bokeh.addColorStop(0.55, rgba(color, alpha * 0.6));
    bokeh.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = bokeh;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. 微細な都市グリッド線（ガラス屈折の歪みを視覚的に分かりやすくする）
  ctx.save();
  ctx.strokeStyle = state.isLight ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = Math.max(1, minDim * 0.0018);
  const step = minDim * 0.1;
  for (let x = (w % step) / 2; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = (h % step) / 2; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();

  // 5. フリッカー（ネオン管のちらつき係数）
  let flickerIntensity = 1.0;
  if (state.flicker > 0.01) {
    const wave =
      Math.sin(timeSec * 17.3) * 0.5 +
      Math.sin(timeSec * 41.7) * 0.3 +
      Math.sin(timeSec * 7.1) * 0.2;
    const dip = wave < -0.68 ? 0.38 : 1.0;
    const micro = 1.0 - Math.abs(Math.sin(timeSec * 23.0)) * 0.12;
    flickerIntensity = 1.0 - state.flicker * (1.0 - dip * micro);
  }

  // 6. 背景のネオン飾りフレーム（ガラス縁で屈折する光のライン）
  const framePad = minDim * 0.11;
  const frameRadius = minDim * 0.06;
  ctx.save();
  ctx.globalAlpha = 0.72 * flickerIntensity;
  drawRoundedRectPath(ctx, framePad, framePad, w - framePad * 2, h - framePad * 2, frameRadius);
  ctx.strokeStyle = state.accent;
  ctx.lineWidth = Math.max(2, minDim * 0.005 * state.tubeWidth);
  ctx.shadowColor = state.accent;
  ctx.shadowBlur = minDim * 0.045 * state.bloom;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = Math.max(1, minDim * 0.002 * state.tubeWidth);
  ctx.shadowBlur = 0;
  ctx.stroke();
  ctx.restore();

  // 7. メインのネオンサイン文字
  const rawText = (state.text || 'NEON').trimEnd();
  const lines = rawText.split('\n').slice(0, 4);
  if (lines.length === 0 || (lines.length === 1 && lines[0] === '')) {
    return;
  }

  const maxBoxW = w * 0.74;
  const maxBoxH = h * 0.62;
  let fontSize = Math.min(maxBoxH / (lines.length * 1.18), w * 0.22);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 行が横幅に収まるよう自動スケールダウン
  const fontFamily = '"Inter", "Noto Sans JP", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", sans-serif';
  while (fontSize > 16) {
    ctx.font = `800 ${fontSize}px ${fontFamily}`;
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (widest <= maxBoxW) break;
    fontSize -= 2;
  }

  const lineHeight = fontSize * 1.18;
  const totalTextH = lineHeight * lines.length;
  const startY = h / 2 - totalTextH / 2 + lineHeight / 2;

  const tubePx = Math.max(1.5, fontSize * 0.032 * state.tubeWidth);
  const bloomScale = state.bloom;

  lines.forEach((line, idx) => {
    const y = startY + idx * lineHeight;
    // 行ごとにわずかにフリッカー位相をずらしてリアル感を出す
    const lineFlicker =
      idx % 2 === 1 && state.flicker > 0.2
        ? Math.max(0.45, flickerIntensity)
        : 0.9 + 0.1 * flickerIntensity;

    ctx.save();
    ctx.globalAlpha = lineFlicker;

    // 外側の広い光のにじみ（Primary）
    ctx.fillStyle = rgba(state.primary, 0.25);
    ctx.shadowColor = state.primary;
    ctx.shadowBlur = fontSize * 0.55 * bloomScale;
    ctx.fillText(line, w / 2, y);

    // 中間のネオン発光（Primary + Accent）
    ctx.strokeStyle = state.primary;
    ctx.lineWidth = tubePx * 2.2;
    ctx.lineJoin = 'round';
    ctx.shadowColor = state.primary;
    ctx.shadowBlur = fontSize * 0.24 * bloomScale;
    ctx.strokeText(line, w / 2, y);

    // 内側の明るいネオンカラー
    ctx.fillStyle = rgba(state.primary, 0.92);
    ctx.shadowColor = state.accent;
    ctx.shadowBlur = fontSize * 0.12 * bloomScale;
    ctx.fillText(line, w / 2, y);

    // ネオン管の中心コア（白熱ハイライト）
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = Math.max(1, tubePx * 0.65);
    ctx.shadowColor = '#FFFFFF';
    ctx.shadowBlur = fontSize * 0.05 * bloomScale;
    ctx.strokeText(line, w / 2, y);

    ctx.restore();
  });

  ctx.restore();
}

function drawRoundedRectPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

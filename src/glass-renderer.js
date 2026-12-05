const VERTEX_SHADER = `#version 300 es
in vec2 a_position;
out vec2 v_uv;

void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_stageTex;
uniform vec2 u_resolution;
uniform vec2 u_glassCenter; // 正規化座標 (0..1)
uniform vec2 u_glassHalfSize; // 正規化半サイズ
uniform float u_glassRadius; // ピクセル単位の角丸半径
uniform float u_refraction; // 屈折の強さ (0..2)
uniform float u_frost; // 曇り具合 (0..1)
uniform float u_chromatic; // 色収差 (0..1)
uniform vec3 u_primaryColor;
uniform vec3 u_accentColor;

// 角丸四角の Signed Distance Field (ピクセル空間)
float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

vec2 sdGrad(vec2 p, vec2 b, float r) {
  const float eps = 1.5;
  float dx = sdRoundedBox(p + vec2(eps, 0.0), b, r) - sdRoundedBox(p - vec2(eps, 0.0), b, r);
  float dy = sdRoundedBox(p + vec2(0.0, eps), b, r) - sdRoundedBox(p - vec2(0.0, eps), b, r);
  vec2 g = vec2(dx, dy);
  float len = length(g);
  return len > 0.0001 ? g / len : vec2(0.0);
}

// 16点 Vogel ディスクによる滑らかなフロストブラー
vec3 sampleBlurred(vec2 uv, float blurPx) {
  if (blurPx < 0.5) {
    return texture(u_stageTex, clamp(uv, 0.001, 0.999)).rgb;
  }
  vec3 sum = vec3(0.0);
  const int SAMPLES = 16;
  const float GOLDEN_ANGLE = 2.39996323;
  vec2 texel = blurPx / u_resolution;

  for (int i = 0; i < SAMPLES; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) / float(SAMPLES));
    float theta = fi * GOLDEN_ANGLE;
    vec2 offset = vec2(cos(theta), sin(theta)) * r * texel;
    sum += texture(u_stageTex, clamp(uv + offset, 0.001, 0.999)).rgb;
  }
  return sum / float(SAMPLES);
}

void main() {
  vec2 px = v_uv * u_resolution;
  vec2 centerPx = u_glassCenter * u_resolution;
  vec2 halfPx = u_glassHalfSize * u_resolution;
  float minDim = min(u_resolution.x, u_resolution.y);
  float radiusPx = min(u_glassRadius, min(halfPx.x, halfPx.y));

  vec2 relPx = px - centerPx;
  float dist = sdRoundedBox(relPx, halfPx, radiusPx);

  // ステージ背景そのままの色（ガラスの外側）
  vec3 bgCol = texture(u_stageTex, v_uv).rgb;

  // パネル外側の柔らかいドロップシャドウ
  float shadowDist = max(dist, 0.0);
  float shadow = exp(-shadowDist / (minDim * 0.045)) * 0.42;
  vec3 outsideCol = bgCol * (1.0 - shadow);

  if (dist > 1.5) {
    outColor = vec4(outsideCol, 1.0);
    return;
  }

  // ガラス内部の法線とベゼルプロファイル（縁ほど強く曲がるレンズ効果）
  vec2 normal = sdGrad(relPx, halfPx, radiusPx);
  float bezelWidth = minDim * 0.085;
  float edgeRatio = clamp(1.0 + dist / bezelWidth, 0.0, 1.0); // 縁=1.0, 内側=0.0
  float lensCurve = pow(edgeRatio, 1.85);

  // 光の屈折オフセット（UV空間）
  vec2 refractOffset = -normal * lensCurve * (0.045 * u_refraction);

  // 色収差（RGB 3パス：縁でネオン光が虹色・ネオン色に分光する）
  float chromaSpread = (0.004 + 0.014 * u_chromatic) * lensCurve * u_refraction;
  vec2 uvR = v_uv + refractOffset * (1.0 + chromaSpread * 18.0);
  vec2 uvG = v_uv + refractOffset;
  vec2 uvB = v_uv + refractOffset * (1.0 - chromaSpread * 18.0);

  // ガラスの曇り（フロスト）
  float blurPx = u_frost * minDim * 0.032;
  float r = sampleBlurred(uvR, blurPx).r;
  float g = sampleBlurred(uvG, blurPx).g;
  float b = sampleBlurred(uvB, blurPx).b;
  vec3 glassCol = vec3(r, g, b);

  // ガラスのわずかな透明ティントとコントラスト強調
  glassCol = mix(glassCol, glassCol * 1.08 + vec3(0.03, 0.035, 0.05), 0.25);

  // フレネル＆ネオン色のエッジ発光（屈折光が縁に集まるコースティクス表現）
  float rimSharp = smoothstep(0.55, 1.0, edgeRatio);
  vec3 neonRimColor = mix(u_primaryColor, u_accentColor, 0.5 + 0.5 * normal.x);
  glassCol += neonRimColor * rimSharp * (0.28 + 0.35 * u_refraction);

  // 左上からのスペキュラハイライト（ガラス表面の艶）
  vec2 lightDir = normalize(vec2(-0.65, 0.75));
  float spec = pow(max(dot(normal, lightDir), 0.0), 3.0) * smoothstep(0.6, 1.0, edgeRatio);
  glassCol += vec3(1.0) * spec * 0.58;

  // 反対側（右下）の微弱な跳ね返りリム
  float backSpec = pow(max(dot(normal, -lightDir), 0.0), 4.0) * smoothstep(0.7, 1.0, edgeRatio);
  glassCol += neonRimColor * backSpec * 0.35;

  // 外側の境界アンチエイリアス
  float aa = 1.0 - smoothstep(-1.2, 1.2, dist);
  vec3 finalCol = mix(outsideCol, glassCol, aa);

  outColor = vec4(finalCol, 1.0);
}
`;

function hexToVec3(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`Shader compile error: ${info}`);
  }
  return shader;
}

export class GlassRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      preserveDrawingBuffer: true,
      antialias: true,
      alpha: false,
    });
    if (!gl) {
      throw new Error('WebGL2 is not supported in this browser.');
    }
    this.gl = gl;
    this.initPipeline();
  }

  initPipeline() {
    const gl = this.gl;
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);

    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`Program link error: ${gl.getProgramInfoLog(program)}`);
    }
    this.program = program;

    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);

    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, 'a_position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    this.uniforms = {
      stageTex: gl.getUniformLocation(program, 'u_stageTex'),
      resolution: gl.getUniformLocation(program, 'u_resolution'),
      glassCenter: gl.getUniformLocation(program, 'u_glassCenter'),
      glassHalfSize: gl.getUniformLocation(program, 'u_glassHalfSize'),
      glassRadius: gl.getUniformLocation(program, 'u_glassRadius'),
      refraction: gl.getUniformLocation(program, 'u_refraction'),
      frost: gl.getUniformLocation(program, 'u_frost'),
      chromatic: gl.getUniformLocation(program, 'u_chromatic'),
      primaryColor: gl.getUniformLocation(program, 'u_primaryColor'),
      accentColor: gl.getUniformLocation(program, 'u_accentColor'),
    };
  }

  render(stageCanvas, state) {
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;

    gl.viewport(0, 0, w, h);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, stageCanvas);

    const minDim = Math.min(w, h);
    gl.uniform1i(this.uniforms.stageTex, 0);
    gl.uniform2f(this.uniforms.resolution, w, h);
    gl.uniform2f(this.uniforms.glassCenter, state.glassX, 1.0 - state.glassY);
    gl.uniform2f(this.uniforms.glassHalfSize, state.glassW * 0.5, state.glassH * 0.5);
    gl.uniform1f(this.uniforms.glassRadius, minDim * 0.11);
    gl.uniform1f(this.uniforms.refraction, state.refraction);
    gl.uniform1f(this.uniforms.frost, state.frost);
    gl.uniform1f(this.uniforms.chromatic, state.chromatic);
    gl.uniform3fv(this.uniforms.primaryColor, hexToVec3(state.primary));
    gl.uniform3fv(this.uniforms.accentColor, hexToVec3(state.accent));

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

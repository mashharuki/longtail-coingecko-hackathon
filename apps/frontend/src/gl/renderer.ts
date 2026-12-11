import type { StageParams } from "./params.ts";
import { FRAGMENT, VERTEX } from "./shaders.ts";

export interface Renderer {
  /** `burst` は 0..1。`center` はキャラの位置（画面の 0..1、下が 0）。描画の前に canvas の大きさを合わせておくこと */
  render(
    timeSec: number,
    params: StageParams,
    burst: number,
    center: readonly [number, number],
  ): void;
  dispose(): void;
}

type Gl = WebGLRenderingContext;

function compile(gl: Gl, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  console.warn("shader compile failed:", gl.getShaderInfoLog(shader));
  gl.deleteShader(shader);
  return null;
}

/** 使えなければ null（WebGL 非対応、またはシェーダーが通らない）。そのときは CSS の背景のまま。 */
export function createRenderer(canvas: HTMLCanvasElement): Renderer | null {
  const gl = canvas.getContext("webgl", {
    antialias: false,
    alpha: false,
    powerPreference: "low-power",
  });
  if (!gl) return null;

  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("program link failed:", gl.getProgramInfoLog(program));
    return null;
  }
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGL の gl.useProgram で、React のフックではない
  gl.useProgram(program);

  // 画面全体を覆う四角（三角形2枚）
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, "a_pos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const u = (name: string) => gl.getUniformLocation(program, name);
  const loc = {
    res: u("u_res"),
    time: u("u_time"),
    hue: u("u_hue"),
    energy: u("u_energy"),
    density: u("u_density"),
    calm: u("u_calm"),
    dim: u("u_dim"),
    pulse: u("u_pulse"),
    burst: u("u_burst"),
    center: u("u_center"),
  };

  return {
    render(timeSec, p, burst, center) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(loc.res, canvas.width, canvas.height);
      gl.uniform1f(loc.time, timeSec);
      gl.uniform1f(loc.hue, p.hue);
      gl.uniform1f(loc.energy, p.energy);
      gl.uniform1f(loc.density, p.density);
      gl.uniform1f(loc.calm, p.calm);
      gl.uniform1f(loc.dim, p.dim);
      gl.uniform1f(loc.pulse, p.pulse);
      gl.uniform1f(loc.burst, burst);
      gl.uniform2f(loc.center, center[0], center[1]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    },
  };
}

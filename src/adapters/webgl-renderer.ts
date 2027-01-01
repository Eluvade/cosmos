// ============================================================================
// Adapter: WebGL 1 implementation of the Renderer port
// ============================================================================

import type { Program, Renderer, Surface, UniformValue, Uniforms } from '../ports/renderer.js';
import { createNoiseLattice, LATTICE_SIZE } from '../core/noise.js';
import { VERTEX_SHADER } from '../core/glsl/header.glsl.js';
import { copyCanvas, createCanvas } from './canvas.js';

type Setter = (value: UniformValue) => void;

interface BuiltProgram {
  handle: WebGLProgram;
  shaders: WebGLShader[];
  /** Filled in when the link is first checked; one setter per active uniform. */
  setters: Map<string, Setter> | null;
}

/** KHR_parallel_shader_compile, absent from the DOM typings. */
interface ParallelCompile { COMPLETION_STATUS_KHR: number }

const nextTick = () => new Promise<void>(resolve => setTimeout(resolve, 0));

export class WebGLRenderer implements Renderer {
  readonly surface: Surface;
  private readonly gl: WebGLRenderingContext;
  private readonly programs = new Map<string, BuiltProgram>();
  private readonly listening = new AbortController();
  private quad: WebGLBuffer | null = null;
  private noise: WebGLTexture | null = null;
  private parallel: ParallelCompile | null = null;

  constructor(surface: Surface = createCanvas(1)) {
    const gl = surface.getContext('webgl', {
      premultipliedAlpha: false,
      alpha: true,
      antialias: false,
      depth: false,
      preserveDrawingBuffer: true,
    }) as WebGLRenderingContext | null;
    if (!gl) throw new Error('WebGL not supported');
    this.surface = surface;
    this.gl = gl;
    this.createResources();

    // Browsers drop contexts when a GPU resets or a phone needs the memory.
    // Cancelling the event asks for the context back; everything in it is gone.
    const { signal } = this.listening;
    surface.addEventListener('webglcontextlost', event => event.preventDefault(), { signal });
    surface.addEventListener('webglcontextrestored', () => this.createResources(), { signal });
  }

  async prepare(programs: readonly Program[]): Promise<void> {
    if (this.isLost()) return;
    // Start every build before waiting on any, so the driver can overlap them.
    const building = programs.map(program => this.build(program));
    for (const built of building) {
      await nextTick();
      while (!this.isBuilt(built)) await nextTick();
      this.settersOf(built);
    }
  }

  draw(program: Program, uniforms: Uniforms, size: number): void {
    if (this.isLost()) return;
    const { gl, surface } = this;
    const built = this.build(program);
    const setters = this.settersOf(built);

    if (surface.width !== size) surface.width = size;
    if (surface.height !== size) surface.height = size;
    gl.viewport(0, 0, size, size);

    // Bound on every draw: the caller may share this context.
    gl.useProgram(built.handle);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.disable(gl.BLEND);

    for (const [name, set] of setters) {
      const value = uniforms[name];
      if (value === undefined) throw new Error(`Missing uniform ${name} for ${program.id}`);
      set(value);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  snapshot(): Surface {
    return copyCanvas(this.surface);
  }

  readPixels(): Uint8ClampedArray<ArrayBuffer> {
    const { gl, surface: { width, height } } = this;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    // WebGL rows run bottom-up.
    const row = width * 4;
    const flipped = new Uint8ClampedArray(pixels.length);
    for (let y = 0; y < height; y++) {
      flipped.set(pixels.subarray(y * row, (y + 1) * row), (height - 1 - y) * row);
    }
    return flipped;
  }

  isLost(): boolean {
    return this.gl.isContextLost();
  }

  dispose(): void {
    this.listening.abort();
    const { gl } = this;
    for (const { handle, shaders } of this.programs.values()) {
      shaders.forEach(shader => gl.deleteShader(shader));
      gl.deleteProgram(handle);
    }
    this.programs.clear();
    gl.deleteBuffer(this.quad);
    gl.deleteTexture(this.noise);
  }

  // --- Programs ---

  /** Start compiling and linking without waiting: reading a status would block. */
  private build(program: Program): BuiltProgram {
    const cached = this.programs.get(program.id);
    if (cached) return cached;

    const { gl } = this;
    const handle = gl.createProgram();
    if (!handle) throw new Error('Failed to create program');
    const shaders = ([[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, program.fragment]] as const)
      .map(([type, source]) => {
        const shader = gl.createShader(type);
        if (!shader) throw new Error('Failed to create shader');
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(handle, shader);
        return shader;
      });
    gl.bindAttribLocation(handle, 0, 'a_position');
    gl.linkProgram(handle);

    const built: BuiltProgram = { handle, shaders, setters: null };
    this.programs.set(program.id, built);
    return built;
  }

  private isBuilt({ handle }: BuiltProgram): boolean {
    return !this.parallel || this.gl.isContextLost()
      || this.gl.getProgramParameter(handle, this.parallel.COMPLETION_STATUS_KHR);
  }

  private settersOf(built: BuiltProgram): Map<string, Setter> {
    if (built.setters) return built.setters;
    const { gl } = this;
    const { handle, shaders } = built;
    const linked: boolean | null = gl.getProgramParameter(handle, gl.LINK_STATUS);
    // null, rather than false, means the context went away mid-build.
    if (linked === null || gl.isContextLost()) return new Map();
    if (!linked) {
      const logs = [...shaders.map(shader => gl.getShaderInfoLog(shader)), gl.getProgramInfoLog(handle)];
      throw new Error(`Shader build error: ${logs.filter(Boolean).join('\n')}`);
    }
    shaders.forEach(shader => gl.deleteShader(shader));
    built.shaders = [];

    built.setters = new Map();
    const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) ?? 0;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(handle, i);
      // The sampler keeps its default of texture unit 0, where the noise lives.
      if (!info || info.type === gl.SAMPLER_2D) continue;
      built.setters.set(info.name, this.setter(info.type, gl.getUniformLocation(handle, info.name)));
    }
    return built.setters;
  }

  private setter(type: number, location: WebGLUniformLocation | null): Setter {
    const { gl } = this;
    switch (type) {
      case gl.FLOAT: return v => gl.uniform1f(location, v as number);
      case gl.FLOAT_VEC2: return v => gl.uniform2fv(location, v as number[]);
      case gl.FLOAT_VEC3: return v => gl.uniform3fv(location, v as number[]);
      case gl.FLOAT_VEC4: return v => gl.uniform4fv(location, v as number[]);
      case gl.FLOAT_MAT3: return v => gl.uniformMatrix3fv(location, false, v as number[]);
      default: throw new Error(`Unsupported uniform type 0x${type.toString(16)}`);
    }
  }

  // --- Static resources ---

  /** Set up a new or restored context. Programs are rebuilt as they are drawn. */
  private createResources(): void {
    this.programs.clear();
    this.parallel = this.gl.getExtension('KHR_parallel_shader_compile') as ParallelCompile | null;
    this.quad = this.createQuad();
    this.noise = this.createNoiseTexture();
  }

  private createQuad(): WebGLBuffer | null {
    const { gl } = this;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    return buffer;
  }

  private createNoiseTexture(): WebGLTexture | null {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, LATTICE_SIZE, LATTICE_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, createNoiseLattice());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return texture;
  }
}

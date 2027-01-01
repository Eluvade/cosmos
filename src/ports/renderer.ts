// ============================================================================
// Port: what the application needs from a graphics backend
// ============================================================================

export type UniformValue = number | readonly number[];
export type Uniforms = Record<string, UniformValue>;

/** A canvas the renderer draws into, on the main thread or in a worker. */
export type Surface = HTMLCanvasElement | OffscreenCanvas;

/** A fragment program covering the whole square surface. */
export interface Program {
  /** Stable cache key. */
  id: string;
  /** Complete fragment shader source. */
  fragment: string;
}

export interface Renderer {
  readonly surface: Surface;
  /** Start building programs, resolving once all are ready to draw. */
  prepare(programs: readonly Program[]): Promise<void>;
  /** Draw a program over the surface, resized to `size` pixels square. Does nothing while lost. */
  draw(program: Program, uniforms: Uniforms, size: number): void;
  /** Copy the last draw onto a 2D canvas that later draws will not overwrite. */
  snapshot(): Surface;
  /** Straight-alpha RGBA of the last draw, top row first. */
  readPixels(): Uint8ClampedArray<ArrayBuffer>;
  /** True while the backend cannot draw. It may recover by itself. */
  isLost(): boolean;
  dispose(): void;
}

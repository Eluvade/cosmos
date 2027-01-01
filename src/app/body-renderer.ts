// ============================================================================
// Application service: draws celestial bodies through a Renderer
// ============================================================================

import { CelestialType, type CelestialConfig, type CelestialParams, type Palette, type RenderProfile } from '../core/types.js';
import { DEFAULT_RESOLUTION, frameUniforms, resolveConfig, resolvePalette } from '../core/frame.js';
import { profileFor } from '../core/profiles.js';
import { fragmentShader } from '../core/glsl/composer.js';
import type { Program, Renderer, Surface } from '../ports/renderer.js';

/** Seeded palettes kept: deriving one runs a gamut search per slot. */
const PALETTE_CACHE_SIZE = 128;

export class BodyRenderer {
  private readonly palettes = new Map<string, Palette>();
  private readonly programs = new Map<string, Program>();

  constructor(protected readonly renderer: Renderer) {}

  /**
   * Compile shaders ahead of time, e.g. behind a loading screen, to avoid a
   * stutter on first render. Does not block the calling thread.
   *
   * @param types Types to precompile. Omit for all animated types.
   */
  async precompile(types?: CelestialType[]): Promise<void> {
    const chosen = types ?? Object.values(CelestialType).filter(type => type !== CelestialType.Nebula);
    await this.renderer.prepare(chosen.map(type => {
      const profile = profileFor(type);
      return this.programFor(profile, profile.defaults);
    }));
  }

  /**
   * Render a celestial body.
   *
   * @param params Render parameters (type, seed, resolution, etc.).
   * @param time   Animation time in seconds.
   * @returns The shared canvas, overwritten by the next render. A nebula is a
   *          still image, so it comes back as a canvas of its own.
   */
  render(params: CelestialParams, time: number): Surface {
    this.draw(params, time);
    return params.type === CelestialType.Nebula ? this.renderer.snapshot() : this.renderer.surface;
  }

  /** Render and read back the pixels. */
  renderToImageData(params: CelestialParams, time: number): ImageData {
    this.draw(params, time);
    const { width, height } = this.renderer.surface;
    return new ImageData(this.renderer.readPixels(), width, height);
  }

  /** Release all graphics resources. */
  dispose(): void {
    this.renderer.dispose();
    this.palettes.clear();
  }

  private draw(params: CelestialParams, time: number): void {
    const profile = profileFor(params.type);
    const config = resolveConfig(profile, params.config);
    const palette = this.paletteFor(profile, params.seed, config.colorVariation ?? 0);
    const uniforms = frameUniforms(profile, params, config, palette, time);
    this.renderer.draw(this.programFor(profile, config), uniforms, params.resolution || DEFAULT_RESOLUTION);
  }

  /** Octave counts are compiled in, so each combination is its own program. */
  private programFor(profile: RenderProfile, config: Partial<CelestialConfig>): Program {
    const id = `${profile.type}|${config.fbmOctaves}|${config.flowOctaves}`;
    let program = this.programs.get(id);
    if (!program) {
      program = { id, fragment: fragmentShader(profile.shader, profile.colorSlots, config) };
      this.programs.set(id, program);
    }
    return program;
  }

  private paletteFor(profile: RenderProfile, seed: number, variation: number): Palette {
    const key = `${profile.type}|${seed}|${variation}`;
    let palette = this.palettes.get(key);
    if (!palette) {
      palette = resolvePalette(profile, seed, variation);
      if (this.palettes.size >= PALETTE_CACHE_SIZE) this.palettes.clear();
      this.palettes.set(key, palette);
    }
    return palette;
  }
}

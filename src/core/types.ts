// ============================================================================
// Celestial Generator — Type Definitions
// ============================================================================

/** RGBA color tuple with components in [0, 1]. */
export type RGBA = [number, number, number, number];

/** RGB color tuple with components in [0, 255] (used by nebula). */
export type RGB = [number, number, number];

/** All renderable celestial body types. */
export enum CelestialType {
  TerrainWet = 'terrain_wet',
  TerrainDry = 'terrain_dry',
  Aquatic = 'aquatic',
  Barren = 'barren',
  GasGiant = 'gas_giant',
  GasGiantRinged = 'gas_giant_ringed',
  Molten = 'molten',
  Ice = 'ice',
  Star = 'star',
  BlackHole = 'black_hole',
  Galaxy = 'galaxy',
  Nebula = 'nebula',
}

/** Parameters for rendering a single celestial body. */
export interface CelestialParams {
  type: CelestialType;
  seed: number;
  /** Canvas resolution in pixels (default 512). */
  resolution?: number;
  /** Rotation angle in radians (default 0). */
  rotationAngle?: number;
  /** Animation speed multiplier (default 0.1). */
  timeSpeed?: number;
  /** Light source position in [0,1] UV space (default [0.39, 0.7]). */
  lightPos?: [number, number];
  /** Override palette colors by slot name. Values are RGBA [0-1]. */
  colors?: Record<string, RGBA>;
  /** Per-type visual config overrides. */
  config?: Partial<CelestialConfig>;
}

/** Tunable visual parameters exposed per-type. */
export interface CelestialConfig {
  /** FBM octave count for base planet layers (default 6, max 10). */
  fbmOctaves: number;
  /** Noise scale for base FBM (default 10). */
  noiseScale: number;
  /** Cloud cover threshold 0-1 (default 0.546). */
  cloudCover: number;
  /** Cloud noise scale (default 4). */
  cloudScale: number;
  /** Land cutoff threshold (default 0.5 for terrain, 0.65 for aquatic). */
  landCutoff: number;
  /** Crater noise scale (default 5). */
  craterScale: number;
  /** Flow layer (lava/ice) cutoff (default 0.6). */
  flowCutoff: number;
  /** Flow layer FBM octaves (default 5 for molten, 4 for ice). */
  flowOctaves: number;
  /** Flow layer noise scale (default 10). */
  flowScale: number;
  /**
   * Galaxy: explicit viewing inclination in degrees — 0 is face-on, ~80 is
   * near edge-on. Overrides the seeded range when set.
   */
  inclinationDeg: number;
  /** Galaxy: lower bound of the seed-derived inclination range (default 12). */
  inclinationMin: number;
  /** Galaxy: upper bound of the seed-derived inclination range (default 74). */
  inclinationMax: number;
  /**
   * How far the palette may drift from the type's reference palette, [0, 1].
   * 0 reproduces the reference exactly; 1 is the full seeded range.
   * Only types whose profile defines `seededPalette` respond to this.
   */
  colorVariation: number;
}

/** Named colours of a body. */
export type Palette = Record<string, RGBA>;

/** Seeded range of axis orientations, in radians. */
export interface AxisRange {
  /** Lean within the picture plane. */
  roll: readonly [number, number];
  /** Lean toward (-) or away from (+) the viewer. */
  pitch: readonly [number, number];
}

/** Everything needed to draw one celestial type. */
export interface RenderProfile {
  type: CelestialType;
  /** main() body of the fragment shader; see `fragmentShader`. */
  shader: string;
  /** Default color palette. Also the reference `seededPalette` varies from. */
  palette: Palette;
  /**
   * Optional seeded palette derivation. When present and `colorVariation` is
   * above 0, replaces `palette` as the base that user `colors` override.
   */
  seededPalette?: (seed: number, variation: number, base: Palette) => Palette;
  /** Names of the palette slots the shader may read. */
  colorSlots: string[];
  /** Animation loop length at timeSpeed 1, in seconds. 0 for still images. */
  loop: number;
  axis: AxisRange;
  /** Default config values. Each is a uniform the shader may read. */
  defaults: Partial<CelestialConfig>;
}

// --- Nebula types ---

export interface NebulaColors {
  /** Dominant nebula RGB [0-255] — if omitted, derived from seed. */
  dominant?: RGB;
  /** Secondary tint layers — up to 3 extra [r, g, b] values. */
  accents?: RGB[];
}

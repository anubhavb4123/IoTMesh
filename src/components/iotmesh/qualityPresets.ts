/**
 * Quality presets (low / medium / high):
 * - low    : Mobile & constrained GPU preset — dpr 1.25, no N8AO, no DoF, 1 shadow-casting light (moon), 1024px shadows, anisotropy 2.
 * - medium : Mid-range laptop / PerformanceMonitor step-down — dpr 1.5, half-res N8AO, SMAA, Bloom, film grain, 2048px shadows, 3 shadow lights, anisotropy 4.
 * - high   : Desktop photorealistic default — dpr up to 2, full N8AO, SMAA, Bloom (threshold 0.85, intensity 0.6), subtle hero DoF, film grain, 4096px moon shadows, 5 shadow lights, anisotropy 8.
 */

export type QualityPresetName = "low" | "medium" | "high";

export interface QualityPreset {
  name: QualityPresetName;
  dpr: number;
  n8ao: boolean;
  n8aoHalfRes: boolean;
  smaa: boolean;
  bloomIntensity: number;
  dof: boolean;
  filmGrain: boolean;
  moonShadowMapSize: number;
  roomShadowMapSize: number;
  maxRoomShadowLights: number;
  anisotropy: number;
}

export const QUALITY_PRESETS: Record<QualityPresetName, QualityPreset> = {
  low: {
    name: "low",
    dpr: 1.25,
    n8ao: false,
    n8aoHalfRes: true,
    smaa: false,
    bloomIntensity: 0.45,
    dof: false,
    filmGrain: false,
    moonShadowMapSize: 1024,
    roomShadowMapSize: 512,
    maxRoomShadowLights: 0, // Mobile preset: 1 shadow-casting light total (moon light only)
    anisotropy: 2,
  },
  medium: {
    name: "medium",
    dpr: 1.5,
    n8ao: true,
    n8aoHalfRes: true,
    smaa: true,
    bloomIntensity: 0.55,
    dof: false,
    filmGrain: true,
    moonShadowMapSize: 2048,
    roomShadowMapSize: 512,
    maxRoomShadowLights: 2,
    anisotropy: 4,
  },
  high: {
    name: "high",
    dpr: 2,
    n8ao: true,
    n8aoHalfRes: false,
    smaa: true,
    bloomIntensity: 0.6,
    dof: true,
    filmGrain: true,
    moonShadowMapSize: 4096,
    roomShadowMapSize: 1024,
    maxRoomShadowLights: 4,
    anisotropy: 8,
  },
};

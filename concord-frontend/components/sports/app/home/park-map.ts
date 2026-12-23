/** Where each ground is in the park pictures, in % of the picture. Written by scripts/sports-park/lights.py. */
export interface Ground { x: number; top: number; foot: number; w: number; crop: number[] }
export const PARK: Record<'wide' | 'tall', { width: number; height: number; grounds: Record<string, Ground> }> = {
  wide: { width: 1200, height: 600, grounds: {
    soccer: { x: 27.35, top: 27.94, foot: 64.54, w: 27.53, crop: [11.333, 17.167, 31.083, 52.667] },
    hockey: { x: 53.86, top: 30.12, foot: 59.53, w: 22.5, crop: [41.417, 19.667, 25.083, 44.833] },
    baseball: { x: 79.77, top: 26.17, foot: 65.71, w: 29.04, crop: [65.667, 18.167, 29.083, 49.833] },
    golf: { x: 12.28, top: 63.48, foot: 100.16, w: 30.08, crop: [0.0, 50.333, 28.083, 49.667] },
    football: { x: 40.43, top: 60.77, foot: 101.25, w: 31.1, crop: [23.0, 48.167, 34.333, 51.833] },
    basketball: { x: 66.87, top: 63.24, foot: 95.52, w: 23.34, crop: [54.167, 52.333, 26.083, 47.667] },
    tennis: { x: 88.68, top: 66.2, foot: 97.13, w: 20.68, crop: [77.417, 56.667, 22.583, 43.333] },
  } },
  tall: { width: 560, height: 778, grounds: {
    soccer: { x: 29.0, top: 11.24, foot: 30.98, w: 40.18, crop: [5.536, 5.398, 45.536, 28.406] },
    hockey: { x: 69.94, top: 17.01, foot: 33.37, w: 33.49, crop: [51.607, 11.183, 37.679, 24.936] },
    baseball: { x: 71.78, top: 32.19, foot: 55.84, w: 44.08, crop: [50.536, 27.635, 43.929, 29.563] },
    football: { x: 28.49, top: 29.36, foot: 51.11, w: 45.36, crop: [2.5, 22.494, 50.536, 32.648] },
    basketball: { x: 74.48, top: 55.8, foot: 75.92, w: 37.35, crop: [54.107, 49.486, 42.143, 29.949] },
    golf: { x: 25.76, top: 52.04, foot: 73.6, w: 45.44, crop: [0.179, 44.602, 49.464, 33.805] },
    tennis: { x: 25.06, top: 75.61, foot: 97.23, w: 35.91, crop: [3.929, 69.923, 40.536, 30.077] },
  } },
};

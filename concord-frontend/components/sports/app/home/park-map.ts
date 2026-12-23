/** Where each ground is in the park pictures, in % of the picture. Measured from the 3D scene when the pictures were drawn; don't edit by hand. */
export interface Ground { x: number; top: number; foot: number; w: number; crop: number[] }
export const PARK: Record<'wide' | 'tall', { width: number; height: number; grounds: Record<string, Ground> }> = {
  wide: { width: 2400, height: 1200, grounds: {
    soccer: { x: 28.05, top: 24.37, foot: 59.61, w: 26.69, crop: [12.542, 13.917, 30.167, 50.75] },
    hockey: { x: 53.75, top: 26.46, foot: 54.8, w: 21.8, crop: [41.708, 16.25, 24.25, 43.25] },
    baseball: { x: 78.86, top: 22.66, foot: 60.72, w: 28.14, crop: [65.208, 14.833, 28.167, 48.0] },
    golf: { x: 13.52, top: 58.49, foot: 93.68, w: 29.09, crop: [0.0, 45.833, 28.792, 54.167] },
    football: { x: 40.74, top: 55.9, foot: 94.73, w: 30.07, crop: [23.917, 43.667, 33.208, 56.333] },
    basketball: { x: 66.32, top: 58.27, foot: 89.25, w: 22.57, crop: [54.083, 47.667, 25.125, 46.667] },
    tennis: { x: 87.41, top: 61.1, foot: 90.79, w: 20.0, crop: [76.542, 51.75, 22.75, 42.667] },
  } },
  tall: { width: 1120, height: 1556, grounds: {
    soccer: { x: 29.0, top: 11.24, foot: 30.98, w: 40.18, crop: [5.625, 5.334, 45.446, 28.47] },
    hockey: { x: 69.94, top: 17.01, foot: 33.37, w: 33.49, crop: [51.696, 11.118, 37.589, 25.0] },
    baseball: { x: 71.78, top: 32.19, foot: 55.84, w: 44.08, crop: [50.536, 27.635, 43.929, 29.563] },
    football: { x: 28.49, top: 29.36, foot: 51.11, w: 45.36, crop: [2.5, 22.494, 50.536, 32.648] },
    basketball: { x: 74.48, top: 55.8, foot: 75.92, w: 37.35, crop: [54.196, 49.422, 42.054, 29.949] },
    golf: { x: 25.76, top: 52.04, foot: 73.6, w: 45.44, crop: [0.268, 44.602, 49.375, 33.74] },
    tennis: { x: 25.06, top: 75.61, foot: 97.23, w: 35.91, crop: [4.018, 69.923, 40.536, 30.077] },
  } },
};

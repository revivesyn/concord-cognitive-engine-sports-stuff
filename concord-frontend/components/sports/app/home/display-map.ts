/** Where each stand is in the display pictures, in % of the picture. Measured from the 3D scene when the pictures were drawn; don't edit by hand. */
export interface Stand { x: number; top: number; foot: number; w: number; crop: number[] }
export const DISPLAY: Record<'wide' | 'tall', { width: number; height: number; stands: Record<string, Stand> }> = {
  wide: { width: 2400, height: 1200, stands: {
    football: { x: 26.26, top: 10.03, foot: 55.03, w: 21.49, crop: [7.083, 0.0, 36.167, 65.75] },
    basketball: { x: 50.0, top: 10.03, foot: 55.03, w: 21.49, crop: [32.25, 0.0, 35.458, 65.75] },
    baseball: { x: 73.74, top: 10.03, foot: 55.03, w: 21.49, crop: [56.708, 0.0, 36.167, 65.75] },
    hockey: { x: 12.16, top: 49.38, foot: 98.25, w: 22.84, crop: [0.0, 33.667, 30.667, 66.333] },
    soccer: { x: 37.39, top: 49.38, foot: 98.25, w: 22.84, crop: [17.625, 33.667, 37.875, 66.333] },
    tennis: { x: 62.61, top: 49.38, foot: 98.25, w: 22.84, crop: [44.458, 33.667, 37.875, 66.333] },
    golf: { x: 87.84, top: 49.38, foot: 98.25, w: 22.84, crop: [69.292, 33.667, 30.708, 66.333] },
  } },
  tall: { width: 1120, height: 1931, stands: {
    football: { x: 50.0, top: -2.7, foot: 20.79, w: 39.74, crop: [17.411, 0.0, 65.089, 26.152] },
    basketball: { x: 26.03, top: 20.75, foot: 45.62, w: 41.22, crop: [0.0, 13.206, 58.571, 38.27] },
    baseball: { x: 73.97, top: 20.75, foot: 45.62, w: 41.22, crop: [41.339, 13.206, 58.661, 38.27] },
    hockey: { x: 25.1, top: 46.05, foot: 72.44, w: 42.83, crop: [0.0, 37.545, 58.929, 41.326] },
    soccer: { x: 74.9, top: 46.05, foot: 72.44, w: 42.83, crop: [40.982, 37.545, 59.018, 41.326] },
    tennis: { x: 24.09, top: 73.41, foot: 101.5, w: 44.56, crop: [0.0, 63.853, 59.286, 36.147] },
    golf: { x: 75.91, top: 73.41, foot: 101.5, w: 44.56, crop: [40.625, 63.853, 59.375, 36.147] },
  } },
};

/** Where each stand is in the display pictures, in % of the picture. Measured from the 3D scene when the pictures were drawn; don't edit by hand. */
export interface Stand { x: number; top: number; foot: number; w: number; crop: number[] }
export const DISPLAY: Record<'wide' | 'tall', { width: number; height: number; stands: Record<string, Stand> }> = {
  wide: { width: 1200, height: 600, stands: {
    football: { x: 26.26, top: 10.03, foot: 55.03, w: 21.49, crop: [7.083, 0.0, 36.167, 65.833] },
    basketball: { x: 50.0, top: 10.03, foot: 55.03, w: 21.49, crop: [32.25, 0.0, 35.417, 65.833] },
    baseball: { x: 73.74, top: 10.03, foot: 55.03, w: 21.49, crop: [56.667, 0.0, 36.167, 65.833] },
    hockey: { x: 12.16, top: 49.38, foot: 98.25, w: 22.84, crop: [0.0, 33.667, 30.667, 66.333] },
    soccer: { x: 37.39, top: 49.38, foot: 98.25, w: 22.84, crop: [17.583, 33.667, 37.917, 66.333] },
    tennis: { x: 62.61, top: 49.38, foot: 98.25, w: 22.84, crop: [44.417, 33.667, 37.917, 66.333] },
    golf: { x: 87.84, top: 49.38, foot: 98.25, w: 22.84, crop: [69.25, 33.667, 30.75, 66.333] },
  } },
  tall: { width: 700, height: 1207, stands: {
    football: { x: 50.0, top: -2.7, foot: 20.79, w: 39.74, crop: [17.429, 0.0, 65.0, 26.181] },
    basketball: { x: 26.03, top: 20.76, foot: 45.62, w: 41.22, crop: [0.0, 13.256, 58.571, 38.277] },
    baseball: { x: 73.97, top: 20.76, foot: 45.62, w: 41.22, crop: [41.286, 13.256, 58.714, 38.277] },
    hockey: { x: 25.1, top: 46.05, foot: 72.44, w: 42.83, crop: [0.0, 37.614, 58.857, 41.259] },
    soccer: { x: 74.9, top: 46.05, foot: 72.44, w: 42.83, crop: [41.0, 37.614, 59.0, 41.259] },
    tennis: { x: 24.09, top: 73.41, foot: 101.49, w: 44.56, crop: [0.0, 63.877, 59.286, 36.123] },
    golf: { x: 75.91, top: 73.41, foot: 101.49, w: 44.56, crop: [40.571, 63.877, 59.429, 36.123] },
  } },
};

/** Een beeld als losse pixels (RGBA). Een ImageData uit een canvas past hier ook in. */
export interface Frame {
  width: number
  height: number
  data: Uint8ClampedArray
}

import type { Frame } from "./frame"

/** Hoe duidelijk er op elke pixel een rand loopt, van 0 tot 1. */
export interface Edges {
  width: number
  height: number
  /** Randen waar de kleur van links naar rechts verspringt, zoals de zijkant van een glas. */
  sides: Float32Array
  /** Randen waar de kleur van boven naar onder verspringt, zoals de rand van een glas. */
  levels: Float32Array
}

/** Binnen dit deel van de breedte vergelijken we een rand met zijn omgeving. */
const AROUND = 0.07
/** Zwakker dan dit is korrel van de camera. */
const GRAIN = 13
const BUSY = 0.33

/** Dempt korrel: elke pixel mengt met zijn vier buren. */
function smooth({ width, height, data }: Frame): Float32Array {
  const out = new Float32Array(width * height * 3)
  for (let y = 0; y < height; y++) {
    const above = y > 0 ? -width * 4 : 0
    const below = y < height - 1 ? width * 4 : 0
    for (let x = 0; x < width; x++) {
      const left = x > 0 ? -4 : 0
      const right = x < width - 1 ? 4 : 0
      const from = (y * width + x) * 4
      const to = (y * width + x) * 3
      for (let c = 0; c < 3; c++) {
        const at = from + c
        out[to + c] =
          (2 * (data[at] ?? 0) +
            (data[at + left] ?? 0) +
            (data[at + right] ?? 0) +
            (data[at + above] ?? 0) +
            (data[at + below] ?? 0)) /
          6
      }
    }
  }
  return out
}

/** Hoe sterk de kleur verspringt tussen de buren op deze afstand, langs elke pixel. */
function jumps(pixels: Float32Array, width: number, height: number, apart: number) {
  const out = new Float32Array(width * height)
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      const [before, after] = [(i - apart) * 3, (i + apart) * 3]
      out[i] =
        Math.abs((pixels[after] ?? 0) - (pixels[before] ?? 0)) +
        Math.abs((pixels[after + 1] ?? 0) - (pixels[before + 1] ?? 0)) +
        Math.abs((pixels[after + 2] ?? 0) - (pixels[before + 2] ?? 0))
    }
  }
  return out
}

/** Het gemiddelde in een vierkant rond elke pixel, met een tabel van tussensommen. */
function averageAround(a: Float32Array, b: Float32Array, width: number, height: number) {
  const row = width + 1
  const sums = new Float64Array(row * (height + 1))
  for (let y = 0; y < height; y++) {
    let line = 0
    for (let x = 0; x < width; x++) {
      line += (a[y * width + x] ?? 0) + (b[y * width + x] ?? 0)
      sums[(y + 1) * row + x + 1] = (sums[y * row + x + 1] ?? 0) + line
    }
  }
  const reach = Math.round(width * AROUND)
  return (x: number, y: number) => {
    const [left, right] = [Math.max(0, x - reach), Math.min(width, x + reach + 1)]
    const [top, bottom] = [Math.max(0, y - reach) * row, Math.min(height, y + reach + 1)]
    const under = bottom * row
    const total =
      (sums[under + right] ?? 0) -
      (sums[top + right] ?? 0) -
      (sums[under + left] ?? 0) +
      (sums[top + left] ?? 0)
    return total / ((right - left) * (bottom - Math.max(0, y - reach)))
  }
}

/**
 * Vindt alle randen. Een zwakke rand telt mee in een rustig stuk, zoals helder glas voor
 * een lucht, maar niet in een druk stuk, zoals flessen achter de toog.
 */
export function findEdges(frame: Frame): Edges {
  const { width, height } = frame
  const pixels = smooth(frame)
  const across = jumps(pixels, width, height, 1)
  const down = jumps(pixels, width, height, width)
  const around = averageAround(across, down, width, height)
  const sides = new Float32Array(width * height)
  const levels = new Float32Array(width * height)
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      const calm = GRAIN + BUSY * around(x, y)
      // Eén pixel speling, want links en rechts van een glas zijn nooit perfect gelijk.
      const side = Math.max(across[i - 1] ?? 0, across[i] ?? 0, across[i + 1] ?? 0)
      const level = Math.max(down[i - width] ?? 0, down[i] ?? 0, down[i + width] ?? 0)
      sides[i] = side / (side + calm)
      levels[i] = level / (level + calm)
    }
  }
  return { width, height, sides, levels }
}

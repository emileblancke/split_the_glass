import type { Frame } from "./frame"
import type { View } from "./view"

export type Rgb = readonly [number, number, number]

export type GlassShape = "pint" | "chalice" | "tulip"

export interface SyntheticGlass {
  width?: number
  height?: number
  shape?: GlassShape
  /** Midden, rand en bodem als fractie van het beeld. */
  cx?: number
  top?: number
  bottom?: number
  /** Grootste halve breedte als fractie van de beeldbreedte. */
  halfWidth?: number
  /** Bovenkant van het bier als fractie van de glashoogte. */
  level?: number
  /** Dikte van het schuim als fractie van de glashoogte. */
  foam?: number
  beer?: Rgb
  background?: Rgb
  /** Vlakken op de achtergrond, zoals flessen en lampen op café. */
  clutter?: boolean
  noise?: number
  brightness?: number
  /** Zoveel graden staat het glas zelf scheef. Het bier blijft waterpas. */
  lean?: number
  seed?: number
}

export const LAGER: Rgb = [222, 158, 32]
export const STOUT: Rgb = [28, 16, 12]
export const AMBER: Rgb = [150, 66, 18]
export const FOAM: Rgb = [244, 234, 212]

/** Halve breedte van het glas op hoogte t (0 = bodem, 1 = rand), van 0 tot 1. */
export function profile(shape: GlassShape, t: number): number {
  if (shape === "pint") return 0.72 + 0.28 * t
  if (shape === "chalice") {
    if (t < 0.05) return 0.68
    if (t < 0.24) return 0.12
    return Math.min(1, 0.45 + 0.55 * Math.sqrt((t - 0.24) / 0.22))
  }
  if (t < 0.05) return 0.58
  if (t < 0.15) return 0.16
  if (t < 0.48) return 0.5 + 0.5 * Math.sin(((t - 0.15) / 0.33) * (Math.PI / 2))
  return 1 - 0.26 * ((t - 0.48) / 0.52)
}

export function randomizer(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

export const mix = (a: Rgb, b: Rgb, amount: number): Rgb => [
  a[0] + (b[0] - a[0]) * amount,
  a[1] + (b[1] - a[1]) * amount,
  a[2] + (b[2] - a[2]) * amount,
]

/** Deze tekeningen zijn plat, alsof de camera heel ver staat. */
export const FLAT: View = { lean: 0, focal: 1e6 }

/** Tekent een glas bier als pixels, voor de tests en voor de demogegevens. */
export function renderGlass(options: SyntheticGlass = {}): Frame {
  const {
    width = 120,
    height = 160,
    shape = "pint",
    cx = 0.5,
    top = 0.16,
    bottom = 0.86,
    halfWidth = 0.24,
    level = 0.6,
    foam = 0.06,
    beer = LAGER,
    background = [58, 48, 52],
    clutter = false,
    noise = 0,
    brightness = 1,
    lean = 0,
    seed = 7,
  } = options
  const random = randomizer(seed)
  const data = new Uint8ClampedArray(width * height * 4)
  const blocks = clutter
    ? Array.from({ length: 9 }, () => ({
        x: random() * width,
        y: random() * height * 0.7,
        w: width * (0.05 + random() * 0.12),
        h: height * (0.1 + random() * 0.35),
        color: [40 + random() * 150, 40 + random() * 110, 40 + random() * 110] as Rgb,
      }))
    : []

  for (let y = 0; y < height; y++) {
    const t = (bottom * height - y) / ((bottom - top) * height)
    const inGlass = t >= 0 && t <= 1
    const shift = Math.tan((lean * Math.PI) / 180) * (y - ((top + bottom) / 2) * height)
    const half = inGlass ? profile(shape, t) * halfWidth * width : 0
    for (let x = 0; x < width; x++) {
      let color: Rgb = background
      for (const b of blocks) {
        if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) color = b.color
      }
      if (t < 0) color = mix(background, [96, 62, 38], 0.8)
      const distance = Math.abs(x + 0.5 - cx * width - shift)
      if (inGlass && distance <= half) {
        const wall = distance > half - Math.max(1.2, width * 0.012)
        const bowl = shape === "pint" ? t > 0.05 : t > (shape === "chalice" ? 0.24 : 0.15)
        if (wall) color = mix(color, [235, 240, 245], 0.45)
        else if (!bowl) color = mix(color, [215, 222, 230], 0.3)
        else if (t <= level) color = mix(beer, [255, 255, 255], 0.08 * (t / level))
        else if (t <= level + foam) color = FOAM
        else color = mix(color, [235, 240, 245], 0.08)
      }
      const grain = noise ? (random() - 0.5) * 2 * noise : 0
      const i = (y * width + x) * 4
      data[i] = color[0] * brightness + grain
      data[i + 1] = color[1] * brightness + grain
      data[i + 2] = color[2] * brightness + grain
      data[i + 3] = 255
    }
  }
  return { width, height, data }
}

/** Hetzelfde beeld, maar met een gsm die zoveel graden scheef gehouden wordt. */
export function tilted({ width, height, data }: Frame, degrees: number): Frame {
  const angle = (degrees * Math.PI) / 180
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const within = (value: number, size: number) =>
    Math.min(size - 1, Math.max(0, Math.round(value)))
  const out = new Uint8ClampedArray(data.length)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - width / 2
      const dy = y - height / 2
      const from =
        within(height / 2 - dx * sin + dy * cos, height) * width +
        within(width / 2 + dx * cos + dy * sin, width)
      out.set(data.subarray(from * 4, from * 4 + 4), (y * width + x) * 4)
    }
  }
  return { width, height, data: out }
}

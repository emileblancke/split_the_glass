import type { Edges } from "./edges"
import { GUIDE } from "./guide"
import { roundness, type View } from "./view"

/** De omtrek van een glas, in pixels van het beeld. */
export interface Outline {
  cx: number
  /** Rijen waar de zijkanten boven en onder stoppen. */
  rim: number
  base: number
  /** Halve breedte per rij, alleen ingevuld tussen de rand en de bodem. */
  halfWidths: Float32Array
  /** Hoe duidelijk het een glas is. */
  score: number
}

export interface Search {
  /** Zo ver van de strepen mogen de rand en de bodem liggen, als fractie van het beeld. */
  span: number
  /** Hoe zwaar het telt als ze ver van de strepen liggen. */
  pull: number
  /** Zo ver van het midden mag het glas staan, als fractie van de breedte. */
  aside: number
  /** Zoveel graden helt het glas naar rechts. */
  tilt?: number
  /** Zoek alleen rond deze as, in pixels. */
  near?: number
}

/** Een rij telt pas als glas vanaf deze sterkte. */
const ENOUGH = 0.5
/** Een glas heeft links en rechts een rand. De zwakste van de twee telt het meest. */
const WEAKEST = 0.8
const RIM = 22
const BASE = 28
/** De achterkant van de rand loopt nog verder omhoog dan de zijkant. */
const BEHIND_RIM = 0.75
const BELOW_BASE = 0.15
/** Een omtrek loopt vloeiend: elke pixel breder of smaller per rij kost wat. */
const BEND_COST = 0.27
/** Naar onder verbreden kost meer, anders volgen we het bierkaartje. */
const FLARE_COST = 0.7
const STEPS = 3
/** Vrije speling rond de strepen, en hoe snel het daarbuiten duurder wordt. */
const FREE = 0.045
const STRICT = 0.04
const COARSE = 3
const THINNEST = 3
const NARROWEST_FLARE = 0.12
const NARROWEST_RIM = 0.09
const NARROWEST_BASE = 0.07
const LOWEST = 0.35
const NEVER = -1e9
const STARTS_HERE = 100

const ANGLES = [-70, -52, -36, -18, 0, 18, 36, 52, 70].map((d) => (d * Math.PI) / 180)
const ALONG = Float32Array.from(ANGLES, Math.sin)
const TOWARDS = Float32Array.from(ANGLES, Math.cos)

/**
 * Zoekt de omtrek van een glas. Die is links en rechts even breed, loopt vloeiend, en heeft
 * boven en onder een ronde rand. Voor elke as zoeken we rij per rij de beste breedtes, en
 * meteen ook de beste plaats om te beginnen en te stoppen (dynamisch programmeren).
 */
export function findOutline(edges: Edges, view: View, search: Search): Outline | null {
  const { width, height, sides, levels } = edges
  const { span, pull, aside, tilt = 0, near } = search
  const slope = Math.tan((tilt * Math.PI) / 180)
  const widest = Math.floor(width * 0.49)
  const stride = widest + 1
  const totals = new Float32Array(stride * height)
  const starts = new Int16Array(stride * height)
  const steps = new Int8Array(stride * height)
  let best: Outline | null = null

  /** Hoe volledig er een boog ligt aan de voorkant (bend > 0) of de achterkant. */
  function arc(axis: number, y: number, half: number, bend: number): number {
    let sum = 0
    for (let i = 0; i < ALONG.length; i++) {
      const aside = (ALONG[i] ?? 0) * half
      const px = Math.round(axis + aside)
      const py = Math.round(y + (TOWARDS[i] ?? 0) * half * bend + slope * aside)
      if (px >= 0 && px < width && py >= 0 && py < height)
        sum += levels[py * width + px] ?? 0
    }
    return sum / ALONG.length
  }

  const pullOf = (row: number, guide: number) =>
    pull * (Math.max(0, Math.abs(row - guide) - FREE) / STRICT) ** 2

  function follow(cx: number) {
    let end = { total: NEVER, y: 0, half: 0 }
    totals.fill(NEVER)
    for (let y = 2; y < height - 2; y++) {
      const row = y / height
      const axis = Math.round(cx - slope * (y - height / 2))
      const bend = roundness(row, view)
      const mayStart = Math.abs(row - GUIDE.top) < span
      const mayEnd = Math.abs(row - GUIDE.bottom) < span
      const pullTop = mayStart ? pullOf(row, GUIDE.top) : 0
      const pullBase = mayEnd ? pullOf(row, GUIDE.bottom) : 0
      const line = y * width
      for (let half = THINNEST; half <= widest; half++) {
        const left = axis - half >= 0 ? (sides[line + axis - half] ?? 0) : 0
        const right = axis + half < width ? (sides[line + axis + half] ?? 0) : 0
        const pair =
          WEAKEST * Math.min(left, right) + (1 - WEAKEST) * Math.max(left, right) - ENOUGH

        let total = NEVER
        let step = 0
        const above = (y - 1) * stride
        const [low, high] = [
          Math.max(THINNEST, half - STEPS),
          Math.min(widest, half + STEPS),
        ]
        for (let from = low; from <= high; from++) {
          const bent = Math.abs(from - half)
          const flared = from < half && from > width * NARROWEST_FLARE ? bent : 0
          const value =
            (totals[above + from] ?? NEVER) - BEND_COST * bent - FLARE_COST * flared
          if (value > total) {
            total = value
            step = from - half
          }
        }
        let start = total > NEVER / 2 ? (starts[above + half + step] ?? 0) : 0
        if (mayStart && pair > -0.15 && half >= width * NARROWEST_RIM) {
          const [front, back] = [arc(axis, y, half, bend), arc(axis, y, half, -bend)]
          const rim = 0.75 * Math.min(front, back) + 0.25 * Math.max(front, back)
          const opened = RIM * rim + BEHIND_RIM * Math.abs(bend) * half - pullTop
          if (opened > total) {
            total = opened
            start = y
            step = STARTS_HERE
          }
        }
        const i = y * stride + half
        total += pair
        totals[i] = total
        starts[i] = start
        steps[i] = step
        const tall = y - start > LOWEST * height
        if (mayEnd && tall && total > 0 && half >= width * NARROWEST_BASE) {
          const round =
            BASE * arc(axis, y, half, bend) + BELOW_BASE * Math.abs(bend) * half
          const closed = total + round - pullBase
          if (closed > end.total) end = { total: closed, y, half }
        }
      }
    }
    if (end.total > (best?.score ?? 0)) best = trace(cx, end)
  }

  /** Volgt de beste breedtes terug naar boven. */
  function trace(cx: number, end: { total: number; y: number; half: number }): Outline {
    const halfWidths = new Float32Array(height)
    let { y, half } = end
    halfWidths[y] = half
    for (let step = 0; y > 2; y--) {
      step = steps[y * stride + half] ?? 0
      if (step === STARTS_HERE) break
      half += step
      halfWidths[y - 1] = half
    }
    return { cx, rim: y, base: end.y, halfWidths, score: end.total }
  }

  const middle = near ?? width * GUIDE.cx
  const reach = near === undefined ? Math.round(width * aside) : COARSE
  for (let off = -reach; off <= reach; off += COARSE) follow(Math.round(middle + off))
  const found = best as Outline | null
  if (found) for (const off of [-2, -1, 1, 2]) follow(found.cx + off)
  return best
}

/** Rij waar je de voorkant van de rand of de bodem ziet, vanaf de rij van de zijkant. */
export function frontRow(row: number, half: number, height: number, view: View): number {
  return (row + 0.5 + half * roundness(row / height, view)) / height
}

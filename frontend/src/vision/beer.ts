import type { Frame } from "./frame"
import type { Outline } from "./outline"
import { roundness, type View } from "./view"

/** We kijken niet tot tegen de zijkant, want daar spiegelt het glas. */
const INSIDE = 0.8
const COLUMNS = 15
/** Onder deze breedte zit een steel of een voet, geen bier. */
const BOWL_SHARE = 0.5
/** Het dikke glas onderaan slaan we over. */
const FOOT = 0.05
const BELOW_RIM = 0.03
const LEAST_BEER = 0.08
const NEARBY = 0.055
/** Kleinere sprongen zijn korrel van de camera. */
const MIN_STEP = 10
/** Hoeveel elke aanwijzing telt. Gekozen op 81 caféfoto's. */
const WEIGHTS = {
  step: 1,
  everywhere: 1.5,
  lighterThanBeer: 0.2,
  foamBelow: 0.4,
  foamJustBelow: 0.3,
  strongest: 0.15,
}

const sorted = (values: number[]) => values.sort((a, b) => a - b)
const median = (values: number[]) => sorted(values)[values.length >> 1] ?? 0
/** Een verschil in licht, van -1 tot 1. */
const contrast = (difference: number) => Math.max(-1, Math.min(1, difference / 60))

/**
 * Zoekt tot waar het bier staat, op de voorkant van het glas, als fractie van het beeld.
 *
 * Bier slorpt groen en blauw licht op. Schuim en leeg glas doen dat veel minder, dus boven
 * het bier wordt het lichter. Die grens is een boog, want je kijkt schuin op het glas. We
 * vergelijken kolom per kolom, zodat een logo of een lichtvlek niet meetelt.
 */
export function findBeer(frame: Frame, outline: Outline, view: View): number | null {
  const { width, height, data } = frame
  // De omtrek mag uit een kleiner beeld komen.
  const scale = height / outline.halfWidths.length
  const [rim, base] = [outline.rim * scale, outline.base * scale]
  const tall = base - rim
  const cx = (outline.cx + 0.5) * scale
  const halfAt = (y: number) => {
    const row = Math.min(outline.base, Math.max(outline.rim, Math.round(y / scale)))
    return (outline.halfWidths[row] ?? 0) * scale
  }
  const widest = outline.halfWidths.reduce((a, b) => Math.max(a, b), 0) * scale
  let bowl = rim + tall * 0.35
  while (bowl < base && halfAt(bowl) > widest * BOWL_SHARE) bowl++

  // Bier staat nooit hoger dan de voorkant van de rand.
  const front = rim + halfAt(rim + scale) * roundness(rim / height, view)
  const first = Math.round(front + tall * BELOW_RIM)
  const count = Math.round(bowl - tall * FOOT) - first + 1
  if (count < tall * 0.2) return null

  const light = new Float32Array(count * COLUMNS)
  const rows = new Float32Array(count)
  for (let k = 0; k < count; k++) {
    const y = first + k
    const half = halfAt(y)
    const bend = half * roundness(y / height, view)
    const line: number[] = []
    for (let j = 0; j < COLUMNS; j++) {
      const aside = ((2 * j) / (COLUMNS - 1) - 1) * INSIDE
      const px = Math.min(width - 1, Math.max(0, Math.round(cx + aside * half)))
      const up = bend * (1 - Math.sqrt(1 - aside * aside))
      const py = Math.min(height - 1, Math.max(0, Math.round(y - up)))
      const at = (py * width + px) * 4
      const value = (data[at + 2] ?? 0) + (data[at + 1] ?? 0)
      light[k * COLUMNS + j] = value
      line.push(value)
    }
    rows[k] = median(line)
  }

  const nearby = Math.max(3, Math.round(tall * NEARBY))
  const least = Math.max(4, Math.round(tall * LEAST_BEER))
  let best = { score: Number.NEGATIVE_INFINITY, k: -1 }
  let strongest = 1
  for (let k = 2; k < count - least; k++) {
    const jumps: number[] = []
    for (let j = 0; j < COLUMNS; j++) {
      const at = (row: number) => light[row * COLUMNS + j] ?? 0
      jumps.push((at(k - 1) + at(k - 2) - at(k + 1) - at(k + 2)) / 2)
    }
    const step = median(jumps)
    if (step < MIN_STEP) continue
    strongest = Math.max(strongest, step)
    const joining = jumps.filter((jump) => jump > step * 0.4).length / COLUMNS

    const beer = sorted([...rows.subarray(k + 1)])
    const beerAt = (part: number) => beer[Math.floor(beer.length * part)] ?? 0
    const above = median([...rows.subarray(Math.max(0, k - nearby), k)])
    const under = median([...rows.subarray(k + 2, k + 2 + nearby)])
    // Vlak onder de grens hoort bier te zitten. Is het daar veel lichter, dan is het schuim.
    const score =
      (WEIGHTS.step * step) / (step + 60) +
      WEIGHTS.everywhere * joining +
      WEIGHTS.lighterThanBeer * contrast(above - beerAt(0.99)) -
      WEIGHTS.foamBelow * Math.max(0, contrast(under - beerAt(0.6))) -
      WEIGHTS.foamJustBelow * Math.max(0, contrast(under - beerAt(0.35))) +
      (WEIGHTS.strongest * step) / strongest
    if (score > best.score) best = { score, k }
  }
  return best.k < 0 ? null : (first + best.k + 0.5) / height
}

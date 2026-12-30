import type { GlassBox } from "./detect"
import type { Frame } from "./frame"

export interface LevelReading {
  /** Bovenkant van het bier als fractie van de glashoogte: 0 = bodem, 1 = rand. */
  level: number
  /** Van 0 tot 1: hoe duidelijk het verschil boven en onder de grens is. */
  confidence: number
}

type Rgb = [number, number, number]

/** We kijken alleen naar het midden van het glas, weg van de spiegelende wanden. */
const CENTER_SHARE = 0.45
const MIN_CONTRAST = 24
const CLEAR_CONTRAST = 70
const MIN_CONFIDENCE = 0.4

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

const mean = (values: number[]): number =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0

/** De mediaan per rij: een logo of een lichtvlekje verschuift die nauwelijks. */
function rowColor(frame: Frame, y: number, from: number, to: number): Rgb {
  const channel = (c: number) => {
    const values: number[] = []
    for (let x = from; x <= to; x++)
      values.push(frame.data[(y * frame.width + x) * 4 + c] ?? 0)
    return median(values)
  }
  return [channel(0), channel(1), channel(2)]
}

const distance = (a: Rgb, b: Rgb): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

export function measureLevel(frame: Frame, box: GlassBox): LevelReading | null {
  const { width, height } = frame
  const top = Math.round(box.top * height)
  const start = Math.round(box.bowlBottom * height)
  const glassHeight = (box.bottom - box.top) * height
  const reach = Math.max(2, box.halfWidth * width * CENTER_SHARE)
  const from = Math.max(0, Math.round(box.cx * width - reach))
  const to = Math.min(width - 1, Math.round(box.cx * width + reach))

  // rows[0] ligt net boven de bodem van de kelk, daarna gaan we omhoog.
  const skip = Math.round(glassHeight * 0.05)
  const rows: Rgb[] = []
  for (let y = start - skip; y > top; y--) rows.push(rowColor(frame, y, from, to))
  const sample = rows.slice(0, Math.max(3, Math.round(glassHeight * 0.08)))
  if (rows.length < sample.length * 2) return null

  const beer: Rgb = [
    median(sample.map((c) => c[0])),
    median(sample.map((c) => c[1])),
    median(sample.map((c) => c[2])),
  ]
  const away = rows.map((color) => distance(color, beer))
  const strongest = [...away].sort((a, b) => a - b)[Math.floor(away.length * 0.95)] ?? 0
  const threshold = Math.max(MIN_CONTRAST, strongest * 0.4)

  // De eerste plek vanaf onderen waar de kleur blijvend geen bier meer is.
  const hold = Math.max(3, Math.round(glassHeight * 0.03))
  const boundary = away.findIndex((_, i) => {
    const next = away.slice(i, i + hold)
    return next.length === hold && next.every((value) => value > threshold)
  })
  if (boundary < sample.length) return null

  const span = Math.max(3, Math.round(glassHeight * 0.04))
  const below = mean(away.slice(Math.max(0, boundary - span), boundary))
  const above = mean(away.slice(boundary, boundary + span))
  const confidence = Math.min(1, Math.max(0, (above - below) / CLEAR_CONTRAST))
  if (confidence < MIN_CONFIDENCE) return null

  const y = start - skip - boundary + 1
  const level = (box.bottom * height - y) / glassHeight
  return { level: Math.min(1, Math.max(0, level)), confidence }
}

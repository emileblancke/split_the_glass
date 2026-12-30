import type { Frame } from "./frame"

/** Waar het glas in beeld staat. Alle maten zijn fracties van het beeld. */
export interface GlassBox {
  top: number
  bottom: number
  cx: number
  halfWidth: number
  /** Onderkant van de kelk: bij een glas op voet ligt die boven de bodem. */
  bowlBottom: number
}

export type Hint = "ok" | "dark" | "none" | "tilt" | "far" | "close" | "center" | "shift"

/** De twee strepen op het scherm waar de rand en de bodem van het glas op horen. */
export const GUIDE = { top: 0.16, bottom: 0.86, cx: 0.5 } as const

const EDGE_TOLERANCE = 0.06
const CENTER_TOLERANCE = 0.07
const DARKEST_LUMA = 26

const STRONG_EDGE = 36
const WEAK_EDGE = 18
const EDGE_CAP = 120
const SEARCH = { from: 0.32, to: 0.68 }
const MIN_GLASS_HEIGHT = 0.25
const MAX_GAP = 0.03
/** Smaller dan dit deel van de grootste breedte is het de voet of de steel. */
const BOWL_SHARE = 0.45
/** Een glas is het best symmetrisch als je het onder de juiste hoek bekijkt. */
const LEANS = [-14, -10, -7, 7, 10, 14]
/** Zoveel duidelijker moet een scheve hoek zijn voor we er iets van zeggen. */
const LEAN_MARGIN = 1.12
/** Vanaf deze sterkte per rij is een omtrek duidelijk genoeg om over te oordelen. */
const MIN_OUTLINE = 20

/** Gemiddelde over 3x3 pixels, zodat korrel van een donkere foto niet meetelt. */
function blur({ width, height, data }: Frame): Float32Array {
  // Eerst per rij en dan per kolom: zelfde uitkomst, veel minder werk.
  const rows = new Float32Array(width * height * 3)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4
      const left = x > 0 ? at - 4 : at
      const right = x < width - 1 ? at + 4 : at
      for (let c = 0; c < 3; c++) {
        rows[(y * width + x) * 3 + c] =
          (data[left + c] ?? 0) + (data[at + c] ?? 0) + (data[right + c] ?? 0)
      }
    }
  }
  const out = new Float32Array(rows.length)
  const row = width * 3
  for (let i = 0; i < rows.length; i++) {
    const above = i >= row ? i - row : i
    const below = i < rows.length - row ? i + row : i
    out[i] = ((rows[above] ?? 0) + (rows[i] ?? 0) + (rows[below] ?? 0)) / 9
  }
  return out
}

/** Sterkte van verticale randen, met één pixel speling naar links en rechts. */
function verticalEdges(frame: Frame): Float32Array {
  const { width, height } = frame
  const pixels = blur(frame)
  const raw = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 1; x < width - 1; x++) {
      let sum = 0
      for (let c = 0; c < 3; c++) {
        const right = pixels[(y * width + x + 1) * 3 + c] ?? 0
        const left = pixels[(y * width + x - 1) * 3 + c] ?? 0
        sum += Math.abs(right - left)
      }
      raw[y * width + x] = sum
    }
  }
  const out = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x
      out[i] = Math.max(raw[i - 1] ?? 0, raw[i] ?? 0, raw[i + 1] ?? 0)
    }
  }
  return out
}

interface Axis {
  strength: Float32Array
  halfWidth: Int32Array
  total: number
}

/** Hoe goed elke rij links en rechts van deze as dezelfde rand heeft. */
function symmetryAround(
  cx: number,
  edges: Float32Array,
  width: number,
  height: number,
): Axis {
  const strength = new Float32Array(height)
  const halfWidth = new Int32Array(height)
  const reach = Math.min(cx, width - 1 - cx) - 1
  let total = 0
  for (let y = 0; y < height; y++) {
    const row = y * width
    let best = 0
    let bestAt = 0
    for (let w = 2; w <= reach; w++) {
      const pair = Math.min(edges[row + cx - w] ?? 0, edges[row + cx + w] ?? 0)
      if (pair > best) {
        best = pair
        bestAt = w
      }
    }
    strength[y] = best
    halfWidth[y] = bestAt
    if (best >= STRONG_EDGE) total += Math.min(best, EDGE_CAP)
  }
  return { strength, halfWidth, total }
}

/** De as in het midden van het beeld waarrond links en rechts het best gelijk zijn. */
function bestAxis(
  edges: Float32Array,
  width: number,
  height: number,
): { axis: Axis; cx: number } | null {
  let best: { axis: Axis; cx: number } | null = null
  for (let x = Math.round(SEARCH.from * width); x <= SEARCH.to * width; x++) {
    const axis = symmetryAround(x, edges, width, height)
    if (!best || axis.total > best.axis.total) best = { axis, cx: x }
  }
  return best
}

/** Schuift elke rij op, zodat een glas dat zoveel graden helt weer rechtop staat. */
function straighten(
  edges: Float32Array,
  width: number,
  height: number,
  degrees: number,
): Float32Array {
  const slope = Math.tan((degrees * Math.PI) / 180)
  const out = new Float32Array(edges.length)
  for (let y = 0; y < height; y++) {
    const shift = Math.round((y - height / 2) * slope)
    const row = y * width
    for (let x = Math.max(0, -shift); x < Math.min(width, width - shift); x++) {
      out[row + x] = edges[row + x + shift] ?? 0
    }
  }
  return out
}

/**
 * Hoe duidelijk de omtrek rond deze as van een glas is. Die loopt vloeiend, terwijl
 * flessen en lampen op de achtergrond van rij tot rij verspringen.
 */
function outlineAround(axis: Axis): number {
  let best = 0
  let current = 0
  for (let y = 1; y < axis.strength.length; y++) {
    const strength = axis.strength[y] ?? 0
    const step = Math.abs((axis.halfWidth[y] ?? 0) - (axis.halfWidth[y - 1] ?? 0))
    if (strength >= STRONG_EDGE && step <= 1) current += Math.min(strength, EDGE_CAP)
    else current = Math.max(0, current - EDGE_CAP)
    best = Math.max(best, current)
  }
  return best
}

function clearestOutline(edges: Float32Array, width: number, height: number): number {
  let best = 0
  for (let x = Math.round(SEARCH.from * width); x <= SEARCH.to * width; x += 2) {
    best = Math.max(best, outlineAround(symmetryAround(x, edges, width, height)))
  }
  return best
}

/** Of er een glas in beeld staat dat duidelijk helt, meestal door een scheve gsm. */
function isLeaning(edges: Float32Array, width: number, height: number): boolean {
  const upright = clearestOutline(edges, width, height)
  return LEANS.some((degrees) => {
    const outline = clearestOutline(
      straighten(edges, width, height, degrees),
      width,
      height,
    )
    return outline > MIN_OUTLINE * height && outline > upright * LEAN_MARGIN
  })
}

/** De langste aaneengesloten reeks rijen met een rand, kleine gaten inbegrepen. */
function longestRun(strength: Float32Array, maxGap: number): [number, number] | null {
  let best: [number, number] | null = null
  let start = -1
  let last = -1
  for (let y = 0; y < strength.length; y++) {
    if ((strength[y] ?? 0) < STRONG_EDGE) continue
    if (start < 0 || y - last > maxGap + 1) start = y
    last = y
    if (!best || last - start > best[1] - best[0]) best = [start, last]
  }
  return best
}

/** Volgt een zwakke rand verder naar beneden, zolang die aansluit op de vorige rij. */
function extendDown(axis: Axis, from: number): number {
  let edge = from
  let width = axis.halfWidth[from] ?? 0
  for (let y = from + 1; y < axis.strength.length; y++) {
    const next = axis.halfWidth[y] ?? 0
    if ((axis.strength[y] ?? 0) < WEAK_EDGE || Math.abs(next - width) > 2) break
    edge = y
    width = next
  }
  return edge
}

/**
 * Volgt de omtrek van de kelk omhoog tot aan de rand. Die omtrek loopt vloeiend,
 * dus een plotse sprong betekent dat we al naar de achtergrond kijken.
 */
function traceRim(
  axis: Axis,
  edges: Float32Array,
  imageWidth: number,
  cx: number,
  run: [number, number],
): number {
  const middle = Math.round(run[0] + (run[1] - run[0]) * 0.55)
  let from = middle
  for (let y = Math.round(run[0] + (run[1] - run[0]) * 0.35); y <= middle; y++) {
    if ((axis.strength[y] ?? 0) > (axis.strength[from] ?? 0)) from = y
  }

  const maxGap = Math.round(MAX_GAP * axis.strength.length)
  let rim = from
  let contour = axis.halfWidth[from] ?? 0
  for (let y = from - 1; y >= 0 && rim - y <= maxGap; y--) {
    let best = 0
    let bestAt = contour
    for (let w = Math.max(2, contour - 2); w <= contour + 2; w++) {
      const row = y * imageWidth + cx
      const pair = Math.min(edges[row - w] ?? 0, edges[row + w] ?? 0)
      if (pair > best) {
        best = pair
        bestAt = w
      }
    }
    if (best < WEAK_EDGE) continue
    rim = y
    contour = bestAt
  }
  return rim
}

/** Zoekt een rechtopstaand, symmetrisch voorwerp in het midden van het beeld. */
export function detectGlass(
  frame: Frame,
  edges: Float32Array = verticalEdges(frame),
): GlassBox | null {
  const { width, height } = frame
  const best = bestAxis(edges, width, height)
  if (!best) return null
  const { axis, cx } = best

  const run = longestRun(axis.strength, Math.round(MAX_GAP * height))
  if (!run || run[1] - run[0] < MIN_GLASS_HEIGHT * height) return null
  const top = traceRim(axis, edges, width, cx, run)
  const bottom = extendDown(axis, run[1])
  if (bottom - top < MIN_GLASS_HEIGHT * height) return null

  const widths = [...axis.halfWidth.slice(top, bottom + 1)].sort((a, b) => a - b)
  const widest = widths[Math.floor(widths.length * 0.9)] ?? 0

  // Loop vanuit de bovenste helft naar beneden tot de kelk smal wordt.
  const middle = Math.round(top + (bottom - top) * 0.4)
  let bowlBottom = middle
  let narrow = 0
  for (let y = middle; y <= bottom; y++) {
    if ((axis.halfWidth[y] ?? 0) >= widest * BOWL_SHARE) {
      if (narrow > MAX_GAP * height) break
      bowlBottom = y
      narrow = 0
    } else {
      narrow += 1
    }
  }

  return {
    top: top / height,
    bottom: (bottom + 1) / height,
    cx: (cx + 0.5) / width,
    halfWidth: widest / width,
    bowlBottom: (bowlBottom + 1) / height,
  }
}

function averageLuma({ data }: Frame): number {
  let sum = 0
  for (let i = 0; i < data.length; i += 4) {
    sum +=
      0.299 * (data[i] ?? 0) + 0.587 * (data[i + 1] ?? 0) + 0.114 * (data[i + 2] ?? 0)
  }
  return sum / (data.length / 4)
}

function hintFor(box: GlassBox): Hint {
  const height = box.bottom - box.top
  const wanted = GUIDE.bottom - GUIDE.top
  if (Math.abs(box.cx - GUIDE.cx) > CENTER_TOLERANCE) return "center"
  if (height < wanted - 2 * EDGE_TOLERANCE) return "far"
  if (height > wanted + 2 * EDGE_TOLERANCE) return "close"
  const topOff = Math.abs(box.top - GUIDE.top) > EDGE_TOLERANCE
  const bottomOff = Math.abs(box.bottom - GUIDE.bottom) > EDGE_TOLERANCE
  return topOff || bottomOff ? "shift" : "ok"
}

/** Beoordeelt of een camerabeeld goed genoeg is om er een foto van te nemen. */
export function assessFrame(frame: Frame): Hint {
  if (averageLuma(frame) < DARKEST_LUMA) return "dark"
  const edges = verticalEdges(frame)
  if (isLeaning(edges, frame.width, frame.height)) return "tilt"
  const box = detectGlass(frame, edges)
  return box ? hintFor(box) : "none"
}

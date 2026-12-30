import { findEdges } from "./edges"
import type { Frame } from "./frame"
import { GUIDE } from "./guide"
import { findOutline, type Outline } from "./outline"
import { roundness, type View } from "./view"

export type Hint = "ok" | "dark" | "none" | "tilt" | "far" | "close" | "center" | "shift"

/** Ver genoeg zoeken om te kunnen zeggen of je dichter of verder moet. */
const LIVE = { span: 0.26, pull: 0.6, aside: 0.16 }
/** Zwakker dan dit is het rommel op de achtergrond, geen glas. */
const CLEAREST_CLUTTER = 33
const EDGE_TOLERANCE = 0.08
const CENTER_TOLERANCE = 0.08
const DARKEST_LUMA = 26
/** Hoeveel duidelijker de omtrek schuin moet zijn dan recht, voor we er iets van zeggen. */
const CLEARLY_TILTED = 1.08
const TILTS = [-11, 11]

function averageLuma({ data }: Frame): number {
  let sum = 0
  for (let i = 0; i < data.length; i += 4) {
    sum +=
      0.299 * (data[i] ?? 0) + 0.587 * (data[i + 1] ?? 0) + 0.114 * (data[i + 2] ?? 0)
  }
  return sum / (data.length / 4)
}

/** Was het net nog goed, dan mag het glas wat meer bewegen. Zo flikkert het groen niet. */
const ONCE_GOOD = 1.35

/** Vergelijkt het hoogste en het laagste punt dat je van het glas ziet met de strepen. */
function placeOf(
  glass: Outline,
  { width, height }: Frame,
  view: View,
  slack: number,
): Hint {
  const { cx, rim, base, halfWidths } = glass
  const bulge = (row: number) =>
    (halfWidths[row] ?? 0) * Math.abs(roundness(row / height, view))
  const top = (rim - bulge(rim)) / height
  const bottom = (base + bulge(base)) / height
  const wanted = GUIDE.bottom - GUIDE.top
  const tolerance = EDGE_TOLERANCE * slack
  const tall = bottom - top
  if (Math.abs((cx + 0.5) / width - GUIDE.cx) > CENTER_TOLERANCE * slack) return "center"
  if (tall < wanted - 2 * tolerance) return "far"
  if (tall > wanted + 2 * tolerance) return "close"
  const topOff = Math.abs(top - GUIDE.top) > tolerance
  const bottomOff = Math.abs(bottom - GUIDE.bottom) > tolerance
  return topOff || bottomOff ? "shift" : "ok"
}

/** Beoordeelt of een camerabeeld goed genoeg is om er een foto van te nemen. */
export function assessFrame(frame: Frame, view: View, { wasGood = false } = {}): Hint {
  if (averageLuma(frame) < DARKEST_LUMA) return "dark"
  const edges = findEdges(frame)
  const glass = findOutline(edges, view, LIVE)
  if (!glass || glass.score < CLEAREST_CLUTTER) return "none"
  const place = placeOf(glass, frame, view, wasGood ? ONCE_GOOD : 1)
  if (place !== "ok") return place
  const tilted = TILTS.some((tilt) => {
    const other = findOutline(edges, view, { ...LIVE, tilt, near: glass.cx })
    return other !== null && other.score > glass.score * CLEARLY_TILTED
  })
  return tilted ? "tilt" : "ok"
}

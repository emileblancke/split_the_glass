import type { GlassEdges } from "@/api/types"
import { findBeer } from "./beer"
import { findEdges } from "./edges"
import type { Frame } from "./frame"
import { GUIDE } from "./guide"
import { findOutline, frontRow } from "./outline"
import { photoRow, type View } from "./view"

interface PhotoReading extends GlassEdges {
  level: number | null
}

/** Op de foto stond de camera al goed, dus het glas staat dicht bij de strepen. */
const SEARCH = { span: 0.14, pull: 1.2, aside: 0.12 }

/** Halveert het beeld: snel genoeg om te zoeken, en met minder korrel. */
function halved({ width, height, data }: Frame): Frame {
  const small = { width: width >> 1, height: height >> 1 }
  const out = new Uint8ClampedArray(small.width * small.height * 4)
  for (let y = 0; y < small.height; y++) {
    for (let x = 0; x < small.width; x++) {
      const from = (2 * y * width + 2 * x) * 4
      const to = (y * small.width + x) * 4
      for (let c = 0; c < 4; c++) {
        const [a, b] = [from + c, from + width * 4 + c]
        const sum =
          (data[a] ?? 0) + (data[a + 4] ?? 0) + (data[b] ?? 0) + (data[b + 4] ?? 0)
        out[to + c] = sum / 4
      }
    }
  }
  return { ...small, data: out }
}

/**
 * Leest de rand, de bodem en het bier af, waar je ze op de voorkant van het glas ziet. Alle
 * drie liggen ze dan even ver van de camera, dus de verhouding klopt ook als je van boven
 * kijkt. De rijen horen bij de rechtgezette foto.
 *
 * Vindt de app het glas niet, dan zet de speler de strepen zelf juist.
 */
export function readPhoto(frame: Frame, view: View): PhotoReading {
  const small = halved(frame)
  const glass = findOutline(findEdges(small), view, SEARCH)
  if (!glass) return { top: GUIDE.top, bottom: GUIDE.bottom, level: null }
  const front = (row: number, half: number | undefined) =>
    photoRow(frontRow(row, half ?? 0, small.height, view), view)
  const top = front(glass.rim, glass.halfWidths[glass.rim + 1])
  const bottom = front(glass.base, glass.halfWidths[glass.base])
  const beer = findBeer(frame, glass, view)
  const level = beer === null ? null : (bottom - photoRow(beer, view)) / (bottom - top)
  return { top, bottom, level: level === null ? null : Math.min(1, Math.max(0, level)) }
}

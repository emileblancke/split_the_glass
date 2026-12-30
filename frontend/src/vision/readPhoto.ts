import { detectGlass, GUIDE } from "./detect"
import type { Frame } from "./frame"
import { measureLevel } from "./level"

export interface PhotoReading {
  /** Of de app het glas zelf vond. Anders moet de speler de strepen juist zetten. */
  found: boolean
  top: number
  bottom: number
  level: number | null
}

export function readPhoto(frame: Frame): PhotoReading {
  const box = detectGlass(frame)
  if (!box) return { found: false, top: GUIDE.top, bottom: GUIDE.bottom, level: null }
  const reading = measureLevel(frame, box)
  return { found: true, top: box.top, bottom: box.bottom, level: reading?.level ?? null }
}

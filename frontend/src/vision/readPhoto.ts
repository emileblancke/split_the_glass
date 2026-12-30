import type { GlassEdges } from "@/api/types"
import { detectGlass, GUIDE } from "./detect"
import type { Frame } from "./frame"
import { measureLevel } from "./level"

interface PhotoReading extends GlassEdges {
  level: number | null
}

/** Vindt de app het glas niet, dan zet de speler de strepen zelf juist. */
export function readPhoto(frame: Frame): PhotoReading {
  const box = detectGlass(frame)
  if (!box) return { top: GUIDE.top, bottom: GUIDE.bottom, level: null }
  return { top: box.top, bottom: box.bottom, level: measureLevel(frame, box) }
}

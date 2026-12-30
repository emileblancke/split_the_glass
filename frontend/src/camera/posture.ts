import type { Hint } from "@/vision/detect"

type Crooked = "sideways" | "pitched"

/** Hoe de gsm gehouden wordt, volgens de bewegingssensor. */
export type Posture = "unknown" | "level" | Crooked

/** Wat de speler moet doen: uit het camerabeeld, of uit de sensor erbij. */
export type Advice = Hint | Crooked | "glass"

interface Gravity {
  x: number
  y: number
  z: number
}

/** Vijf graden te hoog of te laag kijken verschuift het bier ongeveer 1%. */
const MAX_DEGREES = 5
/** Hoe snel de meting volgt. Lager is rustiger, zodat een schokje niet meetelt. */
const FOLLOW = 0.12

const degrees = (opposite: number, adjacent: number) =>
  (Math.atan2(Math.abs(opposite), Math.abs(adjacent)) * 180) / Math.PI

/** Leest de richting van de zwaartekracht en vertelt of de gsm recht staat. */
export function createPosture(): (measured: Gravity) => Posture {
  let calm: Gravity | null = null
  return (measured) => {
    const before = calm ?? measured
    calm = {
      x: before.x + (measured.x - before.x) * FOLLOW,
      y: before.y + (measured.y - before.y) * FOLLOW,
      z: before.z + (measured.z - before.z) * FOLLOW,
    }
    // De langste as wijst naar beneden, of je de gsm nu staand of liggend houdt.
    const across = Math.min(Math.abs(calm.x), Math.abs(calm.y))
    const down = Math.max(Math.abs(calm.x), Math.abs(calm.y))
    if (degrees(calm.z, Math.hypot(calm.x, calm.y)) > MAX_DEGREES) return "pitched"
    return degrees(across, down) > MAX_DEGREES ? "sideways" : "level"
  }
}

/** De sensor is zeker, dus zo mag je nooit een foto nemen. Het beeld kan zich vergissen. */
export const isCrooked = (held: Posture | Advice): held is Crooked =>
  held === "sideways" || held === "pitched"

/**
 * Staat de gsm recht en het glas in beeld niet, dan staat het glas zelf scheef.
 * Zonder sensor weten we niet welk van de twee het is.
 */
export function adviceFor(seen: Hint, posture: Posture): Advice {
  if (seen === "dark") return seen
  if (isCrooked(posture)) return posture
  return seen === "tilt" && posture === "level" ? "glass" : seen
}

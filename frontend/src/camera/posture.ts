import type { Hint } from "@/vision/detect"

type Crooked = "sideways" | "pitched"

/** Hoe de gsm gehouden wordt, volgens de bewegingssensor. */
export type Posture = "unknown" | "level" | Crooked

/** Hoe de gsm staat, en hoeveel graden de camera naar beneden kijkt. */
export interface Held {
  posture: Posture
  lean: number
}

/** Zonder sensor nemen we aan dat de gsm rechtop staat. */
export const UNKNOWN: Held = { posture: "unknown", lean: 0 }

/** Wat de speler moet doen: uit het camerabeeld, of uit de sensor erbij. */
export type Advice = Hint | Crooked | "glass"

interface Gravity {
  x: number
  y: number
  z: number
}

/** Zoveel mag de gsm opzij kantelen. */
const MAX_DEGREES = 5
/**
 * De lens zit bovenaan de gsm, dus een glas op tafel past alleen tussen de strepen als
 * je wat naar beneden kijkt: 10 tot 30 graden. De foto wordt daarvoor rechtgezet, en tot
 * hier blijft de fout onder 2%.
 */
const MAX_LEAN = 30
/** Hoe snel de meting volgt. Lager is rustiger, zodat een schokje niet meetelt. */
const FOLLOW = 0.12

const degrees = (opposite: number, adjacent: number) =>
  (Math.atan2(Math.abs(opposite), Math.abs(adjacent)) * 180) / Math.PI

/** Leest de richting van de zwaartekracht en vertelt hoe de gsm staat. */
export function createPosture(): (measured: Gravity) => Held {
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
    const pitch = degrees(calm.z, Math.hypot(calm.x, calm.y))
    // Een iPhone geeft alle richtingen omgekeerd, dus vergelijken we met de y-as.
    const lean = Math.sign(calm.z * calm.y) * pitch
    // Op zijn kant zit de lens laag genoeg om recht vooruit te kijken.
    const standing = Math.abs(calm.y) >= Math.abs(calm.x)
    if (pitch > (standing ? MAX_LEAN : MAX_DEGREES)) return { posture: "pitched", lean }
    if (degrees(across, down) > MAX_DEGREES) return { posture: "sideways", lean }
    return { posture: "level", lean: standing ? lean : 0 }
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

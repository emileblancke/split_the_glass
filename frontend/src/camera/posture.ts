import type { Hint } from "@/vision/detect"

type Crooked = "sideways" | "pitched"

/** Hoe de gsm gehouden wordt, volgens de bewegingssensor. */
export type Posture = "unknown" | "level" | Crooked

/** Hoe de gsm staat. */
export interface Held {
  posture: Posture
  /** Zoveel graden kijkt de camera naar beneden. */
  lean: number
  /** Zoveel graden helt alles in beeld naar rechts, omdat de gsm opzij hangt. */
  roll: number
}

/** Zonder sensor nemen we aan dat de gsm rechtop staat. */
export const UNKNOWN: Held = { posture: "unknown", lean: 0, roll: 0 }

/** Wat de speler moet doen: uit het camerabeeld, of uit de sensor erbij. */
export type Advice = Hint | Crooked | "glass"

interface Gravity {
  x: number
  y: number
  z: number
}

/** Zoveel mag de gsm opzij hangen. Dat draaien we zelf weer recht. */
const MAX_ROLL = 10
/** Op zijn kant zetten we niets recht, dus dan zijn we strenger. */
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
    // Een iPhone geeft alle richtingen omgekeerd, dus vergelijken we met de y-as.
    const up = Math.sign(calm.y) || 1
    const pitch = degrees(calm.z, Math.hypot(calm.x, calm.y))
    if (Math.abs(calm.y) < Math.abs(calm.x)) {
      // Op zijn kant zit de lens laag genoeg om recht vooruit te kijken.
      const sideways = degrees(calm.y, calm.x) > MAX_DEGREES
      const crooked = pitch > MAX_DEGREES ? "pitched" : sideways ? "sideways" : null
      return { posture: crooked ?? "level", lean: 0, roll: 0 }
    }
    const lean = Math.sign(calm.z * calm.y) * pitch
    const roll = Math.sign(calm.x * up) * degrees(calm.x, calm.y)
    if (pitch > MAX_LEAN) return { posture: "pitched", lean, roll }
    if (Math.abs(roll) > MAX_ROLL) return { posture: "sideways", lean, roll }
    return { posture: "level", lean, roll }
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

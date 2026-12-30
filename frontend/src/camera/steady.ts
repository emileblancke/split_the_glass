import type { Advice } from "./posture"

const FRAMES_NEEDED = 3
/** Een scheef glas zie je minder zeker, dus dat moet een seconde zo blijven. */
const FRAMES_IF_CROOKED = 8

/** Laat een aanwijzing pas veranderen als ze een paar beelden na elkaar gelijk blijft. */
export function createSteadyAdvice(): (next: Advice) => Advice {
  let shown: Advice | null = null
  let candidate: Advice | null = null
  let count = 0
  return (next) => {
    count = next === candidate ? count + 1 : 1
    candidate = next
    if (shown === null) shown = next === "ok" ? "none" : next
    const crooked = next === "glass" || next === "tilt"
    if (count >= (crooked ? FRAMES_IF_CROOKED : FRAMES_NEEDED)) shown = next
    return shown
  }
}

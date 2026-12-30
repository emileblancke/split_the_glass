const FRAMES_NEEDED = 3

/** Laat een aanwijzing pas veranderen als ze een paar beelden na elkaar gelijk blijft. */
export function createSteadyHint<Hint extends string>(): (
  next: Hint | "ok" | "none",
) => Hint | "ok" | "none" {
  let shown: Hint | "ok" | "none" | null = null
  let candidate: Hint | "ok" | "none" | null = null
  let count = 0
  return (next) => {
    count = next === candidate ? count + 1 : 1
    candidate = next
    if (shown === null) shown = next === "ok" ? "none" : next
    if (count >= FRAMES_NEEDED) shown = next
    return shown
  }
}

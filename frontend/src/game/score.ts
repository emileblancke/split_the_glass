/** Hoogtes zijn fracties van het glas: 0 is de bodem, 1 is de rand. */
export interface Heights {
  line: number
  level: number
}

const POINTS_PER_PERCENT = 5

export function scoreFor({ line, level }: Heights): number {
  const percentOff = Math.abs(line - level) * 100
  const score = Math.max(0, 100 - percentOff * POINTS_PER_PERCENT)
  return Math.round(score * 10) / 10
}

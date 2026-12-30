export interface ScoredSplit {
  id: string
  user_id: string
  brand: string
  line: number
  level: number
  score: number
  created_at: string
}

export interface LeaderboardEntry {
  user_id: string
  score: number
  rank: number
}

/** Met de split erbij waarmee iemand hier staat. */
export interface BrandEntry extends LeaderboardEntry {
  split_id: string
  line: number
  level: number
}

export interface TotalEntry extends LeaderboardEntry {
  brands_played: number
}

export interface Leaderboard {
  brands: { brand: string; entries: BrandEntry[] }[]
  total: TotalEntry[]
}

function rank<T extends { score: number }>(sorted: T[]): (T & { rank: number })[] {
  let place = 0
  return sorted.map((entry, index) => {
    if (index === 0 || entry.score !== sorted[index - 1]?.score) place = index + 1
    return { ...entry, rank: place }
  })
}

export function buildLeaderboard(splits: ScoredSplit[]): Leaderboard {
  const bestByBrand = new Map<string, Map<string, ScoredSplit>>()
  const oldestFirst = [...splits].sort((a, b) => a.created_at.localeCompare(b.created_at))

  for (const split of oldestFirst) {
    const best = bestByBrand.get(split.brand) ?? new Map<string, ScoredSplit>()
    bestByBrand.set(split.brand, best)
    const current = best.get(split.user_id)
    if (!current || split.score > current.score) best.set(split.user_id, split)
  }

  const totals = new Map<
    string,
    { user_id: string; tenths: number; brands_played: number }
  >()
  const brands = [...bestByBrand].map(([brand, best]) => {
    const sorted = [...best.values()].sort(
      (a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at),
    )
    for (const { user_id, score } of sorted) {
      const total = totals.get(user_id) ?? { user_id, tenths: 0, brands_played: 0 }
      total.tenths += Math.round(score * 10)
      total.brands_played += 1
      totals.set(user_id, total)
    }
    return {
      brand,
      entries: rank(
        sorted.map(({ id, user_id, score, line, level }) => ({
          user_id,
          score,
          split_id: id,
          line,
          level,
        })),
      ),
    }
  })

  const total = [...totals.values()]
    .sort((a, b) => b.tenths - a.tenths)
    .map(({ user_id, tenths, brands_played }) => ({
      user_id,
      score: tenths / 10,
      brands_played,
    }))

  return { brands, total: rank(total) }
}

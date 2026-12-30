import { describe, expect, it } from "vitest"
import { buildLeaderboard } from "./leaderboard"

const split = (
  user_id: string,
  brand: string,
  score: number,
  created_at = "2026-12-01",
) => ({
  user_id,
  brand,
  score,
  created_at,
  id: `${user_id}-${brand}-${score}`,
  line: 0.6,
  level: 0.5,
})

describe("buildLeaderboard", () => {
  it("telt per merk alleen de beste score van elke speler", () => {
    const { brands } = buildLeaderboard([
      split("an", "Jupiler", 40),
      split("an", "Jupiler", 90),
      split("bo", "Jupiler", 70),
    ])
    expect(brands).toEqual([
      {
        brand: "Jupiler",
        entries: [
          {
            user_id: "an",
            score: 90,
            rank: 1,
            split_id: "an-Jupiler-90",
            line: 0.6,
            level: 0.5,
          },
          {
            user_id: "bo",
            score: 70,
            rank: 2,
            split_id: "bo-Jupiler-70",
            line: 0.6,
            level: 0.5,
          },
        ],
      },
    ])
  })
  it("maakt het totaal als som van de beste scores per merk", () => {
    const { total } = buildLeaderboard([
      split("an", "Jupiler", 90),
      split("bo", "Jupiler", 70),
      split("bo", "Stella", 60.5),
    ])
    expect(total).toEqual([
      { user_id: "bo", score: 130.5, rank: 1, brands_played: 2 },
      { user_id: "an", score: 90, rank: 2, brands_played: 1 },
    ])
  })
  it("geeft gelijke scores dezelfde plaats en slaat de volgende over", () => {
    const { brands } = buildLeaderboard([
      split("an", "Stella", 80),
      split("bo", "Stella", 80),
      split("cas", "Stella", 50),
    ])
    expect(brands[0]?.entries.map((e) => e.rank)).toEqual([1, 1, 3])
  })
  it("zet bij gelijke score eerst wie die het vroegst haalde", () => {
    const { brands } = buildLeaderboard([
      split("an", "Stella", 80, "2026-12-05"),
      split("bo", "Stella", 80, "2026-12-02"),
    ])
    expect(brands[0]?.entries.map((e) => e.user_id)).toEqual(["bo", "an"])
  })
  it("telt decimalen op zonder afrondingsfout", () => {
    const { total } = buildLeaderboard([split("an", "A", 0.1), split("an", "B", 0.2)])
    expect(total[0]?.score).toBe(0.3)
  })
  it("is leeg zonder splits", () => {
    expect(buildLeaderboard([])).toEqual({ brands: [], total: [] })
  })
})

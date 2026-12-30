import { describe, expect, it } from "vitest"
import { detectGlass } from "./detect"
import { measureLevel } from "./level"
import { AMBER, LAGER, renderGlass, STOUT, type SyntheticGlass } from "./synthetic"

const measure = (options: SyntheticGlass) => {
  const frame = renderGlass({ width: 240, height: 320, noise: 8, ...options })
  const box = detectGlass(frame)
  return box ? measureLevel(frame, box) : null
}

describe("measureLevel", () => {
  for (const shape of ["pint", "chalice", "tulip"] as const) {
    for (const [name, beer] of Object.entries({ LAGER, STOUT, AMBER })) {
      it(`meet ${name} in een ${shape} op 2% nauwkeurig`, () => {
        for (const level of [0.45, 0.6, 0.75]) {
          const found = measure({ shape, beer, level })
          expect(found, `niveau ${level}`).not.toBeNull()
          expect(Math.abs((found?.level ?? 0) - level), `niveau ${level}`).toBeLessThan(
            0.02,
          )
        }
      })
    }
  }
  it("neemt de grens tussen bier en schuim, niet de bovenkant van het schuim", () => {
    const found = measure({ beer: STOUT, level: 0.55, foam: 0.15 })
    expect(Math.abs((found?.level ?? 0) - 0.55)).toBeLessThan(0.02)
  })
  it("meet ook zonder schuim", () => {
    const found = measure({ level: 0.55, foam: 0 })
    expect(Math.abs((found?.level ?? 0) - 0.55)).toBeLessThan(0.02)
  })
  it("meet voor een lichte achtergrond", () => {
    const found = measure({ level: 0.55, background: [205, 200, 190] })
    expect(Math.abs((found?.level ?? 0) - 0.55)).toBeLessThan(0.02)
  })
  it("geeft niets terug als het glas leeg is", () => {
    expect(measure({ level: 0, foam: 0 })).toBeNull()
  })
})

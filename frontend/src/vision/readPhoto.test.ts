import { describe, expect, it } from "vitest"
import { GUIDE } from "./guide"
import { readPhoto } from "./readPhoto"
import { renderScene, type Scene } from "./scene"
import { AMBER, FLAT, LAGER, renderGlass, STOUT, tilted } from "./synthetic"

const FOCAL = 1.05
const seen = (options: Omit<Scene, "view"> = {}, lean = 15, turned = 0) => {
  const view = { lean, focal: FOCAL }
  return readPhoto(tilted(renderScene({ ...options, view }), turned), view)
}
const near = (found: number | null, wanted: number, off: number, what = "") =>
  expect(Math.abs((found ?? 9) - wanted), `${what}: ${found}`).toBeLessThan(off)

describe("readPhoto", () => {
  for (const shape of ["pint", "chalice", "tulip"] as const) {
    for (const [name, beer] of Object.entries({ LAGER, STOUT, AMBER })) {
      it(`leest een ${shape} met ${name}`, () => {
        for (const level of [0.6, 0.75]) {
          const reading = seen({ shape, beer, level })
          near(reading.top, GUIDE.top, 0.02, "rand")
          near(reading.bottom, GUIDE.bottom, 0.03, "bodem")
          near(reading.level, level, 0.035, `niveau ${level}`)
        }
      })
    }
  }
  it.each([-5, 0, 10, 20, 30])("leest even juist met de gsm op %i graden", (lean) => {
    for (const beer of [LAGER, STOUT, AMBER]) {
      for (const level of [0.45, 0.6, 0.75]) {
        const reading = seen({ beer, level }, lean)
        near(reading.top, GUIDE.top, 0.02, "rand")
        near(reading.bottom, GUIDE.bottom, 0.03, "bodem")
        near(reading.level, level, 0.045, `niveau ${level}`)
      }
    }
  })
  it("neemt een bierkaartje niet mee als bodem", () => {
    near(seen({ coaster: true }).bottom, GUIDE.bottom, 0.025, "bodem")
  })
  it("neemt de grens tussen bier en schuim, niet de bovenkant van het schuim", () => {
    for (const beer of [LAGER, STOUT, AMBER])
      near(seen({ beer, level: 0.5, foam: 0.25 }).level, 0.5, 0.03)
  })
  it("meet ook zonder schuim", () => {
    for (const beer of [STOUT, AMBER])
      near(seen({ beer, level: 0.55, foam: 0 }).level, 0.55, 0.03)
  })
  it("meet nog altijd goed als de foto een paar graden scheef is", () => {
    for (const turned of [-3, 3]) near(seen({ level: 0.6 }, 15, turned).level, 0.6, 0.035)
  })
  it("valt terug op de strepen van het scherm als er geen glas te zien is", () => {
    const empty = renderGlass({ width: 240, height: 320, halfWidth: 0, noise: 8 })
    expect(readPhoto(empty, FLAT)).toEqual({
      top: GUIDE.top,
      bottom: GUIDE.bottom,
      level: null,
    })
  })
})

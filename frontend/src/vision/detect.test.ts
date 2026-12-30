import { describe, expect, it } from "vitest"
import { assessFrame as assess } from "./detect"
import type { Frame } from "./frame"
import { GUIDE } from "./guide"
import { renderScene } from "./scene"
import { AMBER, FLAT, LAGER, renderGlass, STOUT, tilted } from "./synthetic"

const assessFrame = (frame: Frame) => assess(frame, FLAT)
const LIVE = { width: 120, height: 160 }

describe("assessFrame", () => {
  it("is groen als het glas tussen de strepen staat", () => {
    expect(assessFrame(renderGlass({ noise: 6 }))).toBe("ok")
  })
  for (const [name, beer] of Object.entries({ LAGER, STOUT, AMBER })) {
    it(`is groen op een druk café met ${name}`, () => {
      for (const seed of [1, 2, 3, 4, 5]) {
        const frame = renderGlass({ beer, clutter: true, noise: 8, seed })
        expect(assessFrame(frame), `seed ${seed}`).toBe("ok")
      }
    })
  }
  it("zegt dat het te donker is", () => {
    expect(assessFrame(renderGlass({ brightness: 0.15 }))).toBe("dark")
  })
  it("ziet dat er geen glas staat", () => {
    expect(assessFrame(renderGlass({ halfWidth: 0 }))).toBe("none")
  })
  it("vraagt om dichterbij te komen", () => {
    expect(assessFrame(renderGlass({ top: 0.36, bottom: 0.7, halfWidth: 0.12 }))).toBe(
      "far",
    )
  })
  it("vraagt om verder weg te gaan", () => {
    expect(assessFrame(renderGlass({ top: 0.03, bottom: 0.97, halfWidth: 0.32 }))).toBe(
      "close",
    )
  })
  it("vraagt om het glas in het midden te zetten", () => {
    expect(assessFrame(renderGlass({ cx: 0.62 }))).toBe("center")
  })
  it("vraagt om de rand en de bodem op de strepen te zetten", () => {
    expect(assessFrame(renderGlass({ top: 0.26, bottom: 0.96 }))).toBe("shift")
  })
  const SHAPES = ["pint", "chalice", "tulip"] as const
  const BEERS = [LAGER, STOUT, AMBER]
  const looks = [0, 12, 25].flatMap((lean) =>
    BEERS.map((beer) => ({ beer, view: { lean, focal: 1.05 } })),
  )
  for (const shape of SHAPES) {
    const turned = (degrees: number) =>
      looks.map(({ beer, view }) =>
        assess(tilted(renderScene({ ...LIVE, shape, beer, view }), degrees), view),
      )
    it(`is groen als je van boven naar een ${shape} kijkt`, () => {
      expect(new Set(turned(0))).toEqual(new Set(["ok"]))
    })
    it(`zeurt niet over een ${shape} die bijna recht staat`, () => {
      for (const degrees of [-5, -3, 3, 5])
        expect(turned(degrees), `${degrees} graden`).not.toContain("tilt")
    })
    it(`laat een ${shape} die echt scheef staat zelden door`, () => {
      const hints = [-15, 15].flatMap(turned)
      expect(hints.filter((hint) => hint === "ok").length).toBeLessThanOrEqual(3)
    })
  }
  it("blijft groen als het glas na een goed beeld een beetje verschuift", () => {
    const moved = renderGlass({ top: 0.255, bottom: 0.955, noise: 6 })
    expect(assess(moved, FLAT)).toBe("shift")
    expect(assess(moved, FLAT, { wasGood: true })).toBe("ok")
  })
  it("noemt een recht glas op een druk café bijna nooit scheef", () => {
    const hints = SHAPES.flatMap((shape) =>
      Array.from({ length: 12 }, (_, seed) =>
        assessFrame(renderGlass({ shape, clutter: true, noise: 8, seed })),
      ),
    )
    expect(hints.filter((hint) => hint === "tilt").length).toBeLessThanOrEqual(1)
  })
  it("heeft strepen die in het beeld passen", () => {
    expect(GUIDE.top).toBeGreaterThan(0.1)
    expect(GUIDE.bottom).toBeLessThan(0.9)
  })
})

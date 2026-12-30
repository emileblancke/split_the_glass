import { describe, expect, it } from "vitest"
import { assessFrame, detectGlass, GUIDE } from "./detect"
import { AMBER, LAGER, renderGlass, STOUT, tilted } from "./synthetic"

describe("detectGlass", () => {
  for (const shape of ["pint", "chalice", "tulip"] as const) {
    it(`vindt de rand en de bodem van een ${shape}`, () => {
      const box = detectGlass(renderGlass({ shape, noise: 6 }))
      expect(box?.top).toBeCloseTo(0.16, 1)
      expect(Math.abs((box?.top ?? 0) - 0.16)).toBeLessThan(0.02)
      expect(Math.abs((box?.bottom ?? 0) - 0.86)).toBeLessThan(0.02)
      expect(Math.abs((box?.cx ?? 0) - 0.5)).toBeLessThan(0.02)
    })
  }
  it("vindt geen glas op een lege tafel", () => {
    expect(detectGlass(renderGlass({ halfWidth: 0, noise: 6 }))).toBeNull()
  })
  it("vindt geen glas in een rommelige achtergrond alleen", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const frame = renderGlass({ halfWidth: 0, clutter: true, noise: 6, seed })
      expect(assessFrame(frame).hint, `seed ${seed}`).not.toBe("ok")
    }
  })
})

describe("assessFrame", () => {
  it("is groen als het glas tussen de strepen staat", () => {
    expect(assessFrame(renderGlass({ noise: 6 })).hint).toBe("ok")
  })
  for (const [name, beer] of Object.entries({ LAGER, STOUT, AMBER })) {
    it(`is groen op een druk café met ${name}`, () => {
      for (const seed of [1, 2, 3, 4, 5]) {
        const frame = renderGlass({ beer, clutter: true, noise: 8, seed })
        expect(assessFrame(frame).hint, `seed ${seed}`).toBe("ok")
      }
    })
  }
  it("zegt dat het te donker is", () => {
    expect(assessFrame(renderGlass({ brightness: 0.15 })).hint).toBe("dark")
  })
  it("ziet dat er geen glas staat", () => {
    expect(assessFrame(renderGlass({ halfWidth: 0 })).hint).toBe("none")
  })
  it("vraagt om dichterbij te komen", () => {
    expect(
      assessFrame(renderGlass({ top: 0.36, bottom: 0.7, halfWidth: 0.12 })).hint,
    ).toBe("far")
  })
  it("vraagt om verder weg te gaan", () => {
    expect(
      assessFrame(renderGlass({ top: 0.03, bottom: 0.97, halfWidth: 0.32 })).hint,
    ).toBe("close")
  })
  it("vraagt om het glas in het midden te zetten", () => {
    expect(assessFrame(renderGlass({ cx: 0.62 })).hint).toBe("center")
  })
  it("vraagt om de rand en de bodem op de strepen te zetten", () => {
    expect(assessFrame(renderGlass({ top: 0.26, bottom: 0.96 })).hint).toBe("shift")
  })
  const SHAPES = ["pint", "chalice", "tulip"] as const
  const BEERS = [LAGER, STOUT, AMBER]
  for (const shape of SHAPES) {
    it(`ziet dat de gsm of het glas scheef staat bij een ${shape}`, () => {
      for (const beer of BEERS) {
        for (const degrees of [-14, -10, -8, 8, 10, 14]) {
          const phone = tilted(renderGlass({ shape, beer, noise: 8 }), degrees)
          expect(assessFrame(phone).hint, `gsm ${degrees} graden`).toBe("tilt")
          const glass = renderGlass({ shape, beer, noise: 8, lean: degrees })
          expect(assessFrame(glass).hint, `glas ${degrees} graden`).toBe("tilt")
        }
      }
    })
    it(`blijft groen als een ${shape} bijna recht staat`, () => {
      for (const beer of BEERS) {
        for (const degrees of [-2, 0, 2]) {
          const scene = tilted(renderGlass({ shape, beer, noise: 8 }), degrees)
          expect(assessFrame(scene).hint, `${degrees} graden`).toBe("ok")
        }
      }
    })
  }
  it("laat een scheef glas ook op een druk café zelden door", () => {
    const hints = SHAPES.flatMap((shape) =>
      [1, 2, 3, 4, 5, 6, 7, 8].flatMap((seed) =>
        [-10, 10].map((lean) => {
          const busy = { shape, clutter: true, noise: 8, seed }
          return {
            leaning: assessFrame(renderGlass({ ...busy, lean })).hint,
            upright: assessFrame(renderGlass(busy)).hint,
          }
        }),
      ),
    )
    const share = (wrong: number) => wrong / hints.length
    expect(share(hints.filter((h) => h.leaning === "ok").length)).toBeLessThan(0.15)
    expect(share(hints.filter((h) => h.upright === "tilt").length)).toBeLessThan(0.05)
  })
  it("heeft strepen die in het beeld passen", () => {
    expect(GUIDE.top).toBeGreaterThan(0.1)
    expect(GUIDE.bottom).toBeLessThan(0.9)
  })
})

import { expect, it } from "vitest"
import { GUIDE } from "./detect"
import { readPhoto } from "./readPhoto"
import { renderGlass } from "./synthetic"

it("leest de rand, de bodem en het niveau van een goede foto", () => {
  const reading = readPhoto(
    renderGlass({ width: 240, height: 320, level: 0.55, noise: 6 }),
  )
  expect(reading.found).toBe(true)
  expect(reading.top).toBeCloseTo(0.16, 1)
  expect(reading.level).toBeCloseTo(0.55, 1)
})
it("valt terug op de strepen van het scherm als er geen glas te zien is", () => {
  const reading = readPhoto(renderGlass({ width: 240, height: 320, halfWidth: 0 }))
  expect(reading).toEqual({
    found: false,
    top: GUIDE.top,
    bottom: GUIDE.bottom,
    level: null,
  })
})

import { describe, expect, it } from "vitest"
import { photoRow, roundness, uprightRow } from "./view"

const rad = (degrees: number) => (degrees * Math.PI) / 180
const FOCAL = 1.05

/** Op welke rij een camera die zo leunt een punt op deze hoogte ziet, in meter. */
function seenAt(height: number, lens: number, distance: number, lean: number) {
  const down = Math.atan((lens - height) / distance)
  return 0.5 + FOCAL * Math.tan(down - rad(lean))
}

describe("uprightRow", () => {
  it("laat een foto van een rechte gsm zoals ze is", () => {
    for (const row of [0, 0.16, 0.5, 0.86, 1])
      expect(uprightRow(row, { lean: 0, focal: FOCAL })).toBeCloseTo(row)
  })
  it("houdt de strepen op hun plaats", () => {
    expect(uprightRow(0.16, { lean: 25, focal: FOCAL })).toBeCloseTo(0.16)
    expect(uprightRow(0.86, { lean: 25, focal: FOCAL })).toBeCloseTo(0.86)
  })
  it.each([
    { glass: 0.15, lens: 0.13, distance: 0.2, lean: 11 },
    { glass: 0.15, lens: 0.16, distance: 0.19, lean: 20 },
    { glass: 0.18, lens: 0.23, distance: 0.21, lean: 29 },
    { glass: 0.21, lens: 0.09, distance: 0.3, lean: -4 },
  ])("meet 60% bier als 60%, ook als de gsm $lean graden leunt", (scene) => {
    const { glass, lens, distance, lean } = scene
    const view = { lean, focal: FOCAL }
    const row = (height: number) => photoRow(seenAt(height, lens, distance, lean), view)
    const [rim, beer, bottom] = [row(glass), row(0.6 * glass), row(0)]
    expect((bottom - beer) / (bottom - rim)).toBeCloseTo(0.6, 3)
  })
  it("vraagt nooit een rij buiten het beeld", () => {
    expect(uprightRow(0, { lean: 30, focal: FOCAL })).toBeGreaterThanOrEqual(0)
    expect(uprightRow(1, { lean: -30, focal: FOCAL })).toBeLessThanOrEqual(1)
  })
  it("is de omgekeerde weg van photoRow", () => {
    const view = { lean: 22, focal: FOCAL }
    for (const row of [0.16, 0.4, 0.7, 0.86])
      expect(photoRow(uprightRow(row, view), view)).toBeCloseTo(row)
  })
})

describe("roundness", () => {
  it("ziet de rand als een streep op ooghoogte", () => {
    expect(roundness(0.5, { lean: 0, focal: FOCAL })).toBeCloseTo(0)
  })
  it("ziet de rand ronder hoe meer je van boven kijkt", () => {
    expect(roundness(0.5, { lean: 30, focal: FOCAL })).toBeCloseTo(0.5)
    expect(roundness(0.5, { lean: 90, focal: FOCAL })).toBeCloseTo(1)
  })
})

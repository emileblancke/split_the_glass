import { describe, expect, it } from "vitest"
import { scoreFor } from "./score"

describe("scoreFor", () => {
  it("geeft 100 precies op de lijn", () => {
    expect(scoreFor({ line: 0.6, level: 0.6 })).toBe(100)
  })
  it("trekt 5 punten af per procent glashoogte ernaast", () => {
    expect(scoreFor({ line: 0.6, level: 0.57 })).toBe(85)
  })
  it("straft te veel en te weinig drinken even hard", () => {
    expect(scoreFor({ line: 0.6, level: 0.63 })).toBe(85)
  })
  it("rondt af op één decimaal", () => {
    expect(scoreFor({ line: 0.6, level: 0.5877 })).toBe(93.9)
  })
  it("zakt nooit onder nul", () => {
    expect(scoreFor({ line: 0.9, level: 0.1 })).toBe(0)
  })
})

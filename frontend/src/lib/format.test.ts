import { describe, expect, it } from "vitest"
import { formatAgo, formatMiss, formatScore } from "./format"

it("schrijft een score met een komma", () => {
  expect(formatScore(92.5)).toBe("92,5")
  expect(formatScore(100)).toBe("100")
})

describe("formatMiss", () => {
  it("zegt dat je te veel dronk als het bier onder de lijn staat", () => {
    expect(formatMiss({ line: 0.6, level: 0.572 })).toBe("2,8% te veel gedronken")
  })
  it("zegt dat je te weinig dronk als het bier boven de lijn staat", () => {
    expect(formatMiss({ line: 0.6, level: 0.65 })).toBe("5% te weinig gedronken")
  })
  it("herkent een voltreffer", () => {
    expect(formatMiss({ line: 0.6, level: 0.6004 })).toBe("Precies op de lijn")
  })
})

describe("formatAgo", () => {
  const now = new Date("2026-12-30T20:00:00Z")
  it.each([
    ["2026-12-30T19:59:40Z", "zonet"],
    ["2026-12-30T19:48:00Z", "12 minuten geleden"],
    ["2026-12-30T17:00:00Z", "3 uur geleden"],
    ["2026-12-28T20:00:00Z", "2 dagen geleden"],
    ["2026-12-29T20:00:00Z", "1 dag geleden"],
  ])("%s is %s", (date, text) => {
    expect(formatAgo(date, now)).toBe(text)
  })
})

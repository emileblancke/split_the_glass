import { expect, it } from "vitest"
import { createSteadyAdvice } from "./steady"

const run = (hints: Parameters<ReturnType<typeof createSteadyAdvice>>[0][]) => {
  const steady = createSteadyAdvice()
  return hints.map(steady)
}

it("wordt pas groen na drie goede beelden na elkaar", () => {
  expect(run(["none", "ok", "ok", "ok"])).toEqual(["none", "none", "none", "ok"])
})
it("blijft groen bij één slecht beeld", () => {
  expect(run(["ok", "ok", "ok", "far", "ok"]).slice(2)).toEqual(["ok", "ok", "ok"])
})
it("wordt weer rood als het beeld slecht blijft", () => {
  expect(run(["ok", "ok", "ok", "far", "far", "far"]).at(-1)).toBe("far")
})
it("flikkert niet tussen twee aanwijzingen", () => {
  expect(run(["none", "far", "none", "far", "none"])).toEqual(Array(5).fill("none"))
})

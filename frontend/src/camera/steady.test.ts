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
it("noemt een glas pas scheef als het een hele seconde zo blijft", () => {
  const good = ["ok", "ok", "ok"] as const
  expect(run([...good, ...Array(7).fill("glass")]).at(-1)).toBe("ok")
  expect(run([...good, ...Array(8).fill("glass")]).at(-1)).toBe("glass")
  expect(run([...good, ...Array(7).fill("tilt")]).at(-1)).toBe("ok")
})

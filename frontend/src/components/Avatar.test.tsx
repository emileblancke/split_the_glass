import { expect, it } from "vitest"
import { initials } from "./Avatar"

it("neemt de eerste letter van een voornaam", () => {
  expect(initials("jonas")).toBe("J")
})
it("neemt de eerste en de laatste naam", () => {
  expect(initials("Jan Van den Broeck")).toBe("JB")
})
it("kan een lege naam aan", () => {
  expect(initials("  ")).toBe("?")
})

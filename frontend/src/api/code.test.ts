import { expect, it } from "vitest"
import { formatCode, normalizeCode } from "./code"

it("aanvaardt een ID met kleine letters, spaties of zonder streepje", () => {
  expect(normalizeCode(" k7qm 3xrt ")).toBe("K7QM3XRT")
  expect(normalizeCode("K7QM-3XRT")).toBe("K7QM3XRT")
})
it("haalt het ID uit een geplakte vriendenlink", () => {
  expect(normalizeCode("https://split.example/vriend/K7QM3XRT")).toBe("K7QM3XRT")
})
it("toont een ID in twee groepjes van vier", () => {
  expect(formatCode("K7QM3XRT")).toBe("K7QM-3XRT")
})

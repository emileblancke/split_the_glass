import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterEach } from "vitest"

// jsdom kan geen adres maken voor een foto in het geheugen.
URL.createObjectURL = () => "blob:foto"
URL.revokeObjectURL = () => {}

afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
})

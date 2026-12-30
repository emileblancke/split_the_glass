import { fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { expect, it, vi } from "vitest"
import { PhotoLines, type PhotoLinesValue } from "./PhotoLines"

function Harness({ initial }: { initial: PhotoLinesValue }) {
  const [value, setValue] = useState(initial)
  return <PhotoLines photo={new Blob()} kind="line" value={value} onChange={setValue} />
}

const start = { top: 0.1, bottom: 0.9, mark: 0.5 }
const slider = (name: string) => screen.getByRole("slider", { name })

it("verschuift de lijn met de pijltjestoetsen", () => {
  render(<Harness initial={start} />)
  fireEvent.keyDown(slider("Split-lijn"), { key: "ArrowUp" })
  expect(slider("Split-lijn")).toHaveAttribute("aria-valuetext", "50,5% van het glas")
})
it("houdt de lijn tussen de bodem en de rand", () => {
  render(<Harness initial={{ ...start, mark: 0.99 }} />)
  for (let i = 0; i < 9; i++) fireEvent.keyDown(slider("Split-lijn"), { key: "ArrowUp" })
  expect(slider("Split-lijn")).toHaveAttribute("aria-valuetext", "100% van het glas")
})
it("houdt de rand boven de bodem", () => {
  render(<Harness initial={{ top: 0.6, bottom: 0.72, mark: 0.5 }} />)
  for (let i = 0; i < 20; i++) fireEvent.keyDown(slider("Rand"), { key: "ArrowDown" })
  expect(Number(slider("Rand").getAttribute("aria-valuenow"))).toBeGreaterThanOrEqual(38)
})
it("meldt niets als de lijn niet verder kan", () => {
  const onChange = vi.fn()
  const value = { ...start, mark: 1 }
  render(<PhotoLines photo={new Blob()} kind="level" value={value} onChange={onChange} />)
  fireEvent.keyDown(slider("Bier"), { key: "ArrowUp" })
  expect(onChange).not.toHaveBeenCalled()
})

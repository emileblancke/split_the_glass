import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { Camera } from "./Camera"

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue()
  vi.stubGlobal("navigator", {
    ...navigator,
    userAgent: navigator.userAgent,
    mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) },
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it("laat je pas een foto nemen nadat je over de waterpas gekozen hebt", async () => {
  const requestPermission = vi
    .fn()
    .mockRejectedValueOnce(new DOMException("geen tik", "NotAllowedError"))
    .mockResolvedValue("denied")
  vi.stubGlobal("DeviceMotionEvent", { requestPermission })
  render(<Camera onPhoto={() => {}} />)

  const button = await screen.findByRole("button", { name: "Waterpas aanzetten" })
  expect(screen.getByRole("status")).toHaveTextContent("Zet eerst de waterpas aan")
  expect(screen.getByRole("button", { name: "Foto nemen" })).toBeDisabled()

  await userEvent.click(button)
  expect(screen.queryByRole("button", { name: "Waterpas aanzetten" })).toBeNull()
  expect(screen.getByRole("status")).toHaveTextContent("Zet je glas tussen de strepen")
})

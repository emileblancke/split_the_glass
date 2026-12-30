import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { fakeCamera } from "@/test/fakeCamera"
import { renderGlass } from "@/vision/synthetic"
import { Camera } from "./Camera"

vi.mock("./photo", () => ({
  createFrameGrabber: () => () => renderGlass({ halfWidth: 0 }),
}))

beforeEach(() => fakeCamera())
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

it("neemt alleen foto's met de camera, je kan geen bestand kiezen", async () => {
  const { container } = render(<Camera onPhoto={() => {}} />)
  expect(await screen.findByRole("button", { name: "Foto nemen" })).toBeVisible()
  expect(container.querySelector("input")).toBeNull()
})

it("legt uit wat je moet doen als de camera geblokkeerd is", async () => {
  Object.defineProperty(navigator, "mediaDevices", { value: undefined })
  const { container } = render(<Camera onPhoto={() => {}} />)
  expect(
    await screen.findByRole("heading", { name: "Geen toegang tot de camera" }),
  ).toBeVisible()
  expect(container.querySelector("input")).toBeNull()
})

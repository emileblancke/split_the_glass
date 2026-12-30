import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { fakeCamera } from "@/test/fakeCamera"
import { FLAT, renderGlass } from "@/vision/synthetic"
import { Camera } from "./Camera"

const camera = vi.hoisted(() => ({ halfWidth: 0, photo: vi.fn() }))
vi.mock("./photo", () => ({
  createFrameGrabber: () => () => ({
    frame: renderGlass({ halfWidth: camera.halfWidth, noise: 4 }),
    view: FLAT,
  }),
  photoFromVideo: camera.photo,
}))

beforeEach(() => {
  fakeCamera()
  camera.halfWidth = 0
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

it("neemt een foto met een gsm die leunt en wat opzij hangt, en geeft door hoeveel", async () => {
  vi.stubGlobal("DeviceMotionEvent", class {})
  camera.halfWidth = 0.24
  camera.photo.mockResolvedValue({})
  render(<Camera onPhoto={() => {}} />)
  const shutter = await screen.findByRole("button", { name: "Foto nemen" })
  const accelerationIncludingGravity = { x: 0.98, y: 9.28, z: 3.03 }
  await waitFor(() => {
    const event = new Event("devicemotion")
    window.dispatchEvent(Object.assign(event, { accelerationIncludingGravity }))
    expect(shutter).toBeEnabled()
  })
  await userEvent.click(shutter)
  expect(camera.photo).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ lean: expect.closeTo(18, 0), roll: expect.closeTo(6, 0) }),
  )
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

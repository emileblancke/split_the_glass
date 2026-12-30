import { act, renderHook, waitFor } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { usePosture } from "./usePosture"

afterEach(() => vi.unstubAllGlobals())

function move(gravity: { x: number | null; y: number | null; z: number | null }) {
  const event = Object.assign(new Event("devicemotion"), {
    accelerationIncludingGravity: gravity,
  })
  act(() => void window.dispatchEvent(event))
}

it("volgt de sensor meteen als er geen toestemming nodig is", async () => {
  vi.stubGlobal("DeviceMotionEvent", class {})
  const { result } = renderHook(() => usePosture())
  await waitFor(() => {
    move({ x: 0, y: 9.8, z: 0 })
    expect(result.current.held.current.posture).toBe("level")
  })
  expect(result.current.ask).toBeNull()
})

it("vraagt eerst om een tik als de telefoon toestemming nodig heeft", async () => {
  const requestPermission = vi
    .fn()
    .mockRejectedValueOnce(new DOMException("geen tik", "NotAllowedError"))
    .mockResolvedValue("granted")
  vi.stubGlobal("DeviceMotionEvent", { requestPermission })
  const { result } = renderHook(() => usePosture())
  await waitFor(() => expect(result.current.ask).not.toBeNull())
  move({ x: 0, y: 9.8, z: 0 })
  expect(result.current.held.current.posture).toBe("unknown")

  await act(async () => result.current.ask?.())
  expect(result.current.ask).toBeNull()
  move({ x: 5, y: 8, z: 0 })
  expect(result.current.held.current.posture).toBe("sideways")
})

it("speelt verder zonder sensor als je weigert", async () => {
  const requestPermission = vi.fn().mockResolvedValue("denied")
  vi.stubGlobal("DeviceMotionEvent", { requestPermission })
  const { result } = renderHook(() => usePosture())
  await act(async () => {})
  move({ x: 5, y: 8, z: 0 })
  expect(result.current.held.current.posture).toBe("unknown")
  expect(result.current.ask).toBeNull()
})

it("negeert de lege meting van een computer", async () => {
  vi.stubGlobal("DeviceMotionEvent", class {})
  const { result } = renderHook(() => usePosture())
  await act(async () => {})
  move({ x: null, y: null, z: null })
  expect(result.current.held.current.posture).toBe("unknown")
})

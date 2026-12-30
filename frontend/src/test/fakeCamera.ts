import { vi } from "vitest"

/** jsdom heeft geen camera. Deze geeft beeld, de tests leveren zelf de pixels. */
export function fakeCamera() {
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue()
  vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(720)
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: async () => ({ getTracks: () => [] }) },
  })
}

import { renderGlass, type SyntheticGlass } from "@/vision/synthetic"
import type { Api } from "../types"
import { createMockApi } from "./mockApi"

const drawn = new Map<string, string>()

function drawDemoPhoto(look: SyntheticGlass): string {
  const key = JSON.stringify(look)
  const known = drawn.get(key)
  if (known) return known
  const frame = renderGlass({ width: 360, height: 480, noise: 5, ...look })
  const canvas = document.createElement("canvas")
  canvas.width = frame.width
  canvas.height = frame.height
  const context = canvas.getContext("2d")
  const image = context?.createImageData(frame.width, frame.height)
  if (!context || !image) return ""
  image.data.set(frame.data)
  context.putImageData(image, 0, 0)
  const url = canvas.toDataURL("image/jpeg", 0.85)
  drawn.set(key, url)
  return url
}

const toDataUrl = (photo: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(photo)
  })

export const createDemoApi = (): Api =>
  createMockApi({
    storage: localStorage,
    storePhoto: toDataUrl,
    demoPhoto: drawDemoPhoto,
  })

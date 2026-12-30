import { cropTo } from "@/vision/crop"
import type { Frame } from "@/vision/frame"

export const PHOTO_RATIO = 3 / 4
const PHOTO = { width: 960, height: 1280 }
const ANALYSIS = { width: 240, height: 320 }

export interface Photo {
  blob: Blob
  url: string
  /** Een verkleinde versie voor de beeldherkenning. */
  frame: Frame
}

function draw(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
): CanvasRenderingContext2D {
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) throw new Error("Deze browser kan geen foto's verwerken.")
  const crop = cropTo(video.videoWidth, video.videoHeight, PHOTO_RATIO)
  context.drawImage(
    video,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    canvas.width,
    canvas.height,
  )
  return context
}

function canvasOf({ width, height }: { width: number; height: number }) {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  return canvas
}

/** Leest telkens een klein beeld uit de camera, op hetzelfde canvas. */
export function createFrameGrabber(width = 120, height = 160) {
  const canvas = canvasOf({ width, height })
  return (video: HTMLVideoElement): Frame =>
    draw(video, canvas).getImageData(0, 0, width, height)
}

export async function photoFromVideo(video: HTMLVideoElement): Promise<Photo> {
  const canvas = canvasOf(PHOTO)
  draw(video, canvas)
  // Meet op de foto zelf: de camera loopt door, dus een volgend beeld is al anders.
  const { width, height } = ANALYSIS
  const small = canvasOf(ANALYSIS).getContext("2d")
  if (!small) throw new Error("Deze browser kan geen foto's verwerken.")
  small.drawImage(canvas, 0, 0, width, height)
  const frame = small.getImageData(0, 0, width, height)
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.82),
  )
  if (!blob) throw new Error("De foto kon niet bewaard worden.")
  return { blob, url: URL.createObjectURL(blob), frame }
}

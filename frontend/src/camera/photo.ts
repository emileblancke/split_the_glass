import { cropTo } from "@/vision/crop"
import type { Frame } from "@/vision/frame"

const PHOTO = { width: 960, height: 1280 }
const SELFIE = { width: 640, height: 640 }
const ANALYSIS = { width: 240, height: 320 }

export interface Picture {
  blob: Blob
  url: string
}

export interface Photo extends Picture {
  /** Een verkleinde versie voor de beeldherkenning. */
  frame: Frame
}

/** Vult het canvas met het midden van het camerabeeld. */
function draw(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
): CanvasRenderingContext2D {
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) throw new Error("Deze browser kan geen foto's verwerken.")
  const crop = cropTo(video.videoWidth, video.videoHeight, canvas.width / canvas.height)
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

async function pictureOf(canvas: HTMLCanvasElement): Promise<Picture> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.82),
  )
  if (!blob) throw new Error("De foto kon niet bewaard worden.")
  return { blob, url: URL.createObjectURL(blob) }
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
  return { ...(await pictureOf(canvas)), frame }
}

export function selfieFromVideo(video: HTMLVideoElement): Promise<Picture> {
  const canvas = canvasOf(SELFIE)
  draw(video, canvas)
  return pictureOf(canvas)
}

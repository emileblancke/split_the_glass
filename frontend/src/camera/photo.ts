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

type Source = HTMLVideoElement | ImageBitmap

function sizeOf(source: Source): [number, number] {
  return source instanceof HTMLVideoElement
    ? [source.videoWidth, source.videoHeight]
    : [source.width, source.height]
}

function draw(source: Source, canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) throw new Error("Deze browser kan geen foto's verwerken.")
  const crop = cropTo(...sizeOf(source), PHOTO_RATIO)
  context.drawImage(
    source,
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

async function toPhoto(source: Source): Promise<Photo> {
  const canvas = canvasOf(PHOTO)
  draw(source, canvas)
  // Opnieuw opslaan verwijdert ook de locatie en andere gegevens uit de foto.
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.82),
  )
  if (!blob) throw new Error("De foto kon niet bewaard worden.")
  const { width, height } = ANALYSIS
  const frame = draw(source, canvasOf(ANALYSIS)).getImageData(0, 0, width, height)
  return { blob, url: URL.createObjectURL(blob), frame }
}

export const photoFromVideo = (video: HTMLVideoElement): Promise<Photo> => toPhoto(video)

export async function photoFromFile(file: File): Promise<Photo> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
  try {
    return await toPhoto(bitmap)
  } finally {
    bitmap.close()
  }
}

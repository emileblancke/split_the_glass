import { cropTo } from "@/vision/crop"
import type { Frame } from "@/vision/frame"

const PHOTO = { width: 960, height: 1280 }
const SELFIE = { width: 640, height: 640 }
const ANALYSIS = { width: 240, height: 320 }
const LIVE = { width: 120, height: 160 }

export interface Photo {
  blob: Blob
  /** Een verkleinde versie voor de beeldherkenning. */
  frame: Frame
}

interface Size {
  width: number
  height: number
}

function canvasOf({ width, height }: Size): CanvasRenderingContext2D {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) throw new Error("Deze browser kan geen foto's verwerken.")
  return context
}

/** Vult het canvas met het midden van het camerabeeld. */
function draw(video: HTMLVideoElement, context: CanvasRenderingContext2D) {
  const { width, height } = context.canvas
  const crop = cropTo(video.videoWidth, video.videoHeight, width / height)
  context.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height)
}

/** Leest telkens een klein beeld uit de camera, op hetzelfde canvas. */
export function createFrameGrabber() {
  const context = canvasOf(LIVE)
  return (video: HTMLVideoElement): Frame => {
    draw(video, context)
    return context.getImageData(0, 0, LIVE.width, LIVE.height)
  }
}

async function jpegOf({ canvas }: CanvasRenderingContext2D): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.82),
  )
  if (!blob) throw new Error("De foto kon niet bewaard worden.")
  return blob
}

export async function photoFromVideo(video: HTMLVideoElement): Promise<Photo> {
  const photo = canvasOf(PHOTO)
  draw(video, photo)
  // Meet op de foto zelf: de camera loopt door, dus een volgend beeld is al anders.
  const { width, height } = ANALYSIS
  const small = canvasOf(ANALYSIS)
  small.drawImage(photo.canvas, 0, 0, width, height)
  return { blob: await jpegOf(photo), frame: small.getImageData(0, 0, width, height) }
}

export function selfieFromVideo(video: HTMLVideoElement): Promise<Blob> {
  const selfie = canvasOf(SELFIE)
  draw(video, selfie)
  return jpegOf(selfie)
}

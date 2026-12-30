import { cropTo } from "@/vision/crop"
import type { Frame } from "@/vision/frame"
import { uprightRow } from "@/vision/lean"

const PHOTO = { width: 960, height: 1280 }
const SELFIE = { width: 640, height: 640 }
const ANALYSIS = { width: 240, height: 320 }
/**
 * De hoek die de hoofdcamera van een gsm ziet over de lange zijde van de video. Een
 * browser geeft die niet, maar gsm's verschillen weinig: van ongeveer 58 tot 73 graden.
 */
const VIEW_DEGREES = 65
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

/** Zet een foto van een leunende gsm recht, rij per rij. */
function straightened(
  leaning: CanvasRenderingContext2D,
  lean: number,
  focal: number,
): CanvasRenderingContext2D {
  const { width, height } = leaning.canvas
  const photo = canvasOf(PHOTO)
  for (let y = 0; y < height; y++) {
    const from = uprightRow(y / height, lean, focal) * height
    const to = uprightRow((y + 1) / height, lean, focal) * height
    // Voorbij de rand van het beeld herhalen we de laatste rij.
    const rows = Math.max(to - from, 0.01)
    const start = Math.min(from, height - rows)
    photo.drawImage(leaning.canvas, 0, start, width, rows, 0, y, width, 1)
  }
  return photo
}

/** Lengte van de camera tot het beeld, als fractie van de hoogte die we gebruiken. */
function focalOf({ videoWidth, videoHeight }: HTMLVideoElement): number {
  const { height } = cropTo(videoWidth, videoHeight, PHOTO.width / PHOTO.height)
  const half = Math.tan((VIEW_DEGREES * Math.PI) / 360)
  return Math.max(videoWidth, videoHeight) / 2 / half / height
}

/** Neemt een foto. `lean` is hoeveel graden de camera naar beneden kijkt. */
export async function photoFromVideo(
  video: HTMLVideoElement,
  lean: number,
): Promise<Photo> {
  const seen = canvasOf(PHOTO)
  draw(video, seen)
  const photo = lean ? straightened(seen, lean, focalOf(video)) : seen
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

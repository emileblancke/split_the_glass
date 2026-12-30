import { cropTo } from "@/vision/crop"
import type { Frame } from "@/vision/frame"
import { uprightRow, type View } from "@/vision/view"
import type { Held } from "./posture"

const PHOTO = { width: 960, height: 1280 }
const SELFIE = { width: 640, height: 640 }
const ANALYSIS = { width: 240, height: 320 }
/**
 * De hoek die de hoofdcamera van een gsm ziet over de lange zijde van de video. Een
 * browser geeft die niet, maar gsm's verschillen weinig: van ongeveer 58 tot 73 graden.
 */
const VIEW_DEGREES = 65
const LIVE = { width: 120, height: 160 }

/** Een klein beeld voor de herkenning, en hoe de camera er toen naar keek. */
export interface Look {
  frame: Frame
  view: View
}

export interface Photo extends Look {
  blob: Blob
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

/**
 * Vult het canvas met het midden van het camerabeeld. Hangt de gsm opzij, dan draaien we
 * het beeld terug, zodat een recht glas ook in beeld recht staat.
 */
function draw(video: HTMLVideoElement, context: CanvasRenderingContext2D, roll = 0) {
  const { width, height } = context.canvas
  const crop = cropTo(video.videoWidth, video.videoHeight, width / height)
  // Dit blijft zichtbaar in de hoeken die bij het draaien leeg zouden zijn.
  context.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height)
  if (!roll) return
  const scale = width / crop.width
  context.save()
  context.translate(width / 2, height / 2)
  context.rotate((-roll * Math.PI) / 180)
  context.scale(scale, scale)
  context.drawImage(video, -video.videoWidth / 2, -video.videoHeight / 2)
  context.restore()
}

/** Hoe de camera kijkt, met de brandpuntsafstand als fractie van wat we gebruiken. */
function viewOf({ videoWidth, videoHeight }: HTMLVideoElement, lean: number): View {
  const { height } = cropTo(videoWidth, videoHeight, PHOTO.width / PHOTO.height)
  const half = Math.tan((VIEW_DEGREES * Math.PI) / 360)
  return { lean, focal: Math.max(videoWidth, videoHeight) / 2 / half / height }
}

/** Leest telkens een klein beeld uit de camera, op hetzelfde canvas. */
export function createFrameGrabber() {
  const context = canvasOf(LIVE)
  return (video: HTMLVideoElement, { lean, roll }: Held): Look => {
    draw(video, context, roll)
    const frame = context.getImageData(0, 0, LIVE.width, LIVE.height)
    return { frame, view: viewOf(video, lean) }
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
function straightened(leaning: CanvasRenderingContext2D, view: View) {
  const { width, height } = leaning.canvas
  const photo = canvasOf(PHOTO)
  for (let y = 0; y < height; y++) {
    const from = uprightRow(y / height, view) * height
    const to = uprightRow((y + 1) / height, view) * height
    // Voorbij de rand van het beeld herhalen we de laatste rij.
    const rows = Math.max(to - from, 0.01)
    const start = Math.min(from, height - rows)
    photo.drawImage(leaning.canvas, 0, start, width, rows, 0, y, width, 1)
  }
  return photo
}

/** Neemt een foto en zet ze recht, volgens hoe de gsm gehouden wordt. */
export async function photoFromVideo(
  video: HTMLVideoElement,
  { lean, roll }: Held,
): Promise<Photo> {
  const seen = canvasOf(PHOTO)
  draw(video, seen, roll)
  const view = viewOf(video, lean)
  // Meet op de foto zelf: de camera loopt door, dus een volgend beeld is al anders.
  const { width, height } = ANALYSIS
  const small = canvasOf(ANALYSIS)
  small.drawImage(seen.canvas, 0, 0, width, height)
  const frame = small.getImageData(0, 0, width, height)
  const blob = await jpegOf(lean ? straightened(seen, view) : seen)
  return { blob, frame, view }
}

export function selfieFromVideo(video: HTMLVideoElement): Promise<Blob> {
  const selfie = canvasOf(SELFIE)
  draw(video, selfie)
  return jpegOf(selfie)
}

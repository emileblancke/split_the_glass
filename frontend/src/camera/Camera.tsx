import { Check, ImageUp, TriangleAlert } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { assessFrame, GUIDE, type Hint } from "@/vision/detect"
import { createSteadyHint } from "@/vision/steady"
import { createFrameGrabber, type Photo, photoFromFile, photoFromVideo } from "./photo"
import { useCamera } from "./useCamera"

const HINTS: Record<Hint, string> = {
  ok: "Goed zo, neem de foto",
  dark: "Te donker, zoek wat meer licht",
  none: "Zet je glas tussen de strepen",
  far: "Kom wat dichterbij",
  close: "Ga wat verder weg",
  center: "Zet je glas in het midden",
  shift: "Leg de rand en de bodem op de strepen",
}

const LOOKS_PER_SECOND = 8
const PATIENCE_MS = 6000

export function Camera({ onPhoto }: { onPhoto: (photo: Photo) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const camera = useCamera(video)
  const [hint, setHint] = useState<Hint>("none")
  const [impatient, setImpatient] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const live = camera === "live"
  const good = live && hint === "ok"

  useEffect(() => {
    if (!live) return
    const grab = createFrameGrabber()
    const steady = createSteadyHint()
    const timer = setInterval(() => {
      if (video.current?.videoWidth)
        setHint(steady(assessFrame(grab(video.current)).hint))
    }, 1000 / LOOKS_PER_SECOND)
    return () => clearInterval(timer)
  }, [live])

  useEffect(() => {
    if (!live) return
    const timer = setTimeout(() => setImpatient(true), PATIENCE_MS)
    return () => clearTimeout(timer)
  }, [live])

  async function deliver(photo: Promise<Photo>) {
    setBusy(true)
    setError("")
    try {
      onPhoto(await photo)
    } catch {
      setError("Deze foto kan niet gelezen worden. Kies een andere.")
      setBusy(false)
    }
  }

  const shoot = () => video.current && deliver(photoFromVideo(video.current))

  return (
    <div className="camera">
      <div className="viewfinder" data-state={live ? (good ? "good" : "bad") : camera}>
        <video ref={video} playsInline muted aria-label="Camerabeeld" hidden={!live} />
        {live && (
          <>
            <span className="guide" style={{ top: `${GUIDE.top * 100}%` }}>
              Rand
            </span>
            <span className="guide" style={{ top: `${GUIDE.bottom * 100}%` }}>
              Bodem
            </span>
          </>
        )}
        {camera === "starting" && <p className="viewfinder__note">Camera start…</p>}
        {camera === "blocked" && (
          <div className="viewfinder__note">
            <h2>Geen toegang tot de camera</h2>
            <p>
              Geef je browser toestemming voor de camera en open dit scherm opnieuw. Je
              kunt ook gewoon een foto kiezen.
            </p>
          </div>
        )}
        {live && (
          <p className="hint" role="status">
            {good ? <Check aria-hidden /> : <TriangleAlert aria-hidden />}
            {HINTS[hint]}
          </p>
        )}
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="camera__controls">
        <label className="btn btn--quiet camera__upload">
          <ImageUp aria-hidden />
          Foto kiezen
          <input
            type="file"
            accept="image/*"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ""
              if (file) deliver(photoFromFile(file))
            }}
          />
        </label>
        {live && (
          <button
            type="button"
            className="shutter"
            aria-label="Foto nemen"
            disabled={!good || busy}
            onClick={shoot}
          />
        )}
        {live && impatient && !good && (
          <button
            type="button"
            className="btn btn--quiet"
            disabled={busy}
            onClick={shoot}
          >
            Toch nemen
          </button>
        )}
      </div>
    </div>
  )
}

import { Check, Ruler, TriangleAlert } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { FormError } from "@/components/States"
import { assessFrame } from "@/vision/detect"
import { GUIDE } from "@/vision/guide"
import { CameraNote } from "./CameraNote"
import { createFrameGrabber, type Photo, photoFromVideo } from "./photo"
import { type Advice, adviceFor, isCrooked } from "./posture"
import { createSteadyAdvice } from "./steady"
import { useCamera } from "./useCamera"
import { usePosture } from "./usePosture"

const HINTS: Record<Advice, string> = {
  ok: "Goed zo, neem de foto",
  dark: "Te donker, zoek wat meer licht",
  none: "Zet je glas tussen de strepen",
  sideways: "Hou je gsm recht",
  pitched: "Hou je gsm rechtop, op de hoogte van je glas",
  glass: "Je glas staat scheef, zet het recht",
  tilt: "Hou je gsm en je glas recht",
  far: "Kom wat dichterbij",
  close: "Ga wat verder weg",
  center: "Zet je glas in het midden",
  shift: "Leg de rand en de bodem op de strepen",
}

const LOOKS_PER_SECOND = 8
const PATIENCE_MS = 6000

export function Camera({ onPhoto }: { onPhoto: (photo: Photo) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const camera = useCamera(video, "environment")
  const { held, ask } = usePosture()
  const [hint, setHint] = useState<Advice>("none")
  const [impatient, setImpatient] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const live = camera === "live"
  const good = live && !ask && hint === "ok"

  useEffect(() => {
    if (!live || ask) return
    const grab = createFrameGrabber()
    const steady = createSteadyAdvice()
    let shown: Advice = "none"
    const timer = setInterval(() => {
      if (!video.current?.videoWidth) return
      const { frame, view } = grab(video.current, held.current)
      const seen = assessFrame(frame, view, { wasGood: shown === "ok" })
      shown = steady(adviceFor(seen, held.current.posture))
      setHint(shown)
    }, 1000 / LOOKS_PER_SECOND)
    return () => clearInterval(timer)
  }, [live, ask, held])

  useEffect(() => {
    if (!live) return
    const timer = setTimeout(() => setImpatient(true), PATIENCE_MS)
    return () => clearTimeout(timer)
  }, [live])

  async function shoot() {
    if (!video.current) return
    setBusy(true)
    setError(null)
    try {
      onPhoto(await photoFromVideo(video.current, held.current))
    } catch {
      setError(new Error("De foto is niet gelukt. Probeer het opnieuw."))
      setBusy(false)
    }
  }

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
        <CameraNote camera={camera} />
        {live && (
          <p className="hint" role="status">
            {good ? <Check aria-hidden /> : <TriangleAlert aria-hidden />}
            {ask ? "Zet eerst de waterpas aan" : HINTS[hint]}
          </p>
        )}
      </div>

      <FormError error={error} />

      {live && ask && (
        <button type="button" className="btn btn--primary" onClick={ask}>
          <Ruler aria-hidden />
          Waterpas aanzetten
        </button>
      )}

      <div className="camera__controls">
        {live && (
          <button
            type="button"
            className="shutter"
            aria-label="Foto nemen"
            disabled={!good || busy}
            onClick={shoot}
          />
        )}
        {live && impatient && !good && !ask && !isCrooked(hint) && (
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

import { Link, useNavigate } from "@tanstack/react-router"
import { useRef, useState } from "react"
import { useSetPhoto } from "@/api/queries"
import { CameraNote } from "@/camera/CameraNote"
import { type Picture, selfieFromVideo } from "@/camera/photo"
import { useCamera } from "@/camera/useCamera"
import { FormError } from "@/components/States"
import { TopBar } from "@/components/TopBar"

export function ProfilePhoto() {
  const [picture, setPicture] = useState<Picture | null>(null)
  return (
    <main className="screen">
      <TopBar
        title="Profielfoto"
        detail="Je vrienden en je groepen zien deze foto"
        back={(arrow) => (
          <Link to="/profiel" className="back" aria-label="Terug naar je profiel">
            {arrow}
          </Link>
        )}
      />
      {picture ? (
        <Keep picture={picture} onRetake={() => setPicture(null)} />
      ) : (
        <Selfie onPicture={setPicture} />
      )}
    </main>
  )
}

function Selfie({ onPicture }: { onPicture: (picture: Picture) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const camera = useCamera(video, "user")
  const [error, setError] = useState<Error | null>(null)
  const live = camera === "live"

  async function shoot() {
    if (!video.current) return
    try {
      onPicture(await selfieFromVideo(video.current))
    } catch {
      setError(new Error("De foto is niet gelukt. Probeer het opnieuw."))
    }
  }

  return (
    <div className="camera">
      <div className="viewfinder viewfinder--round" data-state={camera}>
        <video ref={video} playsInline muted aria-label="Camerabeeld" hidden={!live} />
        <CameraNote camera={camera} />
      </div>
      <FormError error={error} />
      <div className="camera__controls">
        {live && (
          <button
            type="button"
            className="shutter"
            aria-label="Foto nemen"
            onClick={shoot}
          />
        )}
      </div>
    </div>
  )
}

function Keep({ picture, onRetake }: { picture: Picture; onRetake: () => void }) {
  const save = useSetPhoto()
  const navigate = useNavigate()
  return (
    <div className="camera">
      <div className="viewfinder viewfinder--round">
        <img src={picture.url} alt="Je nieuwe profielfoto" />
      </div>
      <FormError error={save.error} />
      <div className="buttons">
        <button type="button" className="btn btn--secondary" onClick={onRetake}>
          Opnieuw
        </button>
        <button
          type="button"
          className="btn btn--primary"
          disabled={save.isPending}
          onClick={() =>
            save.mutate(picture.blob, { onSuccess: () => navigate({ to: "/profiel" }) })
          }
        >
          {save.isPending ? "Even geduld…" : "Bewaren"}
        </button>
      </div>
    </div>
  )
}

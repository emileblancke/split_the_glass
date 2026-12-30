import { useNavigate } from "@tanstack/react-router"
import { useRef, useState } from "react"
import { useSetPhoto } from "@/api/queries"
import { CameraNote } from "@/camera/CameraNote"
import { selfieFromVideo } from "@/camera/photo"
import { useCamera } from "@/camera/useCamera"
import { useObjectUrl } from "@/camera/useObjectUrl"
import { FormError } from "@/components/States"
import { BackLink, TopBar } from "@/components/TopBar"

export function ProfilePhoto() {
  const [picture, setPicture] = useState<Blob | null>(null)
  return (
    <main className="screen">
      <TopBar
        title="Profielfoto"
        detail="Je vrienden en je groepen zien deze foto"
        back={<BackLink to="/profiel" label="Terug naar je profiel" />}
      />
      {picture ? (
        <Keep picture={picture} onRetake={() => setPicture(null)} />
      ) : (
        <Selfie onPicture={setPicture} />
      )}
    </main>
  )
}

function Selfie({ onPicture }: { onPicture: (picture: Blob) => void }) {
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

function Keep({ picture, onRetake }: { picture: Blob; onRetake: () => void }) {
  const url = useObjectUrl(picture)
  const save = useSetPhoto()
  const navigate = useNavigate()
  return (
    <div className="camera">
      <div className="viewfinder viewfinder--round">
        <img src={url} alt="Je nieuwe profielfoto" />
      </div>
      <FormError error={save.error} />
      <div className="buttons">
        <button type="button" className="btn" onClick={onRetake}>
          Opnieuw
        </button>
        <button
          type="button"
          className="btn btn--primary"
          disabled={save.isPending}
          onClick={() =>
            save.mutate(picture, { onSuccess: () => navigate({ to: "/profiel" }) })
          }
        >
          {save.isPending ? "Even geduld…" : "Bewaren"}
        </button>
      </div>
    </div>
  )
}

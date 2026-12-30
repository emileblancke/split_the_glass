import type { CameraState } from "./useCamera"

/** Wat er in de zoeker staat zolang er geen beeld is. */
export function CameraNote({ camera }: { camera: CameraState }) {
  if (camera === "live") return null
  if (camera === "starting") return <p className="viewfinder__note">Camera start…</p>
  return (
    <div className="viewfinder__note">
      <h2>Geen toegang tot de camera</h2>
      <p>Geef je browser toestemming voor de camera en open dit scherm opnieuw.</p>
    </div>
  )
}

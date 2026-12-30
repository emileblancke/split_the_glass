import { Link, useNavigate, useParams } from "@tanstack/react-router"
import { Plus } from "lucide-react"
import { type FormEvent, useState } from "react"
import { useAddSplit, useGroup } from "@/api/queries"
import type { Group } from "@/api/types"
import { Camera } from "@/camera/Camera"
import type { Photo } from "@/camera/photo"
import { PhotoLines, type PhotoLinesValue } from "@/components/PhotoLines"
import { Empty, Failed, FormError, Loading } from "@/components/States"
import { TopBar } from "@/components/TopBar"
import { readPhoto } from "@/vision/readPhoto"

export function NewSplit() {
  const { groupId } = useParams({ from: "/app/groepen/$groupId/split" })
  const group = useGroup(groupId)
  const [photo, setPhoto] = useState<Photo | null>(null)
  if (group.isPending) return <Loading />
  if (group.isError) return <Failed error={group.error} onRetry={() => group.refetch()} />
  const ready = group.data.glasses.length > 0
  return (
    <main className="screen">
      <TopBar
        title={photo ? "Klopt de meting?" : "Nieuwe split"}
        detail={photo || !ready ? undefined : "Neem één slok en maak dan je foto"}
        back={(arrow) => (
          <Link
            to="/groepen/$groupId"
            params={{ groupId }}
            className="back"
            aria-label="Terug naar de groep"
          >
            {arrow}
          </Link>
        )}
      />
      {!ready && (
        <Empty title="Nog geen glas om te splitten">
          <p>Voeg eerst een glas toe en trek er een lijn op.</p>
          <Link
            to="/groepen/$groupId/glas"
            params={{ groupId }}
            className="btn btn--primary"
          >
            <Plus aria-hidden />
            Glas toevoegen
          </Link>
        </Empty>
      )}
      {ready && !photo && <Camera onPhoto={setPhoto} />}
      {ready && photo && (
        <SplitForm group={group.data} photo={photo} onRetake={() => setPhoto(null)} />
      )}
    </main>
  )
}

interface FormProps {
  group: Group
  photo: Photo
  onRetake: () => void
}

function SplitForm({ group, photo, onRetake }: FormProps) {
  const [reading] = useState(() => readPhoto(photo.frame))
  const measured = reading.level !== null
  const [lines, setLines] = useState<PhotoLinesValue>({
    top: reading.top,
    bottom: reading.bottom,
    mark: reading.level ?? 0.5,
  })
  const [adjusted, setAdjusted] = useState(false)
  const [beerPlaced, setBeerPlaced] = useState(measured)
  const [asked, setAsked] = useState(false)
  const [glassId, setGlassId] = useState(
    group.glasses.length === 1 ? group.glasses[0]?.id : undefined,
  )
  const add = useAddSplit(group.id)
  const navigate = useNavigate()
  const seen = new Map<string, number>()

  function submit(event: FormEvent) {
    event.preventDefault()
    setAsked(true)
    if (!glassId || !beerPlaced) return
    const { top, bottom, mark } = lines
    add.mutate(
      { glass_id: glassId, level: mark, adjusted, top, bottom, photo: photo.blob },
      {
        onSuccess: (split) =>
          navigate({
            to: "/groepen/$groupId/splits/$splitId",
            params: { groupId: group.id, splitId: split.id },
            search: { nieuw: true },
            replace: true,
          }),
      },
    )
  }

  return (
    <form className="form" onSubmit={submit}>
      <p className={measured ? "lead" : "warning"}>
        {measured
          ? "De witte streep hoort op de bovenkant van het bier, onder het schuim. Versleep ze als ze fout staat."
          : "De app ziet het bier niet goed. Zet de strepen zelf op de rand, de bodem en de bovenkant van het bier."}
      </p>
      <PhotoLines
        photoUrl={photo.url}
        kind="level"
        value={lines}
        onChange={(next) => {
          setLines(next)
          setAdjusted(true)
          if (next.mark !== lines.mark) setBeerPlaced(true)
        }}
      />
      {asked && !beerPlaced && (
        <p className="field__error" role="alert">
          Zet eerst de witte streep op het bier.
        </p>
      )}
      <fieldset>
        <legend>Welk glas is dit?</legend>
        <div className="choices">
          {group.glasses.map((glass) => {
            const nth = (seen.get(glass.brand) ?? 0) + 1
            seen.set(glass.brand, nth)
            return (
              <label key={glass.id} className="choice">
                <input
                  type="radio"
                  name="glass"
                  value={glass.id}
                  checked={glassId === glass.id}
                  onChange={() => setGlassId(glass.id)}
                />
                <img src={glass.photo_url} alt="" />
                {nth > 1 ? `${glass.brand} ${nth}` : glass.brand}
              </label>
            )
          })}
        </div>
        {asked && !glassId && (
          <p className="field__error" role="alert">
            Kies eerst je glas.
          </p>
        )}
      </fieldset>
      <FormError error={add.error} />
      <div className="buttons">
        <button type="button" className="btn btn--secondary" onClick={onRetake}>
          Nieuwe foto
        </button>
        <button type="submit" className="btn btn--primary" disabled={add.isPending}>
          {add.isPending ? "Even geduld…" : "Toon mijn score"}
        </button>
      </div>
    </form>
  )
}

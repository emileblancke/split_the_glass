import { Link, useNavigate, useParams } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { useAddGlass, useGroup } from "@/api/queries"
import { Camera } from "@/camera/Camera"
import type { Photo } from "@/camera/photo"
import { PhotoLines, type PhotoLinesValue } from "@/components/PhotoLines"
import { Failed, FormError, Loading } from "@/components/States"
import { TopBar } from "@/components/TopBar"
import { readPhoto } from "@/vision/readPhoto"
import { brandsOf } from "./Group"

const FIRST_LINE = 0.6

export function NewGlass() {
  const { groupId } = useParams({ from: "/app/groepen/$groupId/glas" })
  const group = useGroup(groupId)
  const [photo, setPhoto] = useState<Photo | null>(null)
  if (group.isPending) return <Loading />
  if (group.isError) return <Failed error={group.error} onRetry={() => group.refetch()} />
  return (
    <main className="screen">
      <TopBar
        title={photo ? "Trek de lijn" : "Nieuw glas"}
        detail={
          photo
            ? "Tot waar moet het bier na één slok staan?"
            : "Maak een foto van het glas"
        }
        back={(arrow) => (
          <Link
            to="/groepen/$groupId"
            params={{ groupId }}
            search={{ tab: "glazen" }}
            className="back"
            aria-label="Terug naar de glazen"
          >
            {arrow}
          </Link>
        )}
      />
      {photo ? (
        <GlassForm
          groupId={groupId}
          photo={photo}
          brands={brandsOf(group.data)}
          onRetake={() => setPhoto(null)}
        />
      ) : (
        <Camera onPhoto={setPhoto} />
      )}
    </main>
  )
}

interface FormProps {
  groupId: string
  photo: Photo
  brands: string[]
  onRetake: () => void
}

function GlassForm({ groupId, photo, brands, onRetake }: FormProps) {
  const [lines, setLines] = useState<PhotoLinesValue>(() => {
    const { top, bottom } = readPhoto(photo.frame)
    return { top, bottom, mark: FIRST_LINE }
  })
  const [brand, setBrand] = useState("")
  const [missing, setMissing] = useState(false)
  const add = useAddGlass(groupId)
  const navigate = useNavigate()

  function submit(event: FormEvent) {
    event.preventDefault()
    setMissing(!brand.trim())
    if (!brand.trim()) return
    const { top, bottom, mark } = lines
    add.mutate(
      { brand, line: mark, top, bottom, photo: photo.blob },
      {
        onSuccess: () =>
          navigate({
            to: "/groepen/$groupId",
            params: { groupId },
            search: { tab: "glazen" },
            replace: true,
          }),
      },
    )
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <PhotoLines photoUrl={photo.url} kind="line" value={lines} onChange={setLines} />
      <div className="field">
        <label htmlFor="brand">Biermerk</label>
        <input
          id="brand"
          value={brand}
          maxLength={40}
          autoComplete="off"
          aria-invalid={missing || undefined}
          aria-describedby={missing ? "brand-error" : undefined}
          onChange={(event) => setBrand(event.target.value)}
        />
        {missing && (
          <p id="brand-error" className="field__error">
            Vul het biermerk in. Dat is de categorie in het klassement.
          </p>
        )}
        {brands.length > 0 && (
          <div className="chips">
            {brands.map((name) => (
              <button
                key={name}
                type="button"
                className="chip"
                aria-pressed={name === brand}
                onClick={() => setBrand(name)}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>
      <FormError error={add.error} />
      <div className="buttons">
        <button type="button" className="btn btn--secondary" onClick={onRetake}>
          Nieuwe foto
        </button>
        <button type="submit" className="btn btn--primary" disabled={add.isPending}>
          {add.isPending ? "Even geduld…" : "Glas bewaren"}
        </button>
      </div>
    </form>
  )
}

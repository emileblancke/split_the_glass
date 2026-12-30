import { useNavigate, useParams } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { useAddGlass, useGroup } from "@/api/queries"
import { Camera } from "@/camera/Camera"
import type { Photo } from "@/camera/photo"
import { Field } from "@/components/Field"
import { PhotoLines, type PhotoLinesValue } from "@/components/PhotoLines"
import { Failed, FormError, Loading } from "@/components/States"
import { BackLink, TopBar } from "@/components/TopBar"
import { readPhoto } from "@/vision/readPhoto"
import { brandsOf } from "./Group"

const FIRST_LINE = 0.6

export function NewGlass() {
  const { groupId } = useParams({ from: "/app/groepen/$groupId/glas" })
  const group = useGroup(groupId)
  const [photo, setPhoto] = useState<Photo | null>(null)
  if (group.isPending) return <Loading />
  if (group.isError) return <Failed query={group} />
  return (
    <main className="screen">
      <TopBar
        title={photo ? "Trek de lijn" : "Nieuw glas"}
        detail={
          photo
            ? "Tot waar moet het bier na één slok staan?"
            : "Maak een foto van het glas"
        }
        back={
          <BackLink
            to="/groepen/$groupId"
            params={{ groupId }}
            search={{ tab: "glazen" }}
            label="Terug naar de glazen"
          />
        }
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
    const { top, bottom } = readPhoto(photo.frame, photo.view)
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
      <PhotoLines photo={photo.blob} kind="line" value={lines} onChange={setLines} />
      <Field
        label="Biermerk"
        name="brand"
        value={brand}
        maxLength={40}
        autoComplete="off"
        error={
          missing
            ? "Vul het biermerk in. Dat is de categorie in het klassement."
            : undefined
        }
        onChange={(event) => setBrand(event.target.value)}
      >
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
      </Field>
      <FormError error={add.error} />
      <div className="buttons">
        <button type="button" className="btn" onClick={onRetake}>
          Nieuwe foto
        </button>
        <button type="submit" className="btn btn--primary" disabled={add.isPending}>
          {add.isPending ? "Even geduld…" : "Glas bewaren"}
        </button>
      </div>
    </form>
  )
}

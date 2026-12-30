import { Link, useParams, useSearch } from "@tanstack/react-router"
import { Plus } from "lucide-react"
import { useGroup, useMyId, useSplit } from "@/api/queries"
import type { Split } from "@/api/types"
import { Failed, Loading } from "@/components/States"
import { BackLink, TopBar } from "@/components/TopBar"
import { formatAgo, formatMiss, formatScore } from "@/lib/format"
import { topOf } from "@/lib/glass"

export function SplitDetail() {
  const { groupId, splitId } = useParams({
    from: "/app/groepen/$groupId/splits/$splitId",
  })
  const {
    nieuw,
    van,
    tab = "klassement",
  } = useSearch({
    from: "/app/groepen/$groupId/splits/$splitId",
  })
  const group = useGroup(groupId)
  const split = useSplit(groupId, splitId)
  const me = useMyId()
  if (group.isPending || split.isPending) return <Loading />
  if (group.isError) return <Failed query={group} />
  if (split.isError) return <Failed query={split} />

  const { user_id, created_at } = split.data
  const mine = user_id === me
  const player = group.data.members.find((member) => member.id === user_id)

  return (
    <main className="screen">
      <TopBar
        title={mine ? "Jouw split" : `Split van ${player?.name ?? "een oud-lid"}`}
        detail={formatAgo(created_at)}
        back={
          van === "beste" ? (
            <BackLink to="/profiel/beste-splits" label="Terug naar je beste splits" />
          ) : (
            <BackLink
              to="/groepen/$groupId"
              params={{ groupId }}
              search={{ tab }}
              label={
                tab === "splits" ? "Terug naar de splits" : "Terug naar het klassement"
              }
            />
          )
        }
      />
      <Result split={split.data} fresh={Boolean(nieuw)} />
      {mine && (
        <div className="buttons">
          <Link to="/groepen/$groupId" params={{ groupId }} className="btn">
            Klassement
          </Link>
          <Link
            to="/groepen/$groupId/split"
            params={{ groupId }}
            className="btn btn--primary"
          >
            <Plus aria-hidden />
            Nog een split
          </Link>
        </div>
      )}
    </main>
  )
}

interface ResultProps {
  split: Split
  fresh: boolean
}

function Result({ split, fresh }: ResultProps) {
  return (
    <article className="card" data-fresh={fresh}>
      <div className="photo">
        <img src={split.photo_url} alt={`Glas van ${split.brand} na de slok`} />
        <span className="photo__level" style={topOf(split, split.level)}>
          <span className="photo__tag">Bier</span>
        </span>
        <span className="photo__line" style={topOf(split, split.line)}>
          <span className="photo__tag">Lijn</span>
        </span>
      </div>
      <div className="result__side">
        <div>
          <h2>{split.brand}</h2>
          <div className="result__miss">
            <p>{formatMiss(split)}</p>
            {split.adjusted && <p>Zelf aangepast</p>}
          </div>
        </div>
        <p className="result__score">{formatScore(split.score)}</p>
      </div>
    </article>
  )
}

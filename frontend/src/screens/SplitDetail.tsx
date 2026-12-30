import { Link, useParams, useSearch } from "@tanstack/react-router"
import { Plus } from "lucide-react"
import { useGroup, useMyId, useSplits } from "@/api/queries"
import type { Split } from "@/api/types"
import { Empty, Failed, Loading } from "@/components/States"
import { TopBar } from "@/components/TopBar"
import { formatAgo, formatMiss, formatScore } from "@/lib/format"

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
  const splits = useSplits(groupId)
  const me = useMyId()
  if (group.isPending || splits.isPending) return <Loading />
  if (group.isError) return <Failed error={group.error} onRetry={() => group.refetch()} />
  if (splits.isError)
    return <Failed error={splits.error} onRetry={() => splits.refetch()} />

  const split = splits.data.find((s) => s.id === splitId)
  const player = group.data.members.find((member) => member.id === split?.user_id)
  const title =
    split?.user_id === me ? "Jouw split" : `Split van ${player?.name ?? "een oud-lid"}`

  return (
    <main className="screen">
      <TopBar
        title={split ? title : "Split"}
        detail={split && formatAgo(split.created_at)}
        back={(arrow) =>
          van === "beste" ? (
            <Link
              to="/profiel/beste-splits"
              className="back"
              aria-label="Terug naar je beste splits"
            >
              {arrow}
            </Link>
          ) : (
            <Link
              to="/groepen/$groupId"
              params={{ groupId }}
              search={{ tab }}
              className="back"
              aria-label={
                tab === "splits" ? "Terug naar de splits" : "Terug naar het klassement"
              }
            >
              {arrow}
            </Link>
          )
        }
      />
      {split ? (
        <Result split={split} fresh={Boolean(nieuw)} />
      ) : (
        <Empty title="Deze split bestaat niet meer">
          <p>Bekijk de andere splits in de groep.</p>
        </Empty>
      )}
      {split?.user_id === me && (
        <div className="buttons">
          <Link
            to="/groepen/$groupId"
            params={{ groupId }}
            className="btn btn--secondary"
          >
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
  const at = (height: number) =>
    `${(split.bottom - height * (split.bottom - split.top)) * 100}%`
  return (
    <article className="card result" data-fresh={fresh}>
      <div className="photo">
        <img src={split.photo_url} alt={`Glas van ${split.brand} na de slok`} />
        <span className="photo__level" style={{ top: at(split.level) }}>
          <span className="photo__tag">Bier</span>
        </span>
        <span className="photo__line" style={{ top: at(split.line) }}>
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

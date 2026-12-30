import { Link } from "@tanstack/react-router"
import { ChevronRight } from "lucide-react"
import { useBestSplits } from "@/api/queries"
import { Empty, Failed, Loading } from "@/components/States"
import { TopBar } from "@/components/TopBar"
import { formatMiss, formatScore } from "@/lib/format"

export function BestSplits() {
  const best = useBestSplits()
  if (best.isPending) return <Loading />
  if (best.isError) return <Failed error={best.error} onRetry={() => best.refetch()} />
  return (
    <main className="screen">
      <TopBar
        title="Mijn beste splits"
        detail="Uit al je groepen samen"
        back={(arrow) => (
          <Link to="/profiel" className="back" aria-label="Terug naar je profiel">
            {arrow}
          </Link>
        )}
      />
      {best.data.length === 0 ? (
        <Empty title="Nog geen splits">
          <p>Speel in een groep, dan komen je beste scores hier te staan.</p>
          <Link to="/groepen" className="btn btn--primary">
            Naar je groepen
          </Link>
        </Empty>
      ) : (
        <ol className="card list">
          {best.data.map((split, index) => (
            <li key={split.id}>
              <Link
                to="/groepen/$groupId/splits/$splitId"
                params={{ groupId: split.group_id, splitId: split.id }}
                search={{ van: "beste" }}
                className="row"
              >
                <span className="row__rank">{index + 1}</span>
                <img className="row__photo" src={split.photo_url} alt="" loading="lazy" />
                <span className="row__text">
                  <span className="row__name">{split.brand}</span>
                  <span className="row__detail">{split.group_name}</span>
                  <span className="row__detail">{formatMiss(split)}</span>
                </span>
                <span className="row__score">{formatScore(split.score)}</span>
                <ChevronRight className="row__more" aria-hidden />
              </Link>
            </li>
          ))}
        </ol>
      )}
    </main>
  )
}

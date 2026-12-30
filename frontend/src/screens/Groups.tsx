import { Link } from "@tanstack/react-router"
import { ChevronRight, Plus } from "lucide-react"
import { useGroups } from "@/api/queries"
import type { GroupSummary } from "@/api/types"
import { AvatarStack } from "@/components/Avatar"
import { Empty, Failed, Loading } from "@/components/States"
import { TopBar } from "@/components/TopBar"

export function Groups() {
  const groups = useGroups()
  if (groups.isPending) return <Loading />
  if (groups.isError)
    return <Failed error={groups.error} onRetry={() => groups.refetch()} />
  return (
    <main className="screen">
      <TopBar
        title="Groepen"
        action={
          groups.data.length > 0 && (
            <Link to="/groepen/nieuw" className="btn btn--small">
              <Plus aria-hidden />
              Nieuwe groep
            </Link>
          )
        }
      />
      {groups.data.length === 0 ? (
        <Empty title="Nog geen groep">
          <p>
            In een groep verzamel je glazen en strijd je voor de beste score per biermerk.
          </p>
          <Link to="/groepen/nieuw" className="btn btn--primary">
            <Plus aria-hidden />
            Nieuwe groep
          </Link>
        </Empty>
      ) : (
        <ul className="groups">
          {groups.data.map((group) => (
            <li key={group.id}>
              <GroupTile group={group} />
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

function standing({ my_rank, brands, my_brands_played }: GroupSummary): string {
  if (brands.length === 0) return "Nog geen glazen"
  if (!my_rank) return "Je speelde nog niet"
  return `Je staat ${my_rank}e, met ${my_brands_played.length} van ${brands.length} merken`
}

function GroupTile({ group }: { group: GroupSummary }) {
  const count = group.members.length
  return (
    <Link to="/groepen/$groupId" params={{ groupId: group.id }} className="card tile">
      <div className="tile__text">
        <h2>{group.name}</h2>
        <p>{standing(group)}</p>
        <div className="tile__members">
          <AvatarStack users={group.members} />
          <span>
            {count} {count === 1 ? "lid" : "leden"}
          </span>
        </div>
      </div>
      <ChevronRight aria-hidden />
    </Link>
  )
}

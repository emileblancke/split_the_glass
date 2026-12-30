import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router"
import { ChevronRight, Plus } from "lucide-react"
import { useState } from "react"
import {
  useAddMembers,
  useFriends,
  useGroup,
  useLeaderboard,
  useLeaveGroup,
  useMyId,
  useSplits,
} from "@/api/queries"
import type { Glass, Group, Split } from "@/api/types"
import { Avatar } from "@/components/Avatar"
import { Card } from "@/components/Card"
import { Empty, Failed, FormError, Loading } from "@/components/States"
import { TopBar } from "@/components/TopBar"
import { formatAgo, formatMiss, formatScore } from "@/lib/format"

export const GROUP_TABS = ["klassement", "glazen", "splits", "leden"] as const
export type GroupTab = (typeof GROUP_TABS)[number]

const TAB_NAMES: Record<GroupTab, string> = {
  klassement: "Klassement",
  glazen: "Glazen",
  splits: "Splits",
  leden: "Leden",
}

export const brandsOf = (group: Group): string[] => [
  ...new Set(group.glasses.map((glass) => glass.brand)),
]

export function GroupScreen() {
  const { groupId } = useParams({ from: "/app/groepen/$groupId" })
  const { tab = "klassement" } = useSearch({ from: "/app/groepen/$groupId" })
  const query = useGroup(groupId)
  if (query.isPending) return <Loading />
  if (query.isError) return <Failed error={query.error} onRetry={() => query.refetch()} />
  const group = query.data
  const count = group.members.length

  return (
    <main className="screen screen--group">
      <TopBar
        title={group.name}
        detail={`${count} ${count === 1 ? "lid" : "leden"}`}
        back={(arrow) => (
          <Link to="/groepen" className="back" aria-label="Terug naar je groepen">
            {arrow}
          </Link>
        )}
      />
      <nav className="segments" aria-label="Onderdelen van de groep">
        {GROUP_TABS.map((name) => (
          <Link
            key={name}
            to="/groepen/$groupId"
            params={{ groupId }}
            search={{ tab: name }}
            replace
            aria-current={name === tab ? "page" : undefined}
          >
            {TAB_NAMES[name]}
          </Link>
        ))}
      </nav>
      {tab === "klassement" && <Standings group={group} />}
      {tab === "glazen" && <Glasses group={group} />}
      {tab === "splits" && <Splits group={group} />}
      {tab === "leden" && <Members group={group} />}
      <div className="playbar">
        <Link
          to={
            group.glasses.length > 0
              ? "/groepen/$groupId/split"
              : "/groepen/$groupId/glas"
          }
          params={{ groupId }}
          className="btn btn--primary btn--play"
        >
          <Plus aria-hidden />
          {group.glasses.length > 0 ? "Nieuwe split" : "Glas toevoegen"}
        </Link>
      </div>
    </main>
  )
}

const FORMER_MEMBER = { name: "Oud-lid", photo_url: null }

const memberOf = (group: Group, userId: string) =>
  group.members.find((member) => member.id === userId) ?? FORMER_MEMBER

interface PlayerProps {
  group: Group
  userId: string
  detail?: React.ReactNode
}

function Player({ group, userId, detail }: PlayerProps) {
  const me = useMyId()
  const user = memberOf(group, userId)
  return (
    <>
      <Avatar user={user} />
      <span className="row__text">
        <span className="row__name">
          {user.name}
          {userId === me && <span className="badge">jij</span>}
        </span>
        {detail && <span className="row__detail">{detail}</span>}
      </span>
    </>
  )
}

function Standings({ group }: { group: Group }) {
  const board = useLeaderboard(group.id)
  const splits = useSplits(group.id)
  if (board.isPending || splits.isPending) return <div className="skeleton" />
  if (board.isError) return <FormError error={board.error} />

  const brands = brandsOf(group)
  if (board.data.total.length === 0) {
    return (
      <Empty title="Nog geen scores">
        <p>
          {brands.length === 0
            ? "Voeg eerst een glas toe en trek er een lijn op. Daarna kan iedereen spelen."
            : "Neem een slok, maak een foto en zet als eerste een score neer."}
        </p>
      </Empty>
    )
  }

  return (
    <>
      <Card title="Totaal" detail="Som van je beste score per merk">
        <ol className="list">
          {board.data.total.map((entry) => (
            <li key={entry.user_id} className="row">
              <span className="row__rank">{entry.rank}</span>
              <Player
                group={group}
                userId={entry.user_id}
                detail={`${entry.brands_played} van ${brands.length} merken`}
              />
              <span className="row__score">{formatScore(entry.score)}</span>
            </li>
          ))}
        </ol>
      </Card>
      {board.data.brands.map(({ brand, entries }) => (
        <Card
          key={brand}
          title={brand}
          image={group.glasses.find((glass) => glass.brand === brand)?.photo_url}
        >
          <ol className="list">
            {entries.map((entry) => {
              const split = splits.data?.findLast(
                (s) =>
                  s.user_id === entry.user_id &&
                  s.brand === brand &&
                  s.score === entry.score,
              )
              return (
                <li key={entry.user_id}>
                  <SplitLink split={split} groupId={group.id} tab="klassement">
                    <span className="row__rank">{entry.rank}</span>
                    <Player
                      group={group}
                      userId={entry.user_id}
                      detail={split && formatMiss(split)}
                    />
                    <span className="row__score">{formatScore(entry.score)}</span>
                  </SplitLink>
                </li>
              )
            })}
          </ol>
        </Card>
      ))}
    </>
  )
}

interface SplitLinkProps {
  split?: Split
  groupId: string
  /** Waar je vertrekt, zodat de terugknop je daar weer brengt. */
  tab: GroupTab
  children: React.ReactNode
}

function SplitLink({ split, groupId, tab, children }: SplitLinkProps) {
  if (!split) return <div className="row">{children}</div>
  return (
    <Link
      to="/groepen/$groupId/splits/$splitId"
      params={{ groupId, splitId: split.id }}
      search={{ tab }}
      className="row"
    >
      {children}
      <ChevronRight className="row__more" aria-hidden />
    </Link>
  )
}

function Glasses({ group }: { group: Group }) {
  if (group.glasses.length === 0) {
    return (
      <Empty title="Nog geen glazen">
        <p>Neem een foto van een vol glas en trek er de lijn op.</p>
      </Empty>
    )
  }
  return (
    <ul className="glasses">
      <li>
        <Link
          to="/groepen/$groupId/glas"
          params={{ groupId: group.id }}
          className="glasses__add"
        >
          <Plus aria-hidden />
          Glas toevoegen
        </Link>
      </li>
      {group.glasses.map((glass) => (
        <li key={glass.id} className="card">
          <GlassPhoto glass={glass} />
          <div className="glasses__text">
            <h2>{glass.brand}</h2>
            <p>Lijn op {formatScore(glass.line * 100)}%</p>
            <p>door {memberOf(group, glass.added_by).name}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

function GlassPhoto({ glass }: { glass: Glass }) {
  const y = glass.bottom - glass.line * (glass.bottom - glass.top)
  return (
    <div className="photo">
      <img src={glass.photo_url} alt={`Glas van ${glass.brand}`} loading="lazy" />
      <span className="photo__line" style={{ top: `${y * 100}%` }} />
    </div>
  )
}

function Splits({ group }: { group: Group }) {
  const splits = useSplits(group.id)
  if (splits.isPending) return <div className="skeleton" />
  if (splits.isError) return <FormError error={splits.error} />
  if (splits.data.length === 0) {
    return (
      <Empty title="Nog geen splits">
        <p>Elke slok die je fotografeert, komt hier te staan.</p>
      </Empty>
    )
  }
  return (
    <ul className="card list">
      {splits.data.map((split) => (
        <li key={split.id}>
          <SplitLink split={split} groupId={group.id} tab="splits">
            <img className="row__photo" src={split.photo_url} alt="" loading="lazy" />
            <span className="row__text">
              <span className="row__name">{memberOf(group, split.user_id).name}</span>
              <span className="row__detail">
                {split.brand}, {formatAgo(split.created_at)}
              </span>
              <span className="row__detail">{formatMiss(split)}</span>
            </span>
            <span className="row__score">{formatScore(split.score)}</span>
          </SplitLink>
        </li>
      ))}
    </ul>
  )
}

function Members({ group }: { group: Group }) {
  return (
    <>
      <ul className="card list">
        {group.members.map((member) => (
          <li key={member.id} className="row">
            <Player group={group} userId={member.id} />
          </li>
        ))}
      </ul>
      <section aria-labelledby="add-members">
        <h2 id="add-members">Vrienden toevoegen</h2>
        <AddMembers group={group} />
      </section>
      <LeaveGroup group={group} />
    </>
  )
}

function AddMembers({ group }: { group: Group }) {
  const friends = useFriends()
  const add = useAddMembers(group.id)
  if (friends.isPending) return <div className="skeleton" />
  if (friends.isError) {
    return (
      <div className="retry">
        <FormError error={friends.error} />
        <button
          type="button"
          className="btn btn--small"
          onClick={() => friends.refetch()}
        >
          Probeer opnieuw
        </button>
      </div>
    )
  }
  if (friends.data.length === 0) {
    return (
      <p className="lead">
        Je hebt nog geen vrienden toegevoegd. Dat doe je bij{" "}
        <Link to="/vrienden">Vrienden</Link>.
      </p>
    )
  }
  const others = friends.data.filter(
    (friend) => !group.members.some((member) => member.id === friend.id),
  )
  if (others.length === 0) {
    return (
      <p className="lead">
        Al je vrienden zitten in deze groep. Nieuwe vrienden voeg je toe bij{" "}
        <Link to="/vrienden">Vrienden</Link>.
      </p>
    )
  }
  return (
    <>
      <ul className="card list">
        {others.map((friend) => (
          <li key={friend.id} className="row">
            <Avatar user={friend} />
            <span className="row__text row__name">{friend.name}</span>
            <button
              type="button"
              className="btn btn--small"
              aria-label={`Voeg ${friend.name} toe`}
              disabled={add.isPending}
              onClick={() => add.mutate([friend.id])}
            >
              Voeg toe
            </button>
          </li>
        ))}
      </ul>
      <FormError error={add.error} />
    </>
  )
}

function LeaveGroup({ group }: { group: Group }) {
  const [asking, setAsking] = useState(false)
  const leave = useLeaveGroup(group.id)
  const navigate = useNavigate()
  if (!asking) {
    return (
      <button type="button" className="btn btn--quiet" onClick={() => setAsking(true)}>
        Groep verlaten
      </button>
    )
  }
  return (
    <div className="card card--pad" role="alertdialog" aria-labelledby="leave">
      <h2 id="leave">{group.name} verlaten?</h2>
      <p>
        Je scores blijven in de groep. Een lid moet je opnieuw toevoegen als je terug
        wilt.
      </p>
      <FormError error={leave.error} />
      <div className="buttons">
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => setAsking(false)}
        >
          Blijven
        </button>
        <button
          type="button"
          className="btn btn--danger"
          disabled={leave.isPending}
          onClick={() =>
            leave.mutate(undefined, { onSuccess: () => navigate({ to: "/groepen" }) })
          }
        >
          Verlaten
        </button>
      </div>
    </div>
  )
}

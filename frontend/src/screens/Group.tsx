import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router"
import { Plus } from "lucide-react"
import { useState } from "react"
import {
  useAddMembers,
  useFriends,
  useGroup,
  useLeaderboard,
  useLeaveGroup,
  useMyId,
  usePrefetchLeaderboard,
  useRemoveGlass,
  useSplits,
} from "@/api/queries"
import type { Glass, Group } from "@/api/types"
import { Avatar } from "@/components/Avatar"
import { Card } from "@/components/Card"
import { AskFirst, Question } from "@/components/Confirm"
import { SplitLink } from "@/components/SplitLink"
import { Empty, Failed, FormError, Loading } from "@/components/States"
import { BackLink, TopBar } from "@/components/TopBar"
import { formatAgo, formatMiss, formatScore } from "@/lib/format"
import { topOf } from "@/lib/glass"
import { GROUP_TABS, type GroupTab } from "@/lib/groupTabs"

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
  usePrefetchLeaderboard(groupId)
  const query = useGroup(groupId)
  if (query.isPending) return <Loading />
  if (query.isError) return <Failed query={query} />
  const group = query.data
  const count = group.members.length

  return (
    <main className="screen screen--group">
      <TopBar
        title={group.name}
        detail={`${count} ${count === 1 ? "lid" : "leden"}`}
        back={<BackLink to="/groepen" label="Terug naar je groepen" />}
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
  if (board.isPending) return <div className="skeleton" />
  if (board.isError) return <FormError error={board.error} />

  // Ook een merk waarvan het glas gewist is, telt nog mee.
  const brands = new Set([
    ...brandsOf(group),
    ...board.data.brands.map(({ brand }) => brand),
  ])
  if (board.data.total.length === 0) {
    return (
      <Empty title="Nog geen scores">
        <p>
          {brands.size === 0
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
                detail={`${entry.brands_played} van ${brands.size} merken`}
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
          image={group.glasses.find((glass) => glass.brand === brand)?.thumb_url}
        >
          <ol className="list">
            {entries.map((entry) => (
              <li key={entry.user_id}>
                <SplitLink
                  groupId={group.id}
                  splitId={entry.split_id}
                  from={{ tab: "klassement" }}
                >
                  <span className="row__rank">{entry.rank}</span>
                  <Player
                    group={group}
                    userId={entry.user_id}
                    detail={formatMiss(entry)}
                  />
                  <span className="row__score">{formatScore(entry.score)}</span>
                </SplitLink>
              </li>
            ))}
          </ol>
        </Card>
      ))}
    </>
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
        <GlassTile key={glass.id} group={group} glass={glass} />
      ))}
    </ul>
  )
}

function GlassTile({ group, glass }: { group: Group; glass: Glass }) {
  const [asking, setAsking] = useState(false)
  const remove = useRemoveGlass(group.id)
  const mine = glass.added_by === useMyId()
  if (asking)
    return (
      <li className="glasses__ask">
        <Question
          title={`Glas van ${glass.brand} wissen?`}
          keep="Behouden"
          confirm="Wissen"
          action={remove}
          onKeep={() => setAsking(false)}
          onConfirm={() => remove.mutate(glass.id)}
        >
          De foto verdwijnt voor iedereen in de groep. Scores met dit glas blijven staan.
        </Question>
      </li>
    )
  return (
    <li className="card">
      <GlassPhoto glass={glass} />
      <div className="glasses__text">
        <h2>{glass.brand}</h2>
        <p>Lijn op {formatScore(glass.line * 100)}%</p>
        <p>door {memberOf(group, glass.added_by).name}</p>
      </div>
      {mine && (
        <button
          type="button"
          className="btn btn--small btn--quiet btn--muted glasses__erase"
          aria-label={`Wis het glas van ${glass.brand}`}
          onClick={() => setAsking(true)}
        >
          Wissen
        </button>
      )}
    </li>
  )
}

function GlassPhoto({ glass }: { glass: Glass }) {
  return (
    <div className="photo">
      <img src={glass.photo_url} alt={`Glas van ${glass.brand}`} loading="lazy" />
      <span className="photo__line" style={topOf(glass, glass.line)} />
    </div>
  )
}

function Splits({ group }: { group: Group }) {
  const splits = useSplits(group.id)
  if (splits.isPending) return <div className="skeleton" />
  if (splits.isError) return <FormError error={splits.error} />
  const shown = splits.data.pages.flatMap((page) => page.splits)
  if (shown.length === 0) {
    return (
      <Empty title="Nog geen splits">
        <p>Elke slok die je fotografeert, komt hier te staan.</p>
      </Empty>
    )
  }
  return (
    <>
      <ul className="card list">
        {shown.map((split) => (
          <li key={split.id}>
            <SplitLink groupId={group.id} splitId={split.id} from={{ tab: "splits" }}>
              <img className="row__photo" src={split.thumb_url} alt="" loading="lazy" />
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
      {splits.hasNextPage && (
        <button
          type="button"
          className="btn"
          disabled={splits.isFetchingNextPage}
          onClick={() => splits.fetchNextPage()}
        >
          Toon meer
        </button>
      )}
    </>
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
  const leave = useLeaveGroup(group.id)
  const navigate = useNavigate()
  const last = group.members.length === 1
  return (
    <AskFirst
      button="Groep verlaten"
      title={`${group.name} verlaten?`}
      keep="Blijven"
      confirm="Verlaten"
      action={leave}
      onConfirm={() =>
        leave.mutate(undefined, { onSuccess: () => navigate({ to: "/groepen" }) })
      }
    >
      {last
        ? "Je bent het laatste lid. De groep verdwijnt met alle foto's en scores."
        : "Je scores blijven in de groep. Een lid moet je opnieuw toevoegen als je terug wilt."}
    </AskFirst>
  )
}

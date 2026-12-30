import { Share2, UserPlus } from "lucide-react"
import { type FormEvent, useState } from "react"
import { formatCode } from "@/api/code"
import {
  useAddFriend,
  useChangeCode,
  useFriends,
  useMe,
  useRemoveFriend,
} from "@/api/queries"
import type { User } from "@/api/types"
import { Avatar } from "@/components/Avatar"
import { Empty, Failed, FormError, Loading } from "@/components/States"
import { TopBar } from "@/components/TopBar"

export function Friends() {
  const me = useMe()
  const friends = useFriends()
  if (friends.isPending || !me.data) return <Loading />
  if (friends.isError) return <Failed query={friends} />
  return (
    <main className="screen">
      <TopBar title="Vrienden" />
      <MyCode code={me.data.code} />
      <AddFriend />
      <section aria-labelledby="friend-list">
        <h2 id="friend-list">Je vrienden</h2>
        {friends.data.length === 0 ? (
          <Empty title="Nog niemand">
            <p>
              Deel je link of vul het ID van een vriend in. Daarna kun je samen een groep
              maken.
            </p>
          </Empty>
        ) : (
          <ul className="card list">
            {friends.data.map((friend) => (
              <FriendRow key={friend.id} friend={friend} />
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}

function MyCode({ code }: { code: string }) {
  const [message, setMessage] = useState("")
  const url = `${window.location.origin}/vriend/${code}`

  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: "Split the Glass", text: "Speel je mee?", url })
      } else {
        await navigator.clipboard.writeText(url)
        setMessage("Link gekopieerd.")
      }
    } catch (error) {
      // Wie het deelvenster zelf sluit, hoeft geen foutmelding te zien.
      if (error instanceof DOMException && error.name === "AbortError") return
      setMessage(`Kopieer deze link zelf: ${url}`)
    }
  }

  return (
    <section className="card card--pad mycode" aria-labelledby="my-code">
      <h2 id="my-code">Jouw ID</h2>
      <p className="mycode__code">{formatCode(code)}</p>
      <button type="button" className="btn" onClick={share}>
        <Share2 aria-hidden />
        Deel je link
      </button>
      <p role="status">{message}</p>
      <NewCode />
    </section>
  )
}

/** Voor wie iemand niet meer als vriend wil, maar die het oude ID nog heeft. */
function NewCode() {
  const [asking, setAsking] = useState(false)
  const change = useChangeCode()
  if (!asking)
    return (
      <button
        type="button"
        className="btn btn--small btn--quiet btn--muted"
        onClick={() => setAsking(true)}
      >
        Nieuw ID
      </button>
    )
  return (
    <div className="mycode__new">
      <p>Een nieuw ID maken? Je oude ID en link werken dan niet meer.</p>
      <FormError error={change.error} />
      <div className="buttons">
        <button type="button" className="btn btn--small" onClick={() => setAsking(false)}>
          Behouden
        </button>
        <button
          type="button"
          className="btn btn--small btn--danger"
          disabled={change.isPending}
          onClick={() => change.mutate(undefined, { onSuccess: () => setAsking(false) })}
        >
          Nieuw ID maken
        </button>
      </div>
    </div>
  )
}

function AddFriend() {
  const [code, setCode] = useState("")
  const add = useAddFriend()

  function submit(event: FormEvent) {
    event.preventDefault()
    if (code.trim()) add.mutate(code, { onSuccess: () => setCode("") })
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="field">
        <label htmlFor="friend-code">ID of link van je vriend</label>
        <div className="field__row">
          <input
            id="friend-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
          />
          <button type="submit" className="btn btn--primary" disabled={add.isPending}>
            <UserPlus aria-hidden />
            Toevoegen
          </button>
        </div>
      </div>
      <FormError error={add.error} />
      <p role="status">{add.data && `${add.data.name} staat nu bij je vrienden.`}</p>
    </form>
  )
}

function FriendRow({ friend }: { friend: User }) {
  const { id, name } = friend
  const [asking, setAsking] = useState(false)
  const remove = useRemoveFriend()
  if (!asking) {
    return (
      <li className="row">
        <Avatar user={friend} />
        <span className="row__text row__name">{name}</span>
        <button
          type="button"
          className="btn btn--small btn--quiet btn--muted"
          aria-label={`Verwijder ${name}`}
          onClick={() => setAsking(true)}
        >
          Verwijder
        </button>
      </li>
    )
  }
  return (
    <li className="confirm">
      <div className="confirm__who">
        <Avatar user={friend} />
        <span className="row__text row__name">{name} verwijderen?</span>
      </div>
      <FormError error={remove.error} />
      <div className="buttons">
        <button type="button" className="btn btn--small" onClick={() => setAsking(false)}>
          Behouden
        </button>
        <button
          type="button"
          className="btn btn--small btn--danger"
          disabled={remove.isPending}
          onClick={() => remove.mutate(id)}
        >
          Verwijderen
        </button>
      </div>
    </li>
  )
}

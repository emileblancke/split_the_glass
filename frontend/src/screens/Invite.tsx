import { useQuery } from "@tanstack/react-query"
import { Link, useNavigate, useParams } from "@tanstack/react-router"
import { useEffect } from "react"
import { useAddFriend, useApi, useMe } from "@/api/queries"
import { FormError, Loading } from "@/components/States"
import { pendingInvite } from "@/lib/pendingInvite"

export function Invite() {
  const { code } = useParams({ from: "/vriend/$code" })
  const api = useApi()
  const me = useMe()
  const navigate = useNavigate()
  const add = useAddFriend()
  const friend = useQuery({
    queryKey: ["invite", code],
    queryFn: () => api.findByCode(code),
    enabled: Boolean(me.data),
  })

  // De link is terug open, dus we hoeven hem niet langer te onthouden.
  useEffect(() => {
    if (me.data) pendingInvite.clear()
  }, [me.data])

  if (me.isPending || (me.data && friend.isPending)) return <Loading />

  if (!me.data) {
    return (
      <main className="screen">
        <div className="empty">
          <h1>Een vriend daagt je uit</h1>
          <p>
            Bij Split the Glass neem je één slok en probeer je zo dicht mogelijk bij de
            lijn uit te komen. Met een account speel je mee.
          </p>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              pendingInvite.set(code)
              navigate({ to: "/" })
            }}
          >
            Maak eerst een account
          </button>
        </div>
      </main>
    )
  }

  if (friend.isError || !friend.data) {
    return (
      <main className="screen">
        <div className="empty">
          <h1>Deze link werkt niet</h1>
          <p>Vraag je vriend om een nieuwe link, of voeg elkaar toe met een ID.</p>
          <Link to="/vrienden" className="btn btn--primary">
            Naar je vrienden
          </Link>
        </div>
      </main>
    )
  }

  const { name } = friend.data
  return (
    <main className="screen">
      <div className="empty">
        <h1>{name} wil met je spelen</h1>
        <p>Als vrienden kunnen jullie samen in een groep en elkaars scores zien.</p>
        <FormError error={add.error} />
        <button
          type="button"
          className="btn btn--primary"
          disabled={add.isPending}
          onClick={() =>
            add.mutate(code, { onSuccess: () => navigate({ to: "/vrienden" }) })
          }
        >
          Word vrienden met {name}
        </button>
        <Link to="/groepen" className="btn btn--quiet">
          Nu niet
        </Link>
      </div>
    </main>
  )
}

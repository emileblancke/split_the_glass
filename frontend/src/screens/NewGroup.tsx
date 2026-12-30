import { Link, useNavigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { useCreateGroup, useFriends } from "@/api/queries"
import { Avatar } from "@/components/Avatar"
import { Failed, FormError, Loading } from "@/components/States"
import { TopBar } from "@/components/TopBar"
import { Field } from "./Start"

export function NewGroup() {
  const friends = useFriends()
  const create = useCreateGroup()
  const navigate = useNavigate()
  const [nameError, setNameError] = useState<string>()
  if (friends.isPending) return <Loading />
  if (friends.isError)
    return <Failed error={friends.error} onRetry={() => friends.refetch()} />

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get("group") ?? "").trim()
    setNameError(name ? undefined : "Geef je groep een naam.")
    if (!name) return
    create.mutate(
      { name, member_ids: data.getAll("friend").map(String) },
      {
        onSuccess: ({ id }) =>
          navigate({
            to: "/groepen/$groupId",
            params: { groupId: id },
            search: { tab: "glazen" },
            replace: true,
          }),
      },
    )
  }

  return (
    <main className="screen">
      <TopBar
        title="Nieuwe groep"
        back={(arrow) => (
          <Link to="/groepen" className="back" aria-label="Terug naar je groepen">
            {arrow}
          </Link>
        )}
      />
      <form className="form" onSubmit={submit} noValidate>
        <Field label="Naam van de groep" name="group" maxLength={40} error={nameError} />
        <fieldset>
          <legend>Wie speelt er mee?</legend>
          {friends.data.length === 0 ? (
            <p className="lead">
              Je hebt nog geen vrienden toegevoegd. Dat kan ook later, bij{" "}
              <Link to="/vrienden">Vrienden</Link>.
            </p>
          ) : (
            <ul className="card list">
              {friends.data.map((friend) => (
                <li key={friend.id}>
                  <label className="row check">
                    <Avatar name={friend.name} />
                    <span className="row__text row__name">{friend.name}</span>
                    <input type="checkbox" name="friend" value={friend.id} />
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <FormError error={create.error} />
        <button type="submit" className="btn btn--primary" disabled={create.isPending}>
          {create.isPending ? "Even geduld…" : "Groep maken"}
        </button>
      </form>
    </main>
  )
}

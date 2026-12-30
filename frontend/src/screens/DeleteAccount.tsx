import { type FormEvent, useState } from "react"
import { useDeleteAccount } from "@/api/queries"
import { Field } from "@/components/Field"
import { FormError } from "@/components/States"
import { BackLink, TopBar } from "@/components/TopBar"

export function DeleteAccount() {
  const [password, setPassword] = useState("")
  const remove = useDeleteAccount()

  function submit(event: FormEvent) {
    event.preventDefault()
    remove.mutate(password)
  }

  return (
    <main className="screen">
      <TopBar
        title="Account wissen"
        back={<BackLink to="/profiel" label="Terug naar je profiel" />}
      />
      <div className="card card--pad">
        <h2>Dit verdwijnt, voor jou en voor je groepen</h2>
        <ul className="bullets">
          <li>je naam, e-mailadres en profielfoto</li>
          <li>al je splits en scores, ook in groepen die je verlaten hebt</li>
          <li>de glazen die je toevoegde</li>
          <li>je vrienden, en groepen waar je het laatste lid bent</li>
        </ul>
        <p>Splits van anderen blijven staan. Je kan dit niet ongedaan maken.</p>
      </div>
      <form className="form" onSubmit={submit}>
        <Field
          label="Je wachtwoord"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        <FormError error={remove.error} />
        <button type="submit" className="btn btn--danger" disabled={remove.isPending}>
          Account definitief wissen
        </button>
      </form>
    </main>
  )
}

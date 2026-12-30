import { Navigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { useMe, useSignIn } from "@/api/queries"
import type { NewAccount } from "@/api/types"
import { DemoNote } from "@/components/DemoNote"
import { Field } from "@/components/Field"
import { FormError, Loading } from "@/components/States"
import { pendingInvite } from "@/lib/pendingInvite"

type Mode = "register" | "login"

function problems(
  mode: Mode,
  { name, email, password }: NewAccount,
): Partial<NewAccount> {
  const found: Partial<NewAccount> = {}
  if (mode === "register" && !name.trim()) found.name = "Vul je naam in."
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) found.email = "Vul een geldig e-mailadres in."
  if (mode === "register" && password.length < 8) {
    found.password = "Kies een wachtwoord van minstens 8 tekens."
  } else if (!password) {
    found.password = "Vul je wachtwoord in."
  }
  return found
}

export function Start() {
  const me = useMe()
  const [mode, setMode] = useState<Mode>("register")
  if (me.isPending) return <Loading />
  if (me.data) {
    const code = pendingInvite.get()
    if (code) return <Navigate to="/vriend/$code" params={{ code }} replace />
    return <Navigate to="/groepen" replace />
  }
  return (
    <main className="screen start">
      <header className="start__head">
        <img src="/favicon.svg" alt="" width="72" height="72" />
        <h1>Split the Glass</h1>
        <p>Trek een lijn op je glas. Neem één slok. Wie zit er het dichtst bij?</p>
      </header>
      <SignInForm key={mode} mode={mode} />
      <button
        type="button"
        className="btn btn--quiet"
        onClick={() => setMode(mode === "register" ? "login" : "register")}
      >
        {mode === "register" ? "Ik heb al een account" : "Ik ben nieuw hier"}
      </button>
      <DemoNote />
    </main>
  )
}

function SignInForm({ mode }: { mode: Mode }) {
  const [errors, setErrors] = useState<Partial<NewAccount>>({})
  const signIn = useSignIn(mode)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const text = (name: string) => String(data.get(name) ?? "")
    const fields = {
      name: text("name"),
      email: text("email"),
      password: text("password"),
    }
    const found = problems(mode, fields)
    setErrors(found)
    const [first] = Object.keys(found)
    if (first)
      event.currentTarget.querySelector<HTMLInputElement>(`[name=${first}]`)?.focus()
    else signIn.mutate(fields)
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      {mode === "register" && (
        <Field
          label="Naam"
          name="name"
          autoComplete="nickname"
          maxLength={40}
          error={errors.name}
        />
      )}
      <Field
        label="E-mailadres"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        error={errors.email}
      />
      <Field
        label="Wachtwoord"
        name="password"
        type="password"
        autoComplete={mode === "register" ? "new-password" : "current-password"}
        error={errors.password}
      />
      <FormError error={signIn.error} />
      <button type="submit" className="btn btn--primary" disabled={signIn.isPending}>
        {signIn.isPending
          ? "Even geduld…"
          : mode === "register"
            ? "Account maken"
            : "Inloggen"}
      </button>
    </form>
  )
}

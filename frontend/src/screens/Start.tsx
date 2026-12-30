import { Navigate } from "@tanstack/react-router"
import { type FormEvent, useState } from "react"
import { isDemo } from "@/api/env"
import { useMe, useSignIn } from "@/api/queries"
import { FormError, Loading } from "@/components/States"
import { pendingInvite } from "@/lib/pendingInvite"

type Mode = "register" | "login"
type Fields = { name: string; email: string; password: string }

function problems(mode: Mode, { name, email, password }: Fields): Partial<Fields> {
  const found: Partial<Fields> = {}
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
      {isDemo && (
        <p className="note">
          Dit is een demo. Je account en je foto's blijven op dit toestel, en je
          medespelers zijn verzonnen.
        </p>
      )}
    </main>
  )
}

function SignInForm({ mode }: { mode: Mode }) {
  const [errors, setErrors] = useState<Partial<Fields>>({})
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

type FieldProps = React.ComponentProps<"input"> & {
  label: string
  name: string
  error?: string
}

export function Field({ label, error, ...input }: FieldProps) {
  const errorId = `${input.name}-error`
  return (
    <div className="field">
      <label htmlFor={input.name}>{label}</label>
      <input
        id={input.name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...input}
      />
      {error && (
        <p id={errorId} className="field__error">
          {error}
        </p>
      )}
    </div>
  )
}

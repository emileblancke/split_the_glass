import type { ReactNode } from "react"

export function Loading() {
  return (
    <main className="screen" aria-busy="true">
      <p className="visually-hidden" role="status">
        Laden…
      </p>
      <div className="skeleton skeleton--title" />
      <div className="skeleton" />
      <div className="skeleton" />
    </main>
  )
}

export function Failed({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <main className="screen">
      <div className="empty" role="alert">
        <h1>Dit lukt even niet</h1>
        <p>{error.message}</p>
        <button type="button" className="btn btn--primary" onClick={onRetry}>
          Probeer opnieuw
        </button>
      </div>
    </main>
  )
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {children}
    </div>
  )
}

export function FormError({ error }: { error: Error | null }) {
  if (!error) return null
  return (
    <p className="error" role="alert">
      {error.message}
    </p>
  )
}

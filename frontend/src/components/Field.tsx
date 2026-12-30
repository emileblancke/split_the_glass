import type { ComponentProps } from "react"

type Props = ComponentProps<"input"> & {
  label: string
  name: string
  error?: string
}

/** Een invoerveld met zijn naam en foutmelding. Kinderen komen eronder. */
export function Field({ label, error, children, ...input }: Props) {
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
      {children}
    </div>
  )
}

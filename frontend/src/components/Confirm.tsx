import { type ReactNode, useEffect, useId, useRef, useState } from "react"
import { FormError } from "./States"

interface ButtonsProps {
  keep: string
  confirm: string
  /** De wijziging die de rode knop start. */
  action: { error: Error | null; isPending: boolean }
  onKeep: () => void
  onConfirm: () => void
  small?: boolean
}

/** Links de veilige keuze, rechts in het rood wat niet meer terug kan. */
export function ConfirmButtons(props: ButtonsProps) {
  const { keep, confirm, action, onKeep, onConfirm, small } = props
  const size = small ? " btn--small" : ""
  return (
    <>
      <FormError error={action.error} />
      <div className="buttons">
        <button type="button" className={`btn${size}`} onClick={onKeep}>
          {keep}
        </button>
        <button
          type="button"
          className={`btn btn--danger${size}`}
          disabled={action.isPending}
          onClick={onConfirm}
        >
          {confirm}
        </button>
      </div>
    </>
  )
}

interface QuestionProps extends ButtonsProps {
  title: string
  children: ReactNode
}

/** De vraag zelf, in een kaart op de plaats van wat je aantikte. */
export function Question({ title, children, ...buttons }: QuestionProps) {
  const id = useId()
  const card = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // De vraag opent soms onder de rand van het scherm.
    card.current?.scrollIntoView({ block: "center" })
    card.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div
      ref={card}
      className="card card--pad"
      role="alertdialog"
      aria-labelledby={id}
      tabIndex={-1}
    >
      <h2 id={id}>{title}</h2>
      <p>{children}</p>
      <ConfirmButtons {...buttons} />
    </div>
  )
}

type AskFirstProps = Omit<QuestionProps, "onKeep"> & { button: string }

/** Een stille knop die eerst een vraag stelt. */
export function AskFirst({ button, ...question }: AskFirstProps) {
  const [asking, setAsking] = useState(false)
  if (asking) return <Question {...question} onKeep={() => setAsking(false)} />
  return (
    <button type="button" className="btn btn--quiet" onClick={() => setAsking(true)}>
      {button}
    </button>
  )
}

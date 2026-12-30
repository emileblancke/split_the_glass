import { createLink } from "@tanstack/react-router"
import { ArrowLeft } from "lucide-react"
import type { ComponentProps, ReactNode } from "react"

/** De pijl terug. Geef met `label` mee waarheen. */
export const BackLink = createLink(
  ({ label, href, ...link }: ComponentProps<"a"> & { label: string }) => (
    <a {...link} href={href} className="back" aria-label={label}>
      <ArrowLeft aria-hidden />
    </a>
  ),
)

interface Props {
  title: string
  detail?: string
  /** Meestal een `BackLink`. */
  back?: ReactNode
  action?: ReactNode
}

export function TopBar({ title, detail, back, action }: Props) {
  return (
    <header className="topbar">
      {back}
      <div className="topbar__text">
        <h1>{title}</h1>
        {detail && <p>{detail}</p>}
      </div>
      {action}
    </header>
  )
}

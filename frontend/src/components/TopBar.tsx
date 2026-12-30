import { ArrowLeft } from "lucide-react"
import type { ReactNode } from "react"

interface Props {
  title: string
  detail?: string
  /** Een link terug, met alleen het pijltje als inhoud. */
  back?: (content: ReactNode) => ReactNode
  action?: ReactNode
}

export function TopBar({ title, detail, back, action }: Props) {
  return (
    <header className="topbar">
      {back?.(<ArrowLeft aria-hidden />)}
      <div className="topbar__text">
        <h1>{title}</h1>
        {detail && <p>{detail}</p>}
      </div>
      {action}
    </header>
  )
}

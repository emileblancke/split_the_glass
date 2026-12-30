import { type ReactNode, useId } from "react"

interface Props {
  title: string
  detail?: string
  image?: string
  children: ReactNode
}

export function Card({ title, detail, image, children }: Props) {
  const id = useId()
  return (
    <section className="card" aria-labelledby={id}>
      <header className="card__head">
        {image && <img src={image} alt="" loading="lazy" />}
        <div>
          <h2 id={id}>{title}</h2>
          {detail && <p>{detail}</p>}
        </div>
      </header>
      {children}
    </section>
  )
}

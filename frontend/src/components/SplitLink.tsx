import { Link } from "@tanstack/react-router"
import { ChevronRight } from "lucide-react"
import type { ReactNode } from "react"
import type { GroupTab } from "@/lib/groupTabs"

interface Props {
  groupId: string
  splitId: string
  /** Waar je vertrekt, zodat de terugknop je daar weer brengt. */
  from: { tab: GroupTab } | { van: "beste" }
  children: ReactNode
}

/** Een rij in een lijst die naar één split leidt. */
export function SplitLink({ groupId, splitId, from, children }: Props) {
  return (
    <Link
      to="/groepen/$groupId/splits/$splitId"
      params={{ groupId, splitId }}
      search={from}
      className="row"
    >
      {children}
      <ChevronRight className="row__more" aria-hidden />
    </Link>
  )
}

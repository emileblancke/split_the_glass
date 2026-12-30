import { Link, Navigate, Outlet, useMatchRoute } from "@tanstack/react-router"
import { Beer, User, Users } from "lucide-react"
import { useMe } from "@/api/queries"
import { Failed, Loading } from "./States"

export function AppShell() {
  const me = useMe()
  const matchRoute = useMatchRoute()
  if (me.isPending) return <Loading />
  if (me.isError) return <Failed onRetry={() => me.refetch()} error={me.error} />
  if (!me.data) return <Navigate to="/" replace />

  // Tijdens een foto of een formulier leidt de navigatie alleen maar af.
  const group = matchRoute({ to: "/groepen/$groupId" })
  const showTabs =
    matchRoute({ to: "/groepen" }) ||
    (group && group.groupId !== "nieuw") ||
    matchRoute({ to: "/vrienden" }) ||
    matchRoute({ to: "/profiel" })

  return (
    <>
      <Outlet />
      {showTabs && (
        <nav className="tabbar" aria-label="Hoofdmenu">
          <Link to="/groepen">
            <Beer aria-hidden />
            Groepen
          </Link>
          <Link to="/vrienden">
            <Users aria-hidden />
            Vrienden
          </Link>
          <Link to="/profiel">
            <User aria-hidden />
            Profiel
          </Link>
        </nav>
      )}
    </>
  )
}

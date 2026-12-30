import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  type RouterHistory,
} from "@tanstack/react-router"
import { AppShell } from "./components/AppShell"
import { GROUP_TABS, type GroupTab } from "./lib/groupTabs"
import { BestSplits } from "./screens/BestSplits"
import { DeleteAccount } from "./screens/DeleteAccount"
import { Friends } from "./screens/Friends"
import { GroupScreen } from "./screens/Group"
import { Groups } from "./screens/Groups"
import { Invite } from "./screens/Invite"
import { NewGlass } from "./screens/NewGlass"
import { NewGroup } from "./screens/NewGroup"
import { NewSplit } from "./screens/NewSplit"
import { Profile } from "./screens/Profile"
import { ProfilePhoto } from "./screens/ProfilePhoto"
import { SplitDetail } from "./screens/SplitDetail"
import { Start } from "./screens/Start"

type Search = Record<string, unknown>

function tabFrom(search: Search): { tab?: GroupTab } {
  const tab = GROUP_TABS.find((name) => name === search.tab)
  return tab ? { tab } : {}
}

const root = createRootRoute({
  component: Outlet,
  notFoundComponent: () => (
    <main className="screen">
      <div className="empty">
        <h1>Deze pagina bestaat niet</h1>
        <p>De link is misschien oud of niet volledig.</p>
        <Link to="/groepen" className="btn btn--primary">
          Naar je groepen
        </Link>
      </div>
    </main>
  ),
})

const start = createRoute({ getParentRoute: () => root, path: "/", component: Start })
const invite = createRoute({
  getParentRoute: () => root,
  path: "/vriend/$code",
  component: Invite,
})
const app = createRoute({ getParentRoute: () => root, id: "app", component: AppShell })

const groups = createRoute({
  getParentRoute: () => app,
  path: "/groepen",
  component: Groups,
})
const newGroup = createRoute({
  getParentRoute: () => app,
  path: "/groepen/nieuw",
  component: NewGroup,
})
const group = createRoute({
  getParentRoute: () => app,
  path: "/groepen/$groupId",
  component: GroupScreen,
  validateSearch: tabFrom,
})
const newGlass = createRoute({
  getParentRoute: () => app,
  path: "/groepen/$groupId/glas",
  component: NewGlass,
})
const newSplit = createRoute({
  getParentRoute: () => app,
  path: "/groepen/$groupId/split",
  component: NewSplit,
})
const splitDetail = createRoute({
  getParentRoute: () => app,
  path: "/groepen/$groupId/splits/$splitId",
  component: SplitDetail,
  validateSearch: (search: Search): { nieuw?: true; tab?: GroupTab; van?: "beste" } => ({
    ...tabFrom(search),
    ...(search.van === "beste" && { van: "beste" }),
    ...(search.nieuw === true && { nieuw: true }),
  }),
})
const friends = createRoute({
  getParentRoute: () => app,
  path: "/vrienden",
  component: Friends,
})
const profile = createRoute({
  getParentRoute: () => app,
  path: "/profiel",
  component: Profile,
})

const profilePhoto = createRoute({
  getParentRoute: () => app,
  path: "/profiel/foto",
  component: ProfilePhoto,
})
const deleteAccount = createRoute({
  getParentRoute: () => app,
  path: "/profiel/wissen",
  component: DeleteAccount,
})
const bestSplits = createRoute({
  getParentRoute: () => app,
  path: "/profiel/beste-splits",
  component: BestSplits,
})

const routeTree = root.addChildren([
  start,
  invite,
  app.addChildren([
    groups,
    newGroup,
    group,
    newGlass,
    newSplit,
    splitDetail,
    friends,
    profile,
    profilePhoto,
    deleteAccount,
    bestSplits,
  ]),
])

export const createAppRouter = (history?: RouterHistory) =>
  createRouter({ routeTree, history, scrollRestoration: true })

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}

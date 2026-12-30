import { screen, waitFor } from "@testing-library/react"
import { expect, it } from "vitest"
import { ApiError, type GroupSummary, type User } from "@/api/types"
import { EMILE, renderApp, testApi } from "@/test/renderApp"

it("logt uit op al je toestellen", async () => {
  const api = testApi()
  await api.register(EMILE)
  let everywhere = false
  const { user } = renderApp("/profiel", {
    ...api,
    logoutEverywhere: async () => {
      everywhere = true
    },
  })
  await user.click(await screen.findByRole("button", { name: "Overal uitloggen" }))
  expect(await screen.findByRole("button", { name: "Account maken" })).toBeVisible()
  expect(everywhere).toBe(true)
})

it("toont de volgende speler niets van wie hier eerst speelde", async () => {
  const api = testApi()
  await api.register(EMILE)
  const secret: User = { id: "g", name: "Geheime vriend", photo_url: null }
  let friends = async (): Promise<User[]> => [secret]
  let groups = async (): Promise<GroupSummary[]> => {
    throw new ApiError(401, "Je bent niet ingelogd.")
  }
  const { user } = renderApp("/vrienden", {
    ...api,
    friends: () => friends(),
    groups: () => groups(),
  })
  await screen.findByText("Geheime vriend")
  // De sessie bleek ergens anders beëindigd, bijvoorbeeld in een ander tabblad.
  await user.click(screen.getByRole("link", { name: "Groepen" }))
  await user.type(await screen.findByLabelText("Naam"), "Lotte")
  await user.type(screen.getByLabelText("E-mailadres"), "lotte@voorbeeld.test")
  await user.type(screen.getByLabelText("Wachtwoord"), EMILE.password)
  // De lijst van de volgende speler is nog onderweg.
  friends = () => new Promise(() => {})
  groups = async () => []
  await user.click(screen.getByRole("button", { name: "Account maken" }))
  await screen.findByRole("heading", { name: "Nog geen groep" })
  await user.click(screen.getByRole("link", { name: "Vrienden" }))
  await waitFor(() => expect(screen.queryByText("Nog geen groep")).toBeNull())
  expect(screen.queryByText("Geheime vriend")).toBeNull()
})

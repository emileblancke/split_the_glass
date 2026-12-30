import { screen } from "@testing-library/react"
import { expect, it } from "vitest"
import { formatCode } from "@/api/code"
import { ApiError } from "@/api/types"
import { EMILE, renderApp, testApi } from "@/test/renderApp"

it("voegt een vriend toe met zijn ID", async () => {
  await testApi().register(EMILE)
  const { user } = renderApp("/vrienden")
  await user.type(await screen.findByLabelText("ID of link van je vriend"), "noor-2345")
  await user.click(screen.getByRole("button", { name: "Toevoegen" }))
  expect(await screen.findByText("Noor staat nu bij je vrienden.")).toBeVisible()
})
it("zegt dat een ID niet bestaat", async () => {
  await testApi().register(EMILE)
  const { user } = renderApp("/vrienden")
  await user.type(await screen.findByLabelText("ID of link van je vriend"), "ZZZZ-ZZZZ")
  await user.click(screen.getByRole("button", { name: "Toevoegen" }))
  expect(await screen.findByRole("alert")).toHaveTextContent("Dit ID bestaat niet.")
})
it("onthoudt een vriendenlink tot je een account hebt", async () => {
  const { user } = renderApp("/vriend/NOOR2345")
  await user.click(await screen.findByRole("button", { name: "Maak eerst een account" }))
  await user.type(await screen.findByLabelText("Naam"), EMILE.name)
  await user.type(screen.getByLabelText("E-mailadres"), EMILE.email)
  await user.type(screen.getByLabelText("Wachtwoord"), EMILE.password)
  await user.click(screen.getByRole("button", { name: "Account maken" }))
  await user.click(await screen.findByRole("button", { name: "Word vrienden met Noor" }))
  expect(await screen.findByRole("heading", { name: "Vrienden" })).toBeVisible()
  expect(await screen.findByText("Noor")).toBeVisible()
})
it("vraagt bevestiging met de naam en meldt het als verwijderen mislukt", async () => {
  const api = testApi()
  await api.register(EMILE)
  const { user } = renderApp("/vrienden", {
    ...api,
    removeFriend: async () => {
      throw new ApiError(500, "De server antwoordt niet.")
    },
  })
  await user.click(await screen.findByRole("button", { name: "Verwijder Jonas" }))
  expect(screen.getByText("Jonas verwijderen?")).toBeVisible()
  await user.click(screen.getByRole("button", { name: "Verwijderen" }))
  expect(await screen.findByRole("alert")).toHaveTextContent("De server antwoordt niet.")
})
it("biedt zonder groepen meteen een nieuwe groep aan", async () => {
  const api = testApi()
  await api.register(EMILE)
  renderApp("/groepen", { ...api, groups: async () => [] })
  expect(await screen.findByRole("heading", { name: "Nog geen groep" })).toBeVisible()
  expect(screen.getByRole("link", { name: "Nieuwe groep" })).toHaveClass("btn--primary")
})
it("maakt een nieuw ID, waarna het oude niet meer werkt", async () => {
  const api = testApi()
  const { code } = await api.register(EMILE)
  const { user } = renderApp("/vrienden", api)
  await user.click(await screen.findByRole("button", { name: "Nieuw ID" }))
  expect(screen.getByText(/je oude ID en link werken dan niet meer/i)).toBeVisible()
  await user.click(screen.getByRole("button", { name: "Nieuw ID maken" }))
  expect(await screen.findByRole("button", { name: "Nieuw ID" })).toBeVisible()
  expect(screen.queryByText(formatCode(code))).toBeNull()
  await expect(api.findByCode(code)).rejects.toMatchObject({ status: 404 })
})

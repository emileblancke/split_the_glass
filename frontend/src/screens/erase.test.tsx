import { screen, waitFor, within } from "@testing-library/react"
import { beforeEach, expect, it } from "vitest"
import type { Api } from "@/api/types"
import { EMILE, renderApp, testApi } from "@/test/renderApp"

const photo = new Blob(["x"], { type: "image/jpeg" })
const edges = { top: 0.16, bottom: 0.86, photo }

let api: Api
let groupId: string
let splitId: string

beforeEach(async () => {
  api = testApi()
  await api.register(EMILE)
  const group = await api.createGroup({ name: "Vrijdag", member_ids: ["demo-jonas"] })
  groupId = group.id
  const glass = await api.addGlass(groupId, { brand: "Stella", line: 0.6, ...edges })
  const split = { glass_id: glass.id, level: 0.5, adjusted: false, ...edges }
  splitId = (await api.addSplit(groupId, split)).id
})

it("wist je split na bevestiging en brengt je terug", async () => {
  const { user } = renderApp(`/groepen/${groupId}/splits/${splitId}?tab=splits`, api)
  await user.click(await screen.findByRole("button", { name: "Split wissen" }))
  const question = screen.getByRole("alertdialog", { name: "Deze split wissen?" })
  // Zo staat de vraag in beeld, en leest een schermlezer ze voor.
  expect(question).toHaveFocus()
  await user.click(within(question).getByRole("button", { name: "Wissen" }))
  expect(await screen.findByRole("heading", { name: "Nog geen splits" })).toBeVisible()
  expect((await api.splits(groupId)).splits).toEqual([])
})

it("laat je split staan als je je bedenkt", async () => {
  const { user } = renderApp(`/groepen/${groupId}/splits/${splitId}`, api)
  await user.click(await screen.findByRole("button", { name: "Split wissen" }))
  await user.click(screen.getByRole("button", { name: "Behouden" }))
  expect(screen.getByRole("button", { name: "Split wissen" })).toBeVisible()
  expect((await api.splits(groupId)).splits).toHaveLength(1)
})

it("biedt geen wisknop aan bij de split of het glas van een ander", async () => {
  const [demo] = await api.groups()
  const [split] = (await api.splits(demo?.id ?? "")).splits
  const { history } = renderApp(`/groepen/${demo?.id}/splits/${split?.id}`, api)
  await screen.findByRole("heading", { name: /^Split van/ })
  expect(screen.queryByRole("button", { name: "Split wissen" })).toBeNull()
  history.push(`/groepen/${demo?.id}?tab=glazen`)
  await screen.findAllByAltText(/^Glas van/)
  expect(screen.queryByRole("button", { name: /^Wis het glas/ })).toBeNull()
})

it("wist een glas, en het merk telt nog mee in het klassement", async () => {
  const { user } = renderApp(`/groepen/${groupId}?tab=glazen`, api)
  await user.click(await screen.findByRole("button", { name: "Wis het glas van Stella" }))
  const question = screen.getByRole("alertdialog", { name: "Glas van Stella wissen?" })
  await user.click(within(question).getByRole("button", { name: "Wissen" }))
  expect(await screen.findByRole("heading", { name: "Nog geen glazen" })).toBeVisible()
  await user.click(screen.getByRole("link", { name: "Klassement" }))
  expect(await screen.findByText("1 van 1 merken")).toBeVisible()
})

it("wist je account met je wachtwoord", async () => {
  const { user } = renderApp("/profiel", api)
  await user.click(await screen.findByRole("link", { name: "Account wissen" }))
  const button = await screen.findByRole("button", { name: "Account definitief wissen" })
  await user.type(screen.getByLabelText("Je wachtwoord"), "raad")
  await user.click(button)
  expect(await screen.findByRole("alert")).toHaveTextContent("Dit wachtwoord klopt niet.")
  await user.clear(screen.getByLabelText("Je wachtwoord"))
  await user.type(screen.getByLabelText("Je wachtwoord"), EMILE.password)
  await user.click(button)
  expect(await screen.findByRole("button", { name: "Account maken" })).toBeVisible()
  await expect(api.login(EMILE)).rejects.toMatchObject({ status: 401 })
})

it("waarschuwt het laatste lid dat de groep verdwijnt", async () => {
  const { id } = await api.createGroup({ name: "Alleen", member_ids: [] })
  const { user, history } = renderApp(`/groepen/${id}?tab=leden`, api)
  await user.click(await screen.findByRole("button", { name: "Groep verlaten" }))
  expect(screen.getByText(/De groep verdwijnt met alle foto's en scores/)).toBeVisible()
  await user.click(screen.getByRole("button", { name: "Verlaten" }))
  await waitFor(() => expect(history.location.pathname).toBe("/groepen"))
})

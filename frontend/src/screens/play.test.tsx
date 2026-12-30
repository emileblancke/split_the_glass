import { screen, waitFor, within } from "@testing-library/react"
import type { UserEvent } from "@testing-library/user-event"
import { beforeEach, expect, it, vi } from "vitest"
import { type Api, ApiError } from "@/api/types"
import { fakeCamera } from "@/test/fakeCamera"
import { EMILE, renderApp, testApi } from "@/test/renderApp"
import { renderScene } from "@/vision/scene"
import { FLAT, renderGlass } from "@/vision/synthetic"

// jsdom heeft geen camera en geen canvas: we leveren de pixels zelf aan.
const shot = vi.hoisted(() => ({ level: 0.55, glass: true }))
const VIEW = { lean: 15, focal: 1.05 }
vi.mock("@/camera/photo", () => ({
  createFrameGrabber: () => () => ({ frame: renderGlass({ noise: 4 }), view: FLAT }),
  photoFromVideo: async () => ({
    blob: new Blob(["x"], { type: "image/jpeg" }),
    frame: shot.glass
      ? renderScene({ level: shot.level, view: VIEW })
      : renderGlass({ width: 240, height: 320, noise: 4, halfWidth: 0 }),
    view: VIEW,
  }),
}))

/** Wacht tot de rand groen is en drukt dan op de sluiter. */
async function takePhoto(user: UserEvent) {
  const shutter = await screen.findByRole("button", { name: "Foto nemen" })
  await waitFor(() => expect(shutter).toBeEnabled())
  await user.click(shutter)
}

const file = new File(["x"], "glas.jpg", { type: "image/jpeg" })
const SPLIT = { adjusted: false, top: 0.16, bottom: 0.86, photo: file }
let api: Api
let groupId: string

beforeEach(async () => {
  fakeCamera()
  Object.assign(shot, { level: 0.55, glass: true })
  api = testApi()
  await api.register(EMILE)
  groupId = (await api.createGroup({ name: "Vrijdag", member_ids: [] })).id
})

const addGlass = (brand: string, line: number) =>
  api.addGlass(groupId, { brand, line, top: 0.16, bottom: 0.86, photo: file })

it("voegt een glas toe met een foto, een lijn en een merk", async () => {
  const { user } = renderApp(`/groepen/${groupId}/glas`, api)
  await takePhoto(user)
  await user.type(await screen.findByLabelText("Biermerk"), "Stella")
  await user.click(screen.getByRole("button", { name: "Glas bewaren" }))
  expect(await screen.findByRole("heading", { name: "Stella" })).toBeVisible()
  expect((await api.group(groupId)).glasses).toMatchObject([
    { brand: "Stella", line: 0.6 },
  ])
})

it("speelt een beurt van het plusje tot de score", async () => {
  await addGlass("Stella", 0.6)
  await addGlass("Duvel", 0.4)
  const { user } = renderApp(`/groepen/${groupId}`, api)
  await user.click(await screen.findByRole("link", { name: "Nieuwe split" }))
  await takePhoto(user)
  await user.click(await screen.findByRole("radio", { name: "Stella" }))
  await user.click(screen.getByRole("button", { name: "Toon mijn score" }))
  expect(await screen.findByText(/te veel gedronken/)).toBeVisible()
  const [split] = (await api.splits(groupId)).splits
  expect(split).toMatchObject({ brand: "Stella", adjusted: false })
  expect(split?.score).toBeGreaterThan(65)
  expect(split?.score).toBeLessThan(85)
})

it("verklapt de split-lijn niet voordat je je score vraagt", async () => {
  await addGlass("Stella", 0.6)
  const { user } = renderApp(`/groepen/${groupId}/split`, api)
  await takePhoto(user)
  expect(await screen.findByRole("slider", { name: "Bier" })).toBeVisible()
  expect(screen.queryByText(/split-lijn/i)).not.toBeInTheDocument()
})

it("merkt een versleepte meting als aangepast", async () => {
  await addGlass("Stella", 0.6)
  const { user } = renderApp(`/groepen/${groupId}/split`, api)
  await takePhoto(user)
  ;(await screen.findByRole("slider", { name: "Bier" })).focus()
  await user.keyboard("{ArrowUp}")
  await user.click(screen.getByRole("button", { name: "Toon mijn score" }))
  expect(await screen.findByText("Zelf aangepast")).toBeVisible()
})

it("laat je de lijn zelf zetten als de app geen glas vindt", async () => {
  await addGlass("Stella", 0.6)
  shot.glass = false
  const { user } = renderApp(`/groepen/${groupId}/split`, api)
  await takePhoto(user)
  expect(await screen.findByText(/Zet de strepen zelf/)).toBeVisible()
  screen.getByRole("slider", { name: "Bier" }).focus()
  await user.keyboard("{ArrowDown}")
  await user.click(screen.getByRole("button", { name: "Toon mijn score" }))
  expect(await screen.findByText("Zelf aangepast")).toBeVisible()
})

it("weigert een score zolang niemand het bier heeft aangeduid", async () => {
  await addGlass("Stella", 0.6)
  shot.glass = false
  const { user } = renderApp(`/groepen/${groupId}/split`, api)
  await takePhoto(user)
  ;(await screen.findByRole("slider", { name: "Rand" })).focus()
  await user.keyboard("{ArrowDown}")
  await user.click(screen.getByRole("button", { name: "Toon mijn score" }))
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Zet eerst de witte streep op het bier.",
  )
  expect((await api.splits(groupId)).splits).toHaveLength(0)
})

it("zegt dat je nog een glas moet kiezen", async () => {
  await addGlass("Stella", 0.6)
  await addGlass("Duvel", 0.4)
  const { user } = renderApp(`/groepen/${groupId}/split`, api)
  await takePhoto(user)
  await user.click(await screen.findByRole("button", { name: "Toon mijn score" }))
  expect(await screen.findByRole("alert")).toHaveTextContent("Kies eerst je glas.")
  await user.click(screen.getByRole("radio", { name: "Duvel" }))
  expect(screen.queryByRole("alert")).not.toBeInTheDocument()
})

it("biedt in een groep zonder glazen eerst een glas aan", async () => {
  renderApp(`/groepen/${groupId}`, api)
  expect(await screen.findByRole("link", { name: "Glas toevoegen" })).toBeVisible()
  expect(screen.queryByRole("link", { name: "Nieuwe split" })).not.toBeInTheDocument()
})

it("gaat van een split terug naar de lijst waar je vandaan kwam", async () => {
  const stella = await addGlass("Stella", 0.6)
  await api.addSplit(groupId, {
    glass_id: stella.id,
    level: 0.58,
    adjusted: false,
    top: 0.16,
    bottom: 0.86,
    photo: file,
  })
  const { user } = renderApp(`/groepen/${groupId}?tab=splits`, api)
  await user.click(await screen.findByRole("link", { name: /te veel gedronken/ }))
  await user.click(await screen.findByRole("link", { name: "Terug naar de splits" }))
  expect(await screen.findByRole("link", { name: "Splits" })).toHaveAttribute(
    "aria-current",
    "page",
  )
})

it("vraagt eerst om een glas als de inventaris leeg is", async () => {
  renderApp(`/groepen/${groupId}/split`, api)
  expect(await screen.findByRole("link", { name: "Glas toevoegen" })).toBeVisible()
})

it("toont het klassement in totaal en per merk", async () => {
  const stella = await addGlass("Stella", 0.6)
  await api.addSplit(groupId, {
    glass_id: stella.id,
    level: 0.58,
    adjusted: false,
    top: 0.16,
    bottom: 0.86,
    photo: file,
  })
  renderApp(`/groepen/${groupId}`, api)
  const total = await screen.findByRole("region", { name: "Totaal" })
  expect(within(total).getByText("90")).toBeVisible()
  expect(
    within(screen.getByRole("region", { name: "Stella" })).getByText("90"),
  ).toBeVisible()
})

it("voegt later nog een vriend toe aan de groep", async () => {
  const { user } = renderApp(`/groepen/${groupId}?tab=leden`, api)
  await user.click(await screen.findByRole("button", { name: "Voeg Jonas toe" }))
  expect(await screen.findByText("2 leden")).toBeVisible()
})

it("zegt niet dat iedereen meedoet als je vrienden niet laden", async () => {
  const broken: Api = {
    ...api,
    friends: async () => {
      throw new ApiError(403, "De server antwoordt niet.")
    },
  }
  renderApp(`/groepen/${groupId}?tab=leden`, broken)
  expect(await screen.findByRole("alert")).toHaveTextContent("De server antwoordt niet.")
  expect(screen.getByRole("button", { name: "Probeer opnieuw" })).toBeVisible()
  expect(screen.queryByText(/Al je vrienden/)).not.toBeInTheDocument()
})

it("zegt dat je nog geen vrienden hebt", async () => {
  renderApp(`/groepen/${groupId}?tab=leden`, { ...api, friends: async () => [] })
  expect(await screen.findByText(/Je hebt nog geen vrienden toegevoegd/)).toBeVisible()
})

it("toont je persoonlijke klassement via een knop in je profiel", async () => {
  const stella = await addGlass("Stella", 0.6)
  const base = { glass_id: stella.id, adjusted: false, top: 0.16, bottom: 0.86 }
  await api.addSplit(groupId, { ...base, level: 0.5, photo: file })
  await api.addSplit(groupId, { ...base, level: 0.58, photo: file })
  const { user } = renderApp("/profiel", api)
  await user.click(await screen.findByRole("link", { name: "Mijn beste splits" }))
  expect(await screen.findByRole("heading", { name: "Mijn beste splits" })).toBeVisible()
  const rows = await screen.findAllByRole("listitem")
  expect(rows).toHaveLength(2)
  expect(rows[0]).toHaveTextContent(/Stella.*Vrijdag.*90/)
  await user.click(within(rows[0] as HTMLElement).getByRole("link"))
  await user.click(
    await screen.findByRole("link", { name: "Terug naar je beste splits" }),
  )
  expect(await screen.findByRole("heading", { name: "Mijn beste splits" })).toBeVisible()
})

it("nodigt uit om te spelen als je nog geen splits hebt", async () => {
  renderApp("/profiel/beste-splits", api)
  expect(await screen.findByRole("heading", { name: "Nog geen splits" })).toBeVisible()
  expect(screen.getByRole("link", { name: "Naar je groepen" })).toBeVisible()
})

it("toont oudere splits pas als je erom vraagt", async () => {
  const { id } = await addGlass("Stella", 0.6)
  for (const level of [0.5, 0.55, 0.6])
    await api.addSplit(groupId, { ...SPLIT, glass_id: id, level })
  const { splits } = await api.splits(groupId)
  api.splits = async (_group, before) =>
    before
      ? { splits: splits.slice(2), more: false }
      : { splits: splits.slice(0, 2), more: true }
  const { user } = renderApp(`/groepen/${groupId}?tab=splits`, api)
  const more = await screen.findByRole("button", { name: "Toon meer" })
  expect(screen.getAllByRole("listitem")).toHaveLength(2)
  await user.click(more)
  await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(3))
  expect(screen.queryByRole("button", { name: "Toon meer" })).toBeNull()
})

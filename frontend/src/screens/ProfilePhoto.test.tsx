import { screen, waitFor } from "@testing-library/react"
import { beforeEach, expect, it, vi } from "vitest"
import { type Api, ApiError } from "@/api/types"
import { fakeCamera } from "@/test/fakeCamera"
import { EMILE, renderApp, testApi } from "@/test/renderApp"

vi.mock("@/camera/photo", () => ({
  selfieFromVideo: async () => ({
    blob: new Blob(["x"], { type: "image/jpeg" }),
    url: "data:image/jpeg;base64,eA==",
  }),
}))

const selfie = new Blob(["x"], { type: "image/jpeg" })
const shown = () => [...document.querySelectorAll<HTMLImageElement>("img.avatar")]
let api: Api

beforeEach(async () => {
  fakeCamera()
  localStorage.clear()
  sessionStorage.clear()
  api = testApi()
  await api.register(EMILE)
})

it("stelt een profielfoto in met de camera", async () => {
  const { user, history } = renderApp("/profiel", api)
  await user.click(await screen.findByRole("link", { name: "Profielfoto instellen" }))
  await user.click(await screen.findByRole("button", { name: "Foto nemen" }))
  await user.click(await screen.findByRole("button", { name: "Opnieuw" }))
  await user.click(await screen.findByRole("button", { name: "Foto nemen" }))
  await user.click(await screen.findByRole("button", { name: "Bewaren" }))
  expect(await screen.findByRole("link", { name: "Andere foto" })).toBeVisible()
  expect(history.location.pathname).toBe("/profiel")
  expect(shown()).toHaveLength(1)
  expect((await api.me())?.photo_url).toMatch(/^data:/)
})

it("toont je foto ook in je groepen, en meteen", async () => {
  await api.createGroup({ name: "Vrijdag", member_ids: [] })
  const { user } = renderApp("/groepen", api)
  await screen.findByRole("heading", { name: "Vrijdag" })
  const before = shown().length
  await user.click(screen.getByRole("link", { name: "Profiel" }))
  await user.click(await screen.findByRole("link", { name: "Profielfoto instellen" }))
  await user.click(await screen.findByRole("button", { name: "Foto nemen" }))
  await user.click(await screen.findByRole("button", { name: "Bewaren" }))
  await screen.findByRole("link", { name: "Andere foto" })
  await user.click(screen.getByRole("link", { name: "Groepen" }))
  await waitFor(() => expect(shown().length).toBeGreaterThan(before))
})

it("haalt je foto weg", async () => {
  await api.setPhoto(selfie)
  const { user } = renderApp("/profiel", api)
  await user.click(await screen.findByRole("button", { name: "Foto weghalen" }))
  expect(await screen.findByRole("link", { name: "Profielfoto instellen" })).toBeVisible()
  expect(shown()).toHaveLength(0)
})

it("zegt waarom bewaren niet lukt en houdt je foto vast", async () => {
  api.setPhoto = async () => {
    throw new ApiError(507, "De opslag is vol.")
  }
  const { user } = renderApp("/profiel/foto", api)
  await user.click(await screen.findByRole("button", { name: "Foto nemen" }))
  await user.click(await screen.findByRole("button", { name: "Bewaren" }))
  expect(await screen.findByRole("alert")).toHaveTextContent("De opslag is vol.")
  expect(screen.getByRole("button", { name: "Bewaren" })).toBeEnabled()
})

it("legt uit wat je moet doen als de camera geblokkeerd is", async () => {
  Object.defineProperty(navigator, "mediaDevices", { value: undefined })
  renderApp("/profiel/foto", api)
  expect(
    await screen.findByRole("heading", { name: "Geen toegang tot de camera" }),
  ).toBeVisible()
  expect(document.querySelector("input")).toBeNull()
})

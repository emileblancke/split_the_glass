import { afterEach, expect, it, vi } from "vitest"
import { httpApi } from "./http"

const respond = (status: number, body?: unknown) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  )

afterEach(() => vi.restoreAllMocks())

it("stuurt de inlogcookie mee", async () => {
  const fetch = respond(200, [])
  await httpApi.groups()
  expect(fetch).toHaveBeenCalledWith(
    "/api/v1/groups",
    expect.objectContaining({ credentials: "same-origin" }),
  )
})
it("ziet een 401 op je eigen profiel als niet ingelogd", async () => {
  respond(401, { detail: "Not authenticated" })
  expect(await httpApi.me()).toBeNull()
})
it("geeft de foutcode van de server door", async () => {
  respond(409, { detail: "Bestaat al" })
  await expect(
    httpApi.register({ name: "A", email: "a@b.test", password: "12345678" }),
  ).rejects.toMatchObject({ status: 409, message: "Bestaat al" })
})
it("meldt een verbroken verbinding als status 0", async () => {
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"))
  await expect(httpApi.groups()).rejects.toMatchObject({ status: 0 })
})
it("verstuurt een split als formulier met foto", async () => {
  const fetch = respond(200, {})
  await httpApi.addSplit("g1", {
    glass_id: "x",
    level: 0.5,
    adjusted: true,
    top: 0.1,
    bottom: 0.9,
    photo: new Blob(["x"], { type: "image/jpeg" }),
  })
  const body = fetch.mock.calls[0]?.[1]?.body as FormData
  expect(body.get("level")).toBe("0.5")
  expect(body.get("adjusted")).toBe("true")
  expect(body.get("photo")).toBeInstanceOf(Blob)
})
it("kan een antwoord zonder inhoud aan", async () => {
  respond(204)
  await expect(httpApi.logout()).resolves.toBeUndefined()
})

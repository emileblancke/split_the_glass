import { beforeEach, describe, expect, it } from "vitest"
import { EMILE, testApi } from "@/test/renderApp"
import type { Api } from "../types"

const photo = new Blob(["x"], { type: "image/jpeg" })
const edges = { top: 0.16, bottom: 0.86 }

let api: Api

beforeEach(() => {
  api = testApi()
})

describe("account", () => {
  it("is eerst niet ingelogd", async () => {
    expect(await api.me()).toBeNull()
  })
  it("logt in na het aanmaken van een account", async () => {
    await api.register(EMILE)
    expect(await api.me()).toMatchObject({ name: "Emile", email: EMILE.email })
  })
  it("blijft ingelogd als de app opnieuw opent", async () => {
    await api.register(EMILE)
    api = testApi()
    expect(await api.me()).toMatchObject({ email: EMILE.email })
  })
  it("weigert een e-mailadres dat al bestaat", async () => {
    await api.register(EMILE)
    await expect(
      api.register({ ...EMILE, email: "EMILE@voorbeeld.test" }),
    ).rejects.toMatchObject({ status: 409 })
  })
  it("weigert een fout wachtwoord", async () => {
    await api.register(EMILE)
    await api.logout()
    await expect(
      api.login({ email: EMILE.email, password: "fout" }),
    ).rejects.toMatchObject({
      status: 401,
    })
    expect(await api.me()).toBeNull()
  })
  it("bewaart het wachtwoord niet leesbaar in de browser", async () => {
    await api.register(EMILE)
    expect(JSON.stringify({ ...localStorage })).not.toContain(EMILE.password)
  })
  it("weigert alles als je niet ingelogd bent", async () => {
    await expect(api.groups()).rejects.toMatchObject({ status: 401 })
  })
})

describe("vrienden", () => {
  beforeEach(async () => {
    await api.register(EMILE)
  })
  it("voegt een vriend toe met zijn ID", async () => {
    await api.addFriend("noor-2345")
    expect((await api.friends()).map((f) => f.name)).toContain("Noor")
  })
  it("kent een onbekend ID niet", async () => {
    await expect(api.addFriend("ZZZZ-ZZZZ")).rejects.toMatchObject({ status: 404 })
  })
  it("laat je jezelf niet toevoegen", async () => {
    const me = await api.me()
    await expect(api.addFriend(me?.code ?? "")).rejects.toMatchObject({ status: 400 })
  })
  it("verwijdert een vriend", async () => {
    const friend = await api.addFriend("NOOR2345")
    await api.removeFriend(friend.id)
    expect((await api.friends()).map((f) => f.id)).not.toContain(friend.id)
  })
})

describe("groepen", () => {
  beforeEach(async () => {
    await api.register(EMILE)
  })
  it("start met een demogroep waarin al gespeeld is", async () => {
    const [demo] = await api.groups()
    expect(demo?.name).toContain("demo")
    expect((await api.splits(demo?.id ?? "")).splits.length).toBeGreaterThan(3)
  })
  it("maakt een groep met vrienden, en jij zit er zelf ook in", async () => {
    const noor = await api.addFriend("NOOR2345")
    const group = await api.createGroup({ name: "Vrijdag", member_ids: [noor.id] })
    expect(group.members.map((m) => m.name)).toEqual(["Emile", "Noor"])
  })
  it("laat later nog vrienden toe, maar nooit dubbel", async () => {
    const noor = await api.addFriend("NOOR2345")
    const { id } = await api.createGroup({ name: "Vrijdag", member_ids: [] })
    await api.addMembers(id, [noor.id])
    const group = await api.addMembers(id, [noor.id])
    expect(group.members).toHaveLength(2)
  })
  it("laat alleen vrienden toe in een groep", async () => {
    await expect(
      api.createGroup({ name: "Vrijdag", member_ids: ["onbekend"] }),
    ).rejects.toMatchObject({ status: 400 })
  })
  it("verdwijnt uit je overzicht als je de groep verlaat", async () => {
    const { id } = await api.createGroup({ name: "Vrijdag", member_ids: [] })
    await api.leaveGroup(id)
    expect((await api.groups()).map((g) => g.id)).not.toContain(id)
    await expect(api.group(id)).rejects.toMatchObject({ status: 404 })
  })
})

describe("glazen en splits", () => {
  let groupId: string
  beforeEach(async () => {
    await api.register(EMILE)
    groupId = (await api.createGroup({ name: "Vrijdag", member_ids: [] })).id
  })
  it("voegt een glas toe aan de inventaris van de groep", async () => {
    await api.addGlass(groupId, { brand: "Jupiler", line: 0.6, photo, ...edges })
    const { glasses } = await api.group(groupId)
    expect(glasses).toMatchObject([{ brand: "Jupiler", line: 0.6 }])
  })
  it("gebruikt de bestaande schrijfwijze van een merk", async () => {
    await api.addGlass(groupId, { brand: "Jupiler", line: 0.6, photo, ...edges })
    const second = await api.addGlass(groupId, {
      brand: " jupiler ",
      line: 0.4,
      photo,
      ...edges,
    })
    expect(second.brand).toBe("Jupiler")
  })
  it("berekent de score van een split en zet hem in het klassement", async () => {
    const glass = await api.addGlass(groupId, {
      brand: "Stella",
      line: 0.6,
      photo,
      ...edges,
    })
    const split = await api.addSplit(groupId, {
      glass_id: glass.id,
      level: 0.57,
      adjusted: false,
      photo,
      ...edges,
    })
    expect(split).toMatchObject({
      brand: "Stella",
      line: 0.6,
      score: 85,
      adjusted: false,
    })
    const board = await api.leaderboard(groupId)
    expect(board.total).toMatchObject([{ score: 85, rank: 1, brands_played: 1 }])
    const summary = (await api.groups()).find((g) => g.id === groupId)
    expect(summary).toMatchObject({
      my_rank: 1,
      brands: ["Stella"],
      my_brands_played: ["Stella"],
    })
  })
  it("toont de nieuwste split eerst", async () => {
    const glass = await api.addGlass(groupId, {
      brand: "Stella",
      line: 0.6,
      photo,
      ...edges,
    })
    const base = { glass_id: glass.id, adjusted: false, photo, ...edges }
    await api.addSplit(groupId, { ...base, level: 0.5 })
    await api.addSplit(groupId, { ...base, level: 0.6 })
    expect((await api.splits(groupId)).splits.map((s) => s.level)).toEqual([0.6, 0.5])
  })
  it("zet je eigen beste splits uit al je groepen op een rij", async () => {
    const saturday = (await api.createGroup({ name: "Zaterdag", member_ids: [] })).id
    const add = async (group: string, brand: string, level: number) => {
      const glass = await api.addGlass(group, { brand, line: 0.6, photo, ...edges })
      const base = { glass_id: glass.id, adjusted: false, photo, ...edges }
      await api.addSplit(group, { ...base, level })
    }
    await add(groupId, "Stella", 0.5)
    await add(saturday, "Duvel", 0.59)
    expect(await api.bestSplits()).toMatchObject([
      { brand: "Duvel", score: 95, group_name: "Zaterdag" },
      { brand: "Stella", score: 50, group_name: "Vrijdag" },
    ])
  })
})

describe("wissen", () => {
  const photo = new Blob(["x"], { type: "image/jpeg" })
  const edges = { top: 0.16, bottom: 0.86, photo }

  it("wist een glas, maar laat de scores ermee staan", async () => {
    await api.register(EMILE)
    const { id } = await api.createGroup({ name: "Vrijdag", member_ids: [] })
    const glass = await api.addGlass(id, { brand: "Stella", line: 0.6, ...edges })
    const split = { glass_id: glass.id, level: 0.5, adjusted: false, ...edges }
    await api.addSplit(id, split)
    await api.removeGlass(id, glass.id)
    expect((await api.group(id)).glasses).toEqual([])
    expect((await api.leaderboard(id)).brands[0]?.brand).toBe("Stella")
    expect((await api.groups()).at(-1)?.brands).toEqual(["Stella"])
  })

  it("wist alleen je eigen splits en glazen", async () => {
    await api.register(EMILE)
    const [demo] = await api.groups()
    const group = await api.group(demo?.id ?? "")
    const [glass] = group.glasses
    const [split] = (await api.splits(group.id)).splits
    const refused = { status: 403 }
    await expect(api.removeGlass(group.id, glass?.id ?? "")).rejects.toMatchObject(
      refused,
    )
    await expect(api.removeSplit(group.id, split?.id ?? "")).rejects.toMatchObject(
      refused,
    )
  })

  it("wist een account pas met het juiste wachtwoord", async () => {
    await api.register(EMILE)
    await expect(api.deleteAccount("raad")).rejects.toMatchObject({ status: 403 })
    await api.deleteAccount(EMILE.password)
    expect(await api.me()).toBeNull()
    await expect(api.login(EMILE)).rejects.toMatchObject({ status: 401 })
    expect(await api.register(EMILE)).toMatchObject({ name: "Emile" })
  })
})

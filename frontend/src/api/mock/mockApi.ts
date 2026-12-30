import { buildLeaderboard } from "@/game/leaderboard"
import { scoreFor } from "@/game/score"
import type { SyntheticGlass } from "@/vision/synthetic"
import { normalizeCode } from "../code"
import {
  type Api,
  ApiError,
  type Glass,
  type Group,
  type Me,
  type Split,
  type User,
} from "../types"
import {
  DEMO_FRIENDS,
  DEMO_GLASSES,
  DEMO_GROUP_NAME,
  DEMO_PEOPLE,
  DEMO_SPLITS,
} from "./demoData"

// Speelt de backend na in de browser. Alles blijft op dit toestel.

const KEY = "split-the-glass-demo"
const DEMO_EDGES = { top: 0.16, bottom: 0.86 }

type Player = Omit<Me, "email" | "photo_url"> & { photo_url?: string | null }

interface Account extends Player {
  email: string
  password_check: string
  friend_ids: string[]
}

type Photo = { url: string } | { look: SyntheticGlass }
type StoredGlass = Omit<Glass, "photo_url" | "thumb_url"> & { photo: Photo }
type StoredSplit = Omit<Split, "photo_url" | "thumb_url"> & { photo: Photo }

interface StoredGroup {
  id: string
  name: string
  member_ids: string[]
  glasses: StoredGlass[]
  splits: StoredSplit[]
}

interface Database {
  session: string | null
  accounts: Account[]
  groups: StoredGroup[]
}

export interface MockOptions {
  storage: Storage
  storePhoto: (photo: Blob) => Promise<string>
  demoPhoto: (look: SyntheticGlass) => string
  latency?: number
}

/** Alleen om wachtwoorden in de demo niet leesbaar te bewaren. Dit is geen beveiliging. */
function scramble(password: string): string {
  let hash = 2166136261
  for (const char of password)
    hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619)
  return (hash >>> 0).toString(16)
}

const newId = () => Math.random().toString(36).slice(2, 12)

function newCode(): string {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
  return Array.from(
    { length: 8 },
    () => letters[Math.floor(Math.random() * letters.length)],
  ).join("")
}

// Een account van voor de profielfoto heeft er nog geen in de opslag staan.
const publicUser = ({ id, name, photo_url }: Player): User => ({
  id,
  name,
  photo_url: photo_url ?? null,
})

function demoGroupFor(userId: string): StoredGroup {
  const groupId = newId()
  const now = Date.now()
  const glasses = DEMO_GLASSES.map(({ brand, line, look }, index) => ({
    id: `${groupId}-${index}`,
    brand,
    line,
    ...DEMO_EDGES,
    photo: { look: { ...look, level: 0.9, foam: 0.08 } },
    added_by: DEMO_FRIENDS[index % 2] ?? userId,
  }))
  const splits = DEMO_SPLITS.flatMap(
    ({ brand, level, minutesAgo, user_id, adjusted }) => {
      const index = DEMO_GLASSES.findIndex((g) => g.brand === brand)
      const glass = glasses[index]
      if (!glass) return []
      return {
        id: newId(),
        group_id: groupId,
        user_id,
        brand,
        line: glass.line,
        level,
        adjusted: adjusted ?? false,
        score: scoreFor({ line: glass.line, level }),
        ...DEMO_EDGES,
        photo: { look: { ...DEMO_GLASSES[index]?.look, level, foam: 0.05 } },
        created_at: new Date(now - minutesAgo * 60_000).toISOString(),
      }
    },
  )
  return {
    id: groupId,
    name: DEMO_GROUP_NAME,
    member_ids: [userId, ...DEMO_FRIENDS],
    glasses,
    splits,
  }
}

export function createMockApi({
  storage,
  storePhoto,
  demoPhoto,
  latency = 250,
}: MockOptions): Api {
  const saved = storage.getItem(KEY)
  const db: Database = saved
    ? JSON.parse(saved)
    : { session: null, accounts: [], groups: [] }

  const save = () => {
    try {
      storage.setItem(KEY, JSON.stringify(db))
    } catch {
      // De opslag van de browser is vol: de demo werkt verder tot je ze sluit.
    }
  }
  const wait = () => new Promise((resolve) => setTimeout(resolve, latency))

  const current = (): Account => {
    const account = db.accounts.find((a) => a.id === db.session)
    if (!account) throw new ApiError(401, "Je bent niet ingelogd.")
    return account
  }
  const people = (): Player[] => [...db.accounts, ...DEMO_PEOPLE]
  const person = (id: string): User => {
    const user = people().find((p) => p.id === id)
    return user ? publicUser(user) : { id, name: "Onbekend", photo_url: null }
  }
  const byCode = (code: string): User => {
    const user = people().find((p) => p.code === normalizeCode(code))
    if (!user) throw new ApiError(404, "Dit ID bestaat niet.")
    return publicUser(user)
  }
  const myGroup = (id: string): StoredGroup => {
    const me = current()
    const group = db.groups.find((g) => g.id === id && g.member_ids.includes(me.id))
    if (!group) throw new ApiError(404, "Deze groep bestaat niet.")
    return group
  }
  const logout = async () => {
    await wait()
    db.session = null
    save()
  }
  const photoUrls = (photo: Photo) => {
    const url = "url" in photo ? photo.url : demoPhoto(photo.look)
    return { photo_url: url, thumb_url: url }
  }
  const showGlass = ({ photo, ...glass }: StoredGlass): Glass => ({
    ...glass,
    ...photoUrls(photo),
  })
  const showSplit = ({ photo, ...split }: StoredSplit): Split => ({
    ...split,
    ...photoUrls(photo),
  })
  const showGroup = (group: StoredGroup): Group => ({
    id: group.id,
    name: group.name,
    members: group.member_ids.map(person),
    glasses: group.glasses.map(showGlass),
  })
  // Ook die van splits, want het glas zelf kan gewist zijn.
  const brandsOf = ({ glasses, splits }: StoredGroup) => [
    ...new Set([...glasses, ...splits].map(({ brand }) => brand)),
  ]
  /** Een groep zonder leden kan niemand nog openen. */
  const dropEmptyGroups = () => {
    db.groups = db.groups.filter((group) => group.member_ids.length > 0)
  }
  const requireFriends = (ids: string[]) => {
    const { friend_ids } = current()
    if (!ids.every((id) => friend_ids.includes(id))) {
      throw new ApiError(400, "Je kunt alleen vrienden toevoegen.")
    }
  }
  const showMe = (account: Account): Me => ({
    ...publicUser(account),
    code: account.code,
    email: account.email,
  })
  const changePhoto = (photo_url: string | null): Me => {
    const me = current()
    me.photo_url = photo_url
    save()
    return showMe(me)
  }

  return {
    async me() {
      await wait()
      const account = db.accounts.find((a) => a.id === db.session)
      return account ? showMe(account) : null
    },
    async register({ name, email, password }) {
      await wait()
      const address = email.trim().toLowerCase()
      if (db.accounts.some((a) => a.email === address)) {
        throw new ApiError(409, "Er bestaat al een account met dit e-mailadres.")
      }
      const account: Account = {
        id: newId(),
        name: name.trim(),
        email: address,
        code: newCode(),
        password_check: scramble(password),
        friend_ids: [...DEMO_FRIENDS],
      }
      db.accounts.push(account)
      db.groups.push(demoGroupFor(account.id))
      db.session = account.id
      save()
      return showMe(account)
    },
    async login({ email, password }) {
      await wait()
      const address = email.trim().toLowerCase()
      const account = db.accounts.find((a) => a.email === address)
      if (!account || account.password_check !== scramble(password)) {
        throw new ApiError(401, "Dit e-mailadres of wachtwoord klopt niet.")
      }
      db.session = account.id
      save()
      return showMe(account)
    },
    logout,
    // De demo kent maar één toestel.
    logoutEverywhere: logout,
    async changeCode() {
      await wait()
      const me = current()
      me.code = newCode()
      save()
      return showMe(me)
    },
    async deleteAccount(password) {
      await wait()
      const me = current()
      if (me.password_check !== scramble(password))
        throw new ApiError(403, "Dit wachtwoord klopt niet.")
      for (const group of db.groups) {
        group.member_ids = group.member_ids.filter((id) => id !== me.id)
        group.splits = group.splits.filter((split) => split.user_id !== me.id)
        group.glasses = group.glasses.filter((glass) => glass.added_by !== me.id)
      }
      dropEmptyGroups()
      db.accounts = db.accounts.filter((account) => account !== me)
      for (const other of db.accounts)
        other.friend_ids = other.friend_ids.filter((id) => id !== me.id)
      db.session = null
      save()
    },
    async setPhoto(photo) {
      await wait()
      return changePhoto(await storePhoto(photo))
    },
    async removePhoto() {
      await wait()
      return changePhoto(null)
    },

    async friends() {
      await wait()
      return current().friend_ids.map(person)
    },
    async findByCode(code) {
      await wait()
      return byCode(code)
    },
    async addFriend(code) {
      await wait()
      const me = current()
      const friend = byCode(code)
      if (friend.id === me.id) throw new ApiError(400, "Dit is je eigen ID.")
      if (!me.friend_ids.includes(friend.id)) me.friend_ids.push(friend.id)
      const other = db.accounts.find((a) => a.id === friend.id)
      if (other && !other.friend_ids.includes(me.id)) other.friend_ids.push(me.id)
      save()
      return friend
    },
    async removeFriend(id) {
      await wait()
      const me = current()
      me.friend_ids = me.friend_ids.filter((friend) => friend !== id)
      const other = db.accounts.find((a) => a.id === id)
      if (other) other.friend_ids = other.friend_ids.filter((friend) => friend !== me.id)
      save()
    },

    async groups() {
      await wait()
      const me = current()
      return db.groups
        .filter((g) => g.member_ids.includes(me.id))
        .map((group) => ({
          id: group.id,
          name: group.name,
          members: group.member_ids.map(person),
          brands: brandsOf(group),
          my_brands_played: brandsOf(group).filter((brand) =>
            group.splits.some((s) => s.user_id === me.id && s.brand === brand),
          ),
          my_rank:
            buildLeaderboard(group.splits).total.find((e) => e.user_id === me.id)?.rank ??
            null,
        }))
    },
    async createGroup({ name, member_ids }) {
      await wait()
      const me = current()
      requireFriends(member_ids)
      const group: StoredGroup = {
        id: newId(),
        name: name.trim(),
        member_ids: [...new Set([me.id, ...member_ids])],
        glasses: [],
        splits: [],
      }
      db.groups.push(group)
      save()
      return showGroup(group)
    },
    async group(id) {
      await wait()
      return showGroup(myGroup(id))
    },
    async addMembers(groupId, memberIds) {
      await wait()
      const group = myGroup(groupId)
      requireFriends(memberIds)
      group.member_ids = [...new Set([...group.member_ids, ...memberIds])]
      save()
      return showGroup(group)
    },
    async leaveGroup(groupId) {
      await wait()
      const me = current()
      const group = myGroup(groupId)
      group.member_ids = group.member_ids.filter((id) => id !== me.id)
      dropEmptyGroups()
      save()
    },

    async addGlass(groupId, { brand, line, top, bottom, photo }) {
      await wait()
      const group = myGroup(groupId)
      const wanted = brand.trim()
      const known = brandsOf(group).find((b) => b.toLowerCase() === wanted.toLowerCase())
      const glass: StoredGlass = {
        id: newId(),
        brand: known ?? wanted,
        line,
        top,
        bottom,
        photo: { url: await storePhoto(photo) },
        added_by: current().id,
      }
      group.glasses.push(glass)
      save()
      return showGlass(glass)
    },
    async removeGlass(groupId, glassId) {
      await wait()
      const group = myGroup(groupId)
      const glass = group.glasses.find(({ id }) => id === glassId)
      if (!glass) throw new ApiError(404, "Dit glas bestaat niet in deze groep.")
      if (glass.added_by !== current().id)
        throw new ApiError(403, "Alleen wie een glas toevoegde, kan het wissen.")
      group.glasses = group.glasses.filter((other) => other !== glass)
      save()
    },
    async splits(groupId) {
      await wait()
      return { splits: myGroup(groupId).splits.map(showSplit).reverse(), more: false }
    },
    async split(groupId, splitId) {
      await wait()
      const split = myGroup(groupId).splits.find(({ id }) => id === splitId)
      if (!split) throw new ApiError(404, "Deze split bestaat niet.")
      return showSplit(split)
    },
    async removeSplit(groupId, splitId) {
      await wait()
      const group = myGroup(groupId)
      const split = group.splits.find(({ id }) => id === splitId)
      if (!split) throw new ApiError(404, "Deze split bestaat niet.")
      if (split.user_id !== current().id)
        throw new ApiError(403, "Je kunt alleen je eigen splits wissen.")
      group.splits = group.splits.filter((other) => other !== split)
      save()
    },
    async addSplit(groupId, { glass_id, level, adjusted, top, bottom, photo }) {
      await wait()
      const group = myGroup(groupId)
      const glass = group.glasses.find((g) => g.id === glass_id)
      if (!glass) throw new ApiError(404, "Dit glas bestaat niet in deze groep.")
      const split: StoredSplit = {
        id: newId(),
        group_id: groupId,
        user_id: current().id,
        brand: glass.brand,
        line: glass.line,
        level,
        adjusted,
        score: scoreFor({ line: glass.line, level }),
        top,
        bottom,
        photo: { url: await storePhoto(photo) },
        created_at: new Date().toISOString(),
      }
      group.splits.push(split)
      save()
      return showSplit(split)
    },
    async leaderboard(groupId) {
      await wait()
      return buildLeaderboard(myGroup(groupId).splits)
    },
    async bestSplits() {
      await wait()
      const me = current()
      return db.groups
        .filter((group) => group.member_ids.includes(me.id))
        .flatMap((group) =>
          group.splits
            .filter((split) => split.user_id === me.id)
            .map((split) => ({ ...showSplit(split), group_name: group.name })),
        )
        .sort((a, b) => b.score - a.score || a.created_at.localeCompare(b.created_at))
        .slice(0, 50)
    },
  }
}

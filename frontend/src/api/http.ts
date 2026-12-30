import { type Api, ApiError } from "./types"

const BASE = "/api/v1"

function detailOf(body: unknown): string {
  if (typeof body === "object" && body && "detail" in body) {
    if (typeof body.detail === "string") return body.detail
  }
  return "De server gaf een fout."
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(BASE + path, { ...init, credentials: "same-origin" })
  } catch {
    throw new ApiError(0, "Geen verbinding met de server.")
  }
  const body =
    response.status === 204 ? undefined : await response.json().catch(() => undefined)
  if (response.status === 413) throw new ApiError(413, "Deze foto is te groot.")
  if (!response.ok) throw new ApiError(response.status, detailOf(body))
  return body as T
}

const get = <T>(path: string) => request<T>(path)

const send = <T>(method: string, path: string, body?: unknown) =>
  request<T>(path, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

function upload<T>(path: string, fields: object): Promise<T> {
  const form = new FormData()
  for (const [name, value] of Object.entries(fields)) {
    if (value instanceof Blob) form.append(name, value, `${name}.jpg`)
    else form.append(name, String(value))
  }
  return request<T>(path, { method: "POST", body: form })
}

const id = encodeURIComponent

export const httpApi: Api = {
  async me() {
    try {
      return await get("/auth/me")
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null
      throw error
    }
  },
  register: (account) => send("POST", "/auth/register", account),
  login: (credentials) => send("POST", "/auth/login", credentials),
  logout: () => send("POST", "/auth/logout"),
  logoutEverywhere: () => send("DELETE", "/auth/sessions"),
  changeCode: () => send("POST", "/auth/me/code"),
  deleteAccount: (password) => send("POST", "/auth/me/delete", { password }),
  setPhoto: (photo) => upload("/auth/me/photo", { photo }),
  removePhoto: () => send("DELETE", "/auth/me/photo"),

  friends: () => get("/friends"),
  findByCode: (code) => get(`/users/by-code/${id(code)}`),
  addFriend: (code) => send("POST", "/friends", { code }),
  removeFriend: (friendId) => send("DELETE", `/friends/${id(friendId)}`),

  groups: () => get("/groups"),
  createGroup: (group) => send("POST", "/groups", group),
  group: (groupId) => get(`/groups/${id(groupId)}`),
  addMembers: (groupId, member_ids) =>
    send("POST", `/groups/${id(groupId)}/members`, { member_ids }),
  leaveGroup: (groupId) => send("DELETE", `/groups/${id(groupId)}/members/me`),

  addGlass: (groupId, glass) => upload(`/groups/${id(groupId)}/glasses`, glass),
  removeGlass: (groupId, glassId) =>
    send("DELETE", `/groups/${id(groupId)}/glasses/${id(glassId)}`),
  splits: (groupId, before) =>
    get(`/groups/${id(groupId)}/splits${before ? `?before=${id(before)}` : ""}`),
  removeSplit: (groupId, splitId) =>
    send("DELETE", `/groups/${id(groupId)}/splits/${id(splitId)}`),
  split: (groupId, splitId) => get(`/groups/${id(groupId)}/splits/${id(splitId)}`),
  addSplit: (groupId, split) => upload(`/groups/${id(groupId)}/splits`, split),
  leaderboard: (groupId) => get(`/groups/${id(groupId)}/leaderboard`),
  bestSplits: () => get("/splits/best"),
}

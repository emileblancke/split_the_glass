import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createContext, use } from "react"
import type { Api, Me, NewGlass, NewSplit, Split } from "./types"

export const ApiContext = createContext<Api | null>(null)

export function useApi(): Api {
  const api = use(ApiContext)
  if (!api) throw new Error("ApiContext ontbreekt")
  return api
}

export const keys = {
  me: ["me"] as const,
  friends: ["friends"] as const,
  groups: ["groups"] as const,
  /** Alles van alle groepen: de groep zelf, haar splits en haar klassement. */
  allGroups: ["group"] as const,
  group: (id: string) => ["group", id] as const,
  splits: (id: string) => ["group", id, "splits"] as const,
  leaderboard: (id: string) => ["group", id, "leaderboard"] as const,
  bestSplits: ["best-splits"] as const,
}

export function useMe() {
  const api = useApi()
  return useQuery({ queryKey: keys.me, queryFn: () => api.me(), staleTime: Infinity })
}

/** Alleen gebruiken op schermen achter de login. */
export function useMyId(): string {
  return useMe().data?.id ?? ""
}

export function useFriends() {
  const api = useApi()
  return useQuery({ queryKey: keys.friends, queryFn: () => api.friends() })
}

export function useGroups() {
  const api = useApi()
  return useQuery({ queryKey: keys.groups, queryFn: () => api.groups() })
}

export function useGroup(id: string) {
  const api = useApi()
  return useQuery({ queryKey: keys.group(id), queryFn: () => api.group(id) })
}

export function useSplits(groupId: string) {
  const api = useApi()
  return useQuery({ queryKey: keys.splits(groupId), queryFn: () => api.splits(groupId) })
}

export function useLeaderboard(groupId: string) {
  const api = useApi()
  return useQuery({
    queryKey: keys.leaderboard(groupId),
    queryFn: () => api.leaderboard(groupId),
  })
}

export function useBestSplits() {
  const api = useApi()
  return useQuery({ queryKey: keys.bestSplits, queryFn: () => api.bestSplits() })
}

export function useSignIn(kind: "register" | "login") {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (form: { name: string; email: string; password: string }): Promise<Me> =>
      kind === "register"
        ? api.register(form)
        : api.login({ email: form.email, password: form.password }),
    onSuccess: (me) => client.setQueryData(keys.me, me),
  })
}

export function useLogout() {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api.logout(),
    onSuccess: () => {
      client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== "me" })
      client.setQueryData(keys.me, null)
    },
  })
}

/** Zonder foto verdwijnt de foto die er stond. */
export function useSetPhoto() {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (photo: Blob | null) => (photo ? api.setPhoto(photo) : api.removePhoto()),
    onSuccess: (me) => {
      client.setQueryData(keys.me, me)
      client.invalidateQueries({ queryKey: keys.groups })
      client.invalidateQueries({ queryKey: keys.allGroups })
    },
  })
}

export function useAddFriend() {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (code: string) => api.addFriend(code),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.friends }),
  })
}

export function useRemoveFriend() {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.removeFriend(id),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.friends }),
  })
}

export function useCreateGroup() {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (group: { name: string; member_ids: string[] }) => api.createGroup(group),
    onSuccess: (group) => {
      client.setQueryData(keys.group(group.id), group)
      return client.invalidateQueries({ queryKey: keys.groups })
    },
  })
}

export function useAddMembers(groupId: string) {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (memberIds: string[]) => api.addMembers(groupId, memberIds),
    onSuccess: (group) => {
      client.setQueryData(keys.group(groupId), group)
      return client.invalidateQueries({ queryKey: keys.groups })
    },
  })
}

export function useLeaveGroup(groupId: string) {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api.leaveGroup(groupId),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: keys.bestSplits })
      return client.invalidateQueries({ queryKey: keys.groups })
    },
  })
}

export function useAddGlass(groupId: string) {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (glass: NewGlass) => api.addGlass(groupId, glass),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: keys.group(groupId) })
      client.invalidateQueries({ queryKey: keys.groups })
    },
  })
}

export function useAddSplit(groupId: string) {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (split: NewSplit) => api.addSplit(groupId, split),
    onSuccess: (split) => {
      client.setQueryData<Split[]>(keys.splits(groupId), (old) => [split, ...(old ?? [])])
      client.invalidateQueries({ queryKey: keys.group(groupId) })
      client.invalidateQueries({ queryKey: keys.groups })
      client.invalidateQueries({ queryKey: keys.bestSplits })
    },
  })
}

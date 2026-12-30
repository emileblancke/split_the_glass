import {
  type QueryClient,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  usePrefetchQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { createContext, use } from "react"
import type { Api, Group, Me, NewAccount, NewGlass, NewSplit } from "./types"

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
  group: (id: string) => ["group", id] as const,
  splits: (id: string) => ["group", id, "splits"] as const,
  split: (id: string, splitId: string) => ["group", id, "split", splitId] as const,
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
  return useInfiniteQuery({
    queryKey: keys.splits(groupId),
    queryFn: ({ pageParam }) => api.splits(groupId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: ({ splits, more }) => (more ? splits.at(-1)?.id : undefined),
  })
}

export function useSplit(groupId: string, splitId: string) {
  const api = useApi()
  return useQuery({
    queryKey: keys.split(groupId, splitId),
    queryFn: () => api.split(groupId, splitId),
  })
}

const leaderboardOf = (api: Api, groupId: string) =>
  queryOptions({
    queryKey: keys.leaderboard(groupId),
    queryFn: () => api.leaderboard(groupId),
  })

export function useLeaderboard(groupId: string) {
  return useQuery(leaderboardOf(useApi(), groupId))
}

/** Haalt het klassement al op terwijl de groep zelf nog laadt. */
export function usePrefetchLeaderboard(groupId: string) {
  usePrefetchQuery(leaderboardOf(useApi(), groupId))
}

export function useBestSplits() {
  const api = useApi()
  return useQuery({ queryKey: keys.bestSplits, queryFn: () => api.bestSplits() })
}

/** Wie in- of uitlogt, mag niets meer zien van wie hier eerst speelde. */
function startAfresh(client: QueryClient, me: Me | null) {
  client.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== "me" })
  client.setQueryData(keys.me, me)
}

export function useSignIn(kind: "register" | "login") {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (form: NewAccount): Promise<Me> =>
      kind === "register"
        ? api.register(form)
        : api.login({ email: form.email, password: form.password }),
    onSuccess: (me) => startAfresh(client, me),
  })
}

export function useLogout() {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ everywhere }: { everywhere: boolean }) =>
      everywhere ? api.logoutEverywhere() : api.logout(),
    onSuccess: () => startAfresh(client, null),
  })
}

// Na elke wijziging haalt de app opnieuw op wat er op het scherm staat. Dat staat in
// App.tsx. Hieronder staat alleen wat het antwoord zelf al meegeeft.

/** Zonder foto verdwijnt de foto die er stond. */
export function useSetPhoto() {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (photo: Blob | null) => (photo ? api.setPhoto(photo) : api.removePhoto()),
    onSuccess: (me) => client.setQueryData(keys.me, me),
  })
}

export function useDeleteAccount() {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (password: string) => api.deleteAccount(password),
    onSuccess: () => startAfresh(client, null),
  })
}

export function useChangeCode() {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api.changeCode(),
    onSuccess: (me) => client.setQueryData(keys.me, me),
  })
}

export function useAddFriend() {
  const api = useApi()
  return useMutation({ mutationFn: (code: string) => api.addFriend(code) })
}

export function useRemoveFriend() {
  const api = useApi()
  return useMutation({ mutationFn: (id: string) => api.removeFriend(id) })
}

export function useCreateGroup() {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (group: { name: string; member_ids: string[] }) => api.createGroup(group),
    onSuccess: (group) => client.setQueryData(keys.group(group.id), group),
  })
}

export function useAddMembers(groupId: string) {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (memberIds: string[]) => api.addMembers(groupId, memberIds),
    onSuccess: (group) => client.setQueryData(keys.group(groupId), group),
  })
}

export function useLeaveGroup(groupId: string) {
  const api = useApi()
  return useMutation({ mutationFn: () => api.leaveGroup(groupId) })
}

export function useAddGlass(groupId: string) {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (glass: NewGlass) => api.addGlass(groupId, glass),
    onSuccess: (glass) =>
      client.setQueryData<Group>(
        keys.group(groupId),
        (group) => group && { ...group, glasses: [...group.glasses, glass] },
      ),
  })
}

export function useAddSplit(groupId: string) {
  const api = useApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (split: NewSplit) => api.addSplit(groupId, split),
    onSuccess: (split) => client.setQueryData(keys.split(groupId, split.id), split),
  })
}

export function useRemoveGlass(groupId: string) {
  const api = useApi()
  return useMutation({ mutationFn: (id: string) => api.removeGlass(groupId, id) })
}

export function useRemoveSplit(groupId: string) {
  const api = useApi()
  return useMutation({ mutationFn: (id: string) => api.removeSplit(groupId, id) })
}

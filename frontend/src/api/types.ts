import type { Leaderboard } from "@/game/leaderboard"

// Het contract met de backend. De namen zijn snake_case, zoals Pydantic ze stuurt.

export interface User {
  id: string
  name: string
  photo_url: string | null
}

export interface Me extends User {
  /** Het ID waarmee vrienden je toevoegen, bijvoorbeeld K7QM-3XRT. */
  code: string
  email: string
}

export interface GroupSummary {
  id: string
  name: string
  members: User[]
  brands: string[]
  my_brands_played: string[]
  my_rank: number | null
}

/** Rand en bodem van het glas op de foto, als fractie van de fotohoogte. */
export interface GlassEdges {
  top: number
  bottom: number
}

export interface Glass extends GlassEdges {
  id: string
  brand: string
  /** Hoogte van de split-lijn: 0 = bodem, 1 = rand. */
  line: number
  photo_url: string
  /** Dezelfde foto in het klein, voor lijsten. */
  thumb_url: string
  added_by: string
}

export interface Group {
  id: string
  name: string
  members: User[]
  glasses: Glass[]
}

export interface Split extends GlassEdges {
  id: string
  group_id: string
  user_id: string
  brand: string
  line: number
  /** Gemeten bovenkant van het bier: 0 = bodem, 1 = rand. */
  level: number
  /** De speler heeft de meting zelf versleept. */
  adjusted: boolean
  score: number
  photo_url: string
  thumb_url: string
  created_at: string
}

/** De nieuwste eerst. Met het laatste id als `before` krijg je de volgende. */
export interface SplitPage {
  splits: Split[]
  more: boolean
}

/** Een van je eigen splits, met de groep waar je hem speelde. */
export interface BestSplit extends Split {
  group_name: string
}

export interface NewAccount {
  name: string
  email: string
  password: string
}

export interface NewGlass extends GlassEdges {
  brand: string
  line: number
  photo: Blob
}

export interface NewSplit extends GlassEdges {
  glass_id: string
  level: number
  adjusted: boolean
  photo: Blob
}

export interface Api {
  me(): Promise<Me | null>
  register(account: NewAccount): Promise<Me>
  login(credentials: { email: string; password: string }): Promise<Me>
  logout(): Promise<void>
  logoutEverywhere(): Promise<void>
  /** Geeft een nieuw ID. Het oude werkt dan niet meer. */
  changeCode(): Promise<Me>
  setPhoto(photo: Blob): Promise<Me>
  removePhoto(): Promise<Me>
  /** Wist ook al je splits, glazen en foto's. */
  deleteAccount(password: string): Promise<void>

  friends(): Promise<User[]>
  findByCode(code: string): Promise<User>
  addFriend(code: string): Promise<User>
  removeFriend(id: string): Promise<void>

  groups(): Promise<GroupSummary[]>
  createGroup(group: { name: string; member_ids: string[] }): Promise<Group>
  group(id: string): Promise<Group>
  addMembers(groupId: string, memberIds: string[]): Promise<Group>
  leaveGroup(groupId: string): Promise<void>

  addGlass(groupId: string, glass: NewGlass): Promise<Glass>
  removeGlass(groupId: string, glassId: string): Promise<void>
  splits(groupId: string, before?: string): Promise<SplitPage>
  split(groupId: string, splitId: string): Promise<Split>
  addSplit(groupId: string, split: NewSplit): Promise<Split>
  removeSplit(groupId: string, splitId: string): Promise<void>
  leaderboard(groupId: string): Promise<Leaderboard>
  /** Je eigen splits uit al je groepen, de beste eerst. */
  bestSplits(): Promise<BestSplit[]>
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = "ApiError"
  }
}

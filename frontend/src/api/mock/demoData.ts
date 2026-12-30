import { AMBER, LAGER, STOUT, type SyntheticGlass } from "@/vision/synthetic"

// Verzonnen spelers en scores, alleen voor de demo zonder backend.

export const DEMO_PEOPLE = [
  { id: "demo-jonas", name: "Jonas", code: "JONA2345" },
  { id: "demo-lotte", name: "Lotte", code: "LOTT2345" },
  { id: "demo-noor", name: "Noor", code: "NOOR2345" },
  { id: "demo-pieter", name: "Pieter", code: "PIET2345" },
]

export const DEMO_FRIENDS = ["demo-jonas", "demo-lotte"]

export const DEMO_GROUP_NAME = "Vrijdagploeg (demo)"

export const DEMO_GLASSES: { brand: string; line: number; look: SyntheticGlass }[] = [
  { brand: "Stella", line: 0.62, look: { shape: "chalice", beer: LAGER } },
  { brand: "Jupiler", line: 0.5, look: { shape: "pint", beer: LAGER } },
  {
    brand: "Guinness",
    line: 0.58,
    look: { shape: "pint", beer: STOUT, halfWidth: 0.22 },
  },
  { brand: "Duvel", line: 0.55, look: { shape: "tulip", beer: AMBER, halfWidth: 0.27 } },
]

export const DEMO_SPLITS: {
  user_id: string
  brand: string
  level: number
  adjusted?: boolean
  minutesAgo: number
}[] = [
  { user_id: "demo-jonas", brand: "Stella", level: 0.55, minutesAgo: 4500 },
  { user_id: "demo-lotte", brand: "Stella", level: 0.605, minutesAgo: 4480 },
  { user_id: "demo-jonas", brand: "Jupiler", level: 0.512, minutesAgo: 1600 },
  {
    user_id: "demo-lotte",
    brand: "Jupiler",
    level: 0.43,
    adjusted: true,
    minutesAgo: 1570,
  },
  { user_id: "demo-jonas", brand: "Stella", level: 0.64, minutesAgo: 1500 },
  { user_id: "demo-lotte", brand: "Guinness", level: 0.586, minutesAgo: 95 },
]

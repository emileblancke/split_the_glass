export const GROUP_TABS = ["klassement", "glazen", "splits", "leden"] as const
export type GroupTab = (typeof GROUP_TABS)[number]

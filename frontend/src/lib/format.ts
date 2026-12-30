import type { Heights } from "@/game/score"

const decimal = new Intl.NumberFormat("nl-BE", { maximumFractionDigits: 1 })

export const formatScore = (score: number): string => decimal.format(score)

export function formatMiss({ line, level }: Heights): string {
  const percent = decimal.format(Math.abs(line - level) * 100)
  if (percent === "0") return "Precies op de lijn"
  return `${percent}% te ${level < line ? "veel" : "weinig"} gedronken`
}

export function formatAgo(date: string, now = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(date).getTime()) / 60_000)
  if (minutes < 1) return "zonet"
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minuut" : "minuten"} geleden`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} uur geleden`
  const days = Math.floor(hours / 24)
  return `${days} ${days === 1 ? "dag" : "dagen"} geleden`
}

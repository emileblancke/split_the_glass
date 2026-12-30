import type { User } from "@/api/types"

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const first = words[0]?.[0] ?? "?"
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? "") : ""
  return (first + last).toUpperCase()
}

interface Props {
  user: Pick<User, "name" | "photo_url">
  large?: boolean
}

/** Puur visueel: de naam staat er altijd als tekst bij. */
export function Avatar({ user, large }: Props) {
  const look = large ? "avatar avatar--large" : "avatar"
  if (user.photo_url) return <img className={look} src={user.photo_url} alt="" />
  return (
    <span className={look} aria-hidden="true">
      {initials(user.name)}
    </span>
  )
}

const MOST = 4

export function AvatarStack({ users }: { users: User[] }) {
  const rest = users.length - MOST
  return (
    <span className="avatars" aria-hidden="true">
      {users.slice(0, MOST).map((user) => (
        <Avatar key={user.id} user={user} />
      ))}
      {rest > 0 && <span className="avatar">+{rest}</span>}
    </span>
  )
}

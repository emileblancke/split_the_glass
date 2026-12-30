import { isDemo } from "@/api/env"

export function DemoNote() {
  if (!isDemo) return null
  return (
    <p className="note">
      Dit is een demo. Je account en je foto's blijven op dit toestel, en je medespelers
      zijn verzonnen.
    </p>
  )
}

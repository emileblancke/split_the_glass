import { type RefObject, useCallback, useEffect, useRef, useState } from "react"
import { createPosture, type Posture } from "./posture"

/** Een iPhone en een recente Chrome vragen eerst toestemming, na een tik. */
type AskingMotionEvent = typeof DeviceMotionEvent & {
  requestPermission?: () => Promise<"granted" | "denied">
}

interface PostureSensor {
  posture: RefObject<Posture>
  /** Vraagt toestemming voor de sensor. Leeg als dat niet (meer) nodig is. */
  ask: (() => void) | null
}

/** Volgt met de bewegingssensor of de gsm recht gehouden wordt. */
export function usePosture(): PostureSensor {
  const posture = useRef<Posture>("unknown")
  const [listening, setListening] = useState(false)
  const [mustAsk, setMustAsk] = useState(false)

  const request = useCallback(async () => {
    const motion = window.DeviceMotionEvent as AskingMotionEvent | undefined
    if (!motion) return
    try {
      const answer = (await motion.requestPermission?.()) ?? "granted"
      setListening(answer === "granted")
      setMustAsk(false)
    } catch {
      // Zonder tik mag de vraag niet gesteld worden. Dan tonen we een knop.
      setMustAsk(true)
    }
  }, [])

  useEffect(() => {
    request()
  }, [request])

  useEffect(() => {
    if (!listening) return
    const read = createPosture()
    function follow({ accelerationIncludingGravity: gravity }: DeviceMotionEvent) {
      const { x, y, z } = gravity ?? {}
      // Een computer zonder sensor stuurt soms een lege meting.
      if (x == null || y == null || z == null) return
      posture.current = read({ x, y, z })
    }
    window.addEventListener("devicemotion", follow)
    return () => {
      window.removeEventListener("devicemotion", follow)
      posture.current = "unknown"
    }
  }, [listening])

  return { posture, ask: mustAsk ? request : null }
}

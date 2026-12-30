import { useEffect, useState } from "react"

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>
}

// De browser stuurt dit één keer, vaak nog voor het profiel open is.
let saved: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault()
    saved = event as InstallPromptEvent
    for (const listener of listeners) listener()
  })
}

export type InstallWay = "installed" | "prompt" | "ios" | "menu"

function currentWay(): InstallWay {
  if (window.matchMedia?.("(display-mode: standalone)").matches) return "installed"
  if (saved) return "prompt"
  // Alleen Safari op iPhone en iPad kent navigator.standalone.
  if ("standalone" in navigator) return navigator.standalone ? "installed" : "ios"
  return "menu"
}

export function useInstall() {
  const [way, setWay] = useState(currentWay)
  useEffect(() => {
    const update = () => setWay(currentWay())
    listeners.add(update)
    return () => {
      listeners.delete(update)
    }
  }, [])
  const install = async () => {
    await saved?.prompt()
    saved = null
    setWay(currentWay())
  }
  return { way, install }
}

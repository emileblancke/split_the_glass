import { type RefObject, useEffect, useState } from "react"

export type CameraState = "starting" | "live" | "blocked"

/** Toont de camera in het video-element en stopt ze bij het verlaten. */
export function useCamera(
  video: RefObject<HTMLVideoElement | null>,
  facing: "environment" | "user",
): CameraState {
  const [state, setState] = useState<CameraState>("starting")
  const [attempt, setAttempt] = useState(0)

  // biome-ignore lint/correctness/useExhaustiveDependencies: attempt start de camera opnieuw
  useEffect(() => {
    let stream: MediaStream | undefined
    let left = false

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        })
        if (left || !video.current) {
          for (const track of stream.getTracks()) track.stop()
          return
        }
        video.current.srcObject = stream
        await video.current.play()
        if (!left) setState("live")
      } catch {
        if (!left) setState("blocked")
      }
    }

    // iOS stopt de camera soms als je even naar een andere app gaat.
    function resume() {
      const ended = stream?.getTracks().some((track) => track.readyState === "ended")
      if (document.visibilityState === "visible" && ended) setAttempt((n) => n + 1)
    }

    start()
    document.addEventListener("visibilitychange", resume)
    return () => {
      left = true
      document.removeEventListener("visibilitychange", resume)
      for (const track of stream?.getTracks() ?? []) track.stop()
    }
  }, [video, facing, attempt])

  return state
}

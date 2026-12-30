import { ChevronsUpDown } from "lucide-react"
import { type KeyboardEvent, type PointerEvent, useRef } from "react"
import type { GlassEdges } from "@/api/types"
import { useObjectUrl } from "@/camera/useObjectUrl"
import { formatScore } from "@/lib/format"
import { yInPhoto } from "@/lib/glass"

export interface PhotoLinesValue extends GlassEdges {
  /** Hoogte in het glas: 0 = bodem, 1 = rand. */
  mark: number
}

interface Props {
  photo: Blob
  /** Trek je de split-lijn, of zet je het niveau van het bier juist? */
  kind: "line" | "level"
  value: PhotoLinesValue
  onChange: (value: PhotoLinesValue) => void
}

const STEP = 0.005
const BIG_STEP = 0.05
const MIN_GLASS = 0.1
const NAMES = { line: "Split-lijn", level: "Bier" } as const

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))
const percent = (fraction: number) => formatScore(Math.round(fraction * 1000) / 10)

export function PhotoLines({ photo, kind, value, onChange }: Props) {
  const url = useObjectUrl(photo)
  const frame = useRef<HTMLDivElement>(null)
  const { top, bottom, mark } = value

  // Alleen een echte verschuiving telt, anders heet een tik al "aangepast".
  const change = (key: keyof PhotoLinesValue, to: number) => {
    if (to !== value[key]) onChange({ ...value, [key]: to })
  }
  const setTop = (y: number) => change("top", clamp(y, 0, bottom - MIN_GLASS))
  const setBottom = (y: number) => change("bottom", clamp(y, top + MIN_GLASS, 1))
  const setMark = (y: number) =>
    change("mark", clamp((bottom - y) / (bottom - top), 0, 1))

  return (
    <div className="photo" ref={frame}>
      <img src={url} alt="Je foto van het glas" />
      <Handle frame={frame} name="Rand" y={top} onMove={setTop} />
      <Handle frame={frame} name="Bodem" y={bottom} onMove={setBottom} />
      <Handle
        frame={frame}
        className={`mark mark--${kind}`}
        name={NAMES[kind]}
        y={yInPhoto(value, mark)}
        step={bottom - top}
        now={mark}
        text={`${percent(mark)}% van het glas`}
        onMove={setMark}
      />
    </div>
  )
}

interface HandleProps {
  frame: React.RefObject<HTMLDivElement | null>
  className?: string
  name: string
  /** Plaats op de foto: 0 = bovenaan, 1 = onderaan. */
  y: number
  now?: number
  text?: string
  step?: number
  onMove: (y: number) => void
}

function Handle({
  frame,
  className = "",
  name,
  y,
  now = 1 - y,
  text,
  step = 1,
  onMove,
}: HandleProps) {
  const grab = useRef<number | null>(null)

  const pointerY = (event: PointerEvent) => {
    const box = frame.current?.getBoundingClientRect()
    return box ? (event.clientY - box.top) / box.height : y
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const size = (event.shiftKey ? BIG_STEP : STEP) * step
    const move = {
      ArrowUp: -size,
      ArrowDown: size,
      PageUp: -BIG_STEP,
      PageDown: BIG_STEP,
    }[event.key]
    if (move === undefined) return
    event.preventDefault()
    onMove(y + move)
  }

  return (
    <div
      className={`handle ${className}`}
      style={{ top: `${y * 100}%` }}
      role="slider"
      tabIndex={0}
      aria-label={name}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(now * 100)}
      aria-valuetext={text ?? `${percent(now)}% van de foto`}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        grab.current = pointerY(event) - y
      }}
      onPointerMove={(event) => {
        if (grab.current !== null) onMove(pointerY(event) - grab.current)
      }}
      onPointerUp={() => {
        grab.current = null
      }}
      onPointerCancel={() => {
        grab.current = null
      }}
    >
      <span className="handle__grip" aria-hidden="true">
        <ChevronsUpDown />
        {name === "Split-lijn" ? "Lijn" : name}
      </span>
    </div>
  )
}

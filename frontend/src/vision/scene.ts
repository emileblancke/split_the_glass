import type { Frame } from "./frame"
import { GUIDE } from "./guide"
import {
  FOAM,
  type GlassShape,
  LAGER,
  mix,
  profile,
  type Rgb,
  randomizer,
} from "./synthetic"
import type { View } from "./view"

export interface Scene {
  shape?: GlassShape
  beer?: Rgb
  /** Hoogte van het bier en van het schuim, als fractie van het glas. */
  level?: number
  foam?: number
  /** Halve breedte van het glas tegenover zijn hoogte. */
  slim?: number
  view: View
  width?: number
  height?: number
  noise?: number
  /** Een bierkaartje onder het glas. */
  coaster?: boolean
}

/** Zoveel stappen zetten we door het glas om te zien waar een straal het raakt. */
const STEPS = 90
const TABLE: Rgb = [92, 60, 40]
const WALL: Rgb = [58, 48, 52]

/**
 * Tekent voor de tests een rond glas zoals een echte camera het ziet, met perspectief. De
 * camera staat zo dat de voorkant van de rand en de bodem net op de strepen vallen.
 */
export function renderScene(scene: Scene): Frame {
  const {
    shape = "pint",
    beer = LAGER,
    level = 0.6,
    foam = 0.08,
    slim = 0.26,
    view,
    width = 240,
    height = 320,
    noise = 5,
    coaster = false,
  } = scene
  const random = randomizer(7)
  const lean = (view.lean * Math.PI) / 180
  const down = (row: number) => Math.tan(lean + Math.atan((row - 0.5) / view.focal))
  const radius = (t: number) => profile(shape, t) * slim
  const [toRim, toBase] = [down(GUIDE.top), down(GUIDE.bottom)]
  const distance = (1 + toBase * radius(0) - toRim * radius(1)) / (toBase - toRim)
  const lens = toBase * (distance - radius(0))
  const reach = slim * 1.05

  /** Volgt een lichtstraal door deze pixel tot ze het glas, de tafel of de muur raakt. */
  function look(x: number, y: number): Rgb {
    const across = (x + 0.5 - width / 2) / height / view.focal
    const below = (y + 0.5 - height / 2) / height / view.focal
    const ahead = Math.cos(lean) - below * Math.sin(lean)
    const falls = Math.sin(lean) + below * Math.cos(lean)
    let entered = false
    for (let i = 0; i <= STEPS; i++) {
      const depth = distance - reach + (2 * reach * i) / STEPS
      const along = depth / ahead
      const t = lens - falls * along
      const aside = across * along
      const off = Math.hypot(aside, depth - distance)
      if (t < 0 || t > 1 || off > radius(t)) {
        if (entered) break
        continue
      }
      const foot = shape === "pint" ? 0.05 : shape === "chalice" ? 0.24 : 0.15
      const edge = t > 0.985 && off > radius(t) * 0.9
      const wall = Math.abs(aside) > radius(t) * 0.94 || edge
      if (wall) return [186, 188, 192]
      if (t < foot) return mix(TABLE, [215, 222, 230], 0.45)
      // Van boven zie je het oppervlak van het bier, en dat spiegelt.
      if (t <= level) return entered ? mix(beer, [235, 240, 245], 0.35) : beer
      if (t <= level + foam) return FOAM
      entered = true
    }
    const table = falls > 0 ? lens / falls : Number.POSITIVE_INFINITY
    const onTable = Math.hypot(across * table, table * ahead - distance)
    const behind = coaster && onTable < slim * 1.7 ? ([214, 208, 196] as const) : null
    const ground = behind ?? (table * ahead < distance * 3 ? TABLE : WALL)
    return entered ? mix(ground, [235, 240, 245], 0.12) : ground
  }

  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = look(x, y)
      const grain = (random() - 0.5) * 2 * noise
      data.set(
        [color[0] + grain, color[1] + grain, color[2] + grain, 255],
        (y * width + x) * 4,
      )
    }
  }
  return { width, height, data }
}

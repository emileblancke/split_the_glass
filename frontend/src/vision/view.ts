import { GUIDE } from "./guide"

/** Hoe de camera naar het glas kijkt. */
export interface View {
  /** Zoveel graden kijkt ze naar beneden. */
  lean: number
  /** De brandpuntsafstand, als fractie van de beeldhoogte. */
  focal: number
}

const rad = (degrees: number) => (degrees * Math.PI) / 180

/** Hoe steil je op deze rij naar beneden kijkt. Rijen zijn fracties van het beeld. */
const angleAt = (row: number, { lean, focal }: View) =>
  rad(lean) + Math.atan((row - 0.5) / focal)

/**
 * Een cirkel rond het glas, zoals de rand of de bovenkant van het bier, zie je als een
 * ellips. Dit is haar hoogte tegenover haar breedte: 0 is een streep, 1 een cirkel.
 */
export const roundness = (row: number, view: View) => Math.sin(angleAt(row, view))

/**
 * Wie van boven kijkt, ziet de onderkant van een glas kleiner dan de bovenkant. Dit
 * zegt welke rij van het camerabeeld op een rij van de foto hoort, zodat de hoogtes
 * weer kloppen alsof de gsm rechtop stond. De strepen blijven op hun plaats.
 */
export function uprightRow(row: number, view: View): number {
  const top = Math.tan(angleAt(GUIDE.top, view))
  const bottom = Math.tan(angleAt(GUIDE.bottom, view))
  const share = (row - GUIDE.top) / (GUIDE.bottom - GUIDE.top)
  const down = Math.atan(top + share * (bottom - top))
  const seen = 0.5 + view.focal * Math.tan(down - rad(view.lean))
  return Math.min(1, Math.max(0, seen))
}

/** De omgekeerde weg: op welke rij van de foto deze rij van het camerabeeld komt. */
export function photoRow(seen: number, view: View): number {
  const top = Math.tan(angleAt(GUIDE.top, view))
  const bottom = Math.tan(angleAt(GUIDE.bottom, view))
  const share = (Math.tan(angleAt(seen, view)) - top) / (bottom - top)
  return GUIDE.top + share * (GUIDE.bottom - GUIDE.top)
}

import { GUIDE } from "./detect"

const rad = (degrees: number) => (degrees * Math.PI) / 180

/**
 * Wie van boven kijkt, ziet de onderkant van een glas kleiner dan de bovenkant. Dit
 * zegt welke rij van het camerabeeld op een rij van de foto hoort, zodat de hoogtes
 * weer kloppen alsof de gsm rechtop stond. De strepen blijven op hun plaats.
 *
 * Rijen zijn fracties van het beeld. De brandpuntsafstand is er een van de beeldhoogte.
 */
export function uprightRow(row: number, lean: number, focal: number): number {
  const below = (seen: number) => Math.tan(rad(lean) + Math.atan((seen - 0.5) / focal))
  const top = below(GUIDE.top)
  const share = (row - GUIDE.top) / (GUIDE.bottom - GUIDE.top)
  const down = Math.atan(top + share * (below(GUIDE.bottom) - top))
  const seen = 0.5 + focal * Math.tan(down - rad(lean))
  return Math.min(1, Math.max(0, seen))
}

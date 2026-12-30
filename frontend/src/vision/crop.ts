export interface Crop {
  x: number
  y: number
  width: number
  height: number
}

/** Het grootste stuk in het midden met de gevraagde verhouding (breedte / hoogte). */
export function cropTo(width: number, height: number, ratio: number): Crop {
  const cropWidth = Math.min(width, Math.round(height * ratio))
  const cropHeight = Math.min(height, Math.round(width / ratio))
  return {
    x: Math.round((width - cropWidth) / 2),
    y: Math.round((height - cropHeight) / 2),
    width: cropWidth,
    height: cropHeight,
  }
}

import type { GlassEdges } from "@/api/types"

/** Waar een hoogte in het glas op de foto staat: 0 = bovenaan, 1 = onderaan. */
export const yInPhoto = ({ top, bottom }: GlassEdges, height: number): number =>
  bottom - height * (bottom - top)

export const topOf = (edges: GlassEdges, height: number) => ({
  top: `${yInPhoto(edges, height) * 100}%`,
})

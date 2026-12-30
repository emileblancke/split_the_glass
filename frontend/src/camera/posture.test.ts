import { describe, expect, it } from "vitest"
import { adviceFor, createPosture } from "./posture"

const G = 9.81
const rad = (degrees: number) => (degrees * Math.PI) / 180
/** Wat de sensor meet als je de gsm opzij kantelt of naar voren laat hellen. */
const held = ({ side = 0, forward = 0 }) => ({
  x: G * Math.sin(rad(side)) * Math.cos(rad(forward)),
  y: G * Math.cos(rad(side)) * Math.cos(rad(forward)),
  z: G * Math.sin(rad(forward)),
})
const hold = (gravity: { x: number; y: number; z: number }) => {
  const read = createPosture()
  let seen = read(gravity)
  for (let i = 0; i < 60; i++) seen = read(gravity)
  return seen
}
const posture = (gravity: Parameters<typeof hold>[0]) => hold(gravity).posture

describe("createPosture", () => {
  it("is recht als je de gsm rechtop houdt, ook met wat speling", () => {
    expect(posture(held({}))).toBe("level")
    expect(posture(held({ side: 3 }))).toBe("level")
    expect(posture(held({ side: -3, forward: 3 }))).toBe("level")
  })
  it("ziet dat de gsm opzij kantelt", () => {
    expect(posture(held({ side: 13 }))).toBe("sideways")
    expect(posture(held({ side: -13 }))).toBe("sideways")
  })
  it("laat een gsm die wat opzij hangt door, en zegt hoeveel het beeld scheef is", () => {
    expect(hold(held({ side: 7, forward: 15 })).posture).toBe("level")
    expect(hold(held({ side: 7, forward: 15 })).roll).toBeCloseTo(7)
    expect(hold(held({ side: -4 })).roll).toBeCloseTo(-4)
  })
  it("ziet dat je van boven of van onder kijkt", () => {
    expect(posture(held({ forward: 36 }))).toBe("pitched")
    expect(posture(held({ forward: -36 }))).toBe("pitched")
  })
  it("laat je leunen zoals nodig is om een glas op tafel in beeld te krijgen", () => {
    expect(hold(held({ forward: 18 })).posture).toBe("level")
    expect(hold(held({ forward: 18 })).lean).toBeCloseTo(18)
    expect(hold(held({ forward: -8 })).lean).toBeCloseTo(-8)
  })
  it("kent de richting ook als het toestel de zwaartekracht omgekeerd geeft", () => {
    const { x, y, z } = held({ forward: 18 })
    expect(hold({ x: -x, y: -y, z: -z }).lean).toBeCloseTo(18)
    const aside = held({ side: 6 })
    expect(hold({ x: -aside.x, y: -aside.y, z: 0 }).roll).toBeCloseTo(6)
  })
  it("is strenger met de gsm op zijn kant, want dan zit de lens laag genoeg", () => {
    const { x, y, z } = held({ forward: 18 })
    expect(posture({ x: y, y: x, z })).toBe("pitched")
    const aside = held({ side: 8 })
    expect(posture({ x: aside.y, y: aside.x, z: 0 })).toBe("sideways")
  })
  it("werkt ook op toestellen die de zwaartekracht omgekeerd geven", () => {
    const { x, y, z } = held({ side: 2 })
    expect(posture({ x: -x, y: -y, z: -z })).toBe("level")
  })
  it("werkt ook met de gsm op zijn kant", () => {
    const { x, y, z } = held({ side: 2 })
    expect(posture({ x: y, y: x, z })).toBe("level")
  })
  it("schrikt niet van een schokje", () => {
    const read = createPosture()
    for (let i = 0; i < 60; i++) read(held({}))
    expect(read({ x: 4, y: 9, z: 3 }).posture).toBe("level")
  })
})

describe("adviceFor", () => {
  it("vraagt eerst om de gsm recht te houden", () => {
    expect(adviceFor("ok", "sideways")).toBe("sideways")
    expect(adviceFor("far", "pitched")).toBe("pitched")
  })
  it("weet dat het glas scheef staat als de gsm recht is", () => {
    expect(adviceFor("tilt", "level")).toBe("glass")
  })
  it("laat zonder sensor in het midden wat er scheef staat", () => {
    expect(adviceFor("tilt", "unknown")).toBe("tilt")
    expect(adviceFor("ok", "unknown")).toBe("ok")
  })
  it("is groen als alles recht staat", () => {
    expect(adviceFor("ok", "level")).toBe("ok")
  })
  it("zegt eerst dat het te donker is", () => {
    expect(adviceFor("dark", "sideways")).toBe("dark")
  })
})

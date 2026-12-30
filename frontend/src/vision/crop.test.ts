import { expect, it } from "vitest"
import { cropTo } from "./crop"

it("snijdt een liggend camerabeeld links en rechts bij tot 3:4", () => {
  expect(cropTo(1920, 1080, 3 / 4)).toEqual({ x: 555, y: 0, width: 810, height: 1080 })
})
it("snijdt een smal staand beeld boven en onder bij", () => {
  expect(cropTo(1080, 1920, 3 / 4)).toEqual({ x: 0, y: 240, width: 1080, height: 1440 })
})

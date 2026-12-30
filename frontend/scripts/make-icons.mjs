// Maakt de app-iconen uit public/favicon.svg. Uitvoeren met: npm run icons
import { readFile } from "node:fs/promises"
import sharp from "sharp"

const svg = await readFile("public/favicon.svg", "utf8")
// iOS en Android ronden zelf af, dus daar moet het vlak tot in de hoeken lopen.
const square = svg.replace(' rx="116"', "")

const render = (source, size, file) =>
  sharp(Buffer.from(source), { density: 300 })
    .resize(size, size)
    .withExif({ IFD0: { ImageDescription: "Gemaakt uit public/favicon.svg" } })
    .png()
    .toFile(`public/${file}`)

await Promise.all([
  render(svg, 192, "icon-192.png"),
  render(svg, 512, "icon-512.png"),
  render(square, 512, "icon-maskable-512.png"),
  render(square, 180, "apple-touch-icon.png"),
])

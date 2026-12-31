// Optional asset build. Only the optimized outputs ship to the browser.
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { FloatType } from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

const out = new URL('../public/materials/', import.meta.url)
await mkdir(out, {recursive: true})
const fetchAsset = async path => {
  const res = await fetch(`https://dl.polyhaven.org/file/ph-assets/${path}`, {
    headers: { 'User-Agent': 'MauritiusOpenIsland/2.0 (personal game assets; github.com/Chuah020704/GTA)' },
  })
  if (!res.ok) throw Error(`${path}: ${res.status}`)
  return res.arrayBuffer()
}
async function save(image, name, quality) {
  const {fileURLToPath} = await import('node:url')
  const info = await image.webp({quality}).toFile(fileURLToPath(new URL(`${name}.webp`, out)))
  console.log(name, Math.round(info.size / 1024), 'KiB')
}
for (const [name,id] of Object.entries({road:'asphalt_02',walk:'concrete_pavers',grass:'grass_path_2',sand:'sand_01',rock:'rock_face_03'})) {
  const path = `Textures/jpg/1k/${id}/${id}`
  const diff = sharp(await fetchAsset(`${path}_diff_1k.jpg`))
  await save(name === 'rock' ? diff.resize(768, 768) : diff, name, name === 'rock' ? 80 : 81)
  if (['road','walk'].includes(name)) {
    await save(sharp(await fetchAsset(`${path}_nor_gl_1k.jpg`)).resize(768),`${name}-n`,84)
  }
}
const {data,width,height} = new HDRLoader().setDataType(FloatType).parse(
  await fetchAsset('HDRIs/hdr/4k/kloppenheim_06_puresky_4k.hdr'))
const rgb = Buffer.alloc(width * height * 3)
let peak = 0, sun = 0
for (let i=0; i<width*height; i++) {
  if (data[4*i]>peak) {peak = data[4*i]; sun = i}
  for (let c=0; c<3; c++) {
    const linear = data[4*i+c]
    rgb[i*3+c] = Math.round(255 * Math.pow(linear/(linear+0.45),1/2.2))
  }
}
console.log('Brightest point UV:', (sun%width)/width, Math.floor(sun/width)/height)
await save(sharp(rgb, {raw:{width,height,channels:3}}), 'sky', 90)
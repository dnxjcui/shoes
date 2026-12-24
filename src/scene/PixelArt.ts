import * as THREE from 'three'

/**
 * Procedural pixel-art textures. Everything is drawn into tiny canvases and
 * rendered with nearest-neighbour filtering for the chunky PS1 / 16-bit look.
 */

export type Rng = () => number

/** Deterministic RNG so the audience and room look the same every load */
export function seededRandom(seed: number): Rng {
  return () => {
    seed |= 0
    seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]
}

export function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return [canvas, canvas.getContext('2d')!]
}

/**
 * Wraps a canvas as a texture.
 * @param tiled - repeating surfaces (walls, floor) get mipmaps so they don't shimmer at a distance
 */
export function toTexture(canvas: HTMLCanvasElement, tiled: boolean = false): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.magFilter = THREE.NearestFilter
  if (tiled) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.minFilter = THREE.NearestMipmapLinearFilter
  } else {
    texture.minFilter = THREE.NearestFilter
    texture.generateMipmaps = false
  }
  return texture
}

/** Draws an ASCII pixel map; '.' is transparent */
function drawMap(ctx: CanvasRenderingContext2D, rows: string[], palette: Record<string, string>): void {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = palette[row[x]]
      if (!color) continue
      ctx.fillStyle = color
      ctx.fillRect(x, y, 1, 1)
    }
  })
}

function shade(hex: string, amount: number): string {
  const c = new THREE.Color(hex)
  c.offsetHSL(0, 0, amount)
  return `#${c.getHexString()}`
}

// ---------------------------------------------------------------------------
// Shoes
// ---------------------------------------------------------------------------

const SHOE_MAP = [
  '................',
  '..###...........',
  '.#LL#####.......',
  '.#LLLwwww###....',
  '.#LLLLhLLLLL##..',
  '.#HLLLLLLLLLLL#.',
  '.#HLLLLLLLLLLLL#',
  '.SSSSSSSSSSSSSSS',
]

export function shoeTexture(kind: 'sneaker' | 'dress'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(16, 8)
  const palette = kind === 'sneaker'
    // Player: scuffed brown leather work shoe
    ? { '#': '#3b1d0a', L: '#8b4513', H: '#a0522d', h: '#c88050', w: '#e8d8b0', S: '#2a1a10' }
    // Bush: polished black dress shoe
    : { '#': '#000000', L: '#1d1d24', H: '#34343e', h: '#8a8aa0', w: '#3a3a44', S: '#5a3a22' }
  drawMap(ctx, SHOE_MAP, palette)
  return toTexture(canvas)
}

// ---------------------------------------------------------------------------
// Seated audience members
// ---------------------------------------------------------------------------

export const PERSON_W = 16
export const PERSON_H = 28

const SKIN = ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#a86b3c', '#8d5524']
const HAIR = ['#1b1b1b', '#2b2018', '#3b2414', '#6a4e2e', '#9a9a9a', '#cfcfcf', '#d9c38a']
const SUITS = ['#1f2a44', '#2b2b30', '#3c3f44', '#4a3b2a', '#141414', '#5b6370', '#2f3b2f']
const TIES = ['#a12a2a', '#2a4ea1', '#caa53a', '#4c8a3f', '#6a2a7a', '#c0c0c0']
const DRESSES = ['#9e1b32', '#1f6f5c', '#5b2a86', '#c2185b', '#151515', '#d4a017', '#2f4fa8', '#7a4a2a']
const SHIRTS = ['#f4f4f4', '#dfe9f5', '#f3ecd8']
const SCARVES = ['#151515', '#3b3b5a', '#5a2a3a', '#d8d0c0', '#2a4a5a']
const SWEATERS = ['#6b5a45', '#4a5a6b', '#7a7a6a', '#5a3a3a', '#8a7a5a']

type Outfit = 'suit' | 'tux' | 'dress' | 'blouse' | 'jacket'
type HairStyle = 'short' | 'bald' | 'long' | 'bun' | 'hijab'
type Prop = 'none' | 'notepad' | 'camera' | 'glasses'

export interface PersonSpec {
  skin: string
  hair: string
  hairStyle: HairStyle
  outfit: Outfit
  top: string
  shirt: string
  tie: string
  bottom: string
  shoes: string
  prop: Prop
}

export function randomPerson(rng: Rng): PersonSpec {
  const outfit = pick(rng, ['suit', 'suit', 'suit', 'tux', 'dress', 'dress', 'blouse', 'jacket'] as const)
  const feminine = outfit === 'dress' || outfit === 'blouse'
  const hairStyle: HairStyle = feminine
    ? pick(rng, ['long', 'long', 'bun', 'hijab', 'short'] as const)
    : pick(rng, ['short', 'short', 'short', 'bald'] as const)
  const top = outfit === 'tux' ? '#111114'
    : outfit === 'dress' ? pick(rng, DRESSES)
    : outfit === 'blouse' ? pick(rng, [...DRESSES, ...SHIRTS])
    : outfit === 'jacket' ? pick(rng, SWEATERS)
    : pick(rng, SUITS)
  return {
    skin: pick(rng, SKIN),
    hair: hairStyle === 'hijab' ? pick(rng, SCARVES) : pick(rng, HAIR),
    hairStyle,
    outfit,
    top,
    shirt: pick(rng, SHIRTS),
    tie: pick(rng, TIES),
    bottom: outfit === 'dress' ? top
      : outfit === 'blouse' ? pick(rng, ['#151515', '#2b2b30', '#4a3b2a', '#1f2a44'])
      : outfit === 'tux' ? '#111114'
      : outfit === 'jacket' ? pick(rng, ['#2b3550', '#3c3f44', '#4a3b2a'])
      : top,
    shoes: feminine ? pick(rng, ['#151515', '#7a1a1a', '#3a2a1a', '#c0a070']) : pick(rng, ['#111111', '#2a1a10']),
    prop: pick(rng, ['none', 'none', 'none', 'notepad', 'notepad', 'camera', 'glasses'] as const),
  }
}

/** Front (facing the stage camera) and back (facing the player) views of a seated person */
export function personTextures(p: PersonSpec): { front: THREE.CanvasTexture; back: THREE.CanvasTexture } {
  return { front: toTexture(drawPersonFront(p)), back: toTexture(drawPersonBack(p)) }
}

function drawPersonFront(p: PersonSpec): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(PERSON_W, PERSON_H)
  const px = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h) }
  const bare = p.outfit === 'dress'
  const topDark = shade(p.top, -0.08)

  // Long hair / scarf behind the shoulders
  if (p.hairStyle === 'long') px(4, 2, 8, 8, p.hair)
  if (p.hairStyle === 'hijab') px(4, 1, 8, 9, p.hair)

  // Face
  px(5, 1, 6, 6, p.skin)
  px(7, 7, 2, 1, p.skin)
  px(6, 3, 1, 1, '#1a1a1a')
  px(9, 3, 1, 1, '#1a1a1a')
  px(7, 5, 2, 1, shade(p.skin, -0.15))
  if (p.prop === 'glasses') { px(5, 3, 6, 1, '#202020'); px(6, 3, 1, 1, '#8ab'); px(9, 3, 1, 1, '#8ab') }

  // Hair on top
  switch (p.hairStyle) {
    case 'short': px(5, 0, 6, 2, p.hair); px(5, 2, 1, 1, p.hair); px(10, 2, 1, 1, p.hair); break
    case 'bald': px(5, 2, 1, 2, p.hair); px(10, 2, 1, 2, p.hair); break
    case 'long': px(5, 0, 6, 2, p.hair); px(5, 2, 1, 1, p.hair); break
    case 'bun': px(5, 1, 6, 1, p.hair); px(6, 0, 4, 1, p.hair); px(5, 2, 1, 2, p.hair); px(10, 2, 1, 2, p.hair); break
    case 'hijab': px(5, 0, 6, 1, p.hair); px(5, 1, 1, 6, p.hair); px(10, 1, 1, 6, p.hair); px(5, 7, 6, 2, p.hair); break
  }

  // Torso and arms
  px(3, 8, 10, 9, p.top)
  px(12, 9, 1, 8, topDark)
  px(2, 9, 1, 7, bare ? p.skin : p.top)
  px(13, 9, 1, 7, bare ? p.skin : topDark)

  switch (p.outfit) {
    case 'suit':
      px(6, 8, 4, 1, p.shirt); px(6, 9, 1, 2, p.shirt); px(9, 9, 1, 2, p.shirt)
      px(7, 9, 2, 5, p.tie)
      px(6, 11, 1, 3, topDark); px(9, 11, 1, 3, topDark)
      break
    case 'tux':
      px(6, 8, 4, 6, p.shirt)
      px(6, 8, 4, 1, '#000'); px(7, 8, 2, 1, '#333')
      px(8, 10, 1, 1, '#000'); px(8, 12, 1, 1, '#000')
      break
    case 'dress':
      px(6, 8, 4, 1, p.skin); px(7, 9, 2, 1, p.skin)
      px(3, 8, 2, 1, p.skin); px(11, 8, 2, 1, p.skin)
      break
    case 'blouse':
      px(7, 8, 2, 2, p.skin); px(6, 8, 1, 1, shade(p.top, 0.1)); px(9, 8, 1, 1, shade(p.top, 0.1))
      break
    case 'jacket':
      px(6, 8, 4, 1, p.shirt); px(8, 9, 1, 7, shade(p.top, -0.15))
      break
  }

  // Hands resting on the lap, plus whatever they're holding
  px(3, 16, 2, 1, p.skin)
  px(11, 16, 2, 1, p.skin)
  if (p.prop === 'notepad') { px(4, 14, 4, 3, '#f5f5e8'); px(4, 14, 4, 1, '#c33') }
  if (p.prop === 'camera') { px(5, 12, 6, 3, '#151515'); px(7, 13, 2, 1, '#6a7a8a') }

  // Lap, shins, shoes
  px(3, 17, 10, 3, p.bottom)
  const shins = p.outfit === 'dress' || p.outfit === 'blouse' ? shade(p.skin, -0.05) : p.bottom
  px(4, 20, 2, 6, shins)
  px(10, 20, 2, 6, shins)
  px(3, 26, 3, 2, p.shoes)
  px(10, 26, 3, 2, p.shoes)
  return canvas
}

function drawPersonBack(p: PersonSpec): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(PERSON_W, PERSON_H)
  const px = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h) }

  // Back of the head
  if (p.hairStyle === 'bald') {
    px(5, 1, 6, 6, p.skin)
    px(5, 4, 6, 3, p.hair)
  } else {
    px(5, 1, 6, 6, p.hair)
    if (p.hairStyle === 'bun') px(7, 0, 2, 2, shade(p.hair, -0.05))
  }
  if (p.hairStyle === 'hijab') px(4, 2, 8, 8, p.hair)
  else if (p.hairStyle === 'long') px(5, 7, 6, 5, p.hair)
  else px(7, 7, 2, 1, p.skin)

  // Shoulders and back (the chair hides the rest)
  const bare = p.outfit === 'dress'
  px(3, 8, 10, 9, p.top)
  px(2, 9, 1, 7, bare ? p.skin : p.top)
  px(13, 9, 1, 7, bare ? p.skin : p.top)
  px(3, 9, 1, 8, shade(p.top, -0.08))
  if (p.hairStyle !== 'long' && p.hairStyle !== 'hijab') {
    if (p.outfit === 'suit' || p.outfit === 'jacket') px(6, 8, 4, 1, p.shirt)
    if (bare) px(6, 8, 4, 2, p.skin)
  }
  if (p.outfit === 'suit' || p.outfit === 'tux') px(8, 12, 1, 5, shade(p.top, -0.12))
  return canvas
}

// ---------------------------------------------------------------------------
// Room surfaces
// ---------------------------------------------------------------------------

/** Warm tan stone with long horizontal courses (one tile = 1m x 2m) */
export function stoneWallTexture(rng: Rng): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(16, 32)
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 16; x++) {
      const n = (rng() - 0.5) * 0.04
      ctx.fillStyle = shade('#d4b483', n)
      ctx.fillRect(x, y, 1, 1)
    }
  }
  for (let band = 0; band < 4; band++) {
    const y = band * 8
    ctx.fillStyle = '#a2814f'
    ctx.fillRect(0, y, 16, 1)
    ctx.fillStyle = '#e6cfa3'
    ctx.fillRect(0, y + 1, 16, 1)
    ctx.fillStyle = '#b8955f'
    ctx.fillRect(Math.floor(rng() * 16), y + 1, 1, 7)
  }
  return toTexture(canvas, true)
}

/** Deep red patterned carpet (one tile = 1m) */
export function carpetTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(16, 16)
  drawMap(ctx, [
    'rrrrrrrdrrrrrrrr',
    'rrrrrrdgdrrrrrrr',
    'rrrrrdrrrdrrrrrr',
    'rrrrdrrrrrdrrrrr',
    'rrrdrrrrrrrdrrrr',
    'rrdrrrrrrrrrdrrr',
    'rdrrrrrrrrrrrdrr',
    'dgrrrrrrrrrrrrgd',
    'rdrrrrrrrrrrrdrr',
    'rrdrrrrrrrrrdrrr',
    'rrrdrrrrrrrdrrrr',
    'rrrrdrrrrrdrrrrr',
    'rrrrrdrrrdrrrrrr',
    'rrrrrrdgdrrrrrrr',
    'rrrrrrrdrrrrrrrr',
    'rrrrrrrrrrrrrrrr',
  ], { r: '#5e1a1d', d: '#742629', g: '#9c7a3c' })
  return toTexture(canvas, true)
}

/** Lighter runner carpet for the centre aisle, with gold borders */
export function runnerTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(16, 8)
  ctx.fillStyle = '#7a2a22'
  ctx.fillRect(0, 0, 16, 8)
  ctx.fillStyle = '#b08a3e'
  ctx.fillRect(0, 0, 1, 8)
  ctx.fillRect(15, 0, 1, 8)
  ctx.fillStyle = '#5e1a1d'
  ctx.fillRect(1, 0, 1, 8)
  ctx.fillRect(14, 0, 1, 8)
  ctx.fillStyle = '#86302a'
  ctx.fillRect(3, 0, 1, 8)
  ctx.fillRect(12, 0, 1, 8)
  return toTexture(canvas, true)
}

export function ceilingTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(16, 16)
  ctx.fillStyle = '#efe4cc'
  ctx.fillRect(0, 0, 16, 16)
  ctx.fillStyle = '#d8c9a8'
  ctx.fillRect(0, 0, 16, 1)
  ctx.fillRect(0, 0, 1, 16)
  ctx.fillStyle = '#f8f0dc'
  ctx.fillRect(1, 1, 15, 1)
  return toTexture(canvas, true)
}

/** Carved wooden door leaves with raised panels */
export function doorTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(16, 24)
  ctx.fillStyle = '#5a3418'
  ctx.fillRect(0, 0, 16, 24)
  const panel = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = '#3e220e'; ctx.fillRect(x, y, w, h)
    ctx.fillStyle = '#6e4422'; ctx.fillRect(x + 1, y + 1, w - 2, h - 2)
    ctx.fillStyle = '#7c5030'; ctx.fillRect(x + 1, y + 1, w - 2, 1)
  }
  panel(1, 1, 6, 10); panel(9, 1, 6, 10)
  panel(1, 13, 6, 10); panel(9, 13, 6, 10)
  ctx.fillStyle = '#2a1608'
  ctx.fillRect(7, 0, 2, 24)
  ctx.fillStyle = '#d4a73a'
  ctx.fillRect(6, 12, 1, 2); ctx.fillRect(9, 12, 1, 2)
  return toTexture(canvas)
}

/** Big landscape oil painting like the one hanging in the room */
export function paintingTexture(rng: Rng): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(32, 20)
  const sky = ['#8fb3cf', '#9cbcd4', '#b0c8d8', '#c8d4d0']
  sky.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, i * 2, 32, 2) })
  ctx.fillStyle = '#6f8f6a'
  for (let x = 0; x < 32; x++) {
    const h = 9 + Math.round(Math.sin(x * 0.4) * 2 + Math.sin(x * 0.13) * 2)
    ctx.fillRect(x, h, 1, 20 - h)
  }
  ctx.fillStyle = '#c98a3a'
  ctx.fillRect(0, 14, 32, 6)
  ctx.fillStyle = '#a8702a'
  for (let i = 0; i < 20; i++) ctx.fillRect(Math.floor(rng() * 32), 14 + Math.floor(rng() * 6), 2, 1)
  const figure = ['#f0e0c0', '#c03030', '#3050a0', '#f0c040', '#307040']
  for (let i = 0; i < 9; i++) {
    const x = 2 + Math.floor(rng() * 28)
    ctx.fillStyle = pick(rng, figure)
    ctx.fillRect(x, 12, 1, 4)
    ctx.fillStyle = '#e0b080'
    ctx.fillRect(x, 11, 1, 1)
  }
  return toTexture(canvas)
}

/** Generic round gold emblem for the podium fronts */
export function emblemTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(16, 16)
  drawMap(ctx, [
    '.....oooooo.....',
    '...ooggggggoo...',
    '..oggggggggggo..',
    '.oggggbbbbggggo.',
    '.oggbbgbbgbbggo.',
    'ogggbbbbbbbbgggo',
    'oggbbbbbbbbbbggo',
    'oggbgbbbbbbgbggo',
    'oggggbbbbbbggggo',
    'ogggggbbbbgggggo',
    'oggggbgbbgbggggo',
    '.oggggggggggggo.',
    '.ogggrrrrrrgggo.',
    '..oggggggggggo..',
    '...ooggggggoo...',
    '.....oooooo.....',
  ], { o: '#8a6418', g: '#d8ad48', b: '#7a5418', r: '#a8382a' })
  return toTexture(canvas)
}

export function usFlagTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(26, 13)
  for (let y = 0; y < 13; y++) {
    ctx.fillStyle = y % 2 === 0 ? '#b22234' : '#f4f4f4'
    ctx.fillRect(0, y, 26, 1)
  }
  ctx.fillStyle = '#3c3b6e'
  ctx.fillRect(0, 0, 11, 7)
  ctx.fillStyle = '#f4f4f4'
  for (let y = 1; y < 7; y += 2) for (let x = 1; x < 11; x += 2) ctx.fillRect(x + (y % 4 === 3 ? 1 : 0), y, 1, 1)
  return toTexture(canvas)
}

export function iraqFlagTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(24, 15)
  ctx.fillStyle = '#ce1126'; ctx.fillRect(0, 0, 24, 5)
  ctx.fillStyle = '#f4f4f4'; ctx.fillRect(0, 5, 24, 5)
  ctx.fillStyle = '#151515'; ctx.fillRect(0, 10, 24, 5)
  ctx.fillStyle = '#007a3d'
  for (const x of [5, 12, 19]) { ctx.fillRect(x - 1, 7, 3, 1); ctx.fillRect(x, 6, 1, 3) }
  ctx.fillRect(8, 8, 2, 1); ctx.fillRect(14, 8, 2, 1)
  return toTexture(canvas)
}

/** Soft additive glow for sconces and chandelier bulbs */
export function glowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(32, 32)
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
  g.addColorStop(0, 'rgba(255, 240, 200, 1)')
  g.addColorStop(0.25, 'rgba(255, 210, 140, 0.7)')
  g.addColorStop(1, 'rgba(255, 180, 90, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 32)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

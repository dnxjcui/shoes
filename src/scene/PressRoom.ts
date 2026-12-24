import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  seededRandom, randomPerson, personTextures, PERSON_W, PERSON_H,
  stoneWallTexture, carpetTexture, runnerTexture, ceilingTexture, doorTexture,
  paintingTexture, emblemTexture, usFlagTexture, iraqFlagTexture, glowTexture,
  type Rng,
} from './PixelArt'

/**
 * The press conference room, modelled on the 2008 Baghdad press conference:
 * banded tan stone walls, wooden podiums with gold emblems, a cluster of US and
 * Iraqi flags stage-left, a big landscape painting, brass sconces, rows of
 * high-backed wooden chairs, and TV cameras on a riser at the back.
 *
 * Layout: the player stands in the centre aisle at z = 0 facing +z; the stage is at z ≈ 8.
 * Facing +z puts world +x on screen-left, so "stage-left as seen from the audience" is +x.
 */
export const ROOM = {
  minX: -6.5,
  maxX: 6.5,
  minZ: -7,
  maxZ: 12.2,
  height: 5,
}

/** Clear centre aisle the cat moves in */
const AISLE_HALF_WIDTH = 1.65
const SEAT_XS = [1.95, 2.75, 3.55, 4.35, 5.15, 5.95]
const ROW_ZS = [-5.6, -4.5, -3.4, -2.3, -1.2, -0.1, 1.0, 2.1, 3.2, 4.3, 5.4]
const SEAT_OCCUPANCY = 0.85
const PERSON_HEIGHT = 1.5
const PERSON_WIDTH = PERSON_HEIGHT * (PERSON_W / PERSON_H)

const WOOD = 0x5a3418
const DARK_WOOD = 0x3a200c
const BRASS = 0xc89a3c

interface Person {
  group: THREE.Group
  phase: number
  delay: number
}

export class PressRoom {
  private people: Person[] = []
  private hopStartedAt: number = -Infinity
  private rng: Rng = seededRandom(2008)
  private glow = glowTexture()
  private emblem = emblemTexture()

  private scene: THREE.Scene

  constructor(scene: THREE.Scene) {
    this.scene = scene
    this.buildShell()
    this.buildStage()
    this.buildBackOfRoom()
    this.buildLights()
    this.buildSeating()
  }

  /** Idle fidgeting, plus a crowd hop after a hit */
  public update(time: number): void {
    const sinceHop = time - this.hopStartedAt
    for (const person of this.people) {
      let y = Math.max(0, Math.sin(time * 1.3 + person.phase)) * 0.012
      const t = sinceHop - person.delay
      if (t > 0 && t < 0.35) y += Math.sin((t / 0.35) * Math.PI) * 0.16
      person.group.position.y = y
    }
  }

  /** The audience jumps in their seats */
  public react(time: number): void {
    this.hopStartedAt = time
  }

  // -------------------------------------------------------------------------
  // Walls, floor, ceiling
  // -------------------------------------------------------------------------

  private buildShell(): void {
    const { minX, maxX, minZ, maxZ, height } = ROOM
    const width = maxX - minX
    const depth = maxZ - minZ
    const midZ = (minZ + maxZ) / 2

    // Floor carpet + aisle runner
    const carpet = carpetTexture()
    carpet.repeat.set(width, depth)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshBasicMaterial({ map: carpet }))
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, 0, midZ)
    this.scene.add(floor)

    const runner = runnerTexture()
    const runnerLength = 6.4 - minZ
    runner.repeat.set(1, runnerLength / 0.5)
    const runnerMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(AISLE_HALF_WIDTH * 2 - 0.3, runnerLength),
      new THREE.MeshBasicMaterial({ map: runner })
    )
    runnerMesh.rotation.x = -Math.PI / 2
    runnerMesh.position.set(0, 0.005, minZ + runnerLength / 2)
    this.scene.add(runnerMesh)

    // Ceiling
    const ceiling = ceilingTexture()
    ceiling.repeat.set(width / 1.5, depth / 1.5)
    const ceilingMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshBasicMaterial({ map: ceiling }))
    ceilingMesh.rotation.x = Math.PI / 2
    ceilingMesh.position.set(0, height, midZ)
    this.scene.add(ceilingMesh)

    // Four walls facing inwards
    const wallTexture = stoneWallTexture(this.rng)
    const wall = (length: number, x: number, z: number, rotationY: number) => {
      const texture = wallTexture.clone()
      texture.repeat.set(length, height / 2)
      texture.needsUpdate = true
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(length, height), new THREE.MeshBasicMaterial({ map: texture }))
      mesh.position.set(x, height / 2, z)
      mesh.rotation.y = rotationY
      this.scene.add(mesh)

      // Dark wood skirting board
      const skirting = new THREE.Mesh(new THREE.BoxGeometry(length, 0.18, 0.04), new THREE.MeshLambertMaterial({ color: DARK_WOOD }))
      skirting.position.set(x, 0.09, z)
      skirting.rotation.y = rotationY
      skirting.translateZ(0.02)
      this.scene.add(skirting)

      // Crown moulding
      const crown = new THREE.Mesh(new THREE.BoxGeometry(length, 0.16, 0.12), new THREE.MeshLambertMaterial({ color: 0xe8d8b0 }))
      crown.position.set(x, height - 0.08, z)
      crown.rotation.y = rotationY
      crown.translateZ(0.06)
      this.scene.add(crown)
    }
    wall(width, 0, maxZ, Math.PI)       // behind the stage
    wall(width, 0, minZ, 0)             // back of the room
    wall(depth, minX, midZ, Math.PI / 2)
    wall(depth, maxX, midZ, -Math.PI / 2)

    // Big landscape painting on the wall to the audience's right (-x)
    this.addPainting(minX + 0.03, 2.6, 7.2, 3.2, 2.0, Math.PI / 2)
    // A smaller one on the left
    this.addPainting(maxX - 0.03, 2.6, 1.0, 2.0, 1.3, -Math.PI / 2)
  }

  private addPainting(x: number, y: number, z: number, w: number, h: number, rotationY: number): void {
    const group = new THREE.Group()
    const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: paintingTexture(this.rng) }))
    canvas.position.z = 0.03
    group.add(canvas)
    const gold = new THREE.MeshLambertMaterial({ color: BRASS, flatShading: true })
    const t = 0.12
    for (const [fx, fy, fw, fh] of [[0, h / 2, w + t * 2, t], [0, -h / 2, w + t * 2, t], [-w / 2, 0, t, h], [w / 2, 0, t, h]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.08), gold)
      bar.position.set(fx, fy, 0.04)
      group.add(bar)
    }
    group.position.set(x, y, z)
    group.rotation.y = rotationY
    this.scene.add(group)
  }

  // -------------------------------------------------------------------------
  // Stage end: second podium, flags, carved doorway
  // -------------------------------------------------------------------------

  private buildStage(): void {
    // The second (empty) podium beside Bush's, as in the footage
    const podium = createPodium(this.emblem)
    podium.position.set(-3.0, 0, 7.35)
    this.scene.add(podium)
    const mic = createMicrophone()
    mic.position.set(-3.0, 0, 7.45)
    this.scene.add(mic)

    // Low stage riser the podiums stand on (visual only)
    const riser = new THREE.Mesh(new THREE.BoxGeometry(ROOM.maxX - ROOM.minX, 0.06, ROOM.maxZ - 6.6), new THREE.MeshLambertMaterial({ color: 0x4a1418 }))
    riser.position.set(0, 0.03, (6.6 + ROOM.maxZ) / 2)
    this.scene.add(riser)

    // Flags cluster, stage-left (+x): alternating US and Iraqi flags
    const us = usFlagTexture()
    const iraq = iraqFlagTexture()
    const flagXs = [5.6, 5.0, 4.4, 3.8]
    flagXs.forEach((x, i) => this.addFlag(x, 11.3 - (i % 2) * 0.35, i % 2 === 0 ? us : iraq))

    // Carved wooden doorway behind the podiums
    const doorway = new THREE.Group()
    const leaves = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.7), new THREE.MeshBasicMaterial({ map: doorTexture() }))
    leaves.position.set(0, 1.35, 0.02)
    doorway.add(leaves)
    const frameMaterial = new THREE.MeshLambertMaterial({ color: WOOD, flatShading: true })
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.0, 0.16), frameMaterial)
      post.position.set(side * 1.01, 1.5, 0.08)
      doorway.add(post)
    }
    const arch = new THREE.Mesh(new THREE.CircleGeometry(1.12, 12, 0, Math.PI), frameMaterial)
    arch.position.set(0, 2.85, 0.03)
    doorway.add(arch)
    const archInner = new THREE.Mesh(new THREE.CircleGeometry(0.9, 12, 0, Math.PI), new THREE.MeshLambertMaterial({ color: 0x3e220e }))
    archInner.position.set(0, 2.85, 0.05)
    doorway.add(archInner)
    doorway.position.set(1.9, 0, ROOM.maxZ - 0.02)
    doorway.rotation.y = Math.PI
    this.scene.add(doorway)
  }

  private addFlag(x: number, z: number, texture: THREE.Texture): void {
    const poleHeight = 2.9
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, poleHeight, 6), new THREE.MeshLambertMaterial({ color: BRASS }))
    pole.position.set(x, poleHeight / 2, z)
    this.scene.add(pole)
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 6), new THREE.MeshLambertMaterial({ color: BRASS }))
    finial.position.set(x, poleHeight + 0.07, z)
    this.scene.add(finial)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 8), new THREE.MeshLambertMaterial({ color: DARK_WOOD }))
    base.position.set(x, 0.04, z)
    this.scene.add(base)

    // Indoor flag hanging off the pole in soft folds
    const w = 0.75
    const h = 1.35
    const geometry = new THREE.PlaneGeometry(w, h, 8, 1)
    const pos = geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const fx = pos.getX(i) + w / 2
      pos.setZ(i, Math.sin(fx * 14) * 0.06 * Math.min(1, fx * 3))
    }
    geometry.computeVertexNormals()
    const flag = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }))
    // Cloth hangs towards -x so the hoist (canton) side sits against the pole
    flag.position.set(x - w / 2 * 0.9, poleHeight - h / 2 - 0.12, z)
    flag.rotation.y = Math.PI - 0.35
    this.scene.add(flag)
  }

  // -------------------------------------------------------------------------
  // Back of the room: doors, TV camera riser, softbox lights
  // -------------------------------------------------------------------------

  private buildBackOfRoom(): void {
    const z = ROOM.minZ + 0.02
    const door = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.9), new THREE.MeshBasicMaterial({ map: doorTexture() }))
    door.position.set(0, 1.45, z)
    this.scene.add(door)

    // Camera riser
    const riser = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.45, 1.2), new THREE.MeshLambertMaterial({ color: 0x222226 }))
    riser.position.set(0, 0.225, ROOM.minZ + 1.0)
    this.scene.add(riser)
    for (const x of [-1.8, -0.6, 0.6, 1.8]) this.addTvCamera(x, 0.45, ROOM.minZ + 1.0)

    // Softbox lights in the corners pointing at the stage
    for (const x of [-4.6, 4.6]) this.addSoftbox(x, ROOM.minZ + 1.2)
  }

  private addTvCamera(x: number, y: number, z: number): void {
    const black = new THREE.MeshLambertMaterial({ color: 0x18181a, flatShading: true })
    const group = new THREE.Group()
    for (let i = 0; i < 3; i++) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.4, 4), black)
      const a = (i / 3) * Math.PI * 2
      leg.position.set(Math.cos(a) * 0.18, 0.68, Math.sin(a) * 0.18)
      leg.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25)
      group.add(leg)
    }
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.5), black)
    body.position.y = 1.5
    group.add(body)
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.22, 8), black)
    lens.rotation.x = Math.PI / 2
    lens.position.set(0, 1.5, 0.34)
    group.add(lens)
    const tally = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: 0xff2020 }))
    tally.position.set(0.06, 1.65, 0.25)
    group.add(tally)
    group.position.set(x, y, z)
    this.scene.add(group)
  }

  private addSoftbox(x: number, z: number): void {
    const black = new THREE.MeshLambertMaterial({ color: 0x151517 })
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.4, 4), black)
    stand.position.set(x, 1.2, z)
    this.scene.add(stand)
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.35), black)
    box.position.set(x, 2.5, z)
    box.lookAt(0, 1.6, 8)
    this.scene.add(box)
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.47), new THREE.MeshBasicMaterial({ color: 0xfff6e0 }))
    face.position.copy(box.position)
    face.quaternion.copy(box.quaternion)
    face.translateZ(0.18)
    this.scene.add(face)
  }

  // -------------------------------------------------------------------------
  // Lighting fixtures (sconces + chandeliers); the room is unlit pixel art,
  // so these are just bright meshes with additive glow sprites
  // -------------------------------------------------------------------------

  private buildLights(): void {
    const brass = new THREE.MeshLambertMaterial({ color: BRASS, flatShading: true })
    const sconce = (x: number, z: number, rotationY: number) => {
      const group = new THREE.Group()
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.3, 0.04), brass)
      group.add(plate)
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.2, 6), new THREE.MeshBasicMaterial({ color: 0xffe2a8 }))
      shade.position.set(0, 0.12, 0.14)
      group.add(shade)
      const glow = this.glowSprite(1.4)
      glow.position.set(0, 0.15, 0.2)
      group.add(glow)
      group.position.set(x, 2.8, z)
      group.rotation.y = rotationY
      this.scene.add(group)
    }
    for (const z of [-4.5, -1, 2.5, 6, 9.5]) {
      sconce(ROOM.minX + 0.02, z, Math.PI / 2)
      sconce(ROOM.maxX - 0.02, z, -Math.PI / 2)
    }
    for (const x of [-4.5, 0.6, 4.5]) sconce(x, ROOM.maxZ - 0.02, Math.PI)

    // Brass chandeliers
    for (const z of [-4, 0.5, 5]) {
      const group = new THREE.Group()
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 4), brass)
      chain.position.y = -0.25
      group.add(chain)
      const hub = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 4), brass)
      hub.position.y = -0.6
      group.add(hub)
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.03), brass)
        arm.position.set(Math.cos(a) * 0.25, -0.62, Math.sin(a) * 0.25)
        arm.rotation.y = -a
        group.add(arm)
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 4, 3), new THREE.MeshBasicMaterial({ color: 0xfff0c8 }))
        bulb.position.set(Math.cos(a) * 0.5, -0.55, Math.sin(a) * 0.5)
        group.add(bulb)
        const glow = this.glowSprite(0.6)
        glow.position.copy(bulb.position)
        group.add(glow)
      }
      group.position.set(0, ROOM.height, z)
      this.scene.add(group)
    }
  }

  private glowSprite(size: number): THREE.Sprite {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glow,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.8,
    }))
    sprite.scale.set(size, size, 1)
    return sprite
  }

  // -------------------------------------------------------------------------
  // Chairs and the seated press corps
  // -------------------------------------------------------------------------

  private buildSeating(): void {
    const seats: THREE.Vector3[] = []
    for (const z of ROW_ZS) {
      for (const x of SEAT_XS) {
        seats.push(new THREE.Vector3(-x, 0, z), new THREE.Vector3(x, 0, z))
      }
    }

    // One instanced mesh for every chair
    const chairs = new THREE.InstancedMesh(
      chairGeometry(),
      new THREE.MeshLambertMaterial({ color: 0x4a2a12, flatShading: true }),
      seats.length
    )
    const matrix = new THREE.Matrix4()
    seats.forEach((seat, i) => chairs.setMatrixAt(i, matrix.makeTranslation(seat.x, 0, seat.z)))
    chairs.instanceMatrix.needsUpdate = true
    this.scene.add(chairs)

    // Seat cushions in deep red
    const cushions = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.46, 0.05, 0.42),
      new THREE.MeshLambertMaterial({ color: 0x7a1a20 }),
      seats.length
    )
    seats.forEach((seat, i) => cushions.setMatrixAt(i, matrix.makeTranslation(seat.x, 0.5, seat.z + 0.02)))
    cushions.instanceMatrix.needsUpdate = true
    this.scene.add(cushions)

    // People: a front view facing the stage (+z) and a back view facing the player
    const geometry = new THREE.PlaneGeometry(PERSON_WIDTH, PERSON_HEIGHT)
    for (const seat of seats) {
      if (this.rng() > SEAT_OCCUPANCY) continue
      const { front, back } = personTextures(randomPerson(this.rng))
      const group = new THREE.Group()
      const frontMesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: front, alphaTest: 0.5 }))
      const backMesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: back, alphaTest: 0.5 }))
      backMesh.rotation.y = Math.PI
      frontMesh.position.y = backMesh.position.y = PERSON_HEIGHT / 2
      group.add(frontMesh, backMesh)
      // Sits between the seat front and the chair back, so the back hides them from behind
      const root = new THREE.Group()
      root.position.set(seat.x, 0, seat.z - 0.05)
      root.add(group)
      this.scene.add(root)
      this.people.push({ group, phase: this.rng() * Math.PI * 2, delay: this.rng() * 0.25 })
    }
  }
}

/** High-backed wooden chair; the back is on the -z side (people face the stage) */
function chairGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = new THREE.BoxGeometry(w, h, d)
    g.translate(x, y, z)
    parts.push(g)
  }
  box(0.5, 0.06, 0.46, 0, 0.45, 0)              // seat
  box(0.5, 0.42, 0.05, 0, 0.69, -0.22)          // back
  box(0.56, 0.07, 0.07, 0, 0.93, -0.22)         // carved top rail
  for (const x of [-0.22, 0.22]) {
    for (const z of [-0.2, 0.2]) box(0.05, 0.45, 0.05, x, 0.225, z)
  }
  return mergeGeometries(parts)
}

/** Wooden press podium with a gold emblem on the front (faces -z) */
export function createPodium(emblem: THREE.Texture): THREE.Group {
  const group = new THREE.Group()
  const wood = new THREE.MeshLambertMaterial({ color: 0x7a4a26, flatShading: true })
  const trim = new THREE.MeshLambertMaterial({ color: 0x4e2c12, flatShading: true })
  const w = 0.9, h = 1.1, d = 0.45
  const stand = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood)
  stand.position.y = h / 2
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.06, d + 0.12), trim)
  top.position.y = h
  const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.1, d + 0.08), trim)
  base.position.y = 0.05
  const panel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, h * 0.72, 0.02), trim)
  panel.position.set(0, h * 0.5, -d / 2 - 0.01)
  const seal = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshBasicMaterial({ map: emblem, alphaTest: 0.5 }))
  seal.position.set(0, h * 0.55, -d / 2 - 0.025)
  seal.rotation.y = Math.PI
  group.add(stand, top, base, panel, seal)
  return group
}

/** Gooseneck microphone, kept separate from the podium so it doesn't change the podium's hitbox */
export function createMicrophone(): THREE.Group {
  const group = new THREE.Group()
  const black = new THREE.MeshLambertMaterial({ color: 0x111111 })
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.4, 4), black)
  neck.position.set(0, 1.3, -0.05)
  neck.rotation.x = -0.5
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.08, 6), black)
  head.position.set(0, 1.48, -0.15)
  head.rotation.x = -0.9
  group.add(neck, head)
  return group
}

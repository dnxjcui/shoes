import * as THREE from 'three'
import { gsap } from 'gsap'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { InputSystem } from './Input'
import { Hud } from './Hud'

// ---------- Rules ----------
const MAX_HEALTH = 3
const MAX_ROUNDS = 3
const SHOES_PER_TURN = 2
/** Chance Bush aims straight at the cat (the player can still dodge) */
const BUSH_ACCURACY = 0.6
/** Chance Bush ducks behind the podium when a shoe is about to reach him */
const BUSH_DUCK_CHANCE = 0.2
const TURN_PAUSE_SECONDS = 1.6
const THROW_COOLDOWN_SECONDS = 0.5

// ---------- World layout ----------
const CAT_LIMIT_X = 1.5
const BUSH_LIMIT_X = 1.5
const BUSH_Z = 8
const BUSH_HEIGHT = 1.85
const PODIUM_Z = BUSH_Z - 0.65
const PODIUM_SIZE = new THREE.Vector3(0.9, 1.1, 0.45)
const BUSH_DUCK_DEPTH = 0.95
/** Turns the model to face the cat (looking down -z) */
const BUSH_MODEL_YAW = Math.PI

// ---------- Cameras ----------
// Third-person camera sits high enough to look over Bush at the cat
const TP_CAMERA_HEIGHT = 4.2
const TP_CAMERA_Z = 11.5
const TP_LOOK_AT_Y = 0.9

// ---------- Shoes ----------
const GRAVITY = 9.6
const SHOE_GROUND_Y = 0.05
const SHOE_LINGER_SECONDS = 1.0
const PLAYER_SHOE_SPEED_Z = 8
const PLAYER_SHOE_SPEED_Y = 5
const BUSH_SHOE_SPEED_Z = 7

type GameState = 'TITLE' | 'PLAYER_TURN' | 'BUSH_TURN' | 'TURN_PAUSE' | 'GAME_OVER'
type Thrower = 'player' | 'bush'

interface Shoe {
  mesh: THREE.Mesh
  thrower: Thrower
  start: THREE.Vector3
  velocity: THREE.Vector3
  startTime: number
  landedAt: number | null
}

export class Game {
  private scene: THREE.Scene
  private renderer: THREE.WebGLRenderer
  private fpCamera: THREE.PerspectiveCamera
  private tpCamera: THREE.PerspectiveCamera
  private currentCamera: THREE.PerspectiveCamera
  private inputSystem: InputSystem
  private hud: Hud
  private isFirstPerson: boolean = true
  private isTransitioning: boolean = false
  private pendingView: boolean | null = null

  // Cat movement (critically damped spring towards targetX)
  private targetX: number = 0
  private currentX: number = 0
  private velocity: number = 0
  private readonly springConstant: number = 1 / (0.12 * 0.12)
  private readonly dampingRatio: number = 1.0

  private catSprite?: THREE.Sprite
  private catFlash?: gsap.core.Tween

  // Bush: root moves left/right, body ducks, model is the loaded glTF
  private bushRoot = new THREE.Group()
  private bushBody = new THREE.Group()
  private podium = new THREE.Group()
  private bushMaterials: THREE.MeshBasicMaterial[] = []
  private bushFlash?: gsap.core.Tween
  private bushTargetX: number = 0
  private bushNextMoveAt: number = 0
  private isDucking: boolean = false
  private readonly bushBox = new THREE.Box3()
  private readonly podiumBox = new THREE.Box3()

  // Game state
  private state: GameState = 'TITLE'
  private stateAfterPause: GameState = 'PLAYER_TURN'
  private pauseEndsAt: number = 0
  private round: number = 1
  private playerHealth: number = MAX_HEALTH
  private bushHealth: number = MAX_HEALTH
  private shoesThrownThisTurn: number = 0
  private bushNextThrowAt: number = 0

  private lastTime: number = -1
  /** Game clock in seconds; only advances while the tab is visible */
  private gameTime: number = 0
  private lastThrowTime: number = -Infinity

  private shoes: Shoe[] = []
  private readonly shoeGeometry = new THREE.BoxGeometry(0.2, 0.1, 0.4)
  private readonly playerShoeMaterial = new THREE.MeshLambertMaterial({ color: 0x8B4513, flatShading: true })
  private readonly bushShoeMaterial = new THREE.MeshLambertMaterial({ color: 0x1a1a1a, flatShading: true })

  constructor() {
    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x87CEEB)

    this.renderer = new THREE.WebGLRenderer({ antialias: false })
    this.renderer.setSize(window.innerWidth, window.innerHeight)

    const app = document.querySelector<HTMLDivElement>('#app')!
    app.innerHTML = ''
    app.appendChild(this.renderer.domElement)

    const aspect = window.innerWidth / window.innerHeight

    this.fpCamera = new THREE.PerspectiveCamera(60, aspect, 0.1, 30)
    this.fpCamera.position.set(0, 1.6, 0)
    this.fpCamera.lookAt(0, 1.4, BUSH_Z)

    this.tpCamera = new THREE.PerspectiveCamera(60, aspect, 0.1, 30)
    this.tpCamera.position.set(0, TP_CAMERA_HEIGHT, TP_CAMERA_Z)
    this.tpCamera.lookAt(0, TP_LOOK_AT_Y, 0)

    this.currentCamera = this.fpCamera
    this.inputSystem = new InputSystem()
    this.hud = new Hud(app)

    this.setupScene()
    this.setupEventListeners()
    this.showTitle()

    console.log('🐱 Cat vs Bush - Game Initialized!')
  }

  // =====================================================================
  // Scene
  // =====================================================================

  private setupScene(): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshBasicMaterial({ color: 0x4a7c59 })
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.z = 5
    this.scene.add(ground)

    this.addReferenceBlocks()

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x4a7c59, 1.5))
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.5)
    directionalLight.position.set(3, 10, -4)
    directionalLight.target.position.set(0, 0, BUSH_Z)
    this.scene.add(directionalLight)
    this.scene.add(directionalLight.target)

    this.createCat()
    this.createBush()
  }

  /** Static lane markers that make sideways movement readable */
  private addReferenceBlocks(): void {
    for (let i = -4; i <= 4; i += 2) {
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.5, 0.2),
        new THREE.MeshBasicMaterial({ color: i === 0 ? 0xff0000 : 0x888888 })
      )
      block.position.set(i, 0.25, 2)
      this.scene.add(block)
    }

    const laneGeometry = new THREE.BoxGeometry(10, 0.05, 0.1)
    const laneMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff })
    for (const z of [-1, 1, 3]) {
      const lane = new THREE.Mesh(laneGeometry, laneMaterial)
      lane.position.set(0, 0.01, z)
      this.scene.add(lane)
    }
  }

  /** The player cat: a photo sprite with its background removed at load time */
  private createCat(): void {
    const spriteMaterial = new THREE.SpriteMaterial({ transparent: true })

    const image = new Image()
    image.onload = () => {
      const texture = new THREE.CanvasTexture(removeEdgeBackground(image))
      texture.colorSpace = THREE.SRGBColorSpace
      spriteMaterial.map = texture
      spriteMaterial.needsUpdate = true
    }
    image.onerror = () => console.error('Failed to load player sprite')
    image.src = `${import.meta.env.BASE_URL}sprites/player.jpg`

    this.catSprite = new THREE.Sprite(spriteMaterial)
    this.catSprite.visible = false
    this.catSprite.scale.set(1.2, 1.6, 1)
    this.catSprite.position.set(0, 0.8, 0)
    this.scene.add(this.catSprite)
  }

  /** Bush: low-poly PS1-style glTF model standing behind a press podium */
  private createBush(): void {
    this.bushRoot.position.set(0, 0, BUSH_Z)
    this.bushRoot.add(this.bushBody)
    this.scene.add(this.bushRoot)

    // Podium (moves with Bush, stays put when he ducks)
    const wood = new THREE.MeshLambertMaterial({ color: 0x6b4226, flatShading: true })
    const panel = new THREE.MeshLambertMaterial({ color: 0x1c3f8c, flatShading: true })
    const seal = new THREE.MeshBasicMaterial({ color: 0xf0e6c8 })
    const stand = new THREE.Mesh(new THREE.BoxGeometry(PODIUM_SIZE.x, PODIUM_SIZE.y, PODIUM_SIZE.z), wood)
    stand.position.y = PODIUM_SIZE.y / 2
    const top = new THREE.Mesh(new THREE.BoxGeometry(PODIUM_SIZE.x + 0.12, 0.06, PODIUM_SIZE.z + 0.12), wood)
    top.position.y = PODIUM_SIZE.y
    const front = new THREE.Mesh(new THREE.BoxGeometry(PODIUM_SIZE.x * 0.8, PODIUM_SIZE.y * 0.7, 0.02), panel)
    front.position.set(0, PODIUM_SIZE.y * 0.5, -PODIUM_SIZE.z / 2 - 0.01)
    const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.17, 12), seal)
    emblem.position.set(0, PODIUM_SIZE.y * 0.6, -PODIUM_SIZE.z / 2 - 0.025)
    emblem.rotation.y = Math.PI
    this.podium.add(stand, top, front, emblem)
    this.podium.position.z = PODIUM_Z - BUSH_Z
    this.bushRoot.add(this.podium)

    const loader = new GLTFLoader()
    loader.load(
      `${import.meta.env.BASE_URL}models/bush/scene.gltf`,
      (gltf) => {
        const model = gltf.scene
        model.rotation.y = BUSH_MODEL_YAW

        // Normalise: BUSH_HEIGHT tall, feet on the ground, centred on the root
        const box = new THREE.Box3().setFromObject(model)
        const size = box.getSize(new THREE.Vector3())
        model.scale.setScalar(BUSH_HEIGHT / size.y)
        box.setFromObject(model)
        const center = box.getCenter(new THREE.Vector3())
        model.position.set(-center.x, -box.min.y, -center.z)

        model.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return
          const original = child.material as THREE.MeshBasicMaterial
          if (original.map) {
            // Chunky PS1 texels
            original.map.magFilter = THREE.NearestFilter
            original.map.minFilter = THREE.NearestFilter
            original.map.needsUpdate = true
          }
          const material = new THREE.MeshBasicMaterial({ map: original.map, side: THREE.DoubleSide })
          child.material = material
          this.bushMaterials.push(material)
        })

        this.bushBody.add(model)
        console.log('🇺🇸 Bush model loaded')
      },
      undefined,
      (error) => console.error('Failed to load Bush model', error)
    )
  }

  private setupEventListeners(): void {
    window.addEventListener('resize', () => {
      for (const camera of [this.fpCamera, this.tpCamera]) {
        camera.aspect = window.innerWidth / window.innerHeight
        camera.updateProjectionMatrix()
      }
      this.renderer.setSize(window.innerWidth, window.innerHeight)
    })
  }

  // =====================================================================
  // Game flow
  // =====================================================================

  private showTitle(): void {
    this.state = 'TITLE'
    this.hud.showOverlay(`
      <h1>CAT vs BUSH</h1>
      <p class="tagline">Practice throwing shoes at bad people.</p>
      <p class="story">
        It's the farewell press conference and you've brought two shoes.
        Knock off all three of Bush's hearts before he throws them back at you.
        Watch out: he ducks.
      </p>
      <p class="controls">A / D or ← / → move &nbsp;·&nbsp; SPACE throw &nbsp;·&nbsp; K switch camera</p>
      <p class="prompt">PRESS SPACE TO START</p>
      <p class="credits">${CREDITS}</p>
    `)
  }

  private startGame(): void {
    for (let i = this.shoes.length - 1; i >= 0; i--) this.removeShoe(i)
    this.playerHealth = MAX_HEALTH
    this.bushHealth = MAX_HEALTH
    this.round = 1
    this.targetX = this.currentX = this.velocity = 0
    this.bushRoot.position.x = this.bushTargetX = 0
    this.hud.showOverlay(null)
    this.hud.setHealth(this.playerHealth, this.bushHealth, MAX_HEALTH)
    this.startPlayerTurn()
  }

  private startPlayerTurn(): void {
    this.state = 'PLAYER_TURN'
    this.shoesThrownThisTurn = 0
    this.bushNextMoveAt = this.gameTime
    this.setView(true)
    this.hud.setRound(this.round, MAX_ROUNDS)
    this.hud.setShoes(SHOES_PER_TURN, SHOES_PER_TURN)
    this.hud.showBanner(`ROUND ${this.round} — YOUR TURN`)
  }

  private startBushTurn(): void {
    this.state = 'BUSH_TURN'
    this.shoesThrownThisTurn = 0
    this.bushTargetX = this.bushRoot.position.x
    this.bushNextThrowAt = this.gameTime + 1.2
    this.setView(false)
    this.hud.setShoes(null, SHOES_PER_TURN)
    this.hud.showBanner('DODGE!')
  }

  /** Short breather between turns so the player can read what happened */
  private pauseThen(next: GameState): void {
    this.state = 'TURN_PAUSE'
    this.stateAfterPause = next
    this.pauseEndsAt = this.gameTime + TURN_PAUSE_SECONDS
  }

  private endGame(): void {
    this.state = 'GAME_OVER'
    let title: string
    let message: string
    if (this.bushHealth <= 0) {
      title = 'MISSION ACCOMPLISHED'
      message = 'Bush is down. The press corps will be talking about this for years.'
    } else if (this.playerHealth <= 0) {
      title = 'YOU GOT SHOED'
      message = 'Bush wins this one. Fool me once…'
    } else {
      title = 'YOU SURVIVED'
      message = `Three rounds and you're still standing. Bush has ${this.bushHealth} ♥ left — go again and finish the job.`
    }
    this.hud.setShoes(null, SHOES_PER_TURN)
    window.setTimeout(() => {
      if (this.state !== 'GAME_OVER') return
      this.hud.showOverlay(`
        <h1>${title}</h1>
        <p class="story">${message}</p>
        <p class="prompt">PRESS SPACE TO PLAY AGAIN</p>
      `)
    }, 900)
  }

  /** Called whenever a shoe hits, lands, or is blocked */
  private afterShoeResolved(): void {
    if (this.state === 'GAME_OVER') return
    if (this.playerHealth <= 0 || this.bushHealth <= 0) {
      this.endGame()
      return
    }

    const turnOver = this.shoesThrownThisTurn >= SHOES_PER_TURN && !this.shoes.some((s) => s.landedAt === null)
    if (!turnOver) return

    if (this.state === 'PLAYER_TURN') {
      this.pauseThen('BUSH_TURN')
    } else if (this.state === 'BUSH_TURN') {
      if (this.round >= MAX_ROUNDS) {
        this.endGame()
      } else {
        this.round++
        this.pauseThen('PLAYER_TURN')
      }
    }
  }

  // =====================================================================
  // Frame update
  // =====================================================================

  public update(currentTime: number): void {
    // Clamp the step: the first frame, a hitch, or returning to a background
    // tab would otherwise make the spring simulation explode
    const deltaTime = this.lastTime < 0 ? 0 : Math.min((currentTime - this.lastTime) / 1000, 1 / 30)
    this.lastTime = currentTime
    this.gameTime += deltaTime

    const spacePressed = this.inputSystem.consumePress(' ')

    if (this.inputSystem.consumePress('k') && !this.isTransitioning && this.state !== 'TITLE') {
      this.toggleCamera()
    }

    switch (this.state) {
      case 'TITLE':
        if (spacePressed) this.startGame()
        break
      case 'GAME_OVER':
        if (spacePressed && this.shoes.length === 0) this.startGame()
        break
      case 'PLAYER_TURN':
        if (spacePressed
          && this.shoesThrownThisTurn < SHOES_PER_TURN
          && this.gameTime - this.lastThrowTime >= THROW_COOLDOWN_SECONDS) {
          this.throwPlayerShoe()
        }
        break
      case 'BUSH_TURN':
        if (this.shoesThrownThisTurn < SHOES_PER_TURN && this.gameTime >= this.bushNextThrowAt) {
          this.throwBushShoe()
          this.bushNextThrowAt = this.gameTime + 1.0 + Math.random() * 1.2
        }
        break
      case 'TURN_PAUSE':
        if (this.gameTime >= this.pauseEndsAt) {
          if (this.stateAfterPause === 'BUSH_TURN') this.startBushTurn()
          else this.startPlayerTurn()
        }
        break
    }

    this.updateCat(deltaTime)
    this.updateBush(deltaTime)
    this.updateShoes(deltaTime)
  }

  private updateCat(deltaTime: number): void {
    // Movement is allowed on both turns: aim on yours, dodge on his
    const canMove = this.state !== 'TITLE' && this.state !== 'GAME_OVER'
    const inputAxis = canMove ? this.inputSystem.getHorizontalAxis(this.isFirstPerson) : 0

    this.targetX += inputAxis * 4.0 * deltaTime
    this.targetX = THREE.MathUtils.clamp(this.targetX, -CAT_LIMIT_X, CAT_LIMIT_X)

    const displacement = this.targetX - this.currentX
    const springForce = this.springConstant * displacement
    const dampingForce = 2 * this.dampingRatio * Math.sqrt(this.springConstant) * this.velocity
    this.velocity += (springForce - dampingForce) * deltaTime
    this.currentX += this.velocity * deltaTime

    if (!this.isTransitioning) {
      if (this.isFirstPerson) {
        this.fpCamera.position.x = this.currentX
      } else {
        this.tpCamera.position.x = this.currentX * 0.3
        this.tpCamera.lookAt(this.currentX, TP_LOOK_AT_Y, 0)
      }
    }

    if (this.catSprite) {
      this.catSprite.position.x = this.currentX
      // Hide the cat when the camera is inside its head (first-person view)
      const cameraDistance = this.currentCamera.position.distanceTo(this.catSprite.position)
      this.catSprite.visible = !!this.catSprite.material.map && cameraDistance > 1.5
    }
  }

  private updateBush(deltaTime: number): void {
    // Wander behind the podium on the player's turn so aiming matters
    if (this.state === 'PLAYER_TURN' && this.gameTime >= this.bushNextMoveAt) {
      this.bushTargetX = (Math.random() * 2 - 1) * BUSH_LIMIT_X
      this.bushNextMoveAt = this.gameTime + 1.2 + Math.random() * 2.0
    }
    const dx = this.bushTargetX - this.bushRoot.position.x
    const maxStep = 1.2 * deltaTime
    this.bushRoot.position.x += THREE.MathUtils.clamp(dx, -maxStep, maxStep)

    // Idle sway, unless he is busy ducking
    if (!this.isDucking) {
      this.bushBody.rotation.z = Math.sin(this.gameTime * 2) * 0.03
    }
  }

  // =====================================================================
  // Shoes
  // =====================================================================

  private throwPlayerShoe(): void {
    this.lastThrowTime = this.gameTime
    this.shoesThrownThisTurn++
    this.hud.setShoes(SHOES_PER_TURN - this.shoesThrownThisTurn, SHOES_PER_TURN)

    this.spawnShoe(
      'player',
      new THREE.Vector3(this.currentX, 1.0, 0.2),
      new THREE.Vector3(0, PLAYER_SHOE_SPEED_Y, PLAYER_SHOE_SPEED_Z)
    )

    // Decide now whether Bush will duck this one; he does it just before impact
    if (Math.random() < BUSH_DUCK_CHANCE) {
      const timeToBush = (PODIUM_Z - 0.2) / PLAYER_SHOE_SPEED_Z
      window.setTimeout(() => this.duck(), Math.max(0, timeToBush - 0.35) * 1000)
    }
  }

  private throwBushShoe(): void {
    this.shoesThrownThisTurn++

    const start = new THREE.Vector3(this.bushRoot.position.x, 1.5, PODIUM_Z - 0.3)
    // Accurate throws aim at where the cat is now, so moving still dodges them
    const miss = Math.random() >= BUSH_ACCURACY
    const side = Math.random() < 0.5 ? -1 : 1
    const aimX = miss ? this.currentX + side * (0.8 + Math.random() * 0.6) : this.currentX
    const flightTime = start.z / BUSH_SHOE_SPEED_Z
    const aimY = 0.9
    const velocity = new THREE.Vector3(
      (aimX - start.x) / flightTime,
      (aimY - start.y + 0.5 * GRAVITY * flightTime * flightTime) / flightTime,
      -BUSH_SHOE_SPEED_Z
    )
    this.spawnShoe('bush', start, velocity)
  }

  private spawnShoe(thrower: Thrower, start: THREE.Vector3, velocity: THREE.Vector3): void {
    const material = thrower === 'player' ? this.playerShoeMaterial : this.bushShoeMaterial
    const mesh = new THREE.Mesh(this.shoeGeometry, material)
    mesh.position.copy(start)
    this.scene.add(mesh)
    this.shoes.push({ mesh, thrower, start, velocity, startTime: this.gameTime, landedAt: null })
  }

  private removeShoe(index: number): void {
    this.scene.remove(this.shoes[index].mesh)
    this.shoes.splice(index, 1)
  }

  private updateShoes(deltaTime: number): void {
    this.bushBox.setFromObject(this.bushBody)
    this.podiumBox.setFromObject(this.podium)

    for (let i = this.shoes.length - 1; i >= 0; i--) {
      const shoe = this.shoes[i]
      const mesh = shoe.mesh

      if (shoe.landedAt !== null) {
        if (this.gameTime - shoe.landedAt > SHOE_LINGER_SECONDS) this.removeShoe(i)
        continue
      }

      const t = this.gameTime - shoe.startTime
      mesh.position.set(
        shoe.start.x + shoe.velocity.x * t,
        shoe.start.y + shoe.velocity.y * t - 0.5 * GRAVITY * t * t,
        shoe.start.z + shoe.velocity.z * t
      )
      mesh.rotation.x += deltaTime * Math.PI * 2 * Math.sign(shoe.velocity.z)
      mesh.rotation.z += deltaTime * Math.PI * 1.4

      if (shoe.thrower === 'player') {
        if (this.podiumBox.containsPoint(mesh.position)) {
          this.landShoe(shoe)
          this.hud.showBanner(this.isDucking ? 'HE DUCKED!' : 'PODIUM!', 1)
          this.afterShoeResolved()
          continue
        }
        if (this.bushBox.containsPoint(mesh.position)) {
          this.removeShoe(i)
          this.hitBush()
          this.afterShoeResolved()
          continue
        }
      } else if (this.catSprite && mesh.position.z <= 0.15 && mesh.position.z > -0.4) {
        if (Math.abs(mesh.position.x - this.currentX) < 0.45 && mesh.position.y < 1.6) {
          this.removeShoe(i)
          this.hitCat()
          this.afterShoeResolved()
          continue
        }
      }

      if (mesh.position.y <= SHOE_GROUND_Y) {
        this.landShoe(shoe)
        if (shoe.thrower === 'player') this.hud.showBanner('MISS', 0.8)
        this.afterShoeResolved()
      }
    }
  }

  /** Stops a shoe where it is and drops it to the ground */
  private landShoe(shoe: Shoe): void {
    shoe.landedAt = this.gameTime
    gsap.to(shoe.mesh.position, { y: SHOE_GROUND_Y, duration: 0.25, ease: 'power2.in' })
    gsap.to(shoe.mesh.rotation, { x: 0, z: 0, duration: 0.25 })
  }

  private duck(): void {
    if (this.isDucking) return
    this.isDucking = true
    gsap.timeline({ onComplete: () => { this.isDucking = false } })
      .to(this.bushBody.position, { y: -BUSH_DUCK_DEPTH, duration: 0.18, ease: 'power2.out' })
      .to(this.bushBody.position, { y: 0, duration: 0.4, ease: 'power1.inOut', delay: 0.55 })
  }

  private hitBush(): void {
    this.bushHealth = Math.max(0, this.bushHealth - 1)
    this.hud.setHealth(this.playerHealth, this.bushHealth, MAX_HEALTH)
    this.hud.showBanner(this.bushHealth > 0 ? 'DIRECT HIT!' : 'KNOCKOUT!')

    this.bushFlash?.kill()
    const tint = { g: 0.2 }
    this.bushFlash = gsap.to(tint, {
      g: 1,
      duration: 0.5,
      ease: 'power2.out',
      onUpdate: () => this.bushMaterials.forEach((m) => m.color.setRGB(1, tint.g, tint.g))
    })
    gsap.fromTo(this.bushBody.rotation, { x: -0.25 }, { x: 0, duration: 0.5, ease: 'elastic.out(1, 0.4)' })
  }

  private hitCat(): void {
    if (!this.catSprite) return
    this.playerHealth = Math.max(0, this.playerHealth - 1)
    this.hud.setHealth(this.playerHealth, this.bushHealth, MAX_HEALTH)
    this.hud.showBanner(this.playerHealth > 0 ? 'OUCH!' : 'KO!')

    const material = this.catSprite.material
    this.catFlash?.kill()
    material.color.setRGB(1, 0.2, 0.2)
    this.catFlash = gsap.to(material.color, { g: 1, b: 1, duration: 0.6, ease: 'power2.out' })
  }

  // =====================================================================
  // Cameras
  // =====================================================================

  /** Switches to first-person (true) or third-person (false), waiting out any transition */
  private setView(firstPerson: boolean): void {
    if (this.isTransitioning) {
      this.pendingView = firstPerson
      return
    }
    if (this.isFirstPerson !== firstPerson) this.toggleCamera()
  }

  /** Smoothly transitions between first-person and third-person camera views */
  private toggleCamera(): void {
    if (this.isTransitioning) return

    this.isTransitioning = true
    const targetFirstPerson = !this.isFirstPerson
    const startCamera = this.currentCamera
    const startPos = startCamera.position.clone()
    const startQuaternion = startCamera.quaternion.clone()
    const targetCamera = targetFirstPerson ? this.fpCamera : this.tpCamera

    // Recomputed every tick so the camera tracks the cat if it moves mid-transition
    const placeTargetCamera = () => {
      if (targetFirstPerson) {
        this.fpCamera.position.set(this.currentX, 1.6, 0)
        this.fpCamera.lookAt(this.currentX, 1.4, BUSH_Z)
      } else {
        this.tpCamera.position.set(this.currentX * 0.3, TP_CAMERA_HEIGHT, TP_CAMERA_Z)
        this.tpCamera.lookAt(this.currentX, TP_LOOK_AT_Y, 0)
      }
    }

    const animData = { t: 0 }
    gsap.to(animData, {
      t: 1,
      duration: 0.9,
      ease: 'power1.inOut',
      onUpdate: () => {
        placeTargetCamera()
        if (startCamera === targetCamera) return
        startCamera.position.lerpVectors(startPos, targetCamera.position, animData.t)
        startCamera.quaternion.slerpQuaternions(startQuaternion, targetCamera.quaternion, animData.t)
      },
      onComplete: () => {
        placeTargetCamera()
        this.isFirstPerson = targetFirstPerson
        this.currentCamera = targetCamera
        this.isTransitioning = false

        const pending = this.pendingView
        this.pendingView = null
        if (pending !== null && pending !== this.isFirstPerson) this.toggleCamera()
      }
    })
  }

  public render(): void {
    this.renderer.render(this.scene, this.currentCamera)
  }
}

const CREDITS = 'Bush model based on "Low Poly Fox Mulder XFiles PS1 Style" by BitHack (sketchfab.com/bithack), CC-BY-4.0'

function removeEdgeBackground(image: HTMLImageElement, tolerance: number = 28): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(image, 0, 0)
  
  const { width, height } = canvas
  const imageData = ctx.getImageData(0, 0, width, height)
  const data = imageData.data
  const visited = new Uint8Array(width * height)
  const isBackground = (p: number) => {
    const o = p * 4
    return 255 - data[o] <= tolerance && 255 - data[o + 1] <= tolerance && 255 - data[o + 2] <= tolerance
  }
  
  const stack: number[] = []
  for (let x = 0; x < width; x++) stack.push(x, (height - 1) * width + x)
  for (let y = 0; y < height; y++) stack.push(y * width, y * width + width - 1)
  
  while (stack.length > 0) {
    const p = stack.pop()!
    if (visited[p] || !isBackground(p)) continue
    visited[p] = 1
    data[p * 4 + 3] = 0
    const x = p % width
    if (x > 0) stack.push(p - 1)
    if (x < width - 1) stack.push(p + 1)
    if (p >= width) stack.push(p - width)
    if (p < width * (height - 1)) stack.push(p + width)
  }
  
  ctx.putImageData(imageData, 0, 0)
  return canvas
}

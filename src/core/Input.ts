export class InputSystem {
  private keys: Set<string> = new Set()
  /** Keys pressed since the last call to consumePress — so quick taps between frames are never lost */
  private pressed: Set<string> = new Set()
  private horizontalAxis: number = 0

  constructor() {
    this.setupEventListeners()
    console.log('🎮 Input System initialized - A/D move, Space throw, K camera')
  }

  /**
   * Sets up keyboard event listeners for keydown and keyup events
   */
  private setupEventListeners(): void {
    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase()
      // Stop the browser from scrolling or activating buttons with game keys
      if (key === ' ' || key.startsWith('arrow')) e.preventDefault()
      if (!e.repeat) this.pressed.add(key)
      this.keys.add(key)
    })

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase())
    })

    // keyup never fires if the window loses focus while a key is held,
    // which would leave the cat sliding forever
    const releaseAll = () => {
      this.keys.clear()
      this.pressed.clear()
    }
    window.addEventListener('blur', releaseAll)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) releaseAll()
    })
  }

  /**
   * Updates the horizontal axis based on currently held keys
   * @param isFirstPerson - Whether camera is in first-person view (affects input direction)
   */
  public update(isFirstPerson: boolean): void {
    let axis = 0

    if (this.keys.has('a') || this.keys.has('arrowleft')) {
      axis += isFirstPerson ? 1 : -1
    }
    if (this.keys.has('d') || this.keys.has('arrowright')) {
      axis += isFirstPerson ? -1 : 1
    }

    this.horizontalAxis = Math.max(-1, Math.min(1, axis))
  }

  /**
   * Gets the current horizontal input axis value
   * @param isFirstPerson - Whether camera is in first-person view
   * @returns Normalized axis value between -1 and 1
   */
  public getHorizontalAxis(isFirstPerson: boolean): number {
    this.update(isFirstPerson)
    return this.horizontalAxis
  }

  /**
   * Checks if a specific key is currently held down
   * @param key - The key to check
   * @returns True if the key is currently pressed
   */
  public isKeyPressed(key: string): boolean {
    return this.keys.has(key.toLowerCase())
  }

  /**
   * Returns true once per physical key press (ignores auto-repeat), then clears it
   * @param key - The key to check
   */
  public consumePress(key: string): boolean {
    return this.pressed.delete(key.toLowerCase())
  }
}

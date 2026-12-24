/**
 * DOM overlay for health, round, shoes left, banners and full-screen menus
 */
export class Hud {
  private root: HTMLDivElement
  private playerHearts: HTMLSpanElement
  private bushHearts: HTMLSpanElement
  private round: HTMLDivElement
  private shoes: HTMLDivElement
  private banner: HTMLDivElement
  private overlay: HTMLDivElement
  private bannerTimer?: number

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div')
    this.root.className = 'hud'
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hud-side">YOU <span class="hearts" data-player></span></div>
        <div class="hud-round"></div>
        <div class="hud-side">TARGET <span class="hearts" data-bush></span></div>
      </div>
      <div class="hud-shoes"></div>
      <div class="hud-banner"></div>
      <div class="hud-overlay"></div>
    `
    parent.appendChild(this.root)
    this.playerHearts = this.root.querySelector('[data-player]')!
    this.bushHearts = this.root.querySelector('[data-bush]')!
    this.round = this.root.querySelector('.hud-round')!
    this.shoes = this.root.querySelector('.hud-shoes')!
    this.banner = this.root.querySelector('.hud-banner')!
    this.overlay = this.root.querySelector('.hud-overlay')!
  }

  public setHealth(player: number, bush: number, max: number): void {
    this.playerHearts.innerHTML = hearts(player, max)
    this.bushHearts.innerHTML = hearts(bush, max)
  }

  public setRound(round: number, maxRounds: number): void {
    this.round.textContent = `ROUND ${round}/${maxRounds}`
  }

  /** Shows remaining shoes on the player's turn; pass null to hide */
  public setShoes(left: number | null, perTurn: number): void {
    if (left === null) {
      this.shoes.textContent = ''
      return
    }
    const icons = Array.from({ length: perTurn }, (_, i) =>
      `<span class="${i < left ? '' : 'used'}">👟</span>`).join('')
    this.shoes.innerHTML = `SHOES ${icons}`
  }

  /** Flashes a short message in the middle of the screen */
  public showBanner(text: string, seconds: number = 1.6): void {
    this.banner.textContent = text
    this.banner.classList.add('visible')
    window.clearTimeout(this.bannerTimer)
    this.bannerTimer = window.setTimeout(() => this.banner.classList.remove('visible'), seconds * 1000)
  }

  /** Full-screen panel (title / game over); pass null to hide */
  public showOverlay(html: string | null): void {
    if (html !== null) {
      window.clearTimeout(this.bannerTimer)
      this.banner.classList.remove('visible')
    }
    this.overlay.innerHTML = html ?? ''
    this.overlay.classList.toggle('visible', html !== null)
    this.root.classList.toggle('in-menu', html !== null)
  }
}

function hearts(current: number, max: number): string {
  let out = ''
  for (let i = 0; i < max; i++) out += `<span class="${i < current ? '' : 'lost'}">♥</span>`
  return out
}

import { Game } from './core/Game'
import './style.css'

console.log('Game Starting...')

const game = new Game()

// Dev-only handle for debugging in the browser console; stripped from production builds
if (import.meta.env.DEV) (window as any).game = game

/**
 * Main animation loop that updates and renders the game
 * @param currentTime - Current timestamp in milliseconds
 */
function animate(currentTime: number) {
  requestAnimationFrame(animate)
  game.update(currentTime)
  game.render()
}

requestAnimationFrame(animate)

console.log('🐱 Cat vs Bush Shoe Thrower - Ready to Play!')
console.log('Controls: A/D move, Space throw, K camera')
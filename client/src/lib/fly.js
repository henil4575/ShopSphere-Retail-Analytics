import { animate } from 'motion'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Throws a copy of a product photo into the basket button. */
export function throwIntoBasket(image) {
  const basket = document.querySelector('[data-basket]')
  if (!image || !basket || calm()) return
  const from = image.getBoundingClientRect()
  const to = basket.getBoundingClientRect()
  if (!from.width || from.bottom < 0 || from.top > innerHeight) return

  const size = Math.min(from.width, 190)
  const ghost = Object.assign(document.createElement('img'), { src: image.currentSrc || image.src, alt: '' })
  Object.assign(ghost.style, {
    position: 'fixed', zIndex: 60, width: `${size}px`, height: `${size}px`, objectFit: 'contain', pointerEvents: 'none',
    left: `${from.left + from.width / 2 - size / 2}px`, top: `${from.top + from.height / 2 - size / 2}px`,
  })
  document.body.append(ghost)

  const dx = to.left + to.width / 2 - (from.left + from.width / 2)
  const dy = to.top + to.height / 2 - (from.top + from.height / 2)
  const lift = Math.min(dy, 0) - 70
  const duration = 0.62
  animate(ghost, { x: [0, dx] }, { duration, ease: 'linear' })
  animate(ghost, { y: [0, lift, dy] }, { duration, times: [0, 0.55, 1], ease: ['circOut', 'circIn'] })
  animate(ghost, { rotate: [0, dx > 0 ? 200 : -200], scale: [1, 0.55, 0.16] }, { duration, ease: 'linear' }).then(() => {
    ghost.remove()
    animate(basket, { scale: [1, 1.14, 0.97, 1], rotate: [0, -3, 2, 0] }, { duration: 0.42 })
  })
}

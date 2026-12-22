import Matter from 'matter-js'
import { useEffect, useRef } from 'react'

const { Bodies, Body, Composite, Constraint, Engine, Query, Sleeping, Vertices } = Matter

const CRATE = [
  { sprite: 'orange', slug: 'navel-oranges', r: 58 },
  { sprite: 'lemon', slug: 'lemons', r: 56 },
  { sprite: 'melon-half', slug: 'watermelon', r: 104, flat: true },
  { sprite: 'tomato', slug: 'vine-tomatoes', r: 52 },
  { sprite: 'lime', slug: 'limes', r: 42 },
  { sprite: 'gala', slug: 'gala-apples', r: 57 },
  { sprite: 'grapefruit-half', slug: 'grapefruit', r: 70, flat: true },
  { sprite: 'orange', slug: 'navel-oranges', r: 58 },
  { sprite: 'onion', slug: 'red-onions', r: 62 },
  { sprite: 'granny', slug: 'granny-smith', r: 56 },
  { sprite: 'orange-half', slug: 'navel-oranges', r: 57, flat: true },
  { sprite: 'tomato', slug: 'vine-tomatoes', r: 48 },
  { sprite: 'lemon', slug: 'lemons', r: 54 },
  { sprite: 'lime-half', slug: 'limes', r: 42, flat: true },
]
const STEP = 1000 / 60

/** Reads the outline off the picture itself, so what you see is what bumps. Units: 1 is half the picture. */
function traceOutline(img) {
  const size = 72
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const g = c.getContext('2d', { willReadFrequently: true })
  g.drawImage(img, 0, 0, size, size)
  const { data } = g.getImageData(0, 0, size, size)
  const points = Array.from({ length: 30 }, (_, i) => {
    const a = (i / 30) * 2 * Math.PI
    for (let d = size * 0.72; d > 2; d--) {
      const x = Math.round(size / 2 + d * Math.cos(a)), y = Math.round(size / 2 + d * Math.sin(a))
      if (x >= 0 && y >= 0 && x < size && y < size && data[(y * size + x) * 4 + 3] > 120) return { x: (d * Math.cos(a)) / (size / 2), y: (d * Math.sin(a)) / (size / 2) }
    }
    return { x: 0, y: 0 }
  })
  const hull = Vertices.hull(points)
  return { hull, centre: Vertices.centre(hull) }
}

function drawShade(size) {
  const c = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const g = c.getContext('2d')
  const under = g.createRadialGradient(size * 0.4, size * 0.34, size * 0.18, size * 0.46, size * 0.44, size * 0.62)
  under.addColorStop(0, 'rgb(60 10 30 / 0)')
  under.addColorStop(0.55, 'rgb(60 10 30 / 0.08)')
  under.addColorStop(1, 'rgb(60 10 30 / 0.5)')
  g.fillStyle = under
  g.fillRect(0, 0, size, size)
  const shine = g.createRadialGradient(size * 0.34, size * 0.25, 0, size * 0.34, size * 0.25, size * 0.2)
  shine.addColorStop(0, 'rgb(255 255 255 / 0.62)')
  shine.addColorStop(0.35, 'rgb(255 255 255 / 0.3)')
  shine.addColorStop(1, 'rgb(255 255 255 / 0)')
  g.fillStyle = shine
  g.fillRect(0, 0, size, size)
  return c
}

/**
 * Tips a crate of fruit into its parent element. Anything inside the parent
 * marked data-solid is something to land on. Fruit can be thrown, and a tap
 * calls onPick with the product and a function that says where it is now.
 */
export function Tumble({ onPick }) {
  const canvas = useRef(null)
  const pick = useRef(onPick)
  useEffect(() => { pick.current = onPick })

  useEffect(() => {
    const view = canvas.current
    const stage = view.parentElement
    const g = view.getContext('2d')
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const engine = Engine.create({ enableSleeping: true, positionIterations: 8 })
    engine.gravity.y = 1.15
    const shade = drawShade(256)
    const images = new Map()
    const outlines = new Map()
    const scrap = document.createElement('canvas')
    const s = scrap.getContext('2d')
    let width = 0, height = 0, dpr = 1, clear = 0, fixed = [], fruit = [], grip = null, frame = 0, last = 0, spare = 0, onScreen = true, gone = false, pressed = null, following = null

    const measure = () => {
      const box = stage.getBoundingClientRect()
      dpr = Math.min(devicePixelRatio || 1, 2)
      width = box.width
      height = box.height
      view.width = width * dpr
      view.height = height * dpr
      g.setTransform(dpr, 0, 0, dpr, 0, 0)

      Composite.remove(engine.world, fixed)
      const solid = { isStatic: true, friction: 0.05, restitution: 0.25 }
      // On a phone there is no room to land on the words, so fruit falls behind them.
      const words = width < 700 ? [] : [...stage.querySelectorAll('[data-solid]')].map((el) => {
        const r = el.getBoundingClientRect()
        const trim = el.dataset.solid === 'type' ? r.height * 0.2 : 0 // the empty strip above lowercase letters
        // Tilted a touch, so things roll off the end instead of queueing up along the top.
        return Bodies.rectangle(r.left - box.left + r.width / 2 - 100, r.top - box.top + trim / 2 + r.height / 2, r.width + 200, r.height - trim, { ...solid, friction: 0, angle: 0.035, chamfer: { radius: 6 } })
      })
      clear = Math.max(0, ...words.map((w) => w.bounds.max.x))
      fixed = [
        Bodies.rectangle(width / 2, height + 100 - 14, width + 800, 200, { isStatic: true, friction: 0.6, restitution: 0.2 }),
        Bodies.rectangle(-100, height / 2 - 1500, 200, height + 4000, solid),
        Bodies.rectangle(width + 100, height / 2 - 1500, 200, height + 4000, solid),
        ...words,
      ]
      Composite.add(engine.world, fixed)
      for (const { body } of fruit) {
        Sleeping.set(body, false)
        if (body.position.x > width || body.position.y > height) Body.setPosition(body, { x: Math.min(body.position.x, width - 60), y: Math.min(body.position.y, height - 120) })
      }
    }

    const tip = () => {
      const scale = Math.max(0.54, Math.min(1.12, width / 1240))
      const amount = width < 640 ? 14 : width < 1100 ? 20 : 26
      fruit = Array.from({ length: amount }, (_, i) => {
        const kind = CRATE[i % CRATE.length]
        const r = kind.r * scale * (0.94 + 0.12 * ((i * 7) % 5) / 5)
        // Most of it comes down past the end of the headline. A couple hit the words on the way.
        const spread = ((i * 11) % 13) / 13
        const x = i === 4 || i === 9 ? clear * 0.7 : clear + r + spread * Math.max(0, width - clear - 2 * r)
        const { hull, centre } = outlines.get(kind.sprite)
        const body = Bodies.fromVertices(x, -120 - i * 74 * scale - (i > 14 ? 260 : 0), [hull.map((p) => ({ x: p.x * r, y: p.y * r }))], { restitution: 0.34, friction: 0.28, frictionAir: 0.006, density: 0.0012, sleepThreshold: 45 })
        Body.setAngle(body, (i * 2.4) % 6.28)
        Body.setAngularVelocity(body, ((i % 5) - 2) * 0.035)
        return { body, kind, r, off: { x: -centre.x * r, y: -centre.y * r } }
      })
      Composite.add(engine.world, fruit.map((f) => f.body))
    }

    const paint = () => {
      g.clearRect(0, 0, width, height)
      for (const { body, r } of fruit) {
        const above = height - 14 - body.position.y - r
        if (above > 130) continue
        const near = 1 - Math.max(0, above) / 130
        g.fillStyle = `rgb(20 60 90 / ${0.2 * near * near})`
        g.beginPath()
        g.ellipse(body.position.x + r * 0.12, height - 11, r * (0.95 + 0.25 * (1 - near)), r * 0.13, 0, 0, 7)
        g.fill()
      }
      for (const { body, kind, r, off } of fruit) {
        const img = images.get(kind.sprite)
        const { x, y } = body.position
        if (y < -r * 1.5) continue
        // Light comes from the window: the fruit turns, the shine stays where it is.
        const reach = r * 1.45, side = Math.ceil(reach * 2 * dpr)
        if (scrap.width < side) scrap.width = scrap.height = side
        s.setTransform(1, 0, 0, 1, 0, 0)
        s.globalCompositeOperation = 'source-over'
        s.clearRect(0, 0, scrap.width, scrap.height)
        s.scale(dpr, dpr)
        s.translate(reach, reach)
        s.save()
        s.rotate(body.angle)
        s.drawImage(img, off.x - r, off.y - r, r * 2, r * 2)
        s.restore()
        s.globalCompositeOperation = 'source-atop'
        s.globalAlpha = kind.flat ? 0.35 : 1
        s.drawImage(shade, -r * 1.02, -r * 1.02, r * 2.04, r * 2.04)
        s.globalAlpha = 1
        g.drawImage(scrap, 0, 0, side, side, x - reach, y - reach, side / dpr, side / dpr)
      }
      following?.()
    }

    const run = (now) => {
      frame = 0
      spare = Math.min(spare + (now - (last || now)), 100)
      last = now
      while (spare >= STEP) {
        Engine.update(engine, STEP)
        spare -= STEP
      }
      paint()
      if (fruit.some((f) => !f.body.isSleeping) || grip) wake()
      else last = 0
    }
    const wake = () => {
      if (!frame && onScreen && !document.hidden && !gone && !still) frame = requestAnimationFrame(run)
    }

    const at = (e) => {
      const box = stage.getBoundingClientRect()
      return { x: e.clientX - box.left, y: e.clientY - box.top }
    }
    const under = (p) => Query.point(fruit.map((f) => f.body), p).at(-1)
    const busy = (e) => e.target.closest('a, button, input, [data-over]')

    const down = (e) => {
      if (busy(e)) return
      const p = at(e)
      const body = under(p)
      if (!body) return pick.current(null)
      pressed = { body, p, time: e.timeStamp }
      if (e.pointerType === 'touch' || still) return
      e.preventDefault()
      Sleeping.set(body, false)
      grip = Constraint.create({ pointA: p, bodyB: body, pointB: { x: p.x - body.position.x, y: p.y - body.position.y }, stiffness: 0.14, damping: 0.08, length: 0 })
      Composite.add(engine.world, grip)
      stage.style.cursor = 'grabbing'
      wake()
    }
    const move = (e) => {
      if (grip) {
        grip.pointA = at(e)
        Sleeping.set(grip.bodyB, false)
      } else if (e.pointerType !== 'touch') stage.style.cursor = !busy(e) && under(at(e)) ? 'grab' : ''
    }
    const up = (e) => {
      if (grip) Composite.remove(engine.world, grip)
      const p = at(e)
      if (pressed && Math.hypot(p.x - pressed.p.x, p.y - pressed.p.y) < 7 && e.timeStamp - pressed.time < 450) {
        const hit = fruit.find((f) => f.body === pressed.body)
        if (!still) {
          Sleeping.set(hit.body, false)
          Body.setVelocity(hit.body, { x: hit.body.velocity.x, y: -7 })
        }
        pick.current(hit.kind.slug, {
          where: () => ({ x: hit.body.position.x, y: hit.body.position.y, r: hit.r, width }),
          follow: (fn) => {
            following = fn
            fn?.()
            wake()
          },
        })
        wake()
      }
      grip = pressed = null
      stage.style.cursor = ''
    }

    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      last = 0
      wake()
    })
    let lastSize = ''
    const resized = new ResizeObserver(() => {
      const size = `${Math.round(stage.clientWidth)}x${Math.round(stage.clientHeight)}`
      if (size === lastSize || !fruit.length) return
      lastSize = size
      measure()
      wake()
      if (still) paint()
    })
    const back = () => { last = 0; wake() }

    const sprites = [...new Set(CRATE.map((c) => c.sprite))]
    Promise.all([
      document.fonts.ready,
      ...sprites.map(async (name) => {
        const img = new Image()
        img.src = `/products/hero/${name}.webp`
        await img.decode()
        images.set(name, img)
        outlines.set(name, traceOutline(img))
      }),
    ]).then(() => {
      if (gone) return
      measure()
      tip()
      lastSize = `${Math.round(stage.clientWidth)}x${Math.round(stage.clientHeight)}`
      if (still) {
        for (let i = 0; i < 900; i++) Engine.update(engine, STEP)
        paint()
      }
      seen.observe(stage)
      resized.observe(stage)
      wake()
    }).catch(() => {}) // a missing picture only costs the decoration

    stage.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    document.addEventListener('visibilitychange', back)
    return () => {
      gone = true
      cancelAnimationFrame(frame)
      seen.disconnect()
      resized.disconnect()
      stage.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      document.removeEventListener('visibilitychange', back)
      Engine.clear(engine)
    }
  }, [])

  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
}

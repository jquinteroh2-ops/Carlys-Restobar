import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { motion, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react'
import { formatoCOP } from '@/compartido/formato'
import { precioVigente } from '@/compartido/calculos'
import { usePlato } from './Vitrina'

/**
 * «Se arma mientras bajas»: cada ingrediente cae, se asienta y al final se
 * separan en el aire. Todo depende del desplazamiento, no del reloj.
 */
const lim = (v: number) => Math.min(1, Math.max(0, v))
const tramo = (p: number, a: number, b: number) => lim((p - a) / (b - a))
const suave = (t: number) => t * t * (3 - 2 * t)
const cae = (t: number) => t * t
const golpe = (p: number, fin: number) => {
  const t = tramo(p, fin, fin + 0.035)
  return t > 0 && t < 1 ? Math.sin(t * Math.PI) * 0.07 : 0
}

interface DatosCapa {
  id: string
  img: string
  w: number
  h: number
  y: number
  entra: [number, number] | null
  sy: number
  sep: number
  nombre: string
}

// Medidas en un escenario de 1300 × 1500 (1 cqw = 13 unidades).
const ABRE: [number, number] = [0.8, 0.9]
const CAPAS: DatosCapa[] = [
  { id: 'base', img: 'base', w: 972, h: 398, y: 1000, entra: null, sy: 1, sep: 170, nombre: 'Pan tostado' },
  { id: 'carne', img: 'carne', w: 957, h: 389, y: 830, entra: [0.08, 0.16], sy: 1, sep: -30, nombre: 'Carne de res, 160 g' },
  { id: 'queso', img: 'queso', w: 1016, h: 394, y: 812, entra: [0.2, 0.28], sy: 0.8, sep: -157, nombre: 'Queso cheddar' },
  { id: 'lechuga', img: 'lechuga', w: 1135, h: 507, y: 666, entra: [0.33, 0.4], sy: 0.62, sep: -346, nombre: 'Lechuga' },
  { id: 'tomate', img: 'tomate', w: 985, h: 494, y: 548, entra: [0.44, 0.51], sy: 0.8, sep: -568, nombre: 'Tomate y salsa' },
  { id: 'tapa', img: 'tapa-cerrada', w: 1010, h: 429, y: 336, entra: [0.67, 0.75], sy: 1, sep: -753, nombre: 'Pan con ajonjolí' },
]
const TEXTOS = [
  { de: 0, a: 0.08, t: 'El pan', d: 'Tostado en la plancha.' },
  { de: 0.09, a: 0.2, t: 'La carne', d: '160 gramos de res, sellada a fuego alto.' },
  { de: 0.21, a: 0.33, t: 'El queso', d: 'Cae sobre la carne caliente y se acomoda solo.' },
  { de: 0.34, a: 0.52, t: 'Lo fresco', d: 'Lechuga y tomate, cortados en el momento.' },
  { de: 0.53, a: 0.66, t: 'La salsa', d: 'La de la casa.' },
  { de: 0.67, a: 0.79, t: 'Y se cierra', d: 'Lista para cogerla con las dos manos.' },
]
const u = (v: number) => `${v / 13}cqw`
type Avance = { p: MotionValue<number> }

function Capa({ c, i, p }: Avance & { c: DatosCapa; i: number }) {
  const y = useTransform(p, (v) => {
    const alto = c.entra ? (1 - cae(tramo(v, ...c.entra))) * -2500 : 0
    return u(c.y + alto + suave(tramo(v, ...ABRE)) * c.sep)
  })
  const rotate = useTransform(p, (v) => (c.entra ? (1 - tramo(v, ...c.entra)) * (i % 2 ? 9 : -9) : 0))
  const scaleY = useTransform(p, (v) => {
    let s = c.sy
    if (c.id === 'queso' && c.entra) s = 0.45 + suave(tramo(v, c.entra[1], c.entra[1] + 0.05)) * (c.sy - 0.45)
    if (c.entra) s -= golpe(v, c.entra[1])
    return s + suave(tramo(v, ...ABRE)) * (1 - c.sy) * 0.6
  })
  const opacity = useTransform(p, (v) => (!c.entra || v > c.entra[0] + 0.001 ? 1 : 0))
  const salsa = useTransform(p, [0.565, 0.62], [0, 1])
  return (
    <motion.div
      className="absolute left-1/2 top-0 origin-top will-change-transform"
      style={{ width: u(c.w), height: u(c.h), marginLeft: u(-c.w / 2), y, rotate, scaleY, opacity, zIndex: i + 1 }}
    >
      <img src={`/img/burger/${c.img}.webp`} alt="" draggable={false} className="absolute inset-0 h-full w-full select-none drop-shadow-2xl" />
      {c.id === 'tomate' && (
        <motion.img src="/img/burger/tomate-salsa.webp" alt="" draggable={false} style={{ opacity: salsa }} className="absolute inset-0 h-full w-full select-none" />
      )}
    </motion.div>
  )
}

function Chorro({ p }: Avance) {
  const clipPath = useTransform(p, (v) => `inset(${tramo(v, 0.61, 0.655) * 100}% 0 ${(1 - cae(tramo(v, 0.53, 0.57))) * 100}% 0)`)
  const x = useTransform(p, (v) => u(Math.sin(v * 130) * 60))
  return (
    <motion.img
      src="/img/burger/chorro.webp"
      alt=""
      className="absolute max-w-none"
      style={{ clipPath, x, width: u(230), height: u(1500), top: u(-870), left: '50%', marginLeft: u(-115), zIndex: 5 }}
    />
  )
}

function Etiqueta({ c, i, p }: Avance & { c: DatosCapa; i: number }) {
  const opacity = useTransform(p, [0.89 + i * 0.008, 0.915 + i * 0.008], [0, 1])
  return (
    <motion.div
      style={{ opacity, top: u(c.y + c.sep + c.h * 0.42), left: '88%' }}
      className="absolute z-10 flex items-center gap-[1.4cqw] whitespace-nowrap"
    >
      <span className="h-px w-[7cqw] bg-dorado-500" />
      <span className="font-titulo font-light uppercase tracking-[0.12em] text-hueso-50 [font-size:max(12px,2.6cqw)]">{c.nombre}</span>
    </motion.div>
  )
}

function Texto({ t, p }: Avance & { t: (typeof TEXTOS)[number] }) {
  const primero = t.de === 0
  const opacity = useTransform(
    p,
    primero ? [0, t.a - 0.015, t.a] : [t.de, t.de + 0.02, t.a - 0.015, t.a],
    primero ? [1, 1, 0] : [0, 1, 1, 0],
  )
  return (
    <motion.div style={{ opacity }} className="absolute inset-x-0 top-0 md:top-1/2 md:-translate-y-1/2">
      <h3 className={titular}>{t.t}</h3>
      <p className="mt-3 max-w-sm text-base text-hueso-100/65">{t.d}</p>
    </motion.div>
  )
}

const titular = 'font-titulo text-4xl font-light uppercase leading-tight tracking-[0.12em] text-hueso-50 lg:text-6xl'

export default function HamburguesaArmada() {
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] })
  const p = useSpring(scrollYProgress, { stiffness: 170, damping: 32, mass: 0.35 })
  const plato = usePlato('Hamburguesa Carly’s')
  const scale = useTransform(p, (v) => 1 - suave(tramo(v, ...ABRE)) * 0.34)
  const x = useTransform(p, (v) => `${suave(tramo(v, ...ABRE)) * -9}%`)
  const oFinal = useTransform(p, [0.84, 0.88], [0, 1])
  const eventos = useTransform(p, (v) => (v > 0.85 ? 'auto' : 'none'))

  return (
    <section ref={ref} className="relative h-[560vh] border-b border-carbon-800" aria-label="Así se arma la Hamburguesa Carly’s">
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <div className="relative mx-auto h-full max-w-6xl px-4 sm:px-6">
          <div className="absolute inset-x-4 top-[14svh] z-20 h-40 sm:inset-x-6 md:inset-y-0 md:right-auto md:h-auto md:w-[38%]">
            {TEXTOS.map((t) => (
              <Texto key={t.t} t={t} p={p} />
            ))}
            <motion.div style={{ opacity: oFinal, pointerEvents: eventos }} className="absolute inset-x-0 top-0 md:top-1/2 md:-translate-y-1/2">
              <h3 className={titular}>La Carly’s</h3>
              {plato && (
                <Link
                  to="/carta"
                  className="boton-brillo mt-6 inline-flex min-h-toque items-center bg-dorado-500 px-6 text-xs font-semibold uppercase tracking-[0.18em] text-carbon-950 hover:bg-dorado-400"
                >
                  La quiero · {formatoCOP(precioVigente(plato))}
                </Link>
              )}
            </motion.div>
          </div>
          <motion.div
            style={{ scale, x, containerType: 'inline-size' }}
            className="absolute inset-x-0 bottom-[10svh] mx-auto aspect-[13/15] w-[min(84vw,56svh)] md:bottom-[4svh] md:left-auto md:right-[4%] md:mx-0 md:w-[min(44vw,72svh)]"
          >
            {CAPAS.map((c, i) => (
              <Capa key={c.id} c={c} i={i} p={p} />
            ))}
            <Chorro p={p} />
            {CAPAS.map((c, i) => (
              <Etiqueta key={c.id} c={c} i={i} p={p} />
            ))}
          </motion.div>
        </div>
        <div className="absolute inset-x-4 bottom-4 mx-auto h-px max-w-6xl bg-carbon-700">
          <motion.div style={{ scaleX: p }} className="h-full origin-left bg-dorado-500" />
        </div>
      </div>
    </section>
  )
}

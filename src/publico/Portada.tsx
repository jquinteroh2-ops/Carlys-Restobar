import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowRight, Bike, CalendarDays } from 'lucide-react'
import { useFichaSitio } from '@/compartido/sitio'
import { RESTAURANTE } from '@/compartido/config'
import { abrirAsistente } from './abrirAsistente'

/**
 * La portada: tres videos verticales. En el computador se ven los tres lado a
 * lado; en el celular, uno a la vez, por turnos.
 *
 * Son material de referencia mientras la casa graba el suyo: basta reemplazar
 * los archivos de `public/video` conservando el nombre.
 */
const VIDEOS = [
  { id: 'portada-salchipapa', nombre: 'Para picar' },
  { id: 'portada-hamburguesa', nombre: 'De la plancha' },
  { id: 'portada-mojito', nombre: 'De la barra' },
]
const ORDEN_CELULAR = [1, 0, 2]
const TURNO = 9000

const menosMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function useComputador() {
  const [ancho, setAncho] = useState(() => matchMedia('(min-width: 1024px)').matches)
  useEffect(() => {
    const m = matchMedia('(min-width: 1024px)')
    const cambio = () => setAncho(m.matches)
    m.addEventListener('change', cambio)
    return () => m.removeEventListener('change', cambio)
  }, [])
  return ancho
}

function Video({ id, retraso = 0 }: { id: string; retraso?: number }) {
  const ref = useRef<HTMLVideoElement>(null)
  // Un iPhone en ahorro de batería no deja correr el video: queda la foto.
  useEffect(() => {
    const video = ref.current
    if (!video) return
    video.muted = true
    if (!menosMovimiento()) void video.play().catch(() => undefined)
  }, [])
  return (
    <motion.video
      ref={ref}
      src={`/video/${id}.mp4`}
      poster={`/video/${id}.jpg`}
      muted
      loop
      playsInline
      preload="auto"
      aria-hidden
      initial={{ clipPath: 'inset(100% 0% 0% 0%)' }}
      animate={{ clipPath: 'inset(0% 0% 0% 0%)' }}
      transition={{ duration: 1.2, delay: retraso, ease: [0.76, 0, 0.24, 1] }}
      className="absolute inset-0 h-full w-full object-cover"
    />
  )
}

export function Portada() {
  const ficha = useFichaSitio()
  const computador = useComputador()
  const [turno, setTurno] = useState(0)

  useEffect(() => {
    if (computador || menosMovimiento()) return
    const id = window.setTimeout(() => setTurno((t) => (t + 1) % VIDEOS.length), TURNO)
    return () => window.clearTimeout(id)
  }, [computador, turno])

  const actual = VIDEOS[ORDEN_CELULAR[turno]]

  return (
    <section className="relative flex h-[calc(100svh-4rem)] min-h-[520px] flex-col justify-end overflow-hidden border-b border-carbon-800">
      <div className="absolute inset-0">
        {computador ? (
          <div className="grid h-full grid-cols-3 gap-px">
            {VIDEOS.map((v, i) => (
              <div key={v.id} className="relative overflow-hidden bg-carbon-900">
                <Video id={v.id} retraso={i * 0.15} />
              </div>
            ))}
          </div>
        ) : (
          <Video key={actual.id} id={actual.id} />
        )}
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-carbon-950 via-carbon-950/55 to-carbon-950/10" />

      <div className="relative mx-auto w-full max-w-6xl px-4 pb-24 sm:px-6 lg:pb-24">
        {!computador && (
          <div className="mb-6 flex gap-2">
            {ORDEN_CELULAR.map((cual, i) => (
              <button
                key={cual}
                type="button"
                onClick={() => setTurno(i)}
                aria-label={`Ver ${VIDEOS[cual].nombre}`}
                className="flex-1 py-3"
              >
                <span className="block h-px overflow-hidden bg-hueso-50/30">
                  {i <= turno && (
                    <span
                      key={turno}
                      style={{ '--dura': `${TURNO}ms` } as CSSProperties}
                      className={`block h-full bg-dorado-400 ${i === turno ? 'avance' : ''}`}
                    />
                  )}
                </span>
              </button>
            ))}
          </div>
        )}
        <div className="lg:flex lg:items-end lg:justify-between lg:gap-16">
          <div>
            <h1
              aria-label="Carly’s"
              className="font-titulo text-5xl font-light uppercase leading-none tracking-[0.2em] text-hueso-50 sm:text-7xl lg:text-8xl"
            >
              {[...'Carly’s'].map((letra, i) => (
                <span key={i} aria-hidden className="letra" style={{ '--i': i } as CSSProperties}>
                  {letra}
                </span>
              ))}
            </h1>
            <p className="subir demora-4 mt-5 text-xs font-medium uppercase tracking-[0.28em] text-dorado-300 sm:text-sm">
              {RESTAURANTE.lema}
            </p>
            <p className="subir demora-5 mt-4 text-sm text-hueso-100/75">
              {ficha.ciudad}
              {ficha.horario[0] && ` · ${ficha.horario[0].dias}, ${ficha.horario[0].horas}`}
            </p>
          </div>
          <div className="subir demora-5 mt-7 flex flex-col gap-3 sm:flex-row lg:mt-0">
            <button
              type="button"
              onClick={() => abrirAsistente('pedido')}
              className="boton-brillo group inline-flex min-h-[56px] items-center justify-center gap-3 bg-dorado-500 px-7 text-xs font-semibold uppercase tracking-[0.18em] text-carbon-950 hover:bg-dorado-400"
            >
              <Bike className="h-4 w-4" strokeWidth={1.5} aria-hidden />
              Hacer un pedido
              <ArrowRight className="flecha h-4 w-4" strokeWidth={1.5} aria-hidden />
            </button>
            <Link
              to="/reservar"
              className="boton-relleno inline-flex min-h-[56px] items-center justify-center gap-3 border border-hueso-100/40 bg-carbon-950/40 px-7 text-xs font-semibold uppercase tracking-[0.18em] text-hueso-50"
            >
              <CalendarDays className="h-4 w-4" strokeWidth={1.5} aria-hidden />
              Reservar mesa
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import * as api from '@/compartido/mockApi'
import { formatoCOP } from '@/compartido/formato'
import { precioVigente } from '@/compartido/calculos'
import type { ItemCarta } from '@/compartido/tipos'
import { Rotulo, Titular } from './Piezas'

const enlaceClaro =
  'boton-relleno inline-flex min-h-toque items-center border border-hueso-100/25 px-6 text-xs font-semibold uppercase tracking-[0.18em] text-hueso-100'

/** Un plato de la carta por su nombre, para mostrar el precio de verdad. */
export function usePlato(nombre: string): ItemCarta | undefined {
  const [plato, setPlato] = useState<ItemCarta>()
  useEffect(() => {
    let vigente = true
    api
      .listarCarta()
      .then((carta) => vigente && setPlato(carta.find((i) => i.nombre === nombre && i.disponible)))
      .catch(() => undefined)
    return () => {
      vigente = false
    }
  }, [nombre])
  return plato
}

const FILAS = [
  [
    ['/img/cinta/plancha.jpg', 'A la plancha'],
    ['/img/cinta/picada.jpg', 'Picada de la casa'],
    ['/img/platos/mojito.webp', 'Mojito'],
    ['/img/cinta/perro.jpg', 'Perro especial'],
    ['/img/platos/g-suprema.webp', 'Hamburguesas'],
    ['/img/cinta/coco.jpg', 'Limonada de coco'],
  ],
  [
    ['/img/cinta/margarita.jpg', 'Margarita'],
    ['/img/cinta/carne.jpg', 'Churrasco'],
    ['/img/cinta/papas.jpg', 'Papas'],
    ['/img/cinta/brindis.jpg', 'Cerveza fría'],
    ['/img/cinta/patacones.jpg', 'Patacones'],
    ['/img/platos/pollo-crispy.webp', 'Pollo apanado'],
  ],
]

/** Dos filas de fotos que corren en sentidos opuestos. */
export function CintaDePlatos() {
  return (
    <section aria-label="Platos y bebidas" className="overflow-hidden border-b border-carbon-800 py-20">
      <div className="revelar mx-auto mb-12 flex max-w-6xl flex-wrap items-end justify-between gap-6 px-4 sm:px-6">
        <div>
          <Rotulo>La carta</Rotulo>
          <Titular className="mt-6">De la plancha a tu mesa</Titular>
        </div>
        <Link to="/carta" className={enlaceClaro}>
          Ver toda la carta
        </Link>
      </div>
      <div className="space-y-3">
        {FILAS.map((fila, k) => (
          <div
            key={k}
            className={`marquesina ${k === 1 ? 'marquesina-inversa' : ''}`}
            style={{ '--vel': k === 1 ? '70s' : '62s' } as CSSProperties}
          >
            {[...fila, ...fila].map(([foto, nombre], i) => (
              <Link
                key={i}
                to="/carta"
                tabIndex={i < fila.length ? 0 : -1}
                aria-hidden={i >= fila.length || undefined}
                className="group relative mr-3 block h-72 w-52 shrink-0 overflow-hidden bg-carbon-900 sm:h-96 sm:w-72"
              >
                <img
                  src={foto}
                  alt={nombre}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-carbon-950/90 to-transparent px-4 pb-4 pt-14 font-titulo text-sm font-light uppercase tracking-[0.18em] text-hueso-50">
                  {nombre}
                </span>
              </Link>
            ))}
          </div>
        ))}
      </div>
      <p className="mx-auto mt-6 max-w-6xl px-4 text-xs text-hueso-100/45 sm:px-6">Fotos de referencia.</p>
    </section>
  )
}

/** El video de la hamburguesa. Solo corre mientras está en pantalla. */
export function VideoPlancha() {
  const ref = useRef<HTMLVideoElement>(null)
  const plato = usePlato('Hamburguesa Carly’s')
  useEffect(() => {
    const video = ref.current
    if (!video || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const observador = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) void video.play().catch(() => undefined)
        else video.pause()
      },
      { threshold: 0.2 },
    )
    observador.observe(video)
    return () => observador.disconnect()
  }, [])
  return (
    <section className="relative overflow-hidden border-b border-carbon-800 md:h-[90svh]">
      <video
        ref={ref}
        src="/video/hamburguesa.mp4"
        poster="/video/hamburguesa.jpg"
        muted
        loop
        playsInline
        preload="metadata"
        aria-label="Hamburguesa recién hecha"
        className="aspect-[4/5] w-full object-cover object-[78%_50%] md:absolute md:inset-0 md:aspect-auto md:h-full"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-carbon-950 via-transparent to-transparent md:bg-gradient-to-r md:via-carbon-950/40" />
      <div className="revelar relative mx-auto -mt-16 max-w-6xl px-4 pb-16 sm:px-6 md:mt-0 md:flex md:h-full md:flex-col md:items-start md:justify-center md:pb-0">
        <Rotulo>La de la casa</Rotulo>
        <Titular tamano="grande" className="mt-6 max-w-xl">
          Recién salida de la plancha
        </Titular>
        {plato && (
          <>
            <p className="mt-6 max-w-md text-base leading-relaxed text-hueso-100/75">{plato.descripcion}</p>
            <div className="mt-8 flex items-center gap-6">
              <span className="font-titulo text-3xl font-light tabular-nums text-dorado-300">
                {formatoCOP(precioVigente(plato))}
              </span>
              <Link to="/carta" className={enlaceClaro}>
                La quiero
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  )
}

const PASOS = [
  ['Escanea el código', 'Cada mesa tiene el suyo, así sabemos dónde estás.'],
  ['Escoge en la carta', 'Con precios y con lo que hay disponible en el momento.'],
  ['Tu mesero lo confirma', 'Le llega con el número de tu mesa y lo pasa a cocina.'],
]

/** El pedido desde la mesa, con un código que se puede escanear de verdad. */
export function DesdeLaMesa() {
  const [qr, setQr] = useState<string>()
  useEffect(() => {
    void import('qrcode')
      .then((q) =>
        q.default.toDataURL(`${location.origin}/carta?mesa=7`, {
          margin: 0,
          width: 480,
          color: { dark: '#0A0A0A', light: '#0000' },
        }),
      )
      .then(setQr)
      .catch(() => undefined)
  }, [])
  return (
    <section className="border-b border-carbon-800">
      <div className="revelar mx-auto grid max-w-6xl items-center gap-12 px-4 py-24 sm:px-6 lg:grid-cols-2 lg:gap-20">
        <div className="relative aspect-square overflow-hidden bg-carbon-900" style={{ containerType: 'inline-size' }}>
          <img src="/img/mesa.webp" alt="Tarjeta con código QR sobre una mesa" loading="lazy" className="h-full w-full object-cover" />
          <div className="tarjeta-qr absolute flex flex-col items-center justify-center text-carbon-950">
            <span className="font-marca uppercase leading-none tracking-[0.25em] [font-size:4.4cqw]">Carly’s</span>
            {qr && <img src={qr} alt="Código QR de muestra de la mesa 7" className="my-[3cqw] w-[64%]" />}
            <span className="font-titulo uppercase leading-none tracking-[0.2em] [font-size:3.4cqw]">Mesa 7</span>
          </div>
        </div>
        <div>
          <Rotulo>Desde la mesa</Rotulo>
          <Titular className="mt-6">Pide sin levantarte</Titular>
          <ol className="mt-10 divide-y divide-carbon-800 border-y border-carbon-800">
            {PASOS.map(([titulo, texto]) => (
              <li key={titulo} className="py-5">
                <h3 className="font-titulo text-base font-light uppercase tracking-[0.12em] text-hueso-50">{titulo}</h3>
                <p className="mt-1 text-sm text-hueso-100/60">{texto}</p>
              </li>
            ))}
          </ol>
          <Link to="/carta?mesa=7" className={`mt-8 ${enlaceClaro}`}>
            Probar como mesa 7
          </Link>
        </div>
      </div>
    </section>
  )
}

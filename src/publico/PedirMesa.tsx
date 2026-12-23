import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Minus, Plus } from 'lucide-react'
import { pedirDesdeMesa } from '@/compartido/gestion'
import { formatoCOP } from '@/compartido/formato'
import { useCarrito } from './carrito'
import { ponerMesa } from './mesa'
import { Rotulo, Titular } from './Piezas'

const secundario =
  'boton-relleno inline-flex min-h-toque items-center border border-hueso-100/20 px-5 text-xs font-semibold uppercase tracking-[0.18em] text-hueso-100'

/** El pedido desde la mesa: sin nombre, sin dirección, sin pago. Solo qué quiere. */
export default function PedirMesa({ mesa }: { mesa: number }) {
  const carrito = useCarrito()
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const enviar = async () => {
    setEnviando(true)
    setError(null)
    try {
      await pedirDesdeMesa(
        mesa,
        carrito.lineas.map((l) => ({
          itemCartaId: l.itemCartaId,
          cantidad: l.cantidad,
          modificadoresSeleccionados: l.modificadores,
          notaCocina: l.nota,
        })),
      )
      carrito.vaciar()
      setEnviado(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar el pedido')
    } finally {
      setEnviando(false)
    }
  }

  if (enviado) {
    return (
      <section className="mx-auto max-w-xl px-5 py-20">
        <Check className="h-8 w-8 text-dorado-300" strokeWidth={1.25} aria-hidden />
        <Titular nivel="h1" className="mt-6">Tu mesero ya lo tiene</Titular>
        <p className="mt-4 text-hueso-100/75">Pasa por la mesa {mesa} a confirmarlo y lo manda a cocina.</p>
        <Link to="/carta" className={`mt-8 ${secundario}`}>Pedir algo más</Link>
      </section>
    )
  }

  return (
    <section className="mx-auto max-w-xl px-5 py-14">
      <Rotulo>Mesa {mesa}</Rotulo>
      <Titular nivel="h1" className="mt-6">Tu pedido</Titular>
      {carrito.lineas.length === 0 ? (
        <p className="mt-6 text-hueso-100/70">Todavía no has escogido nada.</p>
      ) : (
        <ul className="mt-8 divide-y divide-carbon-800 border-y border-carbon-800">
          {carrito.lineas.map((l) => (
            <li key={l.id} className="flex items-center justify-between gap-4 py-4">
              <div>
                <p className="text-hueso-50">{l.nombre}</p>
                {l.modificadores.length > 0 && <p className="text-xs text-hueso-100/55">{l.modificadores.map((m) => m.valor).join(', ')}</p>}
                {l.nota && <p className="text-xs text-hueso-100/55">{l.nota}</p>}
              </div>
              <div className="flex items-center">
                <button type="button" aria-label={`Quitar ${l.nombre}`} onClick={() => carrito.cambiarCantidad(l.id, l.cantidad - 1)} className="grid h-11 w-11 place-items-center text-hueso-100"><Minus className="h-4 w-4" /></button>
                <span className="w-6 text-center tabular-nums text-hueso-50">{l.cantidad}</span>
                <button type="button" aria-label={`Agregar ${l.nombre}`} onClick={() => carrito.cambiarCantidad(l.id, l.cantidad + 1)} className="grid h-11 w-11 place-items-center text-hueso-100"><Plus className="h-4 w-4" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {carrito.unidades > 0 && (
        <>
          <p className="mt-6 flex justify-between text-hueso-50"><span>Productos</span><span className="tabular-nums text-dorado-300">{formatoCOP(carrito.subtotal)}</span></p>
          <p className="mt-1 text-xs text-hueso-100/50">El impuesto al consumo sale en la cuenta. Se paga al final, en la mesa.</p>
          {error && <p role="alert" className="mt-4 border border-estado-demorado/40 p-3 text-sm text-hueso-100">{error}</p>}
          <button type="button" disabled={enviando} onClick={() => void enviar()} className="boton-brillo mt-6 min-h-[56px] w-full bg-dorado-500 px-6 text-xs font-semibold uppercase tracking-[0.18em] text-carbon-950 hover:bg-dorado-400 disabled:opacity-60">
            {enviando ? 'Enviando…' : 'Enviar al mesero'}
          </button>
        </>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/carta" className={secundario}>Volver a la carta</Link>
        <button type="button" onClick={() => ponerMesa(null)} className="min-h-toque px-2 text-sm text-hueso-100/60 hover:text-hueso-50">No estoy en la mesa</button>
      </div>
    </section>
  )
}

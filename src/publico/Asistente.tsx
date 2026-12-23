import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { MessageCircle, Send, X } from 'lucide-react'
import * as api from '@/compartido/mockApi'
import { guardarCharla, seguirPedido } from '@/compartido/gestion'
import { precioVigente } from '@/compartido/calculos'
import { claveDia, formatoCOP } from '@/compartido/formato'
import { useFichaSitio } from '@/compartido/sitio'
import { RESTAURANTE } from '@/compartido/config'
import { enlaceWhatsApp } from '@/compartido/whatsapp'
import type { ItemCarta } from '@/compartido/tipos'
import { useCarrito } from './carrito'
import type { InicioAsistente } from './abrirAsistente'

/**
 * El asistente del sitio: toma el pedido, reserva mesa, dice cómo va un
 * domicilio y responde lo que más preguntan.
 *
 * Es un guion, no un modelo de lenguaje: los precios, los platos disponibles y
 * el horario salen del sistema, y nunca promete algo que no hay.
 */
interface Mensaje { de: 'casa' | 'cliente'; texto: string }
interface Opcion { texto: string; hacer: () => void | Promise<void> }
type Espera = ((texto: string) => void | Promise<void>) | null

const SALUDO = 'Hola, soy el asistente de Carly’s. ¿Qué necesitas?'
const ESTADOS: Record<string, string> = {
  nuevo: 'lo recibimos y estamos por confirmarlo', aceptado: 'ya está confirmado', recibido: 'lo recibimos y estamos por confirmarlo', confirmado: 'ya está confirmado', en_preparacion: 'está en cocina',
  listo: 'ya está listo', despachado: 'ya salió', entregado: 'ya fue entregado', rechazado: 'no lo pudimos atender', cancelado: 'fue cancelado',
}
const sinTildes = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export default function Asistente() {
  const ficha = useFichaSitio()
  const carrito = useCarrito()
  const [abierto, setAbierto] = useState(false)
  const [mensajes, setMensajes] = useState<Mensaje[]>([])
  const [opciones, setOpciones] = useState<Opcion[]>([])
  const [texto, setTexto] = useState('')
  const [tipoCampo, setTipoCampo] = useState<'text' | 'tel' | 'date'>('text')
  const espera = useRef<Espera>(null)
  const carta = useRef<{ categoria: string; items: ItemCarta[] }[]>([])
  const id = useRef<string>()
  const pendientes = useRef<Mensaje[]>([])
  const fin = useRef<HTMLDivElement>(null)
  const llevo = useRef(carrito)
  llevo.current = carrito

  const anotar = useCallback((m: Mensaje, resultado?: string, nombre?: string) => {
    setMensajes((x) => [...x, m])
    pendientes.current.push(m)
    // Solo se guarda cuando el cliente dijo algo: abrir y cerrar no es una charla.
    if (m.de === 'cliente') id.current ??= crypto.randomUUID()
    if (!id.current) return
    const mandar = pendientes.current
    pendientes.current = []
    void guardarCharla(id.current, { mensajes: mandar, resultado, nombre }).catch(() => undefined)
  }, [])

  const decir = (t: string, siguientes: Opcion[] = [], siguiente: Espera = null, campo: typeof tipoCampo = 'text', resultado?: string, nombre?: string) => {
    anotar({ de: 'casa', texto: t }, resultado, nombre)
    setOpciones(siguientes)
    setTipoCampo(campo)
    setTexto(campo === 'date' ? claveDia() : '')
    espera.current = siguiente
  }

  const volver: Opcion = { texto: 'Volver al inicio', hacer: () => decir('¿Qué más necesitas?', menu()) }

  function menu(): Opcion[] {
    return [
      { texto: 'Hacer un pedido', hacer: pedido },
      { texto: 'Reservar una mesa', hacer: reserva },
      { texto: '¿Cómo va mi pedido?', hacer: seguimiento },
      { texto: 'Horario y dirección', hacer: horario },
    ]
  }

  // ---- Pedido ----
  async function pedido() {
    try {
      if (carta.current.length === 0) {
        const [categorias, items] = await Promise.all([api.cartaAgrupada(), api.listarCarta()])
        carta.current = categorias
          .map((c) => ({ categoria: c.nombre, items: items.filter((i) => i.categoriaId === c.id && i.disponible) }))
          .filter((c) => c.items.length > 0)
      }
      decir('¿Qué se te antoja? También puedes escribir el nombre de un plato.', [
        ...carta.current.map((c) => ({ texto: c.categoria, hacer: () => platos(c.items) })),
        ...(llevo.current.unidades > 0 ? [{ texto: 'Ver lo que llevo', hacer: cierre }] : []),
      ], buscar)
    } catch {
      decir('No pude abrir la carta en este momento. Intenta otra vez en un minuto.', [{ texto: 'Intentar de nuevo', hacer: pedido }, volver])
    }
  }

  function platos(items: ItemCarta[]) {
    decir('Esto es lo que hay. Toca uno para agregarlo.', [
      ...items.map((i) => ({ texto: `${i.nombre} · ${formatoCOP(precioVigente(i))}`, hacer: () => escoger(i) })),
      { texto: 'Ver otra categoría', hacer: pedido },
    ], buscar)
  }

  function buscar(q: string) {
    const palabras = sinTildes(q).split(/\s+/).filter((p) => p.length > 2)
    const hallados = carta.current.flatMap((c) => c.items).filter((i) => palabras.some((p) => sinTildes(`${i.nombre} ${i.descripcion}`).includes(p)))
    if (hallados.length === 0) return decir('No encontré eso en la carta. Prueba con otro nombre o escoge una categoría.', [{ texto: 'Ver categorías', hacer: pedido }, volver], buscar)
    platos(hallados.slice(0, 8))
  }

  function escoger(item: ItemCarta) {
    // Lo que hay que elegir (el término de la carne) se pregunta de a uno.
    const obligatorios = (item.modificadores ?? []).filter((m) => m.obligatorio && (m.opciones?.length ?? 0) > 0)
    const elegidos: Parameters<typeof carrito.agregar>[2] = []
    const paso = (k: number) => {
      if (k === obligatorios.length) {
        llevo.current.agregar(item, 1, elegidos)
        return decir(`Listo, agregué ${item.nombre}. ¿Algo más?`, [{ texto: 'Sí, agregar más', hacer: pedido }, { texto: 'Eso es todo', hacer: cierre }], buscar)
      }
      const m = obligatorios[k]
      decir(`${m.nombre}: ¿cómo lo quieres?`, (m.opciones ?? []).map((o) => ({
        texto: o.precioAdicional ? `${o.nombre} (+${formatoCOP(o.precioAdicional)})` : o.nombre,
        hacer: () => { elegidos.push({ nombre: m.nombre, valor: o.nombre, precioAdicional: o.precioAdicional }); paso(k + 1) },
      })))
    }
    paso(0)
  }

  function cierre() {
    const c = llevo.current
    if (c.unidades === 0) return void pedido()
    decir(`Llevas:\n${c.lineas.map((l) => `${l.cantidad} × ${l.nombre}`).join('\n')}\nProductos: ${formatoCOP(c.subtotal)}\n\nToca «Terminar pedido» para poner tus datos y el pago.`, [{ texto: 'Agregar algo más', hacer: pedido }], buscar, 'text', 'pedido')
  }

  // ---- Reserva ----
  function reserva() {
    const d = { personas: 0, fecha: '', hora: '', nombre: '' }
    const personas = (n: number): void => {
      if (!(n >= 1 && n <= 30)) return decir('Escribe un número de personas, de 1 a 30.', [], (t) => personas(parseInt(t)))
      d.personas = n
      decir('¿Para qué día?', [], (t) => {
        if (t < claveDia()) return decir('Ese día ya pasó. ¿Para cuál entonces?', [], (x) => elegirHora(x), 'date')
        elegirHora(t)
      }, 'date')
    }
    const elegirHora = (fecha: string): void => {
      d.fecha = fecha
      const libres = ['12:00', '13:00', '14:00', '18:00', '19:00', '20:00', '21:00'].filter((h) => new Date(`${fecha}T${h}:00`).getTime() > Date.now())
      if (libres.length === 0) return decir('Para ese día ya no alcanzamos. ¿Cuál otro?', [], (x) => elegirHora(x), 'date')
      decir('¿A qué hora?', libres.map((h) => ({ texto: `${Number(h.slice(0, 2)) % 12 || 12}:00 ${h < '12' ? 'a. m.' : 'p. m.'}`, hacer: () => { d.hora = h; decir('¿A nombre de quién?', [], (n) => { d.nombre = n; celular() }) } })))
    }
    const celular = (aviso = '¿A qué celular te confirmamos?'): void =>
      decir(aviso, [], async (t) => {
        const tel = t.replace(/\D/g, '')
        if (tel.length !== 10) return celular('El celular lleva 10 números. ¿Me lo repites?')
        try {
          await api.crearReserva({ nombreCliente: d.nombre, telefono: tel, fechaHora: new Date(`${d.fecha}T${d.hora}:00`).toISOString(), personas: d.personas, ocasion: 'ninguna' })
          decir('Recibimos tu solicitud. Te confirmamos por WhatsApp.', [volver], null, 'text', 'reserva', d.nombre)
        } catch (e) {
          decir(e instanceof Error ? e.message : 'No se pudo enviar la reserva.', [{ texto: 'Intentar de nuevo', hacer: reserva }, volver])
        }
      }, 'tel')
    decir('¿Para cuántas personas?', [2, 3, 4, 5, 6, 8].map((n) => ({ texto: String(n), hacer: () => personas(n) })), (t) => personas(parseInt(t)))
  }

  // ---- Seguimiento ----
  function seguimiento() {
    decir('¿Qué número tiene tu pedido?', [volver], (n) => {
      const numero = n.replace(/\D/g, '')
      if (!numero) return seguimiento()
      decir('¿Y los últimos 4 números de tu celular?', [], async (t) => {
        try {
          const p = await seguirPedido(numero, t.replace(/\D/g, '').slice(-4))
          decir(`Tu pedido ${p.numero} ${ESTADOS[p.estado] ?? 'está en proceso'}.`, [volver])
        } catch (e) {
          decir(e instanceof Error ? e.message : 'No pude consultarlo.', [{ texto: 'Intentar otra vez', hacer: seguimiento }, volver])
        }
      }, 'tel')
    }, 'tel')
  }

  function horario() {
    decir(`${ficha.horario.map((h) => `${h.dias}: ${h.horas}`).join('\n')}\n\nEstamos en ${ficha.direccion}, ${ficha.ciudad}.`, [{ texto: 'Reservar una mesa', hacer: reserva }, volver])
  }

  /** Lo que se escribe sin que se haya preguntado nada. */
  function entender(t: string) {
    const q = sinTildes(t)
    if (/reserv|mesa/.test(q)) return reserva()
    if (/hora|abre|abier|cierr|direcc|donde|ubica/.test(q)) return horario()
    if (/como va|demora|estado|seguimiento/.test(q)) return seguimiento()
    if (/pedir|pedido|domicilio|carta|menu|precio|hambre/.test(q)) return void pedido()
    decir('Con eso te ayuda mejor una persona. Escríbenos por WhatsApp con el botón de arriba, o escoge una de estas:', menu())
  }

  const acciones = useRef({ pedido, reserva, menu, decir })
  acciones.current = { pedido, reserva, menu, decir }

  useEffect(() => {
    const abrir = (e: Event) => {
      const inicio = (e as CustomEvent<InicioAsistente>).detail
      setAbierto(true)
      if (inicio === 'pedido') void acciones.current.pedido()
      else if (inicio === 'reserva') acciones.current.reserva()
      else setMensajes((m) => { if (m.length === 0) queueMicrotask(() => acciones.current.decir(SALUDO, acciones.current.menu())); return m })
    }
    window.addEventListener('carlys:asistente', abrir)
    return () => window.removeEventListener('carlys:asistente', abrir)
  }, [])

  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }) }, [mensajes, opciones, abierto])

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const t = texto.trim()
    if (!t) return
    setTexto('')
    anotar({ de: 'cliente', texto: t })
    const sigue = espera.current
    if (sigue) void sigue(t)
    else entender(t)
  }

  if (!abierto) {
    return (
      <button type="button" onClick={() => { setAbierto(true); if (mensajes.length === 0) decir(SALUDO, menu()) }} aria-label="Abrir el asistente"
        className={`fixed right-4 z-40 grid h-14 w-14 place-items-center rounded-full bg-dorado-500 text-carbon-950 shadow-xl shadow-black/50 transition hover:bg-dorado-400 ${carrito.unidades > 0 ? 'bottom-24' : 'bottom-4'}`}>
        <MessageCircle className="h-6 w-6" strokeWidth={1.5} aria-hidden />
      </button>
    )
  }

  return (
    <aside role="dialog" aria-label="Asistente de Carly’s" className="fixed inset-0 z-50 flex flex-col border-carbon-700 bg-carbon-950 sm:inset-auto sm:bottom-4 sm:right-4 sm:h-[min(640px,85dvh)] sm:w-[400px] sm:border sm:shadow-2xl sm:shadow-black/70">
      <header className="flex items-center justify-between border-b border-carbon-800 px-4 py-3">
        <p className="font-marca uppercase tracking-[0.2em] text-hueso-50">{RESTAURANTE.nombre}</p>
        <div className="flex items-center gap-1">
          <a href={enlaceWhatsApp(ficha.whatsapp, 'Hola, escribo desde la página de Carly’s.')} target="_blank" rel="noreferrer" className="px-3 py-2 text-xs text-dorado-300 hover:text-dorado-200">WhatsApp</a>
          <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar" className="grid h-11 w-11 place-items-center text-hueso-100/70 hover:text-hueso-50"><X className="h-5 w-5" /></button>
        </div>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm" aria-live="polite">
        {mensajes.map((m, i) => (
          <p key={i} className={`w-fit max-w-[85%] whitespace-pre-line px-4 py-3 leading-relaxed ${m.de === 'casa' ? 'bg-carbon-900 text-hueso-100' : 'ml-auto bg-dorado-500 text-carbon-950'}`}>{m.texto}</p>
        ))}
        <div className="flex flex-wrap gap-2">
          {opciones.map((o) => (
            <button key={o.texto} type="button" onClick={() => { anotar({ de: 'cliente', texto: o.texto }); void o.hacer() }} className="min-h-toque border border-dorado-500/40 px-4 py-2 text-left text-hueso-100 transition hover:border-dorado-400 hover:text-dorado-300">{o.texto}</button>
          ))}
        </div>
        <div ref={fin} />
      </div>
      {carrito.unidades > 0 && (
        <Link to="/pedir" onClick={() => setAbierto(false)} className="flex min-h-[52px] items-center justify-between bg-dorado-500 px-4 text-xs font-semibold uppercase tracking-[0.18em] text-carbon-950 hover:bg-dorado-400">
          <span>Terminar pedido</span><span className="tabular-nums">{formatoCOP(carrito.subtotal)}</span>
        </Link>
      )}
      <form onSubmit={enviar} className="flex border-t border-carbon-800">
        <input value={texto} onChange={(e) => setTexto(e.target.value)} type={tipoCampo} min={tipoCampo === 'date' ? claveDia() : undefined} maxLength={300} aria-label="Tu respuesta" placeholder="Escribe aquí"
          className="min-h-[56px] min-w-0 flex-1 bg-transparent px-4 text-base text-hueso-100 outline-none placeholder:text-hueso-100/40 [color-scheme:dark]" />
        <button type="submit" aria-label="Enviar" className="grid w-14 place-items-center text-dorado-300 hover:text-dorado-200"><Send className="h-5 w-5" strokeWidth={1.5} /></button>
      </form>
    </aside>
  )
}

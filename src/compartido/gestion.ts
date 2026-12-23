import { pedir } from './cliente'
import type { NuevoItem, NuevoPedidoExterno, PedidoCreado } from './mockApi'

/** Lo que el panel de gestión le pide al servidor. Todo cuelga de `/api/gestion`. */
export const leer = <T,>(ruta: string) => pedir<T>(`/api/gestion${ruta}`)
export const mandar = <T = void,>(metodo: 'POST' | 'PUT' | 'DELETE', ruta: string, cuerpo?: unknown) =>
  pedir<T>(`/api/gestion${ruta}`, { metodo, cuerpo })

export interface Insumo {
  id: number
  nombre: string
  categoria: string
  unidad: string
  stock: number
  minimo: number
  costo: number
  proveedor: string | null
  bajo: boolean
  /** Lo que se gasta al día, medido en la última semana. */
  diario: number
}

const publica = '/api/public/gestion'

export const revisarCupon = (codigo: string, subtotal: number) =>
  pedir<{ descuento: number }>(`${publica}/cupon`, { metodo: 'POST', cuerpo: { codigo, subtotal }, sinSesion: true })

export type PedidoConDescuento = PedidoCreado & { descuento: number }

export const crearPedidoConCupon = (pedido: NuevoPedidoExterno, cupon?: string) =>
  pedir<PedidoConDescuento>(`${publica}/pedidos`, { metodo: 'POST', cuerpo: { pedido, cupon }, sinSesion: true })

export const pedirDesdeMesa = (mesa: number, items: NuevoItem[]) =>
  pedir<void>(`${publica}/mesas/${mesa}/pedido`, { metodo: 'POST', cuerpo: { items }, sinSesion: true })

export const seguirPedido = (numero: string, ultimos: string) =>
  pedir<{ numero: number; tipo: string; estado: string; minutos: number | null }>(
    `${publica}/pedidos/${numero}?tel=${ultimos}`,
    { sinSesion: true },
  )

export const guardarCharla = (id: string, cuerpo: { mensajes: unknown[]; resultado?: string; nombre?: string }) =>
  pedir<void>(`${publica}/charlas/${id}`, { metodo: 'PUT', cuerpo, sinSesion: true })

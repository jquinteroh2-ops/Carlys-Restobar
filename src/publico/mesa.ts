import { useSyncExternalStore } from 'react'

/**
 * La mesa desde la que se está pidiendo, si el cliente entró por su código QR.
 * Vive en la pestaña: al cerrarla, ese celular deja de estar en la mesa.
 */
const CLAVE = 'carlys.mesa'
const oyentes = new Set<() => void>()

export const mesaActual = (): number | null => Number(sessionStorage.getItem(CLAVE)) || null

export function ponerMesa(numero: number | null): void {
  if (numero) sessionStorage.setItem(CLAVE, String(numero))
  else sessionStorage.removeItem(CLAVE)
  for (const o of oyentes) o()
}

export const useMesa = () =>
  useSyncExternalStore((avisar) => {
    oyentes.add(avisar)
    return () => oyentes.delete(avisar)
  }, mesaActual)

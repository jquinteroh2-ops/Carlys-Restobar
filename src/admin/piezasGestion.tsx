import { useState, type ReactNode } from 'react'
import { useAvisos } from '@/componentes/ui/Avisos'
import { useSyncedState } from '@/compartido/useSyncedState'
import { leer } from '@/compartido/gestion'
import { claveDia } from '@/compartido/formato'

/** Las piezas que comparten las pantallas de gestión. */

export const TARJETA = 'rounded-2xl border border-noche-800 bg-noche-900 p-4'
export const CELDA = 'px-3 py-2.5 align-top'
export const numero = (v: number, decimales = 1) =>
  Number(v).toLocaleString('es-CO', { maximumFractionDigits: decimales })

/** Lee una ruta de gestión y la mantiene al día. */
export function useGestion<T>(ruta: string, inicial: T) {
  return useSyncedState<T>(() => leer<T>(ruta), inicial, [ruta], ['gestion', 'todo'])
}

/** Corre una acción, avisa cómo salió y dice si funcionó. */
export function useAccion() {
  const avisos = useAvisos()
  const [ocupado, setOcupado] = useState(false)
  const correr = async (accion: () => Promise<unknown>, listo: string) => {
    setOcupado(true)
    try {
      await accion()
      avisos.mostrar(listo, 'exito')
      return true
    } catch (e) {
      avisos.mostrar(e instanceof Error ? e.message : 'No se pudo guardar', 'error')
      return false
    } finally {
      setOcupado(false)
    }
  }
  return { ocupado, correr }
}

export function Pantalla({ titulo, acciones, children }: { titulo: string; acciones?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-titulo text-2xl font-light text-hueso-50">{titulo}</h1>
        <div className="flex flex-wrap gap-2">{acciones}</div>
      </div>
      {children}
    </div>
  )
}

export function Pestanas<T extends string>({ opciones, activa, alCambiar }: { opciones: readonly (readonly [T, string])[]; activa: T; alCambiar: (t: T) => void }) {
  return (
    <div className="sin-scrollbar flex gap-1 overflow-x-auto" role="tablist">
      {opciones.map(([id, etiqueta]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={activa === id}
          onClick={() => alCambiar(id)}
          className={`min-h-toque shrink-0 rounded-xl px-4 text-sm transition ${
            activa === id ? 'bg-dorado-500/15 text-dorado-300' : 'text-noche-300 hover:bg-noche-800 hover:text-hueso-100'
          }`}
        >
          {etiqueta}
        </button>
      ))}
    </div>
  )
}

export function Cifra({ etiqueta, valor, nota, tono = '' }: { etiqueta: string; valor: string; nota?: string; tono?: string }) {
  return (
    <div className={TARJETA}>
      <p className="text-sm text-noche-300">{etiqueta}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums text-hueso-50 ${tono}`}>{valor}</p>
      {nota && <p className="mt-0.5 text-xs text-noche-400">{nota}</p>}
    </div>
  )
}

export function Tabla({ columnas, children, vacia }: { columnas: string[]; children: ReactNode[]; vacia: string }) {
  if (children.length === 0) return <p className={`${TARJETA} text-sm text-noche-300`}>{vacia}</p>
  return (
    <div className="overflow-x-auto rounded-2xl border border-noche-800 bg-noche-900">
      <table className="w-full text-left text-sm text-hueso-100">
        <thead className="border-b border-noche-800 text-xs text-noche-400">
          <tr>
            {columnas.map((c, i) => (
              <th key={i} className="whitespace-nowrap px-3 py-2.5 font-medium">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-noche-800">{children}</tbody>
      </table>
    </div>
  )
}

export const haceDias = (n: number) => claveDia(new Date(Date.now() - n * 864e5))

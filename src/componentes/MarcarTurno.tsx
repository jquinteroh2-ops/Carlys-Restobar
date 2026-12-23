import { useEffect, useState } from 'react'
import { Clock } from 'lucide-react'
import { leer, mandar } from '@/compartido/gestion'
import { formatoHora } from '@/compartido/formato'
import { useAvisos } from '@/componentes/ui/Avisos'

type Mio = { abierto: { entrada: string } | null }

/** Entrada y salida del turno, desde la barra de cualquier pantalla del personal. */
export function MarcarTurno() {
  const avisos = useAvisos()
  const [turno, setTurno] = useState<Mio | null>(null)
  useEffect(() => {
    leer<Mio>('/turnos/mio').then(setTurno).catch(() => undefined)
  }, [])
  if (!turno) return null
  const marcar = async () => {
    try {
      const nuevo = await mandar<Mio>('POST', '/turnos/marcar')
      setTurno(nuevo)
      avisos.mostrar(nuevo.abierto ? 'Entrada marcada. Buen turno.' : 'Salida marcada. Hasta luego.', 'exito')
    } catch {
      avisos.mostrar('No se pudo marcar el turno', 'error')
    }
  }
  return (
    <button type="button" onClick={() => void marcar()} title={turno.abierto ? `Entraste a las ${formatoHora(turno.abierto.entrada)}` : undefined}
      className="inline-flex min-h-toque items-center gap-2 rounded-xl px-3 text-xs text-noche-300 transition hover:bg-noche-800 hover:text-hueso-100">
      <Clock className={`h-4 w-4 ${turno.abierto ? 'text-estado-listo' : ''}`} aria-hidden />
      <span className="hidden sm:inline">{turno.abierto ? 'Marcar salida' : 'Marcar turno'}</span>
    </button>
  )
}

import { useState } from 'react'
import { HojaInferior } from '@/componentes/ui/HojaInferior'
import { formatoFechaHora, formatoHora } from '@/compartido/formato'
import { CELDA, numero, Pantalla, Pestanas, Tabla, useGestion } from './piezasGestion'

type Pestana = 'turnos' | 'bitacora' | 'charlas'
const OPCIONES = [['turnos', 'Turnos'], ['bitacora', 'Quién hizo qué'], ['charlas', 'Conversaciones del sitio']] as const

export default function Equipo() {
  const [pestana, setPestana] = useState<Pestana>('turnos')
  return (
    <Pantalla titulo="Equipo y control">
      <Pestanas opciones={OPCIONES} activa={pestana} alCambiar={setPestana} />
      {pestana === 'turnos' && <Turnos />}
      {pestana === 'bitacora' && <Bitacora />}
      {pestana === 'charlas' && <Charlas />}
    </Pantalla>
  )
}

function Turnos() {
  const { datos } = useGestion<{ id: number; nombre: string; rol: string; entrada: string; salida: string | null; horas: number }[]>('/turnos?dias=7', [])
  const personas = [...new Set(datos.map((t) => t.nombre))].map((nombre) => ({ nombre, horas: datos.filter((t) => t.nombre === nombre).reduce((s, t) => s + t.horas, 0) }))
  return (
    <>
      <p className="text-sm text-noche-300">Cada quien marca su entrada y su salida con el botón «Marcar turno» de su pantalla. Últimos 7 días.</p>
      <Tabla columnas={['Persona', 'Horas en la semana']} vacia="Nadie ha marcado turno esta semana.">
        {personas.map((p) => <tr key={p.nombre}><td className={CELDA}>{p.nombre}</td><td className={`${CELDA} tabular-nums text-dorado-300`}>{numero(p.horas)} h</td></tr>)}
      </Tabla>
      <Tabla columnas={['Persona', 'Entró', 'Salió', 'Horas']} vacia="Sin registros.">
        {datos.map((t) => (
          <tr key={t.id}><td className={CELDA}>{t.nombre}<p className="text-xs capitalize text-noche-400">{t.rol}</p></td><td className={`${CELDA} whitespace-nowrap text-noche-300`}>{formatoFechaHora(t.entrada)}</td><td className={`${CELDA} whitespace-nowrap text-noche-300`}>{t.salida ? formatoHora(t.salida) : 'Trabajando'}</td><td className={`${CELDA} tabular-nums`}>{numero(t.horas)}</td></tr>
        ))}
      </Tabla>
    </>
  )
}

function Bitacora() {
  const { datos } = useGestion<{ id: string; accion: string; detalle: string; usuario: string; creado: string }[]>('/bitacora', [])
  return (
    <Tabla columnas={['Cuándo', 'Qué pasó', 'Quién']} vacia="Sin registros.">
      {datos.map((b) => <tr key={b.id}><td className={`${CELDA} whitespace-nowrap text-noche-300`}>{formatoFechaHora(b.creado)}</td><td className={CELDA}>{b.accion}<p className="text-xs text-noche-400">{b.detalle}</p></td><td className={`${CELDA} text-noche-300`}>{b.usuario}</td></tr>)}
    </Tabla>
  )
}

const RESULTADO: Record<string, string> = { abierta: 'Solo preguntó', pedido: 'Hizo un pedido', reserva: 'Pidió una reserva' }

function Charlas() {
  const { datos } = useGestion<{ id: string; actualizado: string; resultado: string; nombre: string | null; mensajes: number }[]>('/charlas', [])
  const [abierta, setAbierta] = useState<string | null>(null)
  return (
    <>
      <Tabla columnas={['Cuándo', 'Cliente', 'En qué terminó']} vacia="Nadie ha escrito todavía.">
        {datos.map((c) => (
          <tr key={c.id}><td className={`${CELDA} whitespace-nowrap text-noche-300`}>{formatoFechaHora(c.actualizado)}</td><td className={CELDA}><button type="button" onClick={() => setAbierta(c.id)} className="hover:text-dorado-300">{c.nombre ?? 'Sin nombre'}</button><p className="text-xs text-noche-400">{c.mensajes} mensajes</p></td><td className={CELDA}>{RESULTADO[c.resultado] ?? c.resultado}</td></tr>
        ))}
      </Tabla>
      {abierta && <Charla id={abierta} cerrar={() => setAbierta(null)} />}
    </>
  )
}

function Charla({ id, cerrar }: { id: string; cerrar: () => void }) {
  const { datos } = useGestion<{ de: 'casa' | 'cliente'; texto: string }[]>(`/charlas/${id}`, [])
  return (
    <HojaInferior abierta titulo="Conversación" onCerrar={cerrar}>
      <div className="space-y-2 text-sm">
        {datos.map((m, i) => <p key={i} className={`max-w-[80%] whitespace-pre-line rounded-xl px-3 py-2 ${m.de === 'casa' ? 'bg-noche-800 text-hueso-100' : 'ml-auto bg-dorado-500/20 text-hueso-50'}`}>{m.texto}</p>)}
      </div>
    </HojaInferior>
  )
}

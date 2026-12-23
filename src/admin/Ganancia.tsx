import { useState } from 'react'
import { formatoCOP, formatoCOPCorto } from '@/compartido/formato'
import { Campo } from '@/componentes/ui/Campo'
import { claveDia } from '@/compartido/formato'
import { CELDA, Cifra, haceDias, Pantalla, Pestanas, Tabla, TARJETA, useGestion } from './piezasGestion'

type Clase = 'estrella' | 'popular' | 'joya' | 'revisar'
interface Plato { nombre: string; categoria: string | null; unidades: number; ventas: number; costo: number; deja: number; clase: Clase }
interface Informe {
  dias: number
  totales: { pedidos: number; comida: number; cargos: number; envios: number; inc: number; propina: number; total: number }
  antes: number
  platos: Plato[]
  costo: number
  gastos: { categoria: string; total: number }[]
  merma: number
  utilidad: number
  calor: { dia: number; hora: number; n: number; ventas: number }[]
  barrios: { nombre: string; pedidos: number; ventas: number }[]
  equipo: { nombre: string; pedidos: number; ventas: number }[]
  deuda: { total: number; vencida: number }
}

const CLASES: Record<Clase, [string, string]> = {
  estrella: ['Estrella', 'Se vende mucho y deja mucho. Cuídalo.'],
  popular: ['Popular', 'Se vende mucho pero deja poco. Revisa la porción o el precio.'],
  joya: ['Joya escondida', 'Deja mucho y se pide poco. Ofrécelo más.'],
  revisar: ['Por revisar', 'Se pide poco y deja poco.'],
}
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
const ORDEN = [1, 2, 3, 4, 5, 6, 0]
const RANGOS = [['6', '7 días'], ['27', '28 días'], ['otro', 'Escoger fechas']] as const

export default function Ganancia() {
  const [rango, setRango] = useState<'6' | '27' | 'otro'>('27')
  const [desde, setDesde] = useState(haceDias(27))
  const [hasta, setHasta] = useState(claveDia())
  const { datos: r, error } = useGestion<Informe | null>(`/ganancia?desde=${desde}&hasta=${hasta}`, null)
  return (
    <Pantalla titulo="Ganancia">
      <div className="flex flex-wrap items-end gap-3">
        <Pestanas opciones={RANGOS} activa={rango} alCambiar={(v) => { setRango(v); if (v !== 'otro') { setDesde(haceDias(Number(v))); setHasta(claveDia()) } }} />
        {rango === 'otro' && (<><Campo etiqueta="Desde" type="date" value={desde} max={hasta} onChange={(e) => e.target.value && setDesde(e.target.value)} /><Campo etiqueta="Hasta" type="date" value={hasta} min={desde} onChange={(e) => e.target.value && setHasta(e.target.value)} /></>)}
      </div>
      {error && !r && <p className={`${TARJETA} text-sm text-estado-demorado`}>No se pudo cargar el informe.</p>}
      {r && <Cuerpo r={r} />}
    </Pantalla>
  )
}

function Cuerpo({ r }: { r: Informe }) {
  const t = r.totales
  const cambio = r.antes > 0 ? Math.round(((t.total - r.antes) / r.antes) * 100) : null
  const renglones: [string, number, boolean?][] = [
    ['Venta de comida y bebida', t.comida],
    ['Domicilios cobrados', t.envios],
    ...(t.cargos ? ([['Cargos y descuentos', t.cargos]] as [string, number][]) : []),
    ['Costo de los insumos', -r.costo],
    ...r.gastos.map((g): [string, number] => [g.categoria, -g.total]),
    ['Mermas', -r.merma],
    ['Queda', r.utilidad, true],
  ]
  const horas = [...new Set(r.calor.map((c) => c.hora))].sort((a, b) => a - b)
  const mayor = Math.max(1, ...r.calor.map((c) => c.ventas))
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra etiqueta="Queda" valor={formatoCOP(r.utilidad)} tono={r.utilidad < 0 ? '!text-estado-demorado' : '!text-dorado-300'} nota="Después de insumos, gastos y mermas" />
        <Cifra etiqueta="Cobrado" valor={formatoCOP(t.total)} nota={cambio === null ? undefined : `${cambio >= 0 ? '+' : ''}${cambio}% frente al periodo anterior`} />
        <Cifra etiqueta="Venta promedio" valor={formatoCOP(t.pedidos ? Math.round(t.total / t.pedidos) : 0)} nota={`${t.pedidos} ventas`} />
        <Cifra etiqueta="Se debe a proveedores" valor={formatoCOP(r.deuda.total)} nota={r.deuda.vencida ? `${formatoCOP(r.deuda.vencida)} ya vencidos` : undefined} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={TARJETA}>
          <h2 className="font-medium text-hueso-50">De la venta a la ganancia</h2>
          <dl className="mt-3 text-sm">
            {renglones.map(([nombre, valor, final]) => (
              <div key={nombre} className={`flex justify-between border-t border-noche-800 py-2 ${final ? 'font-semibold text-dorado-300' : 'text-hueso-100'}`}><dt>{nombre}</dt><dd className="tabular-nums">{formatoCOP(valor)}</dd></div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-noche-400">No cuenta el impuesto al consumo ({formatoCOP(t.inc)}) ni las propinas ({formatoCOP(t.propina)}), que no son del negocio.</p>
        </section>
        <section className={TARJETA}>
          <h2 className="font-medium text-hueso-50">Las horas que más venden</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-separate border-spacing-1 text-center text-xs text-noche-300">
              <thead><tr><th />{horas.map((h) => <th key={h} className="font-normal">{h % 12 || 12}{h < 12 ? 'a' : 'p'}</th>)}</tr></thead>
              <tbody>
                {ORDEN.map((d) => (
                  <tr key={d}>
                    <th className="pr-1 text-left font-normal">{DIAS[d]}</th>
                    {horas.map((h) => {
                      const c = r.calor.find((x) => x.dia === d && x.hora === h)
                      return <td key={h} title={c ? `${c.n} ventas, ${formatoCOP(c.ventas)}` : 'Sin ventas'} className="h-7 min-w-[1.4rem] rounded" style={{ background: c ? `rgb(191 160 106 / ${0.12 + 0.88 * (c.ventas / mayor)})` : 'rgb(255 255 255 / 0.03)' }} />
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <h2 className="pt-2 font-medium text-hueso-50">Qué plato deja más</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(Object.keys(CLASES) as Clase[]).map((c) => (
          <div key={c} className={TARJETA}>
            <h3 className="text-sm font-medium text-dorado-300">{CLASES[c][0]}</h3>
            <p className="mt-1 text-xs text-noche-400">{CLASES[c][1]}</p>
            <ul className="mt-3 space-y-1 text-sm text-hueso-100">{r.platos.filter((p) => p.clase === c).slice(0, 5).map((p) => <li key={p.nombre}>{p.nombre}</li>)}</ul>
          </div>
        ))}
      </div>
      <Tabla columnas={['Plato', 'Vendidos', 'Ventas', 'Costó', 'Dejó', 'Margen']} vacia="No hay ventas en esas fechas.">
        {r.platos.map((p) => (
          <tr key={p.nombre}>
            <td className={CELDA}>{p.nombre}</td>
            <td className={`${CELDA} tabular-nums`}>{p.unidades}</td>
            <td className={`${CELDA} tabular-nums`}>{formatoCOP(p.ventas)}</td>
            <td className={`${CELDA} tabular-nums text-noche-300`}>{p.costo ? formatoCOP(p.costo) : 'Sin receta'}</td>
            <td className={`${CELDA} tabular-nums text-dorado-300`}>{formatoCOP(p.deja)}</td>
            <td className={`${CELDA} tabular-nums`}>{p.ventas ? Math.round((p.deja / p.ventas) * 100) : 0}%</td>
          </tr>
        ))}
      </Tabla>
      <div className="grid gap-4 lg:grid-cols-2">
        <Barras titulo="Barrios que más piden" filas={r.barrios} />
        <Barras titulo="Ventas por mesero" filas={r.equipo} />
      </div>
    </>
  )
}

function Barras({ titulo, filas }: { titulo: string; filas: { nombre: string; pedidos: number; ventas: number }[] }) {
  const mayor = Math.max(1, ...filas.map((f) => f.ventas))
  return (
    <section className={TARJETA}>
      <h2 className="font-medium text-hueso-50">{titulo}</h2>
      {filas.length === 0 && <p className="mt-2 text-sm text-noche-300">Sin datos en estas fechas.</p>}
      {filas.map((f) => (
        <div key={f.nombre} className="mt-3 text-sm text-hueso-100">
          <p className="flex justify-between"><span>{f.nombre}</span><span className="tabular-nums">{formatoCOPCorto(f.ventas)} <span className="text-noche-400">· {f.pedidos}</span></span></p>
          <div className="mt-1 h-1.5 rounded-full bg-noche-800"><div className="h-full rounded-full bg-dorado-500" style={{ width: `${(f.ventas / mayor) * 100}%` }} /></div>
        </div>
      ))}
    </section>
  )
}

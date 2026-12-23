import { useMemo, useState } from 'react'
import { Plus } from 'lucide-react'
import { Boton } from '@/componentes/ui/Boton'
import { Campo, CampoSelect } from '@/componentes/ui/Campo'
import { HojaInferior } from '@/componentes/ui/HojaInferior'
import { formatoCOP, formatoFechaHora } from '@/compartido/formato'
import { mandar, type Insumo } from '@/compartido/gestion'
import { useSesionActiva } from '@/compartido/auth'
import { CELDA, Cifra, numero, Pantalla, Pestanas, Tabla, TARJETA, useAccion, useGestion } from './piezasGestion'

type Pestana = 'insumos' | 'recetas' | 'movimientos' | 'conteo' | 'preparaciones' | 'vencimientos'
type Movimiento = 'entrada' | 'merma' | 'ajuste'

const TIPOS: Record<string, string> = {
  entrada: 'Entrada', venta: 'Venta', merma: 'Merma', ajuste: 'Ajuste', devolucion: 'Devolución', produccion: 'Preparación',
}

export default function Inventario() {
  const admin = useSesionActiva().rol === 'administrador'
  const [pestana, setPestana] = useState<Pestana>('insumos')
  const opciones: [Pestana, string][] = [
    ['insumos', 'Insumos'],
    ...(admin ? ([['recetas', 'Recetas']] as [Pestana, string][]) : []),
    ['movimientos', 'Movimientos'],
    ['conteo', 'Conteo físico'],
    ['preparaciones', 'Preparaciones'],
    ['vencimientos', 'Vencimientos'],
  ]
  return (
    <Pantalla titulo="Inventario">
      <Pestanas opciones={opciones} activa={pestana} alCambiar={setPestana} />
      {pestana === 'insumos' && <Insumos admin={admin} />}
      {pestana === 'recetas' && <Recetas />}
      {pestana === 'movimientos' && <Movimientos />}
      {pestana === 'conteo' && <Conteo />}
      {pestana === 'preparaciones' && <Preparaciones />}
      {pestana === 'vencimientos' && <Vencimientos />}
    </Pantalla>
  )
}

function Insumos({ admin }: { admin: boolean }) {
  const { datos, refrescar } = useGestion<Insumo[]>('/insumos', [])
  const [busca, setBusca] = useState('')
  const [editar, setEditar] = useState<Partial<Insumo> | null>(null)
  const [mover, setMover] = useState<{ insumo: Insumo; tipo: Movimiento } | null>(null)
  const lista = datos.filter((i) => i.nombre.toLowerCase().includes(busca.toLowerCase()))
  const bajos = datos.filter((i) => i.bajo).length
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Cifra etiqueta="Hay en bodega" valor={formatoCOP(datos.reduce((s, i) => s + Math.max(0, i.stock) * i.costo, 0))} nota="Al costo de compra" />
        <Cifra etiqueta="Por pedir" valor={String(bajos)} tono={bajos ? 'text-estado-demorado' : ''} nota="En el mínimo o por debajo" />
        <Cifra etiqueta="Insumos" valor={String(datos.length)} />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[200px] flex-1">
          <Campo etiqueta="Buscar insumo" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        {admin && <Boton icono={<Plus className="h-4 w-4" />} onClick={() => setEditar({})}>Nuevo insumo</Boton>}
      </div>
      <Tabla columnas={['Insumo', 'Hay', 'Mínimo', 'Alcanza para', 'Costo', '']} vacia="Todavía no hay insumos.">
        {lista.map((i) => (
          <tr key={i.id}>
            <td className={CELDA}>
              <button type="button" disabled={!admin} onClick={() => setEditar(i)} className="text-left font-medium enabled:hover:text-dorado-300">{i.nombre}</button>
              <p className="text-xs text-noche-400">{i.categoria}{i.proveedor && ` · ${i.proveedor}`}</p>
            </td>
            <td className={`${CELDA} whitespace-nowrap tabular-nums ${i.bajo ? 'font-semibold text-estado-demorado' : ''}`}>{numero(i.stock)} {i.unidad}</td>
            <td className={`${CELDA} whitespace-nowrap tabular-nums text-noche-300`}>{numero(i.minimo)} {i.unidad}</td>
            <td className={`${CELDA} whitespace-nowrap text-noche-300`}>{i.diario > 0 ? `${Math.max(0, Math.floor(i.stock / i.diario))} días` : '—'}</td>
            <td className={`${CELDA} whitespace-nowrap tabular-nums text-noche-300`}>${numero(i.costo)} / {i.unidad}</td>
            <td className={CELDA}>
              <div className="flex gap-1">
                {(['entrada', 'merma', 'ajuste'] as const).map((tipo) => (
                  <Boton key={tipo} variante="fantasma" className="!min-h-0 !px-2 !py-1 text-xs" onClick={() => setMover({ insumo: i, tipo })}>{TIPOS[tipo]}</Boton>
                ))}
              </div>
            </td>
          </tr>
        ))}
      </Tabla>
      {editar && <FichaInsumo insumo={editar} cerrar={() => { setEditar(null); void refrescar() }} />}
      {mover && <HacerMovimiento {...mover} cerrar={() => { setMover(null); void refrescar() }} />}
    </>
  )
}

function FichaInsumo({ insumo, cerrar }: { insumo: Partial<Insumo>; cerrar: () => void }) {
  const { ocupado, correr } = useAccion()
  const { datos: proveedores } = useGestion<{ nombre: string }[]>('/proveedores', [])
  const [f, setF] = useState({
    nombre: insumo.nombre ?? '', categoria: insumo.categoria ?? 'Verduras', unidad: insumo.unidad ?? 'g', stock: '',
    minimo: String(insumo.minimo ?? ''), costo: String(insumo.costo ?? ''), proveedor: insumo.proveedor ?? '',
  })
  const pon = (campo: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [campo]: e.target.value })
  const guardar = async () => {
    if (await correr(() => mandar(insumo.id ? 'PUT' : 'POST', insumo.id ? `/insumos/${insumo.id}` : '/insumos', f), 'Insumo guardado')) cerrar()
  }
  return (
    <HojaInferior abierta titulo={insumo.id ? 'Editar insumo' : 'Nuevo insumo'} onCerrar={cerrar} onEnviar={() => void guardar()}
      pie={<Boton type="submit" bloque cargando={ocupado}>Guardar</Boton>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nombre" required value={f.nombre} onChange={pon('nombre')} />
        <Campo etiqueta="Categoría" required value={f.categoria} onChange={pon('categoria')} />
        <CampoSelect etiqueta="Unidad" value={f.unidad} onChange={pon('unidad')}>
          {['g', 'ml', 'und', 'porción'].map((x) => <option key={x}>{x}</option>)}
        </CampoSelect>
        {!insumo.id && <Campo etiqueta="Cuánto hay" type="number" min={0} step="any" value={f.stock} onChange={pon('stock')} />}
        <Campo etiqueta="Mínimo para avisar" type="number" min={0} step="any" value={f.minimo} onChange={pon('minimo')} />
        <Campo etiqueta="Costo por unidad" type="number" min={0} step="any" value={f.costo} onChange={pon('costo')} />
        <CampoSelect etiqueta="Proveedor" value={f.proveedor} onChange={pon('proveedor')}>
          <option value="">Sin proveedor</option>
          {proveedores.map((p) => <option key={p.nombre}>{p.nombre}</option>)}
        </CampoSelect>
      </div>
    </HojaInferior>
  )
}

function HacerMovimiento({ insumo, tipo, cerrar }: { insumo: Insumo; tipo: Movimiento; cerrar: () => void }) {
  const { ocupado, correr } = useAccion()
  const [cantidad, setCantidad] = useState('')
  const [costo, setCosto] = useState('')
  const [motivo, setMotivo] = useState('')
  const titulo = { entrada: 'Entró', merma: 'Se perdió', ajuste: 'Corregir lo que hay de' }[tipo]
  const guardar = async () => {
    if (await correr(() => mandar('POST', `/insumos/${insumo.id}/movimientos`, { tipo, cantidad, costo, motivo }), 'Movimiento guardado')) cerrar()
  }
  return (
    <HojaInferior abierta titulo={`${titulo} ${insumo.nombre.toLowerCase()}`} descripcion={`Hay ${numero(insumo.stock)} ${insumo.unidad}`} onCerrar={cerrar}
      onEnviar={() => void guardar()} pie={<Boton type="submit" bloque cargando={ocupado}>Guardar</Boton>}>
      <div className="grid gap-3">
        <Campo etiqueta={tipo === 'ajuste' ? `Cuánto hay de verdad (${insumo.unidad})` : `Cantidad (${insumo.unidad})`} type="number" min={0} step="any" required value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
        {tipo === 'entrada' && <Campo etiqueta="Cuánto costó en total" ayuda="Con esto se recalcula el costo promedio" type="number" min={0} value={costo} onChange={(e) => setCosto(e.target.value)} />}
        <Campo etiqueta="Motivo" required={tipo === 'merma'} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      </div>
    </HojaInferior>
  )
}

interface PlatoConReceta { id: string; nombre: string; precio: number; categoria: string; lineas: number; costo: number }

function Recetas() {
  const { datos, refrescar } = useGestion<PlatoConReceta[]>('/recetas', [])
  const [plato, setPlato] = useState<PlatoConReceta | null>(null)
  return (
    <>
      <p className="text-sm text-noche-300">Cada venta descuenta de la bodega lo que diga la receta.</p>
      <Tabla columnas={['Plato', 'Precio', 'Cuesta hacerlo', 'Deja', 'Margen']} vacia="La carta está vacía.">
        {datos.map((p) => {
          const margen = p.precio ? Math.round(((p.precio - p.costo) / p.precio) * 100) : 0
          return (
            <tr key={p.id}>
              <td className={CELDA}>
                <button type="button" onClick={() => setPlato(p)} className="text-left font-medium hover:text-dorado-300">{p.nombre}</button>
                <p className="text-xs text-noche-400">{p.lineas ? `${p.lineas} insumos` : 'Sin receta'}</p>
              </td>
              <td className={`${CELDA} tabular-nums`}>{formatoCOP(p.precio)}</td>
              <td className={`${CELDA} tabular-nums`}>{p.lineas ? formatoCOP(p.costo) : '—'}</td>
              <td className={`${CELDA} tabular-nums`}>{p.lineas ? formatoCOP(p.precio - p.costo) : '—'}</td>
              <td className={`${CELDA} tabular-nums ${p.lineas && margen < 50 ? 'text-estado-demorado' : 'text-dorado-300'}`}>{p.lineas ? `${margen}%` : '—'}</td>
            </tr>
          )
        })}
      </Tabla>
      {plato && <EditarReceta plato={plato} cerrar={() => { setPlato(null); void refrescar() }} />}
    </>
  )
}

/** Renglones de insumo y cantidad: los usan la receta y la compra. */
export interface Renglon { id: string; cantidad: string; costo?: string; vence?: string }

function EditarReceta({ plato, cerrar }: { plato: PlatoConReceta; cerrar: () => void }) {
  const { datos: insumos } = useGestion<Insumo[]>('/insumos', [])
  const { datos: guardada, cargando } = useGestion<{ id: number; cantidad: number }[]>(`/recetas/${plato.id}`, [])
  const [cambio, setCambio] = useState<Renglon[] | null>(null)
  const { ocupado, correr } = useAccion()
  const lineas = cambio ?? guardada.map((g) => ({ id: String(g.id), cantidad: String(g.cantidad) }))
  const costo = useMemo(() => lineas.reduce((s, l) => s + Number(l.cantidad) * (insumos.find((i) => String(i.id) === l.id)?.costo ?? 0), 0), [lineas, insumos])
  const pon = (k: number, c: Partial<Renglon>) => setCambio(lineas.map((l, i) => (i === k ? { ...l, ...c } : l)))
  const guardar = async () => {
    if (await correr(() => mandar('PUT', `/recetas/${plato.id}`, { items: lineas.filter((l) => l.id) }), 'Receta guardada')) cerrar()
  }
  return (
    <HojaInferior abierta titulo={plato.nombre} descripcion={`Cuesta ${formatoCOP(costo)} y se vende a ${formatoCOP(plato.precio)}`} onCerrar={cerrar}
      onEnviar={() => void guardar()} pie={<Boton type="submit" bloque cargando={ocupado} disabled={cargando}>Guardar receta</Boton>}>
      <div className="space-y-3">
        {lineas.map((l, k) => (
          <div key={k} className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <CampoSelect etiqueta="Insumo" value={l.id} onChange={(e) => pon(k, { id: e.target.value })}>
                <option value="">Escoger…</option>
                {insumos.map((i) => <option key={i.id} value={i.id}>{i.nombre} ({i.unidad})</option>)}
              </CampoSelect>
            </div>
            <div className="w-24"><Campo etiqueta="Cantidad" type="number" min={0} step="any" value={l.cantidad} onChange={(e) => pon(k, { cantidad: e.target.value })} /></div>
            <Boton type="button" variante="fantasma" onClick={() => setCambio(lineas.filter((_, i) => i !== k))}>Quitar</Boton>
          </div>
        ))}
        <Boton type="button" variante="secundario" onClick={() => setCambio([...lineas, { id: '', cantidad: '' }])}>Agregar insumo</Boton>
      </div>
    </HojaInferior>
  )
}

interface FilaMovimiento { id: number; tipo: string; cantidad: number; queda: number; costo: number; motivo: string | null; usuario: string | null; creado: string; insumo: string; unidad: string }

function Movimientos() {
  const { datos } = useGestion<FilaMovimiento[]>('/movimientos', [])
  const [tipo, setTipo] = useState('')
  return (
    <>
      <div className="max-w-xs">
        <CampoSelect etiqueta="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="">Todos</option>
          {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </CampoSelect>
      </div>
      <Tabla columnas={['Cuándo', 'Insumo', 'Movimiento', 'Cantidad', 'Quedó en', 'Quién']} vacia="Sin movimientos.">
        {datos.filter((m) => !tipo || m.tipo === tipo).map((m) => (
          <tr key={m.id}>
            <td className={`${CELDA} whitespace-nowrap text-noche-300`}>{formatoFechaHora(m.creado)}</td>
            <td className={CELDA}>{m.insumo}</td>
            <td className={CELDA}>{TIPOS[m.tipo]}{m.motivo && m.motivo !== TIPOS[m.tipo] && <p className="text-xs text-noche-400">{m.motivo}</p>}</td>
            <td className={`${CELDA} whitespace-nowrap tabular-nums ${m.cantidad > 0 ? 'text-estado-listo' : ''}`}>{m.cantidad > 0 && '+'}{numero(m.cantidad)} {m.unidad}</td>
            <td className={`${CELDA} whitespace-nowrap tabular-nums text-noche-300`}>{numero(m.queda)} {m.unidad}</td>
            <td className={`${CELDA} text-noche-300`}>{m.usuario ?? '—'}</td>
          </tr>
        ))}
      </Tabla>
    </>
  )
}

function Conteo() {
  const { datos, refrescar } = useGestion<Insumo[]>('/insumos', [])
  const { datos: antes, refrescar: refrescarAntes } = useGestion<{ id: number; usuario: string; diferencia: number; insumos: number; distintos: number; creado: string }[]>('/conteos', [])
  const [contado, setContado] = useState<Record<number, string>>({})
  const { ocupado, correr } = useAccion()
  const items = Object.entries(contado).filter(([, v]) => v !== '').map(([id, v]) => ({ id: Number(id), contado: v }))
  const guardar = async () => {
    if (!(await correr(() => mandar('POST', '/conteos', { items }), 'Conteo guardado'))) return
    setContado({})
    void refrescar()
    void refrescarAntes()
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <div className="space-y-3">
        <p className="text-sm text-noche-300">Escribe lo que hay en la nevera y en la estantería. Lo que dejes vacío no cambia.</p>
        <Tabla columnas={['Insumo', 'Contado', 'Diferencia']} vacia="No hay insumos.">
          {datos.map((i) => {
            const v = contado[i.id] ?? ''
            const dif = v === '' ? 0 : Number(v) - i.stock
            return (
              <tr key={i.id}>
                <td className={CELDA}>{i.nombre}</td>
                <td className={CELDA}>
                  <input type="number" min={0} step="any" aria-label={`Contado de ${i.nombre}`} value={v} onChange={(e) => setContado({ ...contado, [i.id]: e.target.value })}
                    className="w-28 rounded-lg border border-noche-700 bg-noche-950 px-3 py-2 tabular-nums" /> {i.unidad}
                </td>
                <td className={`${CELDA} tabular-nums ${dif < 0 ? 'text-estado-demorado' : 'text-noche-300'}`}>{v === '' ? '' : dif === 0 ? 'Cuadra' : `${numero(dif)} ${i.unidad}`}</td>
              </tr>
            )
          })}
        </Tabla>
        <Boton bloque cargando={ocupado} disabled={!items.length} onClick={() => void guardar()}>Guardar conteo de {items.length} insumos</Boton>
      </div>
      <div className={`${TARJETA} h-fit`}>
        <h2 className="text-sm font-medium text-hueso-50">Conteos anteriores</h2>
        {antes.map((c) => (
          <div key={c.id} className="mt-3 border-t border-noche-800 pt-3 text-sm">
            <p className="flex justify-between"><span>{c.usuario}</span><span className={`tabular-nums ${c.diferencia < 0 ? 'text-estado-demorado' : ''}`}>{formatoCOP(c.diferencia)}</span></p>
            <p className="text-xs text-noche-400">{formatoFechaHora(c.creado)} · {c.distintos} de {c.insumos} no cuadraban</p>
          </div>
        ))}
      </div>
    </div>
  )
}

interface Preparacion { id: number; nombre: string; unidad: string; stock: number; costo: number; componentes: { id: number; nombre: string; unidad: string; stock: number; cantidad: number }[] }

function Preparaciones() {
  const { datos, refrescar } = useGestion<Preparacion[]>('/preparaciones', [])
  const [cuanto, setCuanto] = useState<Record<number, string>>({})
  const { ocupado, correr } = useAccion()
  if (datos.length === 0) return <p className={`${TARJETA} text-sm text-noche-300`}>No hay preparaciones.</p>
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {datos.map((p) => {
        const n = Number(cuanto[p.id] ?? 1000)
        return (
          <div key={p.id} className={TARJETA}>
            <h2 className="font-medium text-hueso-50">{p.nombre}</h2>
            <p className="text-sm text-noche-300">Hay {numero(p.stock)} {p.unidad}</p>
            <div className="mt-3"><Campo etiqueta={`Cuánto se va a preparar (${p.unidad})`} type="number" min={1} value={cuanto[p.id] ?? '1000'} onChange={(e) => setCuanto({ ...cuanto, [p.id]: e.target.value })} /></div>
            <ul className="my-3 space-y-1 text-sm">
              {p.componentes.map((c) => (
                <li key={c.id} className={`flex justify-between ${c.stock < c.cantidad * n ? 'text-estado-demorado' : 'text-noche-300'}`}><span>{c.nombre}</span><span className="tabular-nums">{numero(c.cantidad * n)} {c.unidad}</span></li>
              ))}
            </ul>
            <Boton bloque cargando={ocupado} disabled={!(n > 0)} onClick={() => void correr(() => mandar('POST', `/preparaciones/${p.id}/producir`, { cantidad: n }), 'Preparación guardada').then(() => refrescar())}>Ya se preparó</Boton>
          </div>
        )
      })}
    </div>
  )
}

function Vencimientos() {
  const { datos, refrescar } = useGestion<{ id: number; nombre: string; unidad: string; cantidad: number; dias: number }[]>('/vencimientos', [])
  const { ocupado, correr } = useAccion()
  const resolver = (id: number, botar: number) =>
    void correr(() => mandar('POST', `/vencimientos/${id}`, { botar }), botar ? 'Se anotó como merma' : 'Lote revisado').then(() => refrescar())
  return (
    <Tabla columnas={['Insumo', 'Compra de', 'Vence', '']} vacia="Nada vence en los próximos 15 días.">
      {datos.map((l) => (
        <tr key={l.id}>
          <td className={CELDA}>{l.nombre}</td>
          <td className={`${CELDA} tabular-nums`}>{numero(l.cantidad)} {l.unidad}</td>
          <td className={`${CELDA} ${l.dias <= 2 ? 'text-estado-demorado' : 'text-noche-300'}`}>{l.dias < 0 ? 'Vencido' : l.dias === 0 ? 'Hoy' : l.dias === 1 ? 'Mañana' : `En ${l.dias} días`}</td>
          <td className={CELDA}>
            <div className="flex gap-1">
              <Boton variante="fantasma" className="!min-h-0 !py-1 text-xs" disabled={ocupado} onClick={() => resolver(l.id, 0)}>Ya se gastó</Boton>
              <Boton variante="fantasma" className="!min-h-0 !py-1 text-xs" disabled={ocupado} onClick={() => resolver(l.id, l.cantidad)}>Se botó</Boton>
            </div>
          </td>
        </tr>
      ))}
    </Tabla>
  )
}

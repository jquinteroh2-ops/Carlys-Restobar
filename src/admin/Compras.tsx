import { useState } from 'react'
import { MessageCircle, Plus } from 'lucide-react'
import { Boton } from '@/componentes/ui/Boton'
import { Campo, CampoSelect } from '@/componentes/ui/Campo'
import { HojaInferior } from '@/componentes/ui/HojaInferior'
import { claveDia, formatoCOP } from '@/compartido/formato'
import { mandar, type Insumo } from '@/compartido/gestion'
import { enlaceWhatsApp } from '@/compartido/whatsapp'
import { useSesionActiva } from '@/compartido/auth'
import { CELDA, Cifra, haceDias, numero, Pantalla, Pestanas, Tabla, TARJETA, useAccion, useGestion } from './piezasGestion'
import type { Renglon } from './Inventario'

interface Proveedor { id: number; nombre: string; nit: string | null; contacto: string | null; telefono: string | null; diasCredito: number; comprado: number; deuda: number }
interface Compra { id: number; proveedor: string; factura: string | null; fecha: string; vence: string | null; total: number; pagado: number; vencida: boolean | null }
interface Falta { id: number; nombre: string; unidad: string; stock: number; costo: number; proveedor: string | null; pedir: number; telefono: string | null }
type Pestana = 'pedir' | 'compras' | 'proveedores' | 'gastos'

export default function Compras() {
  const admin = useSesionActiva().rol === 'administrador'
  const [pestana, setPestana] = useState<Pestana>('pedir')
  const opciones: [Pestana, string][] = [['pedir', 'Por pedir'], ['compras', 'Compras'], ['proveedores', 'Proveedores']]
  if (admin) opciones.push(['gastos', 'Gastos'])
  return (
    <Pantalla titulo="Compras y gastos">
      <Pestanas opciones={opciones} activa={pestana} alCambiar={setPestana} />
      {pestana === 'pedir' && <PorPedir />}
      {pestana === 'compras' && <ListaCompras />}
      {pestana === 'proveedores' && <Proveedores />}
      {pestana === 'gastos' && <Gastos />}
    </Pantalla>
  )
}

function PorPedir() {
  const { datos } = useGestion<Falta[]>('/por-pedir', [])
  const grupos = [...new Set(datos.map((d) => d.proveedor))]
  if (datos.length === 0) return <p className={`${TARJETA} text-sm text-noche-300`}>Todo está por encima del mínimo.</p>
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {grupos.map((g) => {
        const lista = datos.filter((d) => d.proveedor === g)
        const telefono = lista[0].telefono
        const texto = `Buen día, le escribimos de Carly’s. Necesitamos:\n${lista.map((i) => `- ${i.nombre}: ${numero(i.pedir)} ${i.unidad}`).join('\n')}`
        return (
          <div key={g ?? ''} className={TARJETA}>
            <h2 className="font-medium text-hueso-50">{g ?? 'Sin proveedor'}</h2>
            <ul className="my-3 divide-y divide-noche-800 text-sm">
              {lista.map((i) => (
                <li key={i.id} className="flex justify-between gap-3 py-2">
                  <span>{i.nombre}<span className="block text-xs text-noche-400">Quedan {numero(i.stock)} {i.unidad}</span></span>
                  <span className="text-right tabular-nums text-dorado-300">{numero(i.pedir)} {i.unidad}<span className="block text-xs text-noche-400">{formatoCOP(Math.round(i.pedir * i.costo))}</span></span>
                </li>
              ))}
            </ul>
            {telefono && (
              <a href={enlaceWhatsApp(telefono, texto)} target="_blank" rel="noreferrer" className="inline-flex min-h-toque items-center gap-2 text-sm text-dorado-300 hover:text-dorado-200">
                <MessageCircle className="h-4 w-4" aria-hidden /> Pedir por WhatsApp
              </a>
            )}
          </div>
        )
      })}
    </div>
  )
}

function ListaCompras() {
  const { datos, refrescar } = useGestion<Compra[]>('/compras', [])
  const [nueva, setNueva] = useState(false)
  const { ocupado, correr } = useAccion()
  const debe = datos.reduce((s, c) => s + c.total - c.pagado, 0)
  const vencido = datos.filter((c) => c.vencida).reduce((s, c) => s + c.total - c.pagado, 0)
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Cifra etiqueta="Se debe a proveedores" valor={formatoCOP(debe)} />
        <Cifra etiqueta="Ya vencido" valor={formatoCOP(vencido)} tono={vencido ? 'text-estado-demorado' : ''} />
      </div>
      <Boton icono={<Plus className="h-4 w-4" />} onClick={() => setNueva(true)}>Registrar compra</Boton>
      <Tabla columnas={['Fecha', 'Proveedor', 'Total', 'Se debe', '']} vacia="No hay compras.">
        {datos.map((c) => (
          <tr key={c.id}>
            <td className={`${CELDA} whitespace-nowrap text-noche-300`}>{c.fecha}</td>
            <td className={CELDA}>{c.proveedor}{c.factura && <p className="text-xs text-noche-400">Factura {c.factura}</p>}</td>
            <td className={`${CELDA} tabular-nums`}>{formatoCOP(c.total)}</td>
            <td className={`${CELDA} tabular-nums ${c.vencida ? 'text-estado-demorado' : 'text-noche-300'}`}>{c.total > c.pagado ? formatoCOP(c.total - c.pagado) : 'Pagada'}{c.total > c.pagado && c.vence && <p className="text-xs">Vence {c.vence}</p>}</td>
            <td className={CELDA}>{c.total > c.pagado && <Boton variante="fantasma" className="!min-h-0 !py-1 text-xs" disabled={ocupado}
              onClick={() => void correr(() => mandar('POST', `/compras/${c.id}/pagos`, { monto: c.total - c.pagado }), 'Pago registrado').then(() => refrescar())}>Marcar pagada</Boton>}</td>
          </tr>
        ))}
      </Tabla>
      {nueva && <NuevaCompra cerrar={() => { setNueva(false); void refrescar() }} />}
    </>
  )
}

function NuevaCompra({ cerrar }: { cerrar: () => void }) {
  const { datos: proveedores } = useGestion<Proveedor[]>('/proveedores', [])
  const { datos: insumos } = useGestion<Insumo[]>('/insumos', [])
  const [proveedorId, setProveedorId] = useState('')
  const [factura, setFactura] = useState('')
  const [fecha, setFecha] = useState(claveDia())
  const [credito, setCredito] = useState(false)
  const [lineas, setLineas] = useState<Renglon[]>([{ id: '', cantidad: '', costo: '', vence: '' }])
  const { ocupado, correr } = useAccion()
  const proveedor = proveedores.find((p) => String(p.id) === proveedorId)
  const total = lineas.reduce((s, l) => s + Number(l.costo ?? 0), 0)
  const pon = (k: number, c: Partial<Renglon>) => setLineas(lineas.map((l, i) => (i === k ? { ...l, ...c } : l)))
  const guardar = async () => {
    const vence = claveDia(new Date(new Date(`${fecha}T12:00:00`).getTime() + (proveedor?.diasCredito || 8) * 864e5))
    const cuerpo = { proveedorId, factura, fecha, credito, vence, items: lineas.filter((l) => l.id) }
    if (await correr(() => mandar('POST', '/compras', cuerpo), 'Compra guardada. La bodega ya quedó al día.')) cerrar()
  }
  return (
    <HojaInferior abierta titulo="Registrar compra" onCerrar={cerrar} onEnviar={() => void guardar()} pie={<Boton type="submit" bloque cargando={ocupado}>Guardar · {formatoCOP(total)}</Boton>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <CampoSelect etiqueta="Proveedor" required value={proveedorId} onChange={(e) => setProveedorId(e.target.value)}>
          <option value="">Escoger…</option>
          {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
        </CampoSelect>
        <Campo etiqueta="Factura" value={factura} onChange={(e) => setFactura(e.target.value)} />
        <Campo etiqueta="Fecha" type="date" required value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </div>
      <div className="mt-4 space-y-3">
        {lineas.map((l, k) => (
          <div key={k} className="grid grid-cols-2 gap-2 border-t border-noche-800 pt-3 sm:grid-cols-4">
            <CampoSelect etiqueta="Insumo" required value={l.id} onChange={(e) => pon(k, { id: e.target.value })}>
              <option value="">Escoger…</option>
              {insumos.map((i) => <option key={i.id} value={i.id}>{i.nombre} ({i.unidad})</option>)}
            </CampoSelect>
            <Campo etiqueta="Cantidad" type="number" min={0} step="any" required value={l.cantidad} onChange={(e) => pon(k, { cantidad: e.target.value })} />
            <Campo etiqueta="Costó" type="number" min={0} required value={l.costo} onChange={(e) => pon(k, { costo: e.target.value })} />
            <Campo etiqueta="Vence (opcional)" type="date" value={l.vence} onChange={(e) => pon(k, { vence: e.target.value })} />
          </div>
        ))}
        <Boton type="button" variante="secundario" onClick={() => setLineas([...lineas, { id: '', cantidad: '', costo: '', vence: '' }])}>Agregar insumo</Boton>
        <label className="flex min-h-toque items-center gap-3 text-sm text-hueso-100">
          <input type="checkbox" checked={credito} onChange={(e) => setCredito(e.target.checked)} className="h-5 w-5 accent-dorado-500" /> Queda a crédito
        </label>
      </div>
    </HojaInferior>
  )
}

function Proveedores() {
  const { datos, refrescar } = useGestion<Proveedor[]>('/proveedores', [])
  const [ficha, setFicha] = useState<Partial<Proveedor> | null>(null)
  return (
    <>
      <Boton icono={<Plus className="h-4 w-4" />} onClick={() => setFicha({})}>Nuevo proveedor</Boton>
      <Tabla columnas={['Proveedor', 'Contacto', 'Crédito', 'Comprado', 'Se le debe']} vacia="No hay proveedores.">
        {datos.map((p) => (
          <tr key={p.id}>
            <td className={CELDA}><button type="button" onClick={() => setFicha(p)} className="text-left font-medium hover:text-dorado-300">{p.nombre}</button></td>
            <td className={`${CELDA} text-noche-300`}>{p.contacto ?? '—'}{p.telefono && <p className="text-xs">{p.telefono}</p>}</td>
            <td className={`${CELDA} text-noche-300`}>{p.diasCredito ? `${p.diasCredito} días` : 'De contado'}</td>
            <td className={`${CELDA} tabular-nums`}>{formatoCOP(p.comprado)}</td>
            <td className={`${CELDA} tabular-nums`}>{formatoCOP(p.deuda)}</td>
          </tr>
        ))}
      </Tabla>
      {ficha && <FichaProveedor p={ficha} cerrar={() => { setFicha(null); void refrescar() }} />}
    </>
  )
}

function FichaProveedor({ p, cerrar }: { p: Partial<Proveedor>; cerrar: () => void }) {
  const [f, setF] = useState({ nombre: p.nombre ?? '', nit: p.nit ?? '', contacto: p.contacto ?? '', telefono: p.telefono ?? '', diasCredito: String(p.diasCredito ?? 0) })
  const { ocupado, correr } = useAccion()
  const pon = (campo: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [campo]: e.target.value })
  const guardar = async () => {
    if (await correr(() => mandar(p.id ? 'PUT' : 'POST', p.id ? `/proveedores/${p.id}` : '/proveedores', f), 'Proveedor guardado')) cerrar()
  }
  return (
    <HojaInferior abierta titulo={p.id ? 'Editar proveedor' : 'Nuevo proveedor'} onCerrar={cerrar} onEnviar={() => void guardar()} pie={<Boton type="submit" bloque cargando={ocupado}>Guardar</Boton>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nombre" required value={f.nombre} onChange={pon('nombre')} />
        <Campo etiqueta="NIT" value={f.nit} onChange={pon('nit')} />
        <Campo etiqueta="Quién atiende" value={f.contacto} onChange={pon('contacto')} />
        <Campo etiqueta="Celular" type="tel" value={f.telefono} onChange={pon('telefono')} />
        <Campo etiqueta="Días de crédito" type="number" min={0} max={180} value={f.diasCredito} onChange={pon('diasCredito')} />
      </div>
    </HojaInferior>
  )
}

const CATEGORIAS = ['Nómina', 'Arriendo', 'Servicios', 'Publicidad', 'Mantenimiento', 'Impuestos', 'Operación', 'Otros']

function Gastos() {
  const [desde, setDesde] = useState(haceDias(27))
  const [hasta, setHasta] = useState(claveDia())
  const { datos, refrescar } = useGestion<{ id: number; concepto: string; categoria: string; monto: number; fecha: string }[]>(`/gastos?desde=${desde}&hasta=${hasta}`, [])
  const [f, setF] = useState<{ concepto: string; categoria: string; monto: string; fecha: string } | null>(null)
  const { ocupado, correr } = useAccion()
  const guardar = async () => {
    if (await correr(() => mandar('POST', '/gastos', f), 'Gasto guardado')) { setF(null); void refrescar() }
  }
  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <Campo etiqueta="Desde" type="date" value={desde} onChange={(e) => e.target.value && setDesde(e.target.value)} />
        <Campo etiqueta="Hasta" type="date" value={hasta} onChange={(e) => e.target.value && setHasta(e.target.value)} />
        <Boton icono={<Plus className="h-4 w-4" />} onClick={() => setF({ concepto: '', categoria: 'Servicios', monto: '', fecha: claveDia() })}>Nuevo gasto</Boton>
      </div>
      <Cifra etiqueta="Gastos del periodo" valor={formatoCOP(datos.reduce((s, g) => s + g.monto, 0))} nota="Aparte de las compras de insumos" />
      <Tabla columnas={['Fecha', 'Concepto', 'Valor', '']} vacia="No hay gastos en esas fechas.">
        {datos.map((g) => (
          <tr key={g.id}>
            <td className={`${CELDA} whitespace-nowrap text-noche-300`}>{g.fecha}</td>
            <td className={CELDA}>{g.concepto}<p className="text-xs text-noche-400">{g.categoria}</p></td>
            <td className={`${CELDA} tabular-nums`}>{formatoCOP(g.monto)}</td>
            <td className={CELDA}><Boton variante="fantasma" className="!min-h-0 !py-1 text-xs" disabled={ocupado} onClick={() => void correr(() => mandar('DELETE', `/gastos/${g.id}`), 'Gasto borrado').then(() => refrescar())}>Borrar</Boton></td>
          </tr>
        ))}
      </Tabla>
      {f && (
        <HojaInferior abierta titulo="Nuevo gasto" onCerrar={() => setF(null)} onEnviar={() => void guardar()} pie={<Boton type="submit" bloque cargando={ocupado}>Guardar</Boton>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Concepto" required value={f.concepto} onChange={(e) => setF({ ...f, concepto: e.target.value })} />
            <CampoSelect etiqueta="Categoría" value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })}>{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</CampoSelect>
            <Campo etiqueta="Valor" type="number" min={1} required value={f.monto} onChange={(e) => setF({ ...f, monto: e.target.value })} />
            <Campo etiqueta="Fecha" type="date" required value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} />
          </div>
        </HojaInferior>
      )}
    </>
  )
}

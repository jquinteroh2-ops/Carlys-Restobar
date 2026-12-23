import { useEffect, useState } from 'react'
import { Plus, Printer } from 'lucide-react'
import { Boton } from '@/componentes/ui/Boton'
import { Campo, CampoSelect } from '@/componentes/ui/Campo'
import { HojaInferior } from '@/componentes/ui/HojaInferior'
import * as api from '@/compartido/mockApi'
import { formatoCOP, formatoFecha, formatoTelefono } from '@/compartido/formato'
import { mandar } from '@/compartido/gestion'
import { useSesionActiva } from '@/compartido/auth'
import { CELDA, numero, Pantalla, Pestanas, Tabla, TARJETA, useAccion, useGestion } from './piezasGestion'

interface Cliente { telefono: string; nombre: string | null; barrio: string | null; pedidos: number; gastado: number; ultimo: string; puntos: number }
interface Club { activo: boolean; pesosPorPunto: number; premios: { nombre: string; puntos: number }[] }
interface Detalle { pedidos: { id: string; numero: number; tipo: string; creado: string; total: number }[]; favoritos: { nombre: string; veces: number }[]; puntos: number; club: Club }
type Pestana = 'clientes' | 'cupones' | 'club' | 'codigos'

export default function Clientes() {
  const admin = useSesionActiva().rol === 'administrador'
  const [pestana, setPestana] = useState<Pestana>('clientes')
  const opciones: [Pestana, string][] = [['clientes', 'Clientes']]
  if (admin) opciones.push(['cupones', 'Cupones'], ['club', 'Club de puntos'])
  opciones.push(['codigos', 'Códigos de mesa'])
  return (
    <Pantalla titulo="Clientes y promociones">
      <Pestanas opciones={opciones} activa={pestana} alCambiar={setPestana} />
      {pestana === 'clientes' && <Lista />}
      {pestana === 'cupones' && <Cupones />}
      {pestana === 'club' && <ClubDePuntos />}
      {pestana === 'codigos' && <Codigos />}
    </Pantalla>
  )
}

function Lista() {
  const [q, setQ] = useState('')
  const { datos, refrescar } = useGestion<Cliente[]>(`/clientes?q=${encodeURIComponent(q)}`, [])
  const [ficha, setFicha] = useState<Cliente | null>(null)
  return (
    <>
      <Campo etiqueta="Buscar por nombre o celular" value={q} onChange={(e) => setQ(e.target.value)} />
      <Tabla columnas={['Cliente', 'Pedidos', 'Ha gastado', 'Último', 'Puntos']} vacia="Nadie con ese nombre o celular.">
        {datos.map((c) => (
          <tr key={c.telefono}>
            <td className={CELDA}><button type="button" onClick={() => setFicha(c)} className="text-left font-medium hover:text-dorado-300">{c.nombre ?? 'Sin nombre'}</button><p className="text-xs text-noche-400">{formatoTelefono(c.telefono)}{c.barrio && ` · ${c.barrio}`}</p></td>
            <td className={`${CELDA} tabular-nums`}>{c.pedidos}</td>
            <td className={`${CELDA} tabular-nums`}>{formatoCOP(c.gastado)}</td>
            <td className={`${CELDA} whitespace-nowrap text-noche-300`}>{formatoFecha(c.ultimo)}</td>
            <td className={`${CELDA} tabular-nums text-dorado-300`}>{numero(c.puntos)}</td>
          </tr>
        ))}
      </Tabla>
      {ficha && <Ficha c={ficha} cerrar={() => { setFicha(null); void refrescar() }} />}
    </>
  )
}

function Ficha({ c, cerrar }: { c: Cliente; cerrar: () => void }) {
  const { datos, refrescar } = useGestion<Detalle | null>(`/clientes/${c.telefono}`, null)
  const { ocupado, correr } = useAccion()
  return (
    <HojaInferior abierta titulo={c.nombre ?? 'Cliente'} descripcion={formatoTelefono(c.telefono)} onCerrar={cerrar}>
      {datos && (
        <div className="space-y-5 text-sm text-hueso-100">
          {datos.favoritos.length > 0 && <p><span className="text-noche-400">Lo que más pide: </span>{datos.favoritos.map((f) => f.nombre).join(', ')}</p>}
          {datos.club.activo && (
            <div>
              <h3 className="font-medium text-dorado-300">{numero(datos.puntos)} puntos</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {datos.club.premios.map((p) => (
                  <Boton key={p.nombre} variante="secundario" disabled={ocupado || datos.puntos < p.puntos} onClick={() => void correr(() => mandar('POST', `/clientes/${c.telefono}/canje`, { premio: p.nombre }), `Canjeado: ${p.nombre}`).then(() => refrescar())}>{p.nombre} · {p.puntos}</Boton>
                ))}
              </div>
            </div>
          )}
          <ul className="divide-y divide-noche-800">
            {datos.pedidos.map((p) => <li key={p.id} className="flex justify-between py-2"><span>Pedido {p.numero}<span className="text-noche-400"> · {formatoFecha(p.creado)}</span></span><span className="tabular-nums">{p.total ? formatoCOP(p.total) : 'Abierto'}</span></li>)}
          </ul>
        </div>
      )}
    </HojaInferior>
  )
}

interface Cupon { id: number; codigo: string; tipo: 'porcentaje' | 'valor'; valor: number; minimo: number; vence: string | null; usosMax: number | null; usos: number; descontado: number; activo: boolean; agotado: boolean | null }

function Cupones() {
  const { datos, refrescar } = useGestion<Cupon[]>('/cupones', [])
  const vacio = { codigo: '', tipo: 'porcentaje', valor: '', minimo: '', vence: '', usosMax: '' }
  const [f, setF] = useState<typeof vacio | null>(null)
  const { ocupado, correr } = useAccion()
  const pon = (campo: keyof typeof vacio) => (e: { target: { value: string } }) => f && setF({ ...f, [campo]: e.target.value })
  const guardar = async () => {
    if (await correr(() => mandar('POST', '/cupones', f), 'Cupón creado')) { setF(null); void refrescar() }
  }
  return (
    <>
      <Boton icono={<Plus className="h-4 w-4" />} onClick={() => setF(vacio)}>Nuevo cupón</Boton>
      <Tabla columnas={['Código', 'Descuento', 'Usos', 'Ha descontado', 'Estado']} vacia="No hay cupones.">
        {datos.map((c) => (
          <tr key={c.id}>
            <td className={`${CELDA} font-medium`}>{c.codigo}<p className="text-xs font-normal text-noche-400">{c.minimo > 0 && `Desde ${formatoCOP(c.minimo)}`}{c.vence && ` · hasta el ${c.vence}`}</p></td>
            <td className={`${CELDA} tabular-nums`}>{c.tipo === 'porcentaje' ? `${c.valor}%` : formatoCOP(c.valor)}</td>
            <td className={`${CELDA} tabular-nums`}>{c.usos}{c.usosMax && ` de ${c.usosMax}`}</td>
            <td className={`${CELDA} tabular-nums`}>{formatoCOP(c.descontado)}</td>
            <td className={CELDA}>{c.agotado && <span className="mr-2 text-noche-400">Vencido o agotado</span>}<Boton variante="fantasma" className="!min-h-0 !py-1 text-xs" disabled={ocupado} onClick={() => void correr(() => mandar('PUT', `/cupones/${c.id}`, { activo: !c.activo }), c.activo ? 'Cupón apagado' : 'Cupón encendido').then(() => refrescar())}>{c.activo ? 'Apagar' : 'Encender'}</Boton></td>
          </tr>
        ))}
      </Tabla>
      {f && (
        <HojaInferior abierta titulo="Nuevo cupón" onCerrar={() => setF(null)} onEnviar={() => void guardar()} pie={<Boton type="submit" bloque cargando={ocupado}>Crear cupón</Boton>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Código" required value={f.codigo} onChange={pon('codigo')} />
            <CampoSelect etiqueta="Descuenta" value={f.tipo} onChange={pon('tipo')}><option value="porcentaje">Un porcentaje</option><option value="valor">Un valor fijo</option></CampoSelect>
            <Campo etiqueta={f.tipo === 'porcentaje' ? 'Porcentaje' : 'Valor'} type="number" min={1} required value={f.valor} onChange={pon('valor')} />
            <Campo etiqueta="Pedido mínimo" type="number" min={0} value={f.minimo} onChange={pon('minimo')} />
            <Campo etiqueta="Vence" type="date" value={f.vence} onChange={pon('vence')} />
            <Campo etiqueta="Máximo de usos" type="number" min={1} value={f.usosMax} onChange={pon('usosMax')} />
          </div>
        </HojaInferior>
      )}
    </>
  )
}

function ClubDePuntos() {
  const { datos } = useGestion<Club | null>('/club', null)
  const [cambio, setCambio] = useState<Club | null>(null)
  const { ocupado, correr } = useAccion()
  const club = cambio ?? datos
  if (!club) return null
  return (
    <form className={`${TARJETA} max-w-xl space-y-4`} onSubmit={(e) => { e.preventDefault(); void correr(() => mandar('PUT', '/club', club), 'Club guardado') }}>
      <label className="flex items-center gap-3 text-sm text-hueso-100"><input type="checkbox" className="h-5 w-5 accent-dorado-500" checked={club.activo} onChange={(e) => setCambio({ ...club, activo: e.target.checked })} /> Dar puntos por cada compra</label>
      <Campo etiqueta="Pesos por cada punto" type="number" min={100} value={String(club.pesosPorPunto)} onChange={(e) => setCambio({ ...club, pesosPorPunto: Number(e.target.value) })} />
      {club.premios.map((p, k) => (
        <div key={k} className="grid grid-cols-[1fr_110px] gap-2">
          <Campo etiqueta="Premio" value={p.nombre} onChange={(e) => setCambio({ ...club, premios: club.premios.map((x, i) => (i === k ? { ...x, nombre: e.target.value } : x)) })} />
          <Campo etiqueta="Puntos" type="number" min={1} value={String(p.puntos)} onChange={(e) => setCambio({ ...club, premios: club.premios.map((x, i) => (i === k ? { ...x, puntos: Number(e.target.value) } : x)) })} />
        </div>
      ))}
      <div className="flex gap-2">
        <Boton type="button" variante="secundario" onClick={() => setCambio({ ...club, premios: [...club.premios, { nombre: '', puntos: 100 }] })}>Agregar premio</Boton>
        <Boton type="submit" cargando={ocupado}>Guardar</Boton>
      </div>
    </form>
  )
}

function Codigos() {
  const [codigos, setCodigos] = useState<{ numero: number; qr: string }[]>([])
  useEffect(() => {
    let vigente = true
    void Promise.all([api.listarMesas(), import('qrcode')]).then(async ([mesas, q]) => {
      const lista = await Promise.all(mesas.map(async (m) => ({ numero: m.numero, qr: await q.default.toDataURL(`${location.origin}/carta?mesa=${m.numero}`, { margin: 1, width: 360 }) })))
      if (vigente) setCodigos(lista.sort((a, b) => a.numero - b.numero))
    }).catch(() => undefined)
    return () => { vigente = false }
  }, [])
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-noche-300">Al escanearlo, el cliente abre la carta y su pedido le llega al mesero con el número de la mesa.</p>
        <Boton variante="secundario" icono={<Printer className="h-4 w-4" />} onClick={() => window.print()}>Imprimir</Boton>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {codigos.map((c) => (
          <div key={c.numero} className="break-inside-avoid rounded-xl bg-hueso-50 p-4 text-center text-carbon-950">
            <p className="font-marca uppercase tracking-[0.2em]">Carly’s</p>
            <img src={c.qr} alt={`Código de la mesa ${c.numero}`} className="mx-auto my-2 w-full" />
            <p className="text-sm font-semibold">Mesa {c.numero}</p>
          </div>
        ))}
      </div>
    </>
  )
}

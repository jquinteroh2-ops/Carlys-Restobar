export type InicioAsistente = 'pedido' | 'reserva' | null

/** Abre el asistente desde cualquier botón del sitio, ya encaminado. */
export function abrirAsistente(inicio: InicioAsistente = null): void {
  window.dispatchEvent(new CustomEvent('carlys:asistente', { detail: inicio }))
}

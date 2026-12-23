package co.carlys.infraestructura.gestion;

import co.carlys.dominio.error.NoEncontradoError;
import co.carlys.dominio.error.ReglaDeNegocioError;
import co.carlys.dominio.puertos.PublicadorEventos;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Inventario, compras, gastos, cupones, club, clientes, turnos y ganancia.
 *
 * Va con SQL directo y no con el modelo de comandas porque casi todo son
 * sumas y listados. Lee las ventas, pero nunca escribe en una comanda ni en un
 * pago: si algo de aqui falla, el restaurante sigue cobrando igual.
 */
@Service
public class ServicioGestion {

  private static final Logger registro = LoggerFactory.getLogger(ServicioGestion.class);
  private static final String HOY = "(now() at time zone 'America/Bogota')::date";
  private static final String DIA_PAGO = "(p.fecha_hora at time zone 'America/Bogota')::date";

  private final JdbcTemplate jdbc;
  private final ObjectMapper json;
  private final PublicadorEventos eventos;
  private final TransactionTemplate transaccion;

  /** Lo enciende el sembrador: antes de eso las ventas de ejemplo estan a medias. */
  private volatile boolean listo = false;

  public ServicioGestion(
      JdbcTemplate jdbc,
      ObjectMapper json,
      PublicadorEventos eventos,
      PlatformTransactionManager transacciones) {
    this.jdbc = jdbc;
    this.json = json;
    this.eventos = eventos;
    this.transaccion = new TransactionTemplate(transacciones);
  }

  void marcarListo() {
    listo = true;
  }

  // --------------------------------------------------------------- utilidades

  private List<Map<String, Object>> filas(String sql, Object... args) {
    return jdbc.queryForList(sql, args);
  }

  private Map<String, Object> una(String sql, Object... args) {
    List<Map<String, Object>> f = filas(sql, args);
    return f.isEmpty() ? null : f.get(0);
  }

  private long numero(String sql, Object... args) {
    Number n = jdbc.queryForObject(sql, Number.class, args);
    return n == null ? 0 : n.longValue();
  }

  private static String texto(JsonNode b, String campo, int max) {
    String t = b.path(campo).asText("").trim();
    if (t.isEmpty() || t.equals("null")) return null;
    return t.length() > max ? t.substring(0, max) : t;
  }

  private static String exigir(String valor, String mensaje) {
    if (valor == null) throw new ReglaDeNegocioError(mensaje);
    return valor;
  }

  private static BigDecimal decimal(JsonNode b, String campo) {
    try {
      String t = b.path(campo).asText("0").trim();
      return t.isEmpty() || t.equals("null") ? BigDecimal.ZERO : new BigDecimal(t);
    } catch (NumberFormatException e) {
      throw new ReglaDeNegocioError("Revise los números: hay uno que no se entiende");
    }
  }

  private static BigDecimal noNegativo(JsonNode b, String campo) {
    BigDecimal n = decimal(b, campo);
    if (n.signum() < 0) throw new ReglaDeNegocioError("Las cantidades no pueden ser negativas");
    return n;
  }

  private static LocalDate fecha(JsonNode b, String campo) {
    String t = texto(b, campo, 10);
    return t == null ? null : LocalDate.parse(t);
  }

  private static String pesos(long v) {
    return (v < 0 ? "-$" : "$") + String.format("%,d", Math.abs(v)).replace(',', '.');
  }

  private void anotar(String accion, String detalle, String usuario) {
    jdbc.update("insert into bitacora (accion, detalle, usuario) values (?,?,?)", accion, detalle, usuario);
  }

  private void avisar() {
    eventos.publicar(List.of("gestion"));
  }

  // --------------------------------------------------------------- inventario

  public List<Map<String, Object>> insumos() {
    return filas(
        """
        select i.id, i.nombre, i.categoria, i.unidad, i.stock, i.minimo, i.costo_unitario as costo,
          i.proveedor, (i.stock <= i.minimo) as bajo, coalesce(c.gastado, 0) / 7 as diario
        from insumos i left join (
          select insumo_id, -sum(cantidad) as gastado from movimientos_inventario
          where tipo in ('venta','devolucion') and creado > now() - interval '7 days' group by 1
        ) c on c.insumo_id = i.id
        where i.activo order by (i.stock <= i.minimo) desc, i.categoria, i.nombre
        """);
  }

  @Transactional
  public void guardarInsumo(Long id, JsonNode b, String quien) {
    String nombre = exigir(texto(b, "nombre", 80), "Falta el nombre del insumo");
    String categoria = texto(b, "categoria", 40);
    String unidad = texto(b, "unidad", 10);
    if (id == null) {
      BigDecimal stock = noNegativo(b, "stock");
      Long nuevo =
          jdbc.queryForObject(
              "insert into insumos (nombre, categoria, unidad, stock, minimo, costo_unitario, proveedor)"
                  + " values (?,?,?,?,?,?,?) returning id",
              Long.class, nombre, categoria == null ? "General" : categoria,
              unidad == null ? "und" : unidad, stock, noNegativo(b, "minimo"),
              noNegativo(b, "costo"), texto(b, "proveedor", 80));
      if (stock.signum() > 0) mover(nuevo, "entrada", BigDecimal.ZERO, stock, decimal(b, "costo"), "Inventario inicial", null, quien);
    } else {
      jdbc.update(
          "update insumos set nombre=?, categoria=?, unidad=?, minimo=?, costo_unitario=?, proveedor=? where id=?",
          nombre, categoria == null ? "General" : categoria, unidad == null ? "und" : unidad,
          noNegativo(b, "minimo"), noNegativo(b, "costo"), texto(b, "proveedor", 80), id);
    }
    avisar();
  }

  @Transactional
  public void ocultarInsumo(long id, String quien) {
    Map<String, Object> i = insumo(id);
    jdbc.update("update insumos set activo = false where id = ?", id);
    anotar("Insumo retirado", String.valueOf(i.get("nombre")), quien);
    avisar();
  }

  private Map<String, Object> insumo(long id) {
    Map<String, Object> i = una("select * from insumos where id = ? for update", id);
    if (i == null) throw new NoEncontradoError("Ese insumo no existe");
    return i;
  }

  /** Suma `delta` al stock y deja el renglon. `anotado` es lo que se escribe (normalmente el mismo delta). */
  private void mover(long id, String tipo, BigDecimal delta, BigDecimal anotado, BigDecimal costoUnitario,
      String motivo, String ordenId, String quien) {
    BigDecimal queda =
        jdbc.queryForObject("update insumos set stock = stock + ? where id = ? returning stock", BigDecimal.class, delta, id);
    jdbc.update(
        "insert into movimientos_inventario (insumo_id, tipo, cantidad, stock_resultante, costo_total, motivo, orden_id, usuario)"
            + " values (?,?,?,?,?,?,?,?)",
        id, tipo, anotado, queda, anotado.abs().multiply(costoUnitario), motivo, ordenId, quien);
  }

  /** Entra mercancia: el costo pasa a ser el promedio ponderado con lo que habia. */
  private void entrar(long id, BigDecimal cantidad, BigDecimal costoTotal, String tipo, String motivo, String quien) {
    Map<String, Object> i = insumo(id);
    BigDecimal previo = ((BigDecimal) i.get("stock")).max(BigDecimal.ZERO);
    BigDecimal costo = (BigDecimal) i.get("costo_unitario");
    BigDecimal total = costoTotal.signum() > 0 ? costoTotal : cantidad.multiply(costo);
    BigDecimal nuevo = previo.multiply(costo).add(total).divide(previo.add(cantidad), 2, RoundingMode.HALF_UP);
    jdbc.update("update insumos set costo_unitario = ? where id = ?", nuevo, id);
    mover(id, tipo, cantidad, cantidad, total.divide(cantidad, 6, RoundingMode.HALF_UP), motivo, null, quien);
  }

  @Transactional
  public void movimiento(long id, JsonNode b, String quien) {
    String tipo = b.path("tipo").asText();
    BigDecimal cantidad = noNegativo(b, "cantidad");
    String motivo = texto(b, "motivo", 160);
    Map<String, Object> i = insumo(id);
    BigDecimal costo = (BigDecimal) i.get("costo_unitario");
    if (!"ajuste".equals(tipo) && cantidad.signum() == 0) throw new ReglaDeNegocioError("Escriba la cantidad");
    switch (tipo) {
      case "entrada" -> entrar(id, cantidad, noNegativo(b, "costo"), "entrada", motivo, quien);
      case "merma" -> mover(id, "merma", cantidad.negate(), cantidad.negate(), costo, motivo, null, quien);
      case "ajuste" -> {
        BigDecimal delta = cantidad.subtract((BigDecimal) i.get("stock"));
        mover(id, "ajuste", delta, delta, costo, motivo == null ? "Conteo" : motivo, null, quien);
        anotar("Ajuste de inventario", i.get("nombre") + ": quedó en " + cantidad.stripTrailingZeros().toPlainString() + " " + i.get("unidad"), quien);
      }
      default -> throw new ReglaDeNegocioError("Ese movimiento no existe");
    }
    avisar();
  }

  public List<Map<String, Object>> movimientos() {
    return filas(
        """
        select m.id, m.tipo, m.cantidad, m.stock_resultante as queda, m.costo_total as costo, m.motivo,
          m.usuario, m.creado, i.nombre as insumo, i.unidad
        from movimientos_inventario m join insumos i on i.id = m.insumo_id order by m.id desc limit 200
        """);
  }

  @Transactional
  public Map<String, Object> contar(JsonNode b, String quien) {
    long diferencia = 0;
    int distintos = 0;
    int cuantos = 0;
    for (JsonNode linea : b.path("items")) {
      long id = linea.path("id").asLong();
      BigDecimal hay = noNegativo(linea, "contado");
      Map<String, Object> i = insumo(id);
      BigDecimal delta = hay.subtract((BigDecimal) i.get("stock"));
      cuantos++;
      if (delta.signum() == 0) continue;
      distintos++;
      BigDecimal costo = (BigDecimal) i.get("costo_unitario");
      diferencia += delta.multiply(costo).longValue();
      mover(id, "ajuste", delta, delta, costo, "Conteo físico", null, quien);
    }
    if (cuantos == 0) throw new ReglaDeNegocioError("Escriba cuánto hay de al menos un insumo");
    jdbc.update("insert into conteos (usuario, diferencia, insumos, distintos) values (?,?,?,?)", quien, diferencia, cuantos, distintos);
    anotar("Conteo físico", cuantos + " insumos, diferencia " + pesos(diferencia), quien);
    avisar();
    return Map.of("diferencia", diferencia, "distintos", distintos);
  }

  public List<Map<String, Object>> conteos() {
    return filas("select id, usuario, diferencia, insumos, distintos, creado from conteos order by id desc limit 30");
  }

  public List<Map<String, Object>> preparaciones() {
    List<Map<String, Object>> lista =
        filas("select id, nombre, unidad, stock, costo_unitario as costo from insumos i where activo"
            + " and exists (select 1 from preparaciones p where p.insumo_id = i.id) order by nombre");
    for (Map<String, Object> p : lista) {
      p.put("componentes", filas(
          "select c.id, c.nombre, c.unidad, c.stock, p.cantidad from preparaciones p join insumos c on c.id = p.componente_id"
              + " where p.insumo_id = ? order by c.nombre", p.get("id")));
    }
    return lista;
  }

  @Transactional
  public void producir(long id, JsonNode b, String quien) {
    BigDecimal cantidad = noNegativo(b, "cantidad");
    if (cantidad.signum() == 0) throw new ReglaDeNegocioError("Escriba cuánto se preparó");
    BigDecimal costo = BigDecimal.ZERO;
    for (Map<String, Object> c : filas("select componente_id, cantidad from preparaciones where insumo_id = ? order by componente_id", id)) {
      long componente = ((Number) c.get("componente_id")).longValue();
      BigDecimal gasta = ((BigDecimal) c.get("cantidad")).multiply(cantidad).setScale(3, RoundingMode.HALF_UP);
      BigDecimal valor = (BigDecimal) insumo(componente).get("costo_unitario");
      mover(componente, "produccion", gasta.negate(), gasta.negate(), valor, "Preparación de cocina", null, quien);
      costo = costo.add(gasta.multiply(valor));
    }
    entrar(id, cantidad, costo, "produccion", "Preparación de cocina", quien);
    avisar();
  }

  public List<Map<String, Object>> recetas() {
    return filas(
        """
        select ic.id, ic.nombre, ic.precio, c.nombre as categoria, count(r.insumo_id) as lineas,
          coalesce(sum(r.cantidad * i.costo_unitario), 0) as costo
        from items_carta ic join categorias_carta c on c.id = ic.categoria_id
        left join recetas r on r.item_carta_id = ic.id left join insumos i on i.id = r.insumo_id
        group by ic.id, c.nombre, c.orden order by c.orden, ic.nombre
        """);
  }

  public List<Map<String, Object>> receta(String itemId) {
    return filas("select insumo_id as id, cantidad from recetas where item_carta_id = ?", itemId);
  }

  @Transactional
  public void guardarReceta(String itemId, JsonNode b) {
    jdbc.update("delete from recetas where item_carta_id = ?", itemId);
    for (JsonNode l : b.path("items")) {
      if (noNegativo(l, "cantidad").signum() == 0) continue;
      jdbc.update("insert into recetas (item_carta_id, insumo_id, cantidad) values (?,?,?)"
          + " on conflict (item_carta_id, insumo_id) do update set cantidad = excluded.cantidad",
          itemId, l.path("id").asLong(), decimal(l, "cantidad"));
    }
    avisar();
  }

  // --------------------------------------------- ventas → inventario y puntos

  /**
   * Lleva a la bodega y al club lo que se cobro, y devuelve lo que se anulo.
   *
   * Corre aparte del cobro a proposito: la caja no puede quedarse esperando ni
   * fallar porque a una receta le falte un insumo.
   */
  @Scheduled(fixedDelay = 30_000, initialDelay = 30_000)
  public void conciliar() {
    if (!listo) return;
    try {
      List<String> cobradas = jdbc.queryForList(
          "select id from ordenes o where estado = 'pagada' and not exists"
              + " (select 1 from gestion_ordenes g where g.orden_id = o.id) limit 100", String.class);
      List<String> anuladas = jdbc.queryForList(
          "select orden_id from gestion_ordenes g where not exists"
              + " (select 1 from ordenes o where o.id = g.orden_id and o.estado = 'pagada') limit 100", String.class);
      for (String id : cobradas) transaccion.executeWithoutResult(t -> descontar(id));
      for (String id : anuladas) transaccion.executeWithoutResult(t -> devolver(id));
      if (!cobradas.isEmpty() || !anuladas.isEmpty()) avisar();
    } catch (RuntimeException e) {
      registro.error("No se pudo conciliar el inventario con las ventas", e);
    }
  }

  private void descontar(String ordenId) {
    if (jdbc.update("insert into gestion_ordenes (orden_id) values (?) on conflict do nothing", ordenId) == 0) return;
    for (Map<String, Object> l : filas(
        """
        select r.insumo_id, sum(r.cantidad * io.cantidad) as gasta, max(i.costo_unitario) as costo
        from items_orden io join recetas r on r.item_carta_id = io.item_carta_id join insumos i on i.id = r.insumo_id
        where io.orden_id = ? and io.estado <> 'anulado' group by 1 order by 1
        """, ordenId)) {
      BigDecimal gasta = ((BigDecimal) l.get("gasta")).negate();
      mover(((Number) l.get("insumo_id")).longValue(), "venta", gasta, gasta, (BigDecimal) l.get("costo"), "Venta", ordenId, null);
    }
    JsonNode club = club();
    long porPunto = club.path("pesosPorPunto").asLong(0);
    Map<String, Object> o = una(
        "select o.cliente_telefono, o.numero, p.subtotal from ordenes o join pagos p on p.orden_id = o.id where o.id = ?", ordenId);
    if (club.path("activo").asBoolean() && porPunto > 0 && o != null && o.get("cliente_telefono") != null) {
      long ganados = ((Number) o.get("subtotal")).longValue() / porPunto;
      if (ganados > 0) jdbc.update("insert into puntos (telefono, puntos, motivo, orden_id) values (?,?,?,?)",
          o.get("cliente_telefono"), ganados, "Pedido " + o.get("numero"), ordenId);
    }
  }

  private void devolver(String ordenId) {
    if (jdbc.update("delete from gestion_ordenes where orden_id = ?", ordenId) == 0) return;
    for (Map<String, Object> l : filas(
        "select m.insumo_id, sum(m.cantidad) as neto, max(i.costo_unitario) as costo from movimientos_inventario m"
            + " join insumos i on i.id = m.insumo_id where m.orden_id = ? group by 1 having sum(m.cantidad) < 0 order by 1", ordenId)) {
      BigDecimal vuelve = ((BigDecimal) l.get("neto")).negate();
      mover(((Number) l.get("insumo_id")).longValue(), "devolucion", vuelve, vuelve, (BigDecimal) l.get("costo"), "Venta anulada", ordenId, null);
    }
    jdbc.update("insert into puntos (telefono, puntos, motivo, orden_id) select telefono, -sum(puntos), 'Venta anulada', orden_id"
        + " from puntos where orden_id = ? group by telefono, orden_id having sum(puntos) > 0", ordenId);
  }

  // --------------------------------------------------------------- compras

  public List<Map<String, Object>> porPedir() {
    return filas(
        """
        select x.*, greatest(x.minimo * 3 - x.stock, x.minimo) as pedir, pr.telefono from (
          select i.id, i.nombre, i.unidad, i.stock, i.minimo, i.costo_unitario as costo, i.proveedor from insumos i
          where i.activo and i.stock <= i.minimo) x
        left join proveedores pr on pr.nombre = x.proveedor order by x.proveedor nulls last, x.nombre
        """);
  }

  public List<Map<String, Object>> proveedores() {
    return filas(
        """
        select p.id, p.nombre, p.nit, p.contacto, p.telefono, p.dias_credito as "diasCredito",
          coalesce(sum(c.total), 0) as comprado, coalesce(sum(c.total - c.pagado), 0) as deuda
        from proveedores p left join compras c on c.proveedor_id = p.id where p.activo group by p.id order by p.nombre
        """);
  }

  @Transactional
  public void guardarProveedor(Long id, JsonNode b) {
    String nombre = exigir(texto(b, "nombre", 80), "Falta el nombre del proveedor");
    int dias = Math.max(0, Math.min(180, b.path("diasCredito").asInt(0)));
    try {
      if (id == null) {
        jdbc.update("insert into proveedores (nombre, nit, contacto, telefono, dias_credito) values (?,?,?,?,?)",
            nombre, texto(b, "nit", 30), texto(b, "contacto", 60), texto(b, "telefono", 20), dias);
      } else {
        jdbc.update("update insumos set proveedor = ? where proveedor = (select nombre from proveedores where id = ?)", nombre, id);
        jdbc.update("update proveedores set nombre=?, nit=?, contacto=?, telefono=?, dias_credito=? where id=?",
            nombre, texto(b, "nit", 30), texto(b, "contacto", 60), texto(b, "telefono", 20), dias, id);
      }
    } catch (DuplicateKeyException e) {
      throw new ReglaDeNegocioError("Ya hay un proveedor con ese nombre");
    }
    avisar();
  }

  public List<Map<String, Object>> compras() {
    List<Map<String, Object>> lista = filas(
        "select c.id, p.nombre as proveedor, c.factura, c.fecha::text as fecha, c.vence::text as vence, c.total, c.pagado, c.usuario,"
            + " (c.total > c.pagado and c.vence < " + HOY + ") as vencida from compras c join proveedores p on p.id = c.proveedor_id"
            + " order by c.fecha desc, c.id desc limit 100");
    return lista;
  }

  public List<Map<String, Object>> itemsDeCompra(long id) {
    return filas("select ci.id, i.nombre, i.unidad, ci.cantidad, ci.costo_total as costo, ci.vence::text as vence"
        + " from compra_items ci join insumos i on i.id = ci.insumo_id where ci.compra_id = ? order by ci.id", id);
  }

  @Transactional
  public void comprar(JsonNode b, String quien) {
    long proveedor = b.path("proveedorId").asLong();
    Map<String, Object> p = una("select nombre from proveedores where id = ?", proveedor);
    if (p == null) throw new ReglaDeNegocioError("Escoja el proveedor");
    if (b.path("items").isEmpty()) throw new ReglaDeNegocioError("La compra no tiene insumos");
    LocalDate fecha = fecha(b, "fecha");
    if (fecha == null) throw new ReglaDeNegocioError("Escoja la fecha de la compra");
    boolean credito = b.path("credito").asBoolean();
    long total = 0;
    for (JsonNode l : b.path("items")) total += noNegativo(l, "costo").longValue();
    Long id = jdbc.queryForObject(
        "insert into compras (proveedor_id, factura, fecha, vence, total, pagado, usuario) values (?,?,?,?,?,?,?) returning id",
        Long.class, proveedor, texto(b, "factura", 40), fecha, credito ? fecha(b, "vence") : null, total, credito ? 0 : total, quien);
    for (JsonNode l : b.path("items")) {
      BigDecimal cantidad = noNegativo(l, "cantidad");
      if (cantidad.signum() == 0) throw new ReglaDeNegocioError("Hay un insumo sin cantidad");
      jdbc.update("insert into compra_items (compra_id, insumo_id, cantidad, costo_total, vence) values (?,?,?,?,?)",
          id, l.path("id").asLong(), cantidad, noNegativo(l, "costo").longValue(), fecha(l, "vence"));
      entrar(l.path("id").asLong(), cantidad, noNegativo(l, "costo"), "entrada", "Compra a " + p.get("nombre"), quien);
    }
    avisar();
  }

  @Transactional
  public void pagarCompra(long id, JsonNode b, String quien) {
    long monto = noNegativo(b, "monto").longValue();
    if (monto <= 0 || jdbc.update("update compras set pagado = pagado + ? where id = ? and pagado + ? <= total", monto, id, monto) == 0) {
      throw new ReglaDeNegocioError("El pago es mayor que lo que se debe");
    }
    anotar("Pago a proveedor", "Compra " + id + ": " + pesos(monto), quien);
    avisar();
  }

  public List<Map<String, Object>> vencimientos() {
    return filas("select ci.id, i.nombre, i.unidad, ci.cantidad, ci.vence::text as vence, (ci.vence - " + HOY + ") as dias"
        + " from compra_items ci join insumos i on i.id = ci.insumo_id where ci.vence is not null and not ci.resuelto"
        + " and ci.vence <= " + HOY + " + 15 order by ci.vence");
  }

  @Transactional
  public void resolverLote(long id, JsonNode b, String quien) {
    Map<String, Object> l = una("select * from compra_items where id = ? and not resuelto for update", id);
    if (l == null) throw new ReglaDeNegocioError("Ese lote ya se revisó");
    BigDecimal botar = noNegativo(b, "botar");
    if (botar.compareTo((BigDecimal) l.get("cantidad")) > 0) throw new ReglaDeNegocioError("Es más de lo que había en el lote");
    long insumo = ((Number) l.get("insumo_id")).longValue();
    if (botar.signum() > 0) mover(insumo, "merma", botar.negate(), botar.negate(), (BigDecimal) insumo(insumo).get("costo_unitario"), "Se venció", null, quien);
    jdbc.update("update compra_items set resuelto = true where id = ?", id);
    avisar();
  }

  // --------------------------------------------------------------- gastos

  public List<Map<String, Object>> gastos(LocalDate desde, LocalDate hasta) {
    return filas("select id, concepto, categoria, monto, fecha::text as fecha, usuario from gastos where fecha between ? and ? order by fecha desc, id desc", desde, hasta);
  }

  @Transactional
  public void gastar(JsonNode b, String quien) {
    long monto = noNegativo(b, "monto").longValue();
    LocalDate fecha = fecha(b, "fecha");
    if (monto <= 0 || fecha == null) throw new ReglaDeNegocioError("Escriba el valor y la fecha del gasto");
    jdbc.update("insert into gastos (concepto, categoria, monto, fecha, usuario) values (?,?,?,?,?)",
        exigir(texto(b, "concepto", 120), "Escriba el concepto"), exigir(texto(b, "categoria", 40), "Escoja la categoría"), monto, fecha, quien);
    avisar();
  }

  @Transactional
  public void borrarGasto(long id, String quien) {
    Map<String, Object> g = una("delete from gastos where id = ? returning concepto, monto", id);
    if (g == null) throw new NoEncontradoError("Ese gasto no existe");
    anotar("Gasto borrado", g.get("concepto") + ": " + pesos(((Number) g.get("monto")).longValue()), quien);
    avisar();
  }

  // --------------------------------------------------------------- cupones

  public List<Map<String, Object>> cupones() {
    return filas("select id, codigo, tipo, valor, minimo, vence::text as vence, usos_max as \"usosMax\", usos, descontado, activo,"
        + " (vence < " + HOY + " or usos >= usos_max) as agotado from cupones order by activo desc, id desc");
  }

  @Transactional
  public void crearCupon(JsonNode b, String quien) {
    String codigo = exigir(texto(b, "codigo", 20), "Escriba el código").toUpperCase().replaceAll("\\s", "");
    if (!codigo.matches("[A-Z0-9]{3,20}")) throw new ReglaDeNegocioError("El código lleva de 3 a 20 letras o números");
    String tipo = "valor".equals(b.path("tipo").asText()) ? "valor" : "porcentaje";
    long valor = noNegativo(b, "valor").longValue();
    if (valor <= 0 || (tipo.equals("porcentaje") && valor > 100)) throw new ReglaDeNegocioError("Revise el valor del descuento");
    int max = b.path("usosMax").asInt(0);
    try {
      jdbc.update("insert into cupones (codigo, tipo, valor, minimo, vence, usos_max) values (?,?,?,?,?,?)",
          codigo, tipo, valor, noNegativo(b, "minimo").longValue(), fecha(b, "vence"), max > 0 ? max : null);
    } catch (DuplicateKeyException e) {
      throw new ReglaDeNegocioError("Ya hay un cupón con ese código");
    }
    anotar("Cupón creado", codigo, quien);
    avisar();
  }

  public void activarCupon(long id, boolean activo) {
    jdbc.update("update cupones set activo = ? where id = ?", activo, id);
    avisar();
  }

  /** Cuanto descuenta el cupon para ese subtotal. Lanza el motivo si no vale. */
  public long revisarCupon(String codigo, long subtotal) {
    Map<String, Object> c = una("select *, (vence < " + HOY + ") as vencido from cupones where codigo = ? and activo",
        codigo == null ? "" : codigo.trim().toUpperCase());
    if (c == null) throw new ReglaDeNegocioError("Ese cupón no existe o ya no está activo");
    if (Boolean.TRUE.equals(c.get("vencido"))) throw new ReglaDeNegocioError("Ese cupón ya venció");
    if (c.get("usos_max") != null && ((Number) c.get("usos")).intValue() >= ((Number) c.get("usos_max")).intValue()) throw new ReglaDeNegocioError("Ese cupón ya se agotó");
    long minimo = ((Number) c.get("minimo")).longValue();
    if (subtotal < minimo) throw new ReglaDeNegocioError("Ese cupón es para pedidos desde " + pesos(minimo));
    long valor = ((Number) c.get("valor")).longValue();
    return Math.min(subtotal, "valor".equals(c.get("tipo")) ? valor : Math.round(subtotal * valor / 100.0));
  }

  /**
   * Pone el descuento en una orden ya creada, como un cargo negativo.
   *
   * Asi lo entienden sin cambios la cuenta, la caja y la impresion.
   */
  @Transactional
  public long aplicarCupon(String codigo, String ordenId, long subtotal) {
    long descuento = revisarCupon(codigo, subtotal);
    String limpio = codigo.trim().toUpperCase();
    if (jdbc.update("update cupones set usos = usos + 1, descontado = descontado + ? where codigo = ? and activo"
        + " and (usos_max is null or usos < usos_max)", descuento, limpio) == 0) throw new ReglaDeNegocioError("Ese cupón ya se agotó");
    jdbc.update("insert into cargos_adicionales (id, orden_id, nombre, valor, agregado_por, agregado_en) values (?,?,?,?,?,now())",
        "cup_" + ordenId, ordenId, "Cupón " + limpio, -descuento, "Sitio web");
    return descuento;
  }

  // --------------------------------------------------------------- club y clientes

  public JsonNode club() {
    try {
      return json.readTree(jdbc.queryForObject("select valor::text from gestion_ajustes where clave = 'club'", String.class));
    } catch (JsonProcessingException e) {
      throw new IllegalStateException("La configuración del club está dañada", e);
    }
  }

  public void guardarClub(JsonNode b) {
    jdbc.update("update gestion_ajustes set valor = ?::jsonb where clave = 'club'", b.toString());
    avisar();
  }

  public List<Map<String, Object>> clientes(String q) {
    String busca = "%" + (q == null ? "" : q.trim()) + "%";
    return filas(
        """
        select o.cliente_telefono as telefono, max(o.cliente_nombre) as nombre, max(o.cliente_barrio) as barrio,
          count(*) as pedidos, coalesce(sum(p.total), 0) as gastado, max(o.abierta_en) as ultimo,
          coalesce((select sum(puntos) from puntos x where x.telefono = o.cliente_telefono), 0) as puntos
        from ordenes o left join pagos p on p.orden_id = o.id
        where o.cliente_telefono is not null and o.estado <> 'anulada'
          and (o.cliente_nombre ilike ? or o.cliente_telefono like ?)
        group by o.cliente_telefono order by gastado desc limit 200
        """, busca, busca);
  }

  public Map<String, Object> cliente(String telefono) {
    Map<String, Object> r = new LinkedHashMap<>();
    r.put("pedidos", filas("select o.id, o.numero, o.tipo, o.abierta_en as creado, coalesce(p.total, 0) as total, o.estado from ordenes o"
        + " left join pagos p on p.orden_id = o.id where o.cliente_telefono = ? order by o.abierta_en desc limit 30", telefono));
    r.put("favoritos", filas("select io.nombre, sum(io.cantidad) as veces from items_orden io join ordenes o on o.id = io.orden_id"
        + " where o.cliente_telefono = ? and io.estado <> 'anulado' and o.estado <> 'anulada' group by 1 order by 2 desc limit 5", telefono));
    r.put("puntos", numero("select coalesce(sum(puntos), 0) from puntos where telefono = ?", telefono));
    r.put("club", club());
    return r;
  }

  @Transactional
  public void canjear(String telefono, String premio, String quien) {
    jdbc.query("select pg_advisory_xact_lock(hashtext(?))", rs -> {}, telefono);
    for (JsonNode p : club().path("premios")) {
      if (!p.path("nombre").asText().equals(premio)) continue;
      long tiene = numero("select coalesce(sum(puntos), 0) from puntos where telefono = ?", telefono);
      int vale = p.path("puntos").asInt();
      if (tiene < vale) throw new ReglaDeNegocioError("Le faltan " + (vale - tiene) + " puntos");
      jdbc.update("insert into puntos (telefono, puntos, motivo) values (?,?,?)", telefono, -vale, "Canje: " + premio);
      anotar("Canje de puntos", telefono + ": " + premio, quien);
      avisar();
      return;
    }
    throw new ReglaDeNegocioError("Ese premio ya no existe");
  }

  // --------------------------------------------------------------- equipo

  public Map<String, Object> miTurno(String usuarioId) {
    Map<String, Object> r = new LinkedHashMap<>();
    r.put("abierto", una("select id, entrada from turnos_personal where usuario_id = ? and salida is null", usuarioId));
    return r;
  }

  @Transactional
  public Map<String, Object> marcarTurno(String usuarioId) {
    if (jdbc.update("update turnos_personal set salida = now() where usuario_id = ? and salida is null", usuarioId) == 0) {
      jdbc.update("insert into turnos_personal (usuario_id) values (?)", usuarioId);
    }
    return miTurno(usuarioId);
  }

  public List<Map<String, Object>> turnos(int dias) {
    return filas("select t.id, u.nombre, u.rol, t.entrada, t.salida,"
        + " round((extract(epoch from coalesce(t.salida, now()) - t.entrada) / 3600)::numeric, 1) as horas"
        + " from turnos_personal t join usuarios u on u.id = t.usuario_id where t.entrada > now() - ? * interval '1 day' order by t.entrada desc", dias);
  }

  public List<Map<String, Object>> bitacora() {
    return filas(
        """
        select * from (
          select 'b' || id as id, accion, detalle, usuario, creado from bitacora
          union all
          select 'r' || id, 'Venta eliminada', coalesce(resumen, '') || ' · ' || coalesce(motivo, ''), eliminado_por, eliminado_en from registros_eliminados
        ) x order by creado desc limit 200
        """);
  }

  // --------------------------------------------------------------- charlas del asistente

  public void guardarCharla(String id, JsonNode b) {
    String resultado = texto(b, "resultado", 20);
    jdbc.update(
        """
        insert into charlas (id, resultado, nombre, mensajes) values (?, coalesce(?, 'abierta'), ?, ?::jsonb)
        on conflict (id) do update set actualizado = now(), resultado = coalesce(?, charlas.resultado),
          nombre = coalesce(excluded.nombre, charlas.nombre), mensajes = charlas.mensajes || excluded.mensajes
        where jsonb_array_length(charlas.mensajes) < 200
        """, id, resultado, texto(b, "nombre", 80), b.path("mensajes").toString(), resultado);
  }

  public List<Map<String, Object>> charlas() {
    return filas("select id, inicio, actualizado, resultado, nombre, jsonb_array_length(mensajes) as mensajes from charlas order by actualizado desc limit 100");
  }

  public JsonNode charla(String id) {
    try {
      Map<String, Object> c = una("select mensajes::text as mensajes from charlas where id = ?", id);
      if (c == null) throw new NoEncontradoError("Esa conversación no existe");
      return json.readTree((String) c.get("mensajes"));
    } catch (JsonProcessingException e) {
      throw new IllegalStateException(e);
    }
  }

  public Map<String, Object> seguimiento(int numero, String ultimos) {
    Map<String, Object> o = una("select numero, tipo, estado_pedido as estado, minutos_estimados as minutos from ordenes where numero = ?"
        + " and tipo <> 'mesa' and right(cliente_telefono, 4) = ? and abierta_en > now() - interval '2 days' order by abierta_en desc limit 1", numero, ultimos);
    if (o == null) throw new NoEncontradoError("No encontramos ese pedido. Revise el número y el celular.");
    return o;
  }

  /** La mesa por su numero y a quien avisarle si nadie la esta atendiendo. */
  public Map<String, Object> mesa(int numero) {
    Map<String, Object> m = una("select m.id, m.orden_activa_id, coalesce(m.mesero_id, (select u.id from usuarios u where u.rol = 'mesero' and u.activo"
        + " order by (select count(*) from mesas x where x.mesero_id = u.id), u.nombre limit 1)) as mesero from mesas m where m.numero = ? order by m.id limit 1", numero);
    if (m == null) throw new NoEncontradoError("Esa mesa no existe");
    if (m.get("mesero") == null) throw new ReglaDeNegocioError("Llame a un mesero, por favor");
    return m;
  }

  // --------------------------------------------------------------- ganancia

  public Map<String, Object> ganancia(LocalDate desde, LocalDate hasta) {
    if (hasta.isBefore(desde)) throw new ReglaDeNegocioError("Las fechas están al revés");
    long dias = ChronoUnit.DAYS.between(desde, hasta) + 1;
    String rango = DIA_PAGO + " between ? and ?";
    Map<String, Object> r = new LinkedHashMap<>();
    Map<String, Object> t = una("select count(*) as pedidos, coalesce(sum(p.subtotal), 0)::bigint as comida, coalesce(sum(p.cargos_adicionales), 0)::bigint as cargos,"
        + " coalesce(sum(p.costo_envio), 0)::bigint as envios, coalesce(sum(p.inc), 0)::bigint as inc, coalesce(sum(p.propina), 0)::bigint as propina,"
        + " coalesce(sum(p.total), 0)::bigint as total from pagos p where " + rango, desde, hasta);
    List<Map<String, Object>> platos = filas(
        """
        select io.nombre, max(c.nombre) as categoria, sum(io.cantidad) as unidades,
          sum(io.cantidad * io.precio_unitario)::bigint as ventas, sum(io.cantidad * coalesce(rc.costo, 0))::bigint as costo
        from items_orden io join pagos p on p.orden_id = io.orden_id
        left join items_carta ic on ic.id = io.item_carta_id left join categorias_carta c on c.id = ic.categoria_id
        left join (select r.item_carta_id, sum(r.cantidad * i.costo_unitario) as costo from recetas r join insumos i on i.id = r.insumo_id group by 1) rc
          on rc.item_carta_id = io.item_carta_id
        where io.estado <> 'anulado' and """ + " " + rango + " group by io.nombre order by 4 desc", desde, hasta);
    double mediaUnidades = platos.stream().mapToLong(p -> num(p, "unidades")).average().orElse(0);
    double mediaDeja = platos.stream().mapToDouble(p -> (double) (num(p, "ventas") - num(p, "costo")) / num(p, "unidades")).average().orElse(0);
    long costo = 0;
    for (Map<String, Object> p : platos) {
      long deja = num(p, "ventas") - num(p, "costo");
      boolean seVende = num(p, "unidades") >= mediaUnidades;
      boolean rinde = (double) deja / num(p, "unidades") >= mediaDeja;
      p.put("deja", deja);
      p.put("clase", seVende ? (rinde ? "estrella" : "popular") : (rinde ? "joya" : "revisar"));
      costo += num(p, "costo");
    }
    List<Map<String, Object>> gastos = filas("select categoria, sum(monto)::bigint as total from gastos where fecha between ? and ? group by 1 order by 2 desc", desde, hasta);
    long totalGastos = gastos.stream().mapToLong(g -> num(g, "total")).sum();
    long merma = numero("select coalesce(sum(costo_total), 0) from movimientos_inventario where tipo = 'merma' and (creado at time zone 'America/Bogota')::date between ? and ?", desde, hasta);
    r.put("dias", dias);
    r.put("totales", t);
    r.put("antes", numero("select coalesce(sum(p.total), 0) from pagos p where " + rango, desde.minusDays(dias), hasta.minusDays(dias)));
    r.put("platos", platos);
    r.put("costo", costo);
    r.put("gastos", gastos);
    r.put("merma", merma);
    // El impuesto se le entrega a la DIAN y la propina al equipo: ninguno es ganancia.
    r.put("utilidad", num(t, "comida") + num(t, "cargos") + num(t, "envios") - costo - totalGastos - merma);
    r.put("calor", filas("select extract(dow from p.fecha_hora at time zone 'America/Bogota')::int as dia, extract(hour from p.fecha_hora at time zone 'America/Bogota')::int as hora,"
        + " count(*) as n, sum(p.total)::bigint as ventas from pagos p where " + rango + " group by 1, 2", desde, hasta));
    r.put("barrios", filas("select o.cliente_barrio as nombre, count(*) as pedidos, sum(p.total)::bigint as ventas from pagos p join ordenes o on o.id = p.orden_id where "
        + rango + " and o.cliente_barrio is not null group by 1 order by 3 desc limit 8", desde, hasta));
    r.put("equipo", filas("select u.nombre, count(*) as pedidos, sum(p.total)::bigint as ventas from pagos p join ordenes o on o.id = p.orden_id join usuarios u on u.id = o.mesero_id where "
        + rango + " group by 1 order by 3 desc limit 8", desde, hasta));
    r.put("deuda", una("select coalesce(sum(total - pagado), 0)::bigint as total, coalesce(sum(total - pagado) filter (where vence < " + HOY + "), 0)::bigint as vencida from compras"));
    return r;
  }

  private static long num(Map<String, Object> fila, String campo) {
    return fila.get(campo) instanceof Number n ? n.longValue() : 0;
  }
}

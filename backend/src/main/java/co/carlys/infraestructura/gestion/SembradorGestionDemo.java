package co.carlys.infraestructura.gestion;

import co.carlys.infraestructura.config.ModoDemostracion;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Bodega, compras, gastos y cupones de ejemplo para la demostracion.
 *
 * Corre despues del sembrador de ventas. Cada fila lleva `demo = true` y se
 * retira en el siguiente arranque; lo que alguien haya escrito a mano se queda.
 */
@Component
@Order(30)
public class SembradorGestionDemo implements ApplicationRunner {

  private static final Logger registro = LoggerFactory.getLogger(SembradorGestionDemo.class);

  private static final List<String> PROVEEDORES = List.of(
      "Carnes del Norte|Ramiro|3000000001|8", "Fruver La Plaza|Elsy|3000000002|0",
      "Distribuidora Costa Bebidas|Hernán|3000000003|15", "Lácteos y Abarrotes El Puerto|Milena|3000000004|8");

  /** nombre|categoria|unidad|stock|minimo|costo por unidad|proveedor (numero de la lista de arriba) */
  private static final List<String> INSUMOS = List.of(
      "Carne de res molida|Carnes|g|9200|4000|30|0", "Churrasco|Carnes|g|6400|3000|52|0", "Pechuga de pollo|Carnes|g|3100|4000|21|0",
      "Alitas de pollo|Carnes|g|7800|3000|15|0", "Tocineta|Carnes|g|1900|800|42|0", "Carne desmechada|Carnes|g|2600|1500|36|0",
      "Salchicha|Carnes|und|46|24|1500|0", "Filete de pescado|Carnes|g|2400|2000|34|0", "Mezcla de mariscos|Carnes|g|1500|2000|46|0",
      "Papa|Verduras|g|24000|10000|4|1", "Plátano verde|Verduras|und|48|20|900|1", "Aguacate|Verduras|und|9|12|2500|1",
      "Lechuga|Verduras|g|2200|800|8|1", "Tomate|Verduras|g|4300|1500|5|1", "Limón|Verduras|und|140|60|350|1", "Fresa|Verduras|g|1700|800|12|1",
      "Hierbabuena|Verduras|g|380|200|25|1", "Queso cheddar|Lácteos|g|2900|1200|34|3", "Queso mozzarella|Lácteos|g|3600|1500|27|3",
      "Crema de coco|Lácteos|ml|2100|1500|16|3", "Pan de hamburguesa|Panadería|und|64|30|1300|3", "Pan de perro|Panadería|und|38|20|1200|3",
      "Totopos|Abarrotes|g|1500|700|18|3", "Aceite|Abarrotes|ml|11000|5000|9|3", "Salsa de la casa|Preparaciones|g|1400|900|14|3",
      "Mayonesa|Abarrotes|g|2800|1000|12|3", "Torta de chocolate|Postres|porción|11|6|5200|3", "Cheesecake|Postres|porción|8|6|5600|3",
      "Ron|Licores|ml|3900|1500|52|2", "Tequila|Licores|ml|1100|1200|78|2", "Ginebra|Licores|ml|1600|750|88|2", "Vino tinto|Licores|ml|3000|1500|45|2",
      "Botella de ron|Licores|und|11|5|52000|2", "Botella de aguardiente|Licores|und|14|6|46000|2", "Botella de whisky|Licores|und|9|4|128000|2", "Cerveza nacional|Bebidas|und|122|48|2900|2", "Cerveza importada|Bebidas|und|44|24|5200|2", "Gaseosa|Bebidas|und|70|36|2100|2",
      "Agua|Bebidas|und|58|30|1100|2", "Soda|Bebidas|ml|9000|4000|4|2", "Empaque para llevar|Desechables|und|160|80|650|3");

  /** id del plato|insumo:cantidad,... */
  private static final List<String> RECETAS = List.of(
      "p01|Papa:350,Aceite:40,Salsa de la casa:30", "p02|Alitas de pollo:450,Aceite:40,Salsa de la casa:60,Papa:150",
      "p03|Totopos:150,Carne de res molida:100,Queso cheddar:60,Aguacate:0.5", "p04|Churrasco:120,Alitas de pollo:200,Salchicha:2,Papa:300,Plátano verde:1,Salsa de la casa:60",
      "p05|Queso mozzarella:180,Aceite:40,Salsa de la casa:30", "p06|Plátano verde:2,Aguacate:1,Aceite:40",
      "p07|Pan de hamburguesa:1,Carne de res molida:140,Queso cheddar:40,Tocineta:35,Lechuga:25,Tomate:40,Papa:180,Salsa de la casa:25",
      "p08|Pan de hamburguesa:1,Pechuga de pollo:170,Queso mozzarella:35,Lechuga:25,Tomate:40,Papa:180,Salsa de la casa:25",
      "p09|Pan de hamburguesa:1,Carne desmechada:150,Queso mozzarella:40,Papa:150", "p10|Pan de perro:1,Salchicha:1,Tocineta:25,Queso mozzarella:30,Salsa de la casa:30",
      "p11|Churrasco:300,Papa:200,Lechuga:40,Tomate:40", "p12|Pechuga de pollo:250,Papa:200,Lechuga:40", "p13|Filete de pescado:250,Plátano verde:1,Lechuga:40,Limón:1",
      "p14|Mezcla de mariscos:280,Crema de coco:120,Plátano verde:1", "p15|Torta de chocolate:1", "p16|Cheesecake:1",
      "p17|Ron:60,Limón:2,Hierbabuena:8,Soda:120", "p18|Ron:60,Fresa:120,Limón:1", "p19|Ron:60,Crema de coco:80", "p20|Tequila:60,Limón:2",
      "p21|Ron:60,Gaseosa:1,Limón:1", "p22|Ginebra:60,Soda:200,Limón:1", "p23|Vino tinto:150", "p24|Cerveza nacional:1", "p25|Cerveza importada:1",
      "p26|Cerveza nacional:1,Limón:2", "p27|Botella de ron:1", "p28|Botella de aguardiente:1", "p29|Botella de whisky:1", "p30|Gaseosa:1", "p31|Limón:3", "p32|Limón:2,Crema de coco:80", "p33|Fresa:150", "p34|Agua:1");

  /** concepto|categoria|valor|hace cuantos dias */
  private static final List<String> GASTOS = List.of(
      "Quincena del equipo|Nómina|5200000|8", "Quincena del equipo|Nómina|5200000|23", "Arriendo del local|Arriendo|3500000|18",
      "Energía|Servicios|1480000|12", "Agua y gas|Servicios|620000|11", "Internet|Servicios|120000|15",
      "Música en vivo del sábado|Publicidad|600000|4", "Mantenimiento de la plancha|Mantenimiento|280000|6", "Implementos de aseo|Operación|165000|2");

  private final JdbcTemplate jdbc;
  private final ModoDemostracion demostracion;
  private final ServicioGestion servicio;
  private final TransactionTemplate transaccion;

  public SembradorGestionDemo(JdbcTemplate jdbc, ModoDemostracion demostracion, ServicioGestion servicio, PlatformTransactionManager transacciones) {
    this.jdbc = jdbc;
    this.demostracion = demostracion;
    this.servicio = servicio;
    this.transaccion = new TransactionTemplate(transacciones);
  }

  @Override
  public void run(ApplicationArguments argumentos) {
    try {
      transaccion.executeWithoutResult(t -> {
        limpiar();
        if (demostracion.activo()) sembrar();
      });
      servicio.marcarListo();
    } catch (RuntimeException e) {
      // Igual que las ventas de ejemplo: esto es un adorno y no tumba el arranque.
      registro.error("No se pudieron sembrar los datos de gestión de ejemplo", e);
    }
  }

  private void limpiar() {
    for (String tabla : List.of("gestion_ordenes", "movimientos_inventario", "puntos")) {
      jdbc.update("delete from " + tabla + " where starts_with(orden_id, 'demo_')");
    }
    for (String tabla : List.of("insumos", "proveedores", "conteos", "gastos", "cupones", "turnos_personal", "bitacora", "charlas")) {
      jdbc.update("delete from " + tabla + " where demo");
    }
    jdbc.update("update gestion_ajustes set valor = (valor - 'demo') || '{\"activo\":false}' where clave = 'club' and valor ? 'demo'".replace("valor ? 'demo'", "jsonb_exists(valor, 'demo')"));
  }

  private void sembrar() {
    for (String fila : PROVEEDORES) {
      String[] p = fila.split("\\|");
      jdbc.update("insert into proveedores (nombre, contacto, telefono, dias_credito, demo) values (?,?,?,?,true) on conflict do nothing", p[0], p[1], p[2], Integer.parseInt(p[3]));
    }
    jdbc.batchUpdate("insert into insumos (nombre, categoria, unidad, stock, minimo, costo_unitario, proveedor, demo) values (?,?,?,?::numeric,?::numeric,?::numeric,?,true)",
        INSUMOS.stream().map(f -> {
          Object[] c = f.split("\\|");
          c[6] = PROVEEDORES.get(Integer.parseInt((String) c[6])).split("\\|")[0];
          return c;
        }).toList());
    jdbc.batchUpdate("insert into recetas (item_carta_id, insumo_id, cantidad) select ic.id, i.id, ?::numeric from items_carta ic, insumos i"
            + " where i.demo and i.nombre = ? and ic.id = ? on conflict do nothing",
        RECETAS.stream().flatMap(f -> {
          String[] r = f.split("\\|");
          return List.of(r[1].split(",")).stream().map(x -> new Object[] {x.split(":")[1], x.split(":")[0], r[0]});
        }).toList());
    jdbc.batchUpdate("insert into preparaciones (insumo_id, componente_id, cantidad) select a.id, b.id, ?::numeric from insumos a, insumos b"
            + " where a.demo and b.demo and a.nombre = 'Salsa de la casa' and b.nombre = ?",
        List.of(new Object[] {"0.7", "Mayonesa"}, new Object[] {"0.25", "Tomate"}, new Object[] {"0.01", "Limón"}));

    // Lo que gastaron las ventas de ejemplo, y las compras que lo repusieron.
    jdbc.update(
        """
        insert into movimientos_inventario (insumo_id, tipo, cantidad, stock_resultante, costo_total, motivo, orden_id, creado)
        select r.insumo_id, 'venta', -sum(r.cantidad * io.cantidad), 0, sum(r.cantidad * io.cantidad) * max(i.costo_unitario), 'Venta', o.id, max(o.cerrada_en)
        from ordenes o join items_orden io on io.orden_id = o.id join recetas r on r.item_carta_id = io.item_carta_id join insumos i on i.id = r.insumo_id
        where o.estado = 'pagada' and starts_with(o.id, 'demo_') and io.estado <> 'anulado' and i.demo group by r.insumo_id, o.id
        """);
    jdbc.update(
        """
        insert into compras (proveedor_id, factura, fecha, vence, total, pagado, usuario, creado)
        select p.id, 'FV-' || (1040 + d * 7 + p.id % 10), ((now() at time zone 'America/Bogota')::date - d),
          case when p.dias_credito > 0 then (now() at time zone 'America/Bogota')::date - d + p.dias_credito end, 0, 0, 'Administrador', now() - d * interval '1 day'
        from proveedores p, unnest(array[9, 2]) d where p.demo
        """);
    jdbc.update(
        """
        insert into compra_items (compra_id, insumo_id, cantidad, costo_total, vence)
        select c.id, i.id, i.minimo, i.minimo * i.costo_unitario,
          case when i.categoria in ('Carnes','Lácteos','Verduras') and c.fecha > (now() at time zone 'America/Bogota')::date - 5 then c.fecha + 4 + (i.id % 9)::int end
        from compras c join proveedores p on p.id = c.proveedor_id join insumos i on i.proveedor = p.nombre and i.demo and i.categoria <> 'Preparaciones' where p.demo
        """);
    jdbc.update("update compras c set total = x.t, pagado = case when c.vence is null or c.fecha < now() - interval '5 days' then x.t else 0 end"
        + " from (select compra_id, sum(costo_total) t from compra_items group by 1) x, proveedores p where x.compra_id = c.id and p.id = c.proveedor_id and p.demo");
    jdbc.update("insert into movimientos_inventario (insumo_id, tipo, cantidad, stock_resultante, costo_total, motivo, usuario, creado)"
        + " select ci.insumo_id, 'entrada', ci.cantidad, 0, ci.costo_total, 'Compra a ' || p.nombre, 'Administrador', c.creado"
        + " from compra_items ci join compras c on c.id = ci.compra_id join proveedores p on p.id = c.proveedor_id where p.demo");
    jdbc.update("insert into movimientos_inventario (insumo_id, tipo, cantidad, stock_resultante, costo_total, motivo, usuario, creado)"
        + " select id, 'merma', -minimo * 0.05, 0, minimo * 0.05 * costo_unitario, 'Se dañó en la nevera', 'Luis Carlos Pérez', now() - interval '30 hours'"
        + " from insumos where demo and nombre in ('Tomate','Lechuga','Pechuga de pollo')");
    // El saldo de cada renglon, contado hacia atras desde lo que hay hoy.
    jdbc.update(
        """
        update movimientos_inventario m set stock_resultante = greatest(0, x.queda) from (
          select m2.id, i.stock - coalesce(sum(m2.cantidad) over (partition by m2.insumo_id order by m2.creado desc, m2.id desc
            rows between unbounded preceding and 1 preceding), 0) as queda
          from movimientos_inventario m2 join insumos i on i.id = m2.insumo_id where i.demo) x where x.id = m.id
        """);

    jdbc.update("insert into gestion_ordenes (orden_id) select id from ordenes where estado = 'pagada' on conflict do nothing");
    jdbc.update("insert into puntos (telefono, puntos, motivo, orden_id, creado) select o.cliente_telefono, p.subtotal / 1000, 'Pedido ' || o.numero, o.id, p.fecha_hora"
        + " from ordenes o join pagos p on p.orden_id = o.id where starts_with(o.id, 'demo_') and o.cliente_telefono is not null and p.subtotal >= 1000");
    jdbc.update("update gestion_ajustes set valor = valor || '{\"activo\":true,\"demo\":true}' where clave = 'club' and not (valor->>'activo')::boolean");

    for (String fila : GASTOS) {
      String[] g = fila.split("\\|");
      jdbc.update("insert into gastos (concepto, categoria, monto, fecha, usuario, demo) values (?,?,?,(now() at time zone 'America/Bogota')::date - ?,'Administrador',true)",
          g[0], g[1], Long.parseLong(g[2]), Integer.parseInt(g[3]));
    }
    jdbc.update("insert into cupones (codigo, tipo, valor, minimo, vence, usos_max, usos, descontado, demo) values"
        + " ('CARLYS10','porcentaje',10,40000,current_date + 30,100,23,142000,true), ('PRIMERA','valor',8000,50000,null,null,11,88000,true) on conflict do nothing");
    jdbc.update("insert into conteos (usuario, diferencia, insumos, distintos, demo, creado) values ('Administrador',-46500,38,5,true,now() - interval '6 days')");
    jdbc.update("insert into turnos_personal (usuario_id, entrada, salida, demo) select u.id, d + interval '11 hours' + (abs(hashtext(u.id || n)) % 25) * interval '1 minute',"
        + " d + interval '20 hours' + (abs(hashtext(n || u.id)) % 90) * interval '1 minute', true from usuarios u, generate_series(1, 6) n,"
        + " lateral (select ((now() at time zone 'America/Bogota')::date - n)::timestamp at time zone 'America/Bogota' as d) x where u.activo and u.rol <> 'administrador'");
    jdbc.update("insert into bitacora (accion, detalle, usuario, demo, creado) values ('Conteo físico','38 insumos, diferencia -$46.500','Administrador',true,now() - interval '6 days'),"
        + " ('Cupón creado','CARLYS10','Administrador',true,now() - interval '9 days')");
    jdbc.update("insert into charlas (id, resultado, nombre, mensajes, demo, inicio, actualizado) values (?,'reserva','Marcela',?::jsonb,true,now() - interval '3 hours',now() - interval '3 hours')",
        "demo-charla-0001", "[{\"de\":\"casa\",\"texto\":\"Hola, soy el asistente de Carly’s. ¿Qué necesitas?\"},{\"de\":\"cliente\",\"texto\":\"Reservar una mesa\"},{\"de\":\"casa\",\"texto\":\"¿Para cuántas personas?\"},{\"de\":\"cliente\",\"texto\":\"4\"},{\"de\":\"casa\",\"texto\":\"Listo, recibimos tu solicitud. Te confirmamos por WhatsApp.\"}]");
  }
}

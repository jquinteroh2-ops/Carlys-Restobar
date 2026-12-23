package co.carlys.infraestructura.gestion;

import co.carlys.aplicacion.ServicioComandas;
import co.carlys.aplicacion.ServicioPedidos;
import co.carlys.aplicacion.dto.Dtos;
import co.carlys.dominio.error.ReglaDeNegocioError;
import co.carlys.infraestructura.seguridad.LimitadorDePeticiones;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Lo que usa el cliente sin sesion: cupon, pedido desde la mesa, seguimiento y asistente. */
@RestController
@RequestMapping("/api/public/gestion")
public class ControladorGestionPublico {

  private final ServicioGestion gestion;
  private final ServicioPedidos pedidos;
  private final ServicioComandas comandas;
  private final LimitadorDePeticiones limitador;

  public ControladorGestionPublico(
      ServicioGestion gestion, ServicioPedidos pedidos, ServicioComandas comandas, LimitadorDePeticiones limitador) {
    this.gestion = gestion;
    this.pedidos = pedidos;
    this.comandas = comandas;
    this.limitador = limitador;
  }

  public record PeticionCupon(String codigo, long subtotal) {}

  public record PedidoConCupon(Dtos.NuevoPedidoExterno pedido, String cupon) {}

  public record Creado(String id, int numero, Integer minutosEstimados, Object cuenta, long descuento) {}

  public record PedidoDeMesa(List<Dtos.NuevoItem> items) {}

  @PostMapping("/cupon")
  public Map<String, Long> cupon(@RequestBody PeticionCupon p, HttpServletRequest h) {
    limitar("cupon", 15, h);
    return Map.of("descuento", gestion.revisarCupon(p.codigo(), p.subtotal()));
  }

  @PostMapping("/pedidos")
  public Creado pedir(@RequestBody PedidoConCupon p, HttpServletRequest h) {
    limitar("pedido", 10, h);
    Dtos.PedidoCreado creado = pedidos.crearPedidoExterno(p.pedido());
    long descuento = 0;
    if (p.cupon() != null && !p.cupon().isBlank()) {
      try {
        descuento = gestion.aplicarCupon(p.cupon(), creado.id(), creado.cuenta().subtotal());
      } catch (ReglaDeNegocioError e) {
        // El pedido ya entro: que el cupon se agotara en ese segundo no lo tumba.
        descuento = 0;
      }
    }
    return new Creado(creado.id(), creado.numero(), creado.minutosEstimados(), creado.cuenta(), descuento);
  }

  /**
   * Agrega platos a la cuenta de una mesa desde su codigo QR.
   *
   * Quedan SIN enviar a cocina: el mesero los ve en la comandera y los confirma.
   * Un codigo fotografiado se puede abrir desde cualquier parte, y nadie de
   * afuera debe poder poner a trabajar la plancha.
   */
  @PostMapping("/mesas/{numero}/pedido")
  public void desdeLaMesa(@PathVariable int numero, @RequestBody PedidoDeMesa p, HttpServletRequest h) {
    limitar("mesa", 60, h);
    if (p.items() == null || p.items().isEmpty()) throw new ReglaDeNegocioError("El pedido está vacío");
    if (p.items().size() > 40 || p.items().stream().anyMatch(i -> i.cantidad() < 1 || i.cantidad() > 20)) {
      throw new ReglaDeNegocioError("Para un pedido tan grande, llame a su mesero");
    }
    Map<String, Object> mesa = gestion.mesa(numero);
    String orden = (String) mesa.get("orden_activa_id");
    if (orden == null) orden = comandas.abrirMesa((String) mesa.get("id"), (String) mesa.get("mesero"), 1).getId();
    comandas.agregarItems(orden, p.items());
  }

  @GetMapping("/pedidos/{numero}")
  public Map<String, Object> seguir(@PathVariable int numero, @RequestParam String tel, HttpServletRequest h) {
    limitar("seguir", 30, h);
    return gestion.seguimiento(numero, tel);
  }

  @PutMapping("/charlas/{id}")
  public void charla(@PathVariable String id, @RequestBody JsonNode b, HttpServletRequest h) {
    limitar("charla", 300, h);
    if (!id.matches("[a-z0-9-]{10,40}") || !b.path("mensajes").isArray() || b.toString().length() > 20_000) {
      throw new ReglaDeNegocioError("Mensaje no válido");
    }
    gestion.guardarCharla(id, b);
  }

  private void limitar(String que, int maximo, HttpServletRequest h) {
    if (!limitador.permite("gestion:" + que + ":" + h.getRemoteAddr(), maximo)) {
      throw new ReglaDeNegocioError("Demasiados intentos seguidos. Espere unos minutos.");
    }
  }
}

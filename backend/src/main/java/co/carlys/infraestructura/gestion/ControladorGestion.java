package co.carlys.infraestructura.gestion;

import co.carlys.infraestructura.seguridad.ServicioTokens.Credencial;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** La gestion del negocio. Por defecto es del administrador; lo demas se abre metodo a metodo. */
@RestController
@RequestMapping("/api/gestion")
@PreAuthorize("hasRole('ADMINISTRADOR')")
public class ControladorGestion {

  private static final String CAJA = "hasAnyRole('CAJERO', 'ADMINISTRADOR')";

  private final ServicioGestion s;

  public ControladorGestion(ServicioGestion servicio) {
    this.s = servicio;
  }

  @GetMapping("/insumos") @PreAuthorize(CAJA)
  public List<Map<String, Object>> insumos() { return s.insumos(); }

  @PostMapping("/insumos")
  public void crear(@RequestBody JsonNode b, @AuthenticationPrincipal Credencial c) { s.guardarInsumo(null, b, c.nombre()); }

  @PutMapping("/insumos/{id}")
  public void editar(@PathVariable long id, @RequestBody JsonNode b, @AuthenticationPrincipal Credencial c) { s.guardarInsumo(id, b, c.nombre()); }

  @DeleteMapping("/insumos/{id}")
  public void ocultar(@PathVariable long id, @AuthenticationPrincipal Credencial c) { s.ocultarInsumo(id, c.nombre()); }

  @PostMapping("/insumos/{id}/movimientos") @PreAuthorize(CAJA)
  public void mover(@PathVariable long id, @RequestBody JsonNode b, @AuthenticationPrincipal Credencial c) { s.movimiento(id, b, c.nombre()); }

  @GetMapping("/movimientos") @PreAuthorize(CAJA)
  public List<Map<String, Object>> movimientos() { return s.movimientos(); }

  @GetMapping("/conteos") @PreAuthorize(CAJA)
  public List<Map<String, Object>> conteos() { return s.conteos(); }

  @PostMapping("/conteos") @PreAuthorize(CAJA)
  public Map<String, Object> contar(@RequestBody JsonNode b, @AuthenticationPrincipal Credencial c) { return s.contar(b, c.nombre()); }

  @GetMapping("/preparaciones") @PreAuthorize(CAJA)
  public List<Map<String, Object>> preparaciones() { return s.preparaciones(); }

  @PostMapping("/preparaciones/{id}/producir") @PreAuthorize(CAJA)
  public void producir(@PathVariable long id, @RequestBody JsonNode b, @AuthenticationPrincipal Credencial c) { s.producir(id, b, c.nombre()); }

  @GetMapping("/recetas")
  public List<Map<String, Object>> recetas() { return s.recetas(); }

  @GetMapping("/recetas/{id}")
  public List<Map<String, Object>> receta(@PathVariable String id) { return s.receta(id); }

  @PutMapping("/recetas/{id}")
  public void guardarReceta(@PathVariable String id, @RequestBody JsonNode b) { s.guardarReceta(id, b); }

  @GetMapping("/por-pedir") @PreAuthorize(CAJA)
  public List<Map<String, Object>> porPedir() { return s.porPedir(); }

  @GetMapping("/proveedores") @PreAuthorize(CAJA)
  public List<Map<String, Object>> proveedores() { return s.proveedores(); }

  @PostMapping("/proveedores") @PreAuthorize(CAJA)
  public void crearProveedor(@RequestBody JsonNode b) { s.guardarProveedor(null, b); }

  @PutMapping("/proveedores/{id}") @PreAuthorize(CAJA)
  public void editarProveedor(@PathVariable long id, @RequestBody JsonNode b) { s.guardarProveedor(id, b); }

  @GetMapping("/compras") @PreAuthorize(CAJA)
  public List<Map<String, Object>> compras() { return s.compras(); }

  @GetMapping("/compras/{id}") @PreAuthorize(CAJA)
  public List<Map<String, Object>> compra(@PathVariable long id) { return s.itemsDeCompra(id); }

  @PostMapping("/compras") @PreAuthorize(CAJA)
  public void comprar(@RequestBody JsonNode b, @AuthenticationPrincipal Credencial c) { s.comprar(b, c.nombre()); }

  @PostMapping("/compras/{id}/pagos") @PreAuthorize(CAJA)
  public void pagar(@PathVariable long id, @RequestBody JsonNode b, @AuthenticationPrincipal Credencial c) { s.pagarCompra(id, b, c.nombre()); }

  @GetMapping("/vencimientos") @PreAuthorize(CAJA)
  public List<Map<String, Object>> vencimientos() { return s.vencimientos(); }

  @PostMapping("/vencimientos/{id}") @PreAuthorize(CAJA)
  public void lote(@PathVariable long id, @RequestBody JsonNode b, @AuthenticationPrincipal Credencial c) { s.resolverLote(id, b, c.nombre()); }

  @GetMapping("/gastos")
  public List<Map<String, Object>> gastos(@RequestParam LocalDate desde, @RequestParam LocalDate hasta) { return s.gastos(desde, hasta); }

  @PostMapping("/gastos")
  public void gastar(@RequestBody JsonNode b, @AuthenticationPrincipal Credencial c) { s.gastar(b, c.nombre()); }

  @DeleteMapping("/gastos/{id}")
  public void borrarGasto(@PathVariable long id, @AuthenticationPrincipal Credencial c) { s.borrarGasto(id, c.nombre()); }

  @GetMapping("/ganancia")
  public Map<String, Object> ganancia(@RequestParam LocalDate desde, @RequestParam LocalDate hasta) { return s.ganancia(desde, hasta); }

  @GetMapping("/cupones")
  public List<Map<String, Object>> cupones() { return s.cupones(); }

  @PostMapping("/cupones")
  public void crearCupon(@RequestBody JsonNode b, @AuthenticationPrincipal Credencial c) { s.crearCupon(b, c.nombre()); }

  @PutMapping("/cupones/{id}")
  public void activarCupon(@PathVariable long id, @RequestBody JsonNode b) { s.activarCupon(id, b.path("activo").asBoolean()); }

  @GetMapping("/club")
  public JsonNode club() { return s.club(); }

  @PutMapping("/club")
  public void guardarClub(@RequestBody JsonNode b) { s.guardarClub(b); }

  @GetMapping("/clientes") @PreAuthorize(CAJA)
  public List<Map<String, Object>> clientes(@RequestParam(defaultValue = "") String q) { return s.clientes(q); }

  @GetMapping("/clientes/{telefono}") @PreAuthorize(CAJA)
  public Map<String, Object> cliente(@PathVariable String telefono) { return s.cliente(telefono); }

  @PostMapping("/clientes/{telefono}/canje") @PreAuthorize(CAJA)
  public void canjear(@PathVariable String telefono, @RequestBody JsonNode b, @AuthenticationPrincipal Credencial c) {
    s.canjear(telefono, b.path("premio").asText(), c.nombre());
  }

  @GetMapping("/turnos/mio") @PreAuthorize("isAuthenticated()")
  public Map<String, Object> miTurno(@AuthenticationPrincipal Credencial c) { return s.miTurno(c.usuarioId()); }

  @PostMapping("/turnos/marcar") @PreAuthorize("isAuthenticated()")
  public Map<String, Object> marcar(@AuthenticationPrincipal Credencial c) { return s.marcarTurno(c.usuarioId()); }

  @GetMapping("/turnos")
  public List<Map<String, Object>> turnos(@RequestParam(defaultValue = "7") int dias) { return s.turnos(dias); }

  @GetMapping("/bitacora")
  public List<Map<String, Object>> bitacora() { return s.bitacora(); }

  @GetMapping("/charlas")
  public List<Map<String, Object>> charlas() { return s.charlas(); }

  @GetMapping("/charlas/{id}")
  public JsonNode charla(@PathVariable String id) { return s.charla(id); }
}

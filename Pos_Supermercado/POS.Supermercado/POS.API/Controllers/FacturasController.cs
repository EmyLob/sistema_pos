using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using POS.API.Data;
using POS.API.Models;

namespace POS.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class FacturasController : ControllerBase
    {
        private readonly PosDbContext _context;

        public FacturasController(PosDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Factura>>> GetFacturas([FromQuery] string? fechaInicio, [FromQuery] string? fechaFin)
        {
            var query = _context.Facturas
                .Include(f => f.Cliente)
                .Include(f => f.Usuario)
                .OrderByDescending(f => f.Fecha)
                .AsQueryable();

            if (!string.IsNullOrEmpty(fechaInicio) && DateTime.TryParse(fechaInicio, out var start))
            {
                query = query.Where(f => f.Fecha >= start.Date);
            }

            if (!string.IsNullOrEmpty(fechaFin) && DateTime.TryParse(fechaFin, out var end))
            {
                query = query.Where(f => f.Fecha <= end.Date.AddDays(1).AddSeconds(-1));
            }

            return await query.ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Factura>> GetFactura(int id)
        {
            var factura = await _context.Facturas
                .Include(f => f.Cliente)
                .Include(f => f.Usuario)
                .Include(f => f.Detalles)
                    .ThenInclude(d => d.Producto)
                .FirstOrDefaultAsync(f => f.Id == id);

            if (factura == null)
            {
                return NotFound(new { message = "Factura no encontrada." });
            }

            return factura;
        }

        [HttpPost]
        public async Task<IActionResult> CreateFactura([FromBody] CheckoutRequest request)
        {
            if (request == null || request.Detalles == null || !request.Detalles.Any())
            {
                return BadRequest(new { message = "La factura debe contener al menos un detalle de producto." });
            }

            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            if (userIdClaim == null) return Unauthorized();
            int usuarioId = int.Parse(userIdClaim.Value);

            // Verificar si el usuario tiene un turno abierto si se requiere
            var turno = await _context.Turnos
                .FirstOrDefaultAsync(t => t.UsuarioId == usuarioId && t.Estado == "abierto");
            
            // Si no hay turno abierto, se crea uno automático o se retorna error
            if (turno == null)
            {
                return BadRequest(new { message = "Debes abrir caja antes de realizar ventas." });
            }

            using var transaction = await _context.Database.BeginTransactionAsync();

            try
            {
                // Generar número de factura secuencial diario
                var todayStr = DateTime.Now.ToString("yyyyMMdd");
                var countToday = await _context.Facturas
                    .CountAsync(f => f.NumeroFactura.StartsWith($"FAC-{todayStr}"));
                var numeroFactura = $"FAC-{todayStr}-{(countToday + 1):D4}";

                // Inicializar montos
                decimal subtotalFactura = 0;
                decimal totalIvaFactura = 0;
                decimal totalFactura = 0;
                decimal costoTotalFactura = 0;

                var factura = new Factura
                {
                    NumeroFactura = numeroFactura,
                    ClienteId = request.ClienteId <= 0 ? 1 : request.ClienteId,
                    UsuarioId = usuarioId,
                    TurnoId = turno.Id,
                    Fecha = DateTime.Now,
                    MetodoPago = request.MetodoPago,
                    MontoRecibido = request.MontoRecibido,
                    Cambio = request.Cambio,
                    Estado = "pagada",
                    Notes = request.Notes
                };

                _context.Facturas.Add(factura);
                await _context.SaveChangesAsync(); // Para obtener factura.Id

                foreach (var item in request.Detalles)
                {
                    var producto = await _context.Productos
                        .Include(p => p.Impuesto)
                        .FirstOrDefaultAsync(p => p.Id == item.ProductoId);

                    if (producto == null || !producto.Activo)
                    {
                        throw new Exception($"El producto con ID {item.ProductoId} no existe o está inactivo.");
                    }

                    // Verificar stock
                    if (producto.StockActual < item.Cantidad)
                    {
                        throw new Exception($"Stock insuficiente para '{producto.Nombre}'. Disponible: {producto.StockActual}, Requerido: {item.Cantidad}");
                    }

                    // Calcular valores por línea
                    decimal precioUnitario = item.PrecioUnitario > 0 ? item.PrecioUnitario : producto.PrecioVenta;
                    decimal costoUnitario = producto.PrecioCompra;
                    decimal porcentajeImpuesto = producto.Impuesto?.Porcentaje ?? 0;

                    // Si el precio de venta ya incluye el IVA, calculamos el subtotal dividiendo
                    // subtotal = total_linea / (1 + impuesto)
                    // En Colombia / América Latina, el precio_venta del producto suele incluir el IVA en supermercados.
                    // Si el precio_venta incluye IVA:
                    decimal totalLinea = precioUnitario * item.Cantidad;
                    decimal subtotalLinea = totalLinea / (1 + (porcentajeImpuesto / 100));
                    decimal ivaLinea = totalLinea - subtotalLinea;
                    decimal costoLinea = costoUnitario * item.Cantidad;

                    var detalle = new DetalleFactura
                    {
                        FacturaId = factura.Id,
                        ProductoId = item.ProductoId,
                        Cantidad = item.Cantidad,
                        PrecioUnitario = precioUnitario,
                        CostoUnitario = costoUnitario,
                        ImpuestoPorcentaje = porcentajeImpuesto,
                        IvaValor = Math.Round(ivaLinea, 2),
                        Subtotal = Math.Round(subtotalLinea, 2),
                        Total = Math.Round(totalLinea, 2)
                    };

                    _context.DetallesFacturas.Add(detalle);

                    subtotalFactura += subtotalLinea;
                    totalIvaFactura += ivaLinea;
                    totalFactura += totalLinea;
                    costoTotalFactura += costoLinea;
                }

                // Actualizar los totales consolidados de la factura
                factura.Subtotal = Math.Round(subtotalFactura, 2);
                factura.TotalIva = Math.Round(totalIvaFactura, 2);
                factura.Total = Math.Round(totalFactura, 2);
                factura.CostoTotal = Math.Round(costoTotalFactura, 2);

                if (factura.MetodoPago == "efectivo" && factura.MontoRecibido.HasValue)
                {
                    factura.Cambio = factura.MontoRecibido.Value - factura.Total;
                }

                await _context.SaveChangesAsync();
                
                // Nota: Los triggers de la BD se disparan al insertar cada DetalleFactura,
                // descontando el stock y generando los movimientos de inventario.
                
                await transaction.CommitAsync();

                return Ok(new
                {
                    message = "Venta registrada exitosamente.",
                    facturaId = factura.Id,
                    numeroFactura = factura.NumeroFactura
                });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPost("{id}/anular")]
        [Authorize(Roles = "admin,supervisor")]
        public async Task<IActionResult> AnularFactura(int id)
        {
            var factura = await _context.Facturas
                .Include(f => f.Detalles)
                .FirstOrDefaultAsync(f => f.Id == id);

            if (factura == null)
            {
                return NotFound(new { message = "Factura no encontrada." });
            }

            if (factura.Estado == "anulada")
            {
                return BadRequest(new { message = "Esta factura ya ha sido anulada." });
            }

            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            int? usuarioId = userIdClaim != null ? int.Parse(userIdClaim.Value) : null;

            using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                factura.Estado = "anulada";

                // Reintegrar stock y registrar movimiento de inventario para cada producto
                foreach (var detalle in factura.Detalles)
                {
                    var producto = await _context.Productos.FindAsync(detalle.ProductoId);
                    if (producto != null)
                    {
                        decimal stockAnterior = producto.StockActual;
                        producto.StockActual += detalle.Cantidad;

                        // Registrar movimiento de inventario (tipo ajuste/entrada por devolución)
                        var movimiento = new MovimientoInventario
                        {
                            ProductoId = producto.Id,
                            Tipo = "entrada",
                            Cantidad = detalle.Cantidad,
                            StockAnterior = stockAnterior,
                            StockNuevo = producto.StockActual,
                            CostoUnitario = detalle.CostoUnitario,
                            ReferenciaId = factura.Id,
                            ReferenciaTipo = "anulacion",
                            UsuarioId = usuarioId,
                            Notas = $"Reintegro por anulación de factura {factura.NumeroFactura}",
                            CreadoEn = DateTime.Now
                        };
                        _context.MovimientosInventario.Add(movimiento);
                    }
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                return Ok(new { message = "Factura anulada y stock reintegrado correctamente." });
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(new { message = ex.Message });
            }
        }
    }

    public class CheckoutRequest
    {
        public int ClienteId { get; set; } = 1;
        public string MetodoPago { get; set; } = "efectivo"; // efectivo, tarjeta, transferencia, mixto
        public decimal? MontoRecibido { get; set; }
        public decimal? Cambio { get; set; }
        public string? Notes { get; set; }
        public List<CheckoutDetailItem> Detalles { get; set; } = new();
    }

    public class CheckoutDetailItem
    {
        public int ProductoId { get; set; }
        public decimal Cantidad { get; set; }
        public decimal PrecioUnitario { get; set; } // Puede enviarse editable en POS, sino se toma de BD
    }
}

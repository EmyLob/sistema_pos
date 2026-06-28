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
    public class ProductosController : ControllerBase
    {
        private readonly PosDbContext _context;

        public ProductosController(PosDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Producto>>> GetProductos([FromQuery] string? search)
        {
            var query = _context.Productos
                .Include(p => p.Categoria)
                .Include(p => p.Proveedor)
                .Include(p => p.Impuesto)
                .Where(p => p.Activo == true);

            if (!string.IsNullOrEmpty(search))
            {
                search = search.ToLower();
                query = query.Where(p => p.Nombre.ToLower().Contains(search) || 
                                         (p.CodigoBarras != null && p.CodigoBarras.ToLower().Contains(search)));
            }

            return await query.ToListAsync();
        }

        [HttpGet("all")]
        public async Task<ActionResult<IEnumerable<Producto>>> GetAllProductos()
        {
            return await _context.Productos
                .Include(p => p.Categoria)
                .Include(p => p.Proveedor)
                .Include(p => p.Impuesto)
                .ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Producto>> GetProducto(int id)
        {
            var producto = await _context.Productos
                .Include(p => p.Categoria)
                .Include(p => p.Proveedor)
                .Include(p => p.Impuesto)
                .FirstOrDefaultAsync(p => p.Id == id);

            if (producto == null)
            {
                return NotFound(new { message = "Producto no encontrado." });
            }

            return producto;
        }

        [HttpGet("barcode/{barcode}")]
        public async Task<ActionResult<Producto>> GetProductoByBarcode(string barcode)
        {
            var producto = await _context.Productos
                .Include(p => p.Categoria)
                .Include(p => p.Proveedor)
                .Include(p => p.Impuesto)
                .FirstOrDefaultAsync(p => p.CodigoBarras == barcode && p.Activo == true);

            if (producto == null)
            {
                return NotFound(new { message = "Producto con código de barras no encontrado." });
            }

            return producto;
        }

        [HttpPost]
        [Authorize(Roles = "admin,supervisor")]
        public async Task<ActionResult<Producto>> CreateProducto([FromBody] Producto producto)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            if (!string.IsNullOrEmpty(producto.CodigoBarras))
            {
                var existe = await _context.Productos.AnyAsync(p => p.CodigoBarras == producto.CodigoBarras);
                if (existe)
                {
                    return BadRequest(new { message = "Ya existe un producto con este código de barras." });
                }
            }

            producto.CreadoEn = DateTime.Now;
            producto.ActualizadoEn = DateTime.Now;
            producto.Activo = true;

            _context.Productos.Add(producto);
            await _context.SaveChangesAsync();

            // Insertar precio inicial en histórico
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            int? usuarioId = userIdClaim != null ? int.Parse(userIdClaim.Value) : null;

            var historico = new HistoricoPrecio
            {
                ProductoId = producto.Id,
                PrecioCompra = producto.PrecioCompra,
                PrecioVenta = producto.PrecioVenta,
                Motivo = "Precio inicial al registrar producto",
                UsuarioId = usuarioId,
                VigenteDesde = DateTime.Now
            };
            _context.HistoricosPrecios.Add(historico);

            // Registrar movimiento de inventario inicial si hay stock
            if (producto.StockActual > 0)
            {
                var movimiento = new MovimientoInventario
                {
                    ProductoId = producto.Id,
                    Tipo = "entrada",
                    Cantidad = producto.StockActual,
                    StockAnterior = 0,
                    StockNuevo = producto.StockActual,
                    CostoUnitario = producto.PrecioCompra,
                    UsuarioId = usuarioId,
                    Notas = "Carga inicial de inventario",
                    CreadoEn = DateTime.Now
                };
                _context.MovimientosInventario.Add(movimiento);
            }

            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetProducto), new { id = producto.Id }, producto);
        }

        [HttpPut("{id}")]
        [Authorize(Roles = "admin,supervisor")]
        public async Task<IActionResult> UpdateProducto(int id, [FromBody] Producto producto)
        {
            if (id != producto.Id)
            {
                return BadRequest(new { message = "ID de producto no coincide." });
            }

            var original = await _context.Productos.AsNoTracking().FirstOrDefaultAsync(p => p.Id == id);
            if (original == null)
            {
                return NotFound(new { message = "Producto no encontrado." });
            }

            if (!string.IsNullOrEmpty(producto.CodigoBarras) && producto.CodigoBarras != original.CodigoBarras)
            {
                var existe = await _context.Productos.AnyAsync(p => p.CodigoBarras == producto.CodigoBarras && p.Id != id);
                if (existe)
                {
                    return BadRequest(new { message = "Ya existe un producto con este código de barras." });
                }
            }

            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            int? usuarioId = userIdClaim != null ? int.Parse(userIdClaim.Value) : null;

            // Si cambió el stock manualmente (Ajuste de inventario)
            if (producto.StockActual != original.StockActual)
            {
                decimal diferencia = producto.StockActual - original.StockActual;
                var tipoMovimiento = diferencia > 0 ? "entrada" : "salida";

                var movimiento = new MovimientoInventario
                {
                    ProductoId = producto.Id,
                    Tipo = "ajuste",
                    Cantidad = Math.Abs(diferencia),
                    StockAnterior = original.StockActual,
                    StockNuevo = producto.StockActual,
                    CostoUnitario = producto.PrecioCompra,
                    UsuarioId = usuarioId,
                    Notas = $"Ajuste manual de stock de {original.StockActual} a {producto.StockActual}.",
                    CreadoEn = DateTime.Now
                };
                _context.MovimientosInventario.Add(movimiento);
            }

            producto.ActualizadoEn = DateTime.Now;
            _context.Entry(producto).State = EntityState.Modified;
            _context.Entry(producto).Property(p => p.CreadoEn).IsModified = false;

            try
            {
                await _context.SaveChangesAsync();
                // Nota: El trigger 'trg_precio_actualizado' en la BD registrará automáticamente en 'historico_precios' si cambiaron los precios.
            }
            catch (DbUpdateConcurrencyException)
            {
                throw;
            }

            return NoContent();
        }

        [HttpDelete("{id}")]
        [Authorize(Roles = "admin")]
        public async Task<IActionResult> DeleteProducto(int id)
        {
            var producto = await _context.Productos.FindAsync(id);
            if (producto == null)
            {
                return NotFound(new { message = "Producto no encontrado." });
            }

            producto.Activo = false;
            await _context.SaveChangesAsync();

            return Ok(new { message = "Producto desactivado exitosamente." });
        }
    }
}

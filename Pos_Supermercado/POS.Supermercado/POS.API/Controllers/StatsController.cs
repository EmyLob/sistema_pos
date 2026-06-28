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
    public class StatsController : ControllerBase
    {
        private readonly PosDbContext _context;

        public StatsController(PosDbContext context)
        {
            _context = context;
        }

        [HttpGet("dashboard")]
        public async Task<IActionResult> GetDashboardStats()
        {
            // 1. Obtener estadísticas de hoy desde la vista
            var hoy = await _context.DashboardsHoy.FirstOrDefaultAsync();
            
            // 2. Calcular capital invertido en inventario actual
            var totalInvertido = await _context.Productos
                .Where(p => p.Activo == true)
                .SumAsync(p => p.StockActual * p.PrecioCompra);

            // 3. Cantidad de productos activos
            var totalProductos = await _context.Productos
                .CountAsync(p => p.Activo == true);

            // 4. Cantidad de productos con stock bajo
            var totalStockBajo = await _context.Productos
                .CountAsync(p => p.Activo == true && p.StockActual <= p.StockMinimo);

            // 5. Valor total a precio de venta en stock
            var valorInventarioVenta = await _context.Productos
                .Where(p => p.Activo == true)
                .SumAsync(p => p.StockActual * p.PrecioVenta);

            var response = new
            {
                fecha = DateTime.Today,
                ventasHoy = hoy?.VentasHoy ?? 0,
                ingresosHoy = hoy?.IngresosHoy ?? 0,
                costosHoy = hoy?.CostosHoy ?? 0,
                gananciaHoy = hoy?.GananciaHoy ?? 0,
                ivaHoy = hoy?.IvaHoy ?? 0,
                ticketPromedioHoy = hoy?.TicketPromedioHoy ?? 0,
                margenHoyPct = hoy?.MargenHoyPct ?? 0,
                totalInvertido = Math.Round(totalInvertido, 2),
                totalProductos = totalProductos,
                totalStockBajo = totalStockBajo,
                valorInventarioVenta = Math.Round(valorInventarioVenta, 2),
                gananciaEstimadaInventario = Math.Round(valorInventarioVenta - totalInvertido, 2)
            };

            return Ok(response);
        }

        [HttpGet("diario")]
        public async Task<ActionResult<IEnumerable<StatsDiarias>>> GetStatsDiarias()
        {
            return await _context.StatsDiarias
                .OrderBy(s => s.Dia)
                .Take(30) // Últimos 30 días con ventas
                .ToListAsync();
        }

        [HttpGet("mensual")]
        public async Task<ActionResult<IEnumerable<StatsMensuales>>> GetStatsMensuales()
        {
            return await _context.StatsMensuales
                .OrderBy(s => s.Anio)
                .ThenBy(s => s.Mes)
                .ToListAsync();
        }

        [HttpGet("top-productos")]
        public async Task<ActionResult<IEnumerable<TopProductoMes>>> GetTopProductos()
        {
            return await _context.TopProductosMes.ToListAsync();
        }

        [HttpGet("stock-bajo")]
        public async Task<ActionResult<IEnumerable<StockBajo>>> GetStockBajo()
        {
            return await _context.StocksBajo.ToListAsync();
        }
    }
}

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
    public class TurnosController : ControllerBase
    {
        private readonly PosDbContext _context;

        public TurnosController(PosDbContext context)
        {
            _context = context;
        }

        [HttpGet("activo")]
        public async Task<IActionResult> GetActiveTurno()
        {
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            if (userIdClaim == null) return Unauthorized();
            int usuarioId = int.Parse(userIdClaim.Value);

            var turno = await _context.Turnos
                .FirstOrDefaultAsync(t => t.UsuarioId == usuarioId && t.Estado == "abierto");

            if (turno == null)
            {
                return NotFound(new { message = "No hay turno activo para este usuario." });
            }

            return Ok(turno);
        }

        [HttpPost("apertura")]
        public async Task<IActionResult> Apertura([FromBody] AperturaRequest request)
        {
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            if (userIdClaim == null) return Unauthorized();
            int usuarioId = int.Parse(userIdClaim.Value);

            // Verificar si ya tiene un turno abierto
            var turnoAbierto = await _context.Turnos
                .AnyAsync(t => t.UsuarioId == usuarioId && t.Estado == "abierto");

            if (turnoAbierto)
            {
                return BadRequest(new { message = "Ya tienes un turno activo abierto." });
            }

            var nuevoTurno = new Turno
            {
                UsuarioId = usuarioId,
                Apertura = DateTime.Now,
                MontoInicial = request.MontoInicial,
                Estado = "abierto"
            };

            _context.Turnos.Add(nuevoTurno);
            await _context.SaveChangesAsync();

            return Ok(nuevoTurno);
        }

        [HttpPost("cierre")]
        public async Task<IActionResult> Cierre([FromBody] CierreRequest request)
        {
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            if (userIdClaim == null) return Unauthorized();
            int usuarioId = int.Parse(userIdClaim.Value);

            var turno = await _context.Turnos
                .FirstOrDefaultAsync(t => t.UsuarioId == usuarioId && t.Estado == "abierto");

            if (turno == null)
            {
                return NotFound(new { message = "No tienes ningún turno abierto para cerrar." });
            }

            // Calcular ventas del turno para el arqueo automático
            var totalVendidoTurno = await _context.Facturas
                .Where(f => f.TurnoId == turno.Id && f.Estado == "pagada")
                .SumAsync(f => f.Total);

            turno.Cierre = DateTime.Now;
            turno.MontoCierre = request.MontoCierre;
            turno.Estado = "cerrado";

            await _context.SaveChangesAsync();

            return Ok(new
            {
                turno,
                totalVendido = totalVendidoTurno,
                diferencia = request.MontoCierre - (turno.MontoInicial + totalVendidoTurno)
            });
        }

        [HttpGet("historial")]
        [Authorize(Roles = "admin,supervisor")]
        public async Task<ActionResult<IEnumerable<Turno>>> GetHistorialTurnos()
        {
            return await _context.Turnos
                .Include(t => t.Usuario)
                .OrderByDescending(t => t.Apertura)
                .ToListAsync();
        }
    }

    public class AperturaRequest
    {
        public decimal MontoInicial { get; set; }
    }

    public class CierreRequest
    {
        public decimal MontoCierre { get; set; }
    }
}

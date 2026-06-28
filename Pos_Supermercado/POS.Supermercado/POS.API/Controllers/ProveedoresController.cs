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
    public class ProveedoresController : ControllerBase
    {
        private readonly PosDbContext _context;

        public ProveedoresController(PosDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Proveedor>>> GetProveedores()
        {
            return await _context.Proveedores
                .Where(p => p.Activo == true)
                .ToListAsync();
        }

        [HttpGet("all")]
        public async Task<ActionResult<IEnumerable<Proveedor>>> GetAllProveedores()
        {
            return await _context.Proveedores.ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Proveedor>> GetProveedor(int id)
        {
            var proveedor = await _context.Proveedores.FindAsync(id);

            if (proveedor == null)
            {
                return NotFound(new { message = "Proveedor no encontrado." });
            }

            return proveedor;
        }

        [HttpPost]
        [Authorize(Roles = "admin,supervisor")]
        public async Task<ActionResult<Proveedor>> CreateProveedor([FromBody] Proveedor proveedor)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            proveedor.CreadoEn = DateTime.Now;
            proveedor.Activo = true;

            _context.Proveedores.Add(proveedor);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetProveedor), new { id = proveedor.Id }, proveedor);
        }

        [HttpPut("{id}")]
        [Authorize(Roles = "admin,supervisor")]
        public async Task<IActionResult> UpdateProveedor(int id, [FromBody] Proveedor proveedor)
        {
            if (id != proveedor.Id)
            {
                return BadRequest(new { message = "ID de proveedor no coincide." });
            }

            var existe = await _context.Proveedores.AnyAsync(p => p.Id == id);
            if (!existe)
            {
                return NotFound(new { message = "Proveedor no encontrado." });
            }

            _context.Entry(proveedor).State = EntityState.Modified;
            _context.Entry(proveedor).Property(p => p.CreadoEn).IsModified = false;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                throw;
            }

            return NoContent();
        }

        [HttpDelete("{id}")]
        [Authorize(Roles = "admin")]
        public async Task<IActionResult> DeleteProveedor(int id)
        {
            var proveedor = await _context.Proveedores.FindAsync(id);
            if (proveedor == null)
            {
                return NotFound(new { message = "Proveedor no encontrado." });
            }

            proveedor.Activo = false;
            await _context.SaveChangesAsync();

            return Ok(new { message = "Proveedor desactivado exitosamente." });
        }
    }
}

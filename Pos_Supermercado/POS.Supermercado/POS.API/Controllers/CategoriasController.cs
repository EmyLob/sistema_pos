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
    public class CategoriasController : ControllerBase
    {
        private readonly PosDbContext _context;

        public CategoriasController(PosDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Categoria>>> GetCategorias()
        {
            return await _context.Categorias
                .Include(c => c.Impuesto)
                .Where(c => c.Activo == true)
                .ToListAsync();
        }

        [HttpGet("all")]
        public async Task<ActionResult<IEnumerable<Categoria>>> GetAllCategorias()
        {
            return await _context.Categorias
                .Include(c => c.Impuesto)
                .ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Categoria>> GetCategoria(int id)
        {
            var categoria = await _context.Categorias
                .Include(c => c.Impuesto)
                .FirstOrDefaultAsync(c => c.Id == id);

            if (categoria == null)
            {
                return NotFound(new { message = "Categoría no encontrada." });
            }

            return categoria;
        }

        [HttpPost]
        [Authorize(Roles = "admin,supervisor")]
        public async Task<ActionResult<Categoria>> CreateCategoria([FromBody] Categoria categoria)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            categoria.CreadoEn = DateTime.Now;
            categoria.Activo = true;

            _context.Categorias.Add(categoria);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetCategoria), new { id = categoria.Id }, categoria);
        }

        [HttpPut("{id}")]
        [Authorize(Roles = "admin,supervisor")]
        public async Task<IActionResult> UpdateCategoria(int id, [FromBody] Categoria categoria)
        {
            if (id != categoria.Id)
            {
                return BadRequest(new { message = "ID de categoría no coincide." });
            }

            var existe = await _context.Categorias.AnyAsync(c => c.Id == id);
            if (!existe)
            {
                return NotFound(new { message = "Categoría no encontrada." });
            }

            _context.Entry(categoria).State = EntityState.Modified;
            _context.Entry(categoria).Property(c => c.CreadoEn).IsModified = false;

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
        public async Task<IActionResult> DeleteCategoria(int id)
        {
            var categoria = await _context.Categorias.FindAsync(id);
            if (categoria == null)
            {
                return NotFound(new { message = "Categoría no encontrada." });
            }

            // Hacemos borrado lógico para preservar histórico de ventas e inventario
            categoria.Activo = false;
            await _context.SaveChangesAsync();

            return Ok(new { message = "Categoría desactivada exitosamente." });
        }
    }
}

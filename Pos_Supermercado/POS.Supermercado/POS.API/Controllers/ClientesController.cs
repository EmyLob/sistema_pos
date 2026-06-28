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
    public class ClientesController : ControllerBase
    {
        private readonly PosDbContext _context;

        public ClientesController(PosDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Cliente>>> GetClientes()
        {
            return await _context.Clientes
                .Where(c => c.Activo == true)
                .ToListAsync();
        }

        [HttpGet("all")]
        public async Task<ActionResult<IEnumerable<Cliente>>> GetAllClientes()
        {
            return await _context.Clientes.ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Cliente>> GetCliente(int id)
        {
            var cliente = await _context.Clientes.FindAsync(id);

            if (cliente == null)
            {
                return NotFound(new { message = "Cliente no encontrado." });
            }

            return cliente;
        }

        [HttpGet("doc/{numeroDoc}")]
        public async Task<ActionResult<Cliente>> GetClienteByDoc(string numeroDoc)
        {
            var cliente = await _context.Clientes
                .FirstOrDefaultAsync(c => c.NumeroDoc == numeroDoc && c.Activo == true);

            if (cliente == null)
            {
                return NotFound(new { message = "Cliente no encontrado." });
            }

            return cliente;
        }

        [HttpPost]
        public async Task<ActionResult<Cliente>> CreateCliente([FromBody] Cliente cliente)
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            if (!string.IsNullOrEmpty(cliente.NumeroDoc))
            {
                var existe = await _context.Clientes.AnyAsync(c => c.NumeroDoc == cliente.NumeroDoc);
                if (existe)
                {
                    return BadRequest(new { message = "Ya existe un cliente con este número de documento." });
                }
            }

            cliente.CreadoEn = DateTime.Now;
            cliente.Activo = true;

            _context.Clientes.Add(cliente);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetCliente), new { id = cliente.Id }, cliente);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateCliente(int id, [FromBody] Cliente cliente)
        {
            if (id != cliente.Id)
            {
                return BadRequest(new { message = "ID de cliente no coincide." });
            }

            var original = await _context.Clientes.AsNoTracking().FirstOrDefaultAsync(c => c.Id == id);
            if (original == null)
            {
                return NotFound(new { message = "Cliente no encontrado." });
            }

            if (!string.IsNullOrEmpty(cliente.NumeroDoc) && cliente.NumeroDoc != original.NumeroDoc)
            {
                var existe = await _context.Clientes.AnyAsync(c => c.NumeroDoc == cliente.NumeroDoc && c.Id != id);
                if (existe)
                {
                    return BadRequest(new { message = "Ya existe un cliente con este número de documento." });
                }
            }

            _context.Entry(cliente).State = EntityState.Modified;
            _context.Entry(cliente).Property(c => c.CreadoEn).IsModified = false;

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
        [Authorize(Roles = "admin,supervisor")]
        public async Task<IActionResult> DeleteCliente(int id)
        {
            if (id == 1)
            {
                return BadRequest(new { message = "No se puede eliminar al cliente CONSUMIDOR FINAL." });
            }

            var cliente = await _context.Clientes.FindAsync(id);
            if (cliente == null)
            {
                return NotFound(new { message = "Cliente no encontrado." });
            }

            cliente.Activo = false;
            await _context.SaveChangesAsync();

            return Ok(new { message = "Cliente desactivado exitosamente." });
        }
    }
}

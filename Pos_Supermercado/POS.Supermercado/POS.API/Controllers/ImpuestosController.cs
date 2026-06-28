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
    public class ImpuestosController : ControllerBase
    {
        private readonly PosDbContext _context;

        public ImpuestosController(PosDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Impuesto>>> GetImpuestos()
        {
            return await _context.Impuestos
                .Where(i => i.Activo == true)
                .ToListAsync();
        }
    }
}

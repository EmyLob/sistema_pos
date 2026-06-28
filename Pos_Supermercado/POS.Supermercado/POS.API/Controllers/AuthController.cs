using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using POS.API.Data;
using POS.API.Models;

namespace POS.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class AuthController : ControllerBase
    {
        private readonly PosDbContext _context;
        private readonly IConfiguration _configuration;
        private const string JwtKey = "SuperSecretKeyForPOSMiniSupermercadoSystem2026!";

        public AuthController(PosDbContext context, IConfiguration configuration)
        {
            _context = context;
            _configuration = configuration;
        }

        [HttpPost("login")]
        public async Task<IActionResult> Login([FromBody] LoginRequest request)
        {
            if (request == null || string.IsNullOrEmpty(request.Email) || string.IsNullOrEmpty(request.Password))
            {
                return BadRequest(new { message = "Email y contraseña son requeridos." });
            }

            var usuario = await _context.Usuarios
                .FirstOrDefaultAsync(u => u.Email == request.Email && u.Activo == true);

            if (usuario == null)
            {
                return Unauthorized(new { message = "Credenciales incorrectas o usuario inactivo." });
            }

            // Verificar contraseña usando BCrypt
            bool passwordValido = false;
            try
            {
                passwordValido = BCrypt.Net.BCrypt.Verify(request.Password, usuario.PasswordHash);
            }
            catch (Exception)
            {
                // En caso de que sea el hash placeholder que insertamos al inicio
                if (usuario.PasswordHash == "$2a$12$placeholder_cambiar_en_produccion" || usuario.PasswordHash.Contains("placeholder"))
                {
                    passwordValido = (request.Password == "Admin123*");
                }
            }

            // También por si acaso la contraseña inicial es la de BCrypt hash de Admin123*
            if (!passwordValido)
            {
                // BCrypt.Net verification fallback
                passwordValido = BCrypt.Net.BCrypt.Verify(request.Password, usuario.PasswordHash);
            }

            if (!passwordValido)
            {
                return Unauthorized(new { message = "Credenciales incorrectas." });
            }

            // Generar token JWT
            var tokenHandler = new JwtSecurityTokenHandler();
            var key = Encoding.ASCII.GetBytes(JwtKey);
            var tokenDescriptor = new SecurityTokenDescriptor
            {
                Subject = new ClaimsIdentity(new[]
                {
                    new Claim(ClaimTypes.NameIdentifier, usuario.Id.ToString()),
                    new Claim(ClaimTypes.Name, usuario.Nombre),
                    new Claim(ClaimTypes.Email, usuario.Email),
                    new Claim(ClaimTypes.Role, usuario.Rol)
                }),
                Expires = DateTime.UtcNow.AddDays(7),
                SigningCredentials = new SigningCredentials(new SymmetricSecurityKey(key), SecurityAlgorithms.HmacSha256Signature)
            };

            var token = tokenHandler.CreateToken(tokenDescriptor);
            var tokenString = tokenHandler.WriteToken(token);

            return Ok(new
            {
                token = tokenString,
                usuario = new
                {
                    id = usuario.Id,
                    nombre = usuario.Nombre,
                    email = usuario.Email,
                    rol = usuario.Rol
                }
            });
        }

        [HttpPost("register")]
        [Authorize(Roles = "admin")]
        public async Task<IActionResult> Register([FromBody] RegisterRequest request)
        {
            if (request == null || string.IsNullOrEmpty(request.Email) || string.IsNullOrEmpty(request.Password) || string.IsNullOrEmpty(request.Nombre))
            {
                return BadRequest(new { message = "Todos los campos son requeridos." });
            }

            var existe = await _context.Usuarios.AnyAsync(u => u.Email == request.Email);
            if (existe)
            {
                return BadRequest(new { message = "El correo electrónico ya está registrado." });
            }

            // Hashear contraseña
            string hash = BCrypt.Net.BCrypt.HashPassword(request.Password, 12);

            var nuevoUsuario = new Usuario
            {
                Nombre = request.Nombre,
                Email = request.Email,
                PasswordHash = hash,
                Rol = request.Rol,
                Activo = true,
                CreadoEn = DateTime.Now
            };

            _context.Usuarios.Add(nuevoUsuario);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Usuario registrado exitosamente." });
        }

        [HttpGet("me")]
        [Authorize]
        public async Task<IActionResult> GetMe()
        {
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier);
            if (userIdClaim == null) return Unauthorized();

            int userId = int.Parse(userIdClaim.Value);
            var usuario = await _context.Usuarios.FindAsync(userId);

            if (usuario == null || !usuario.Activo)
            {
                return NotFound(new { message = "Usuario no encontrado o inactivo." });
            }

            return Ok(new
            {
                id = usuario.Id,
                nombre = usuario.Nombre,
                email = usuario.Email,
                rol = usuario.Rol
            });
        }
    }

    public class LoginRequest
    {
        public string Email { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
    }

    public class RegisterRequest
    {
        public string Nombre { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
        public string Rol { get; set; } = "cajero"; // admin, cajero, supervisor
    }
}

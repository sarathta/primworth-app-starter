using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using NewFramework_Api.Models.Context;
using NewFramework_Api.Models.Entities;

namespace NewFramework_Api.Controllers
{
    [ApiController]
    public class GeneralController : ControllerBase
    {
        private readonly AppDbContext _db;
        private readonly IConfiguration _config;

        public GeneralController(AppDbContext db, IConfiguration config)
        {
            _db = db;
            _config = config;
        }

        /// <summary>
        /// Same path the login page already posts to. Checks email and password
        /// against mms.app_login and returns the employee code as the signed-in id.
        /// </summary>
        [AllowAnonymous]
        [HttpPost("api/User/Login")]
        public async Task<IActionResult> Login([FromBody] LoginRequest request)
        {
            var email = request.Email?.Trim();
            var password = request.Password ?? string.Empty;
            if (string.IsNullOrEmpty(email) || string.IsNullOrEmpty(password))
                return InvalidLogin();

            var user = await _db.AppLogins
                .AsNoTracking()
                .FirstOrDefaultAsync(x => x.Email.ToLower() == email.ToLower());

            if (user == null || user.Password != password)
                return InvalidLogin();

            if (!user.IsActive)
                return Unauthorized(new { success = false, message = "This account is inactive.", data = (object?)null });

            var permissions = _config.GetSection("Dev:Permissions").Get<string[]>() ?? Array.Empty<string>();
            var token = CreateToken(user);
            var data = new
            {
                token,
                password = token,
                id = user.EmpCode,
                emp_code = user.EmpCode,
                email = user.Email,
                first_name = user.FirstName,
                last_name = user.LastName,
                role_name = permissions.Contains("*") ? "Dev Super Admin" : "Dev User",
                is_super_admin = permissions.Contains("*"),
                permissions = permissions.Select(c => new { permission_code = c }).ToList(),
            };

            return Ok(new { success = true, message = "Login successful.", data });
        }

        private string CreateToken(AppLogin user)
        {
            var jwtKey = _config["Dev:JwtKey"]
                ?? throw new InvalidOperationException("Dev:JwtKey is not configured.");
            var key = new SymmetricSecurityKey(Encoding.ASCII.GetBytes(jwtKey));
            var token = new JwtSecurityToken(
                claims: new[]
                {
                    new Claim(ClaimTypes.NameIdentifier, user.EmpCode),
                    new Claim(ClaimTypes.Name, user.FirstName),
                    new Claim(ClaimTypes.Email, user.Email),
                    new Claim(ClaimTypes.Role, "1"),
                },
                expires: DateTime.UtcNow.AddHours(12),
                signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256Signature));
            return new JwtSecurityTokenHandler().WriteToken(token);
        }

        private UnauthorizedObjectResult InvalidLogin() =>
            Unauthorized(new { success = false, message = "Invalid email or password.", data = (object?)null });
    }

    public class LoginRequest
    {
        public string? Email { get; set; }
        public string? Password { get; set; }
    }
}

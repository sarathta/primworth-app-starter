using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NewFramework_Api.Models.Context;

namespace NewFramework_Api.Controllers.MA
{
    [Route("api/MA/[controller]")]
    [ApiController]
    public class ChatbotController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ChatbotController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet("GetEquipmentList")]
        public async Task<IActionResult> GetEquipmentList()
        {
            var rows = await EquipmentTreeSummaries.LoadAsync(_context);
            var items = rows.Select(row => new
            {
                equipmentId = row.EquipmentId,
                equipmentName = row.EquipmentName,
                revision = row.Revision,
                updatedAt = row.UpdatedAt,
                nodeCount = row.NodeCount
            }).ToList();

            return Ok(new { items });
        }

        [HttpGet("GetEquipment")]
        public async Task<IActionResult> GetEquipment([FromQuery] string equipmentId)
        {
            if (string.IsNullOrWhiteSpace(equipmentId))
            {
                return BadRequest("equipmentId is required.");
            }

            var id = equipmentId.Trim();
            var row = await _context.EquipmentTrees
                .AsNoTracking()
                .FirstOrDefaultAsync(item => item.EquipmentId == id);
            if (row == null)
            {
                return NotFound("Equipment was not found.");
            }

            return Ok(new
            {
                equipmentId = row.EquipmentId,
                equipmentName = row.EquipmentName,
                revision = row.Revision,
                updatedAt = row.UpdatedAt,
                definition = ReadDefinition(row.Definition)
            });
        }

        private static JsonElement ReadDefinition(string? definition)
        {
            using var document = JsonDocument.Parse(string.IsNullOrWhiteSpace(definition) ? """{"nodes":[]}""" : definition);
            return document.RootElement.Clone();
        }
    }
}

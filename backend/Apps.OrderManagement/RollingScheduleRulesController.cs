using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Primworth_API.Services.Permissions;

namespace Primworth_API.OrderManagement;

[ApiController]
[Authorize]
[Route("api/rolling-schedule-rules")]
public sealed class RollingScheduleRulesController : ControllerBase
{
    private readonly RollingScheduleRuleService _rules;

    public RollingScheduleRulesController(RollingScheduleRuleService rules) => _rules = rules;

    [HttpGet]
    [RequiresPermission("ORDM")]
    public async Task<IActionResult> Get(CancellationToken cancellationToken)
    {
        var (name, content) = await _rules.GetAsync(cancellationToken);
        return Ok(new
        {
            key = "rolling-schedule",
            name,
            content = JsonSerializer.Deserialize<JsonElement>(content),
        });
    }

    [HttpPut]
    [RequiresPermission("ORDE")]
    public async Task<IActionResult> Save([FromBody] RollingRuleWrite write, CancellationToken cancellationToken)
    {
        if (write?.Content.ValueKind is not JsonValueKind.Object)
            return BadRequest(new { message = "content" });
        try
        {
            await _rules.SaveAsync(write.Content.GetRawText(), cancellationToken);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        return await Get(cancellationToken);
    }

    public sealed class RollingRuleWrite
    {
        public JsonElement Content { get; set; }
    }
}

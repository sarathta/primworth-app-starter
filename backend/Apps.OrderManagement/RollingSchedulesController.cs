using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Primworth_API.Services.Permissions;

namespace Primworth_API.OrderManagement;

[ApiController]
[Authorize]
[Route("api/rolling-schedules")]
public sealed class RollingSchedulesController : ControllerBase
{
    private readonly RollingScheduleService _schedules;

    public RollingSchedulesController(RollingScheduleService schedules) => _schedules = schedules;

    [HttpGet]
    [RequiresPermission("ORDM")]
    public Task<PageResult<RollingScheduleView>> List([FromQuery] string? status, [FromQuery] string? family, [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken cancellationToken = default)
        => _schedules.SearchAsync(status, family, page, pageSize, cancellationToken);

    [HttpGet("lookups")]
    [RequiresPermission("ORDM")]
    public Task<RollingScheduleLookups> Lookups(CancellationToken cancellationToken)
        => _schedules.LookupsAsync(cancellationToken);

    [HttpGet("recipes")]
    [RequiresPermission("ORDM")]
    public Task<List<ScheduleRecipeOption>> Recipes([FromQuery] long productId, CancellationToken cancellationToken)
        => _schedules.RecipesForProductAsync(productId, cancellationToken);

    [HttpPost("rebuild")]
    [RequiresPermission("ORDM")]
    public Task<RollingRebuildResult> Rebuild(CancellationToken cancellationToken)
        => _schedules.RebuildAsync(cancellationToken);

    [HttpPost]
    [RequiresPermission("ORDC")]
    public async Task<IActionResult> Create([FromBody] RollingScheduleWrite write, CancellationToken cancellationToken)
    {
        var (row, error) = await _schedules.CreateAsync(write, cancellationToken);
        if (error != null) return BadRequest(new { message = error });
        return Ok(row);
    }

    [HttpPut("{id:long}")]
    [RequiresPermission("ORDE")]
    public async Task<IActionResult> Update(long id, [FromBody] RollingScheduleWrite write, CancellationToken cancellationToken)
    {
        var (row, error, missing) = await _schedules.UpdateAsync(id, write, cancellationToken);
        if (missing) return NotFound(new { message = "id" });
        if (error != null) return BadRequest(new { message = error });
        return Ok(row);
    }

    [HttpDelete("{id:long}")]
    [RequiresPermission("ORDR")]
    public async Task<IActionResult> Delete(long id, CancellationToken cancellationToken)
    {
        var removed = await _schedules.DeleteAsync(id, cancellationToken);
        return removed ? Ok(new { success = true }) : NotFound(new { message = "id" });
    }
}

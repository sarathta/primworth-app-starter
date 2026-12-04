using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Primworth_API.Services.Permissions;

namespace Primworth_API.OrderManagement;

[ApiController]
[Authorize]
[Route("api/order-masters")]
public sealed class OrderMastersController : ControllerBase
{
    private readonly OrderMasterService _masters;

    public OrderMastersController(OrderMasterService masters) => _masters = masters;

    [HttpGet("{kind}")]
    [RequiresPermission("ORDM")]
    public async Task<IActionResult> List(string kind, CancellationToken cancellationToken)
    {
        var rows = await _masters.ListAsync(kind, cancellationToken);
        return rows == null ? NotFound(new { message = "kind" }) : Ok(rows);
    }

    [HttpPost("{kind}")]
    [RequiresPermission("ORDC")]
    public async Task<IActionResult> Create(string kind, [FromBody] MasterWrite write, CancellationToken cancellationToken)
    {
        var (row, error) = await _masters.CreateAsync(kind, write, cancellationToken);
        if (error != null) return BadRequest(new { message = error });
        return Ok(row);
    }

    [HttpPut("{kind}/{id:long}")]
    [RequiresPermission("ORDE")]
    public async Task<IActionResult> Update(string kind, long id, [FromBody] MasterWrite write, CancellationToken cancellationToken)
    {
        var (row, error, missing) = await _masters.UpdateAsync(kind, id, write, cancellationToken);
        if (missing) return NotFound(new { message = "id" });
        if (error != null) return BadRequest(new { message = error });
        return Ok(row);
    }

    [HttpDelete("{kind}/{id:long}")]
    [RequiresPermission("ORDR")]
    public async Task<IActionResult> Delete(string kind, long id, CancellationToken cancellationToken)
    {
        var (deleted, missing, error) = await _masters.DeleteAsync(kind, id, cancellationToken);
        if (missing) return NotFound(new { message = "id" });
        if (error != null) return BadRequest(new { message = error });
        return Ok(new { success = deleted });
    }
}

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Primworth_API.Services.Permissions;

namespace Primworth_API.OrderManagement;

[ApiController]
[Authorize]
[Route("api/production-orders")]
public sealed class ProductionOrdersController : ControllerBase
{
    private readonly ProductionOrderService _orders;

    public ProductionOrdersController(ProductionOrderService orders) => _orders = orders;

    [HttpGet]
    [RequiresPermission("ORDM")]
    public Task<PageResult<ProductionOrderView>> List([FromQuery] string? status, [FromQuery] string? family, [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken cancellationToken = default)
        => _orders.SearchProductionOrdersAsync(status, family, page, pageSize, cancellationToken);

    [HttpPost]
    [RequiresPermission("ORDM")]
    public async Task<IActionResult> Create([FromBody] SalesOrderRow row, CancellationToken cancellationToken)
    {
        if (row == null) return BadRequest(new { message = "body" });
        var flag = string.IsNullOrWhiteSpace(row.ActionFlag) ? "C" : row.ActionFlag.Trim().ToUpperInvariant();
        row.ActionFlag = flag;
        if (flag == "C" && string.IsNullOrWhiteSpace(row.ProductionOrderNo))
            return BadRequest(new { message = "PO number is required." });
        var missing = SalesOrderIntakeService.RequiredField(row);
        if (missing != null) return BadRequest(new { message = missing });
        var results = await _orders.ReceiveAsync(row, cancellationToken);
        var result = results[0];
        return result.Success ? Ok(result) : BadRequest(result);
    }

    [HttpGet("{id:long}")]
    [RequiresPermission("ORDM")]
    public async Task<IActionResult> Get(long id, CancellationToken cancellationToken)
    {
        var order = await _orders.GetAsync(id, cancellationToken);
        return order == null ? NotFound(new { message = "id" }) : Ok(order);
    }

    [HttpPut("{id:long}")]
    [RequiresPermission("ORDE")]
    public async Task<IActionResult> Update(long id, [FromBody] ProductionOrderUpdate update, CancellationToken cancellationToken)
    {
        var (order, field, missing) = await _orders.UpdateAsync(id, update, cancellationToken);
        if (missing) return NotFound(new { message = "id" });
        if (field != null) return BadRequest(new { message = field });
        return Ok(order);
    }

    [HttpDelete("{id:long}")]
    [RequiresPermission("ORDR")]
    public async Task<IActionResult> Delete(long id, CancellationToken cancellationToken)
    {
        var (deleted, missing, field) = await _orders.DeleteAsync(id, cancellationToken);
        if (missing) return NotFound(new { message = "id" });
        if (field != null) return BadRequest(new { message = field });
        return Ok(new { success = deleted, message = "Production order deleted." });
    }
}

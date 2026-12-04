using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Primworth_API.Services.Permissions;

namespace Primworth_API.OrderManagement;

[ApiController]
[Authorize]
[Route("api/sales-orders")]
public sealed class SalesOrdersController : ControllerBase
{
    private readonly SalesOrderIntakeService _intake;
    private readonly ProductionOrderService _orders;

    public SalesOrdersController(SalesOrderIntakeService intake, ProductionOrderService orders)
    {
        _intake = intake;
        _orders = orders;
    }

    [HttpGet]
    [RequiresPermission("ORDM")]
    public Task<PageResult<SalesOrderTableRow>> List([FromQuery] string? search, [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken cancellationToken = default)
        => _orders.SearchSalesOrdersAsync(search, page, pageSize, cancellationToken);

    [HttpGet("lookups")]
    [RequiresPermission("ORDM")]
    public Task<OrderLookups> Lookups(CancellationToken cancellationToken)
        => _orders.LookupsAsync(cancellationToken);

    [HttpPost]
    [RequiresPermission("ORDM")]
    public async Task<IActionResult> Receive(CancellationToken cancellationToken)
    {
        using var reader = new StreamReader(Request.Body);
        var raw = await reader.ReadToEndAsync(cancellationToken);
        JsonElement body;
        try { body = JsonSerializer.Deserialize<JsonElement>(string.IsNullOrWhiteSpace(raw) ? "null" : raw); }
        catch (JsonException) { return BadRequest(new { message = "body" }); }

        var rows = SalesOrderRows.FromJson(body, out var errorField);
        if (errorField != null) return BadRequest(new { message = errorField });
        if (rows.Count == 0) return BadRequest(new { message = "body" });

        var results = await _intake.ProcessAsync(rows, cancellationToken);
        var status = results.Any(r => !r.Success) ? StatusCodes.Status400BadRequest : StatusCodes.Status200OK;
        return StatusCode(status, results);
    }

    [HttpPost("upload")]
    [RequiresPermission("ORDM")]
    [RequestSizeLimit(20_000_000)]
    public async Task<IActionResult> Upload(IFormFile? file, CancellationToken cancellationToken)
    {
        if (file == null || file.Length == 0) return BadRequest(new { message = "file" });
        var extension = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (extension is not (".csv" or ".xlsx")) return BadRequest(new { message = "file" });

        List<(SalesOrderRow? Row, string? FieldError)> rows;
        await using (var stream = file.OpenReadStream())
        {
            try { rows = SalesOrderFileParser.Parse(file.FileName, stream); }
            catch (InvalidDataException) { return BadRequest(new { message = "file" }); }
        }
        if (rows.Count == 0) return BadRequest(new { message = "file" });

        var results = await _intake.ProcessAsync(rows, cancellationToken);
        var status = results.Any(r => !r.Success) ? StatusCodes.Status400BadRequest : StatusCodes.Status200OK;
        return StatusCode(status, results);
    }
}

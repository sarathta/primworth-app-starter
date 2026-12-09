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

    [HttpPost("rebuild")]
    [RequiresPermission("ORDM")]
    public Task<RollingRebuildResult> Rebuild(CancellationToken cancellationToken)
        => _schedules.RebuildAsync(cancellationToken);
}

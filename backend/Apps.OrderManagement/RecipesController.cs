using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Primworth_API.Services.Permissions;

namespace Primworth_API.OrderManagement;

[ApiController]
[Authorize]
[Route("api/recipes")]
public sealed class RecipesController : ControllerBase
{
    private readonly RecipeService _recipes;

    public RecipesController(RecipeService recipes) => _recipes = recipes;

    [HttpGet]
    [RequiresPermission("ORDM")]
    public Task<PageResult<RecipeView>> List([FromQuery] string? family, [FromQuery] string? billetGrade, [FromQuery] int page = 1, [FromQuery] int pageSize = 25, CancellationToken cancellationToken = default)
        => _recipes.SearchAsync(family, billetGrade, page, pageSize, cancellationToken);

    [HttpGet("lookups")]
    [RequiresPermission("ORDM")]
    public Task<RecipeLookups> Lookups(CancellationToken cancellationToken)
        => _recipes.LookupsAsync(cancellationToken);

    [HttpGet("{id:long}")]
    [RequiresPermission("ORDM")]
    public async Task<IActionResult> Get(long id, CancellationToken cancellationToken)
    {
        var row = await _recipes.GetAsync(id, cancellationToken);
        return row == null ? NotFound(new { message = "id" }) : Ok(row);
    }

    [HttpPost]
    [RequiresPermission("ORDC")]
    public async Task<IActionResult> Create([FromBody] RecipeWrite write, CancellationToken cancellationToken)
    {
        var (row, error) = await _recipes.CreateAsync(write, cancellationToken);
        if (error != null) return BadRequest(new { message = error });
        return Ok(row);
    }

    [HttpPut("{id:long}")]
    [RequiresPermission("ORDE")]
    public async Task<IActionResult> Update(long id, [FromBody] RecipeWrite write, CancellationToken cancellationToken)
    {
        var (row, error, missing) = await _recipes.UpdateAsync(id, write, cancellationToken);
        if (missing) return NotFound(new { message = "id" });
        if (error != null) return BadRequest(new { message = error });
        return Ok(row);
    }

    [HttpDelete("{id:long}")]
    [RequiresPermission("ORDR")]
    public async Task<IActionResult> Delete(long id, CancellationToken cancellationToken)
    {
        var removed = await _recipes.DeleteAsync(id, cancellationToken);
        return removed ? Ok(new { success = true }) : NotFound(new { message = "id" });
    }
}

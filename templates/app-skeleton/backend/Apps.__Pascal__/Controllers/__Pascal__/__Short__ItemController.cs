using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Primworth_API.IRepository;
using Primworth_API.Models.__Pascal__;
using Primworth_API.Repository.__Pascal__;
using Primworth_API.Services.Permissions;
using Primworth_API.ViewModels;

namespace Primworth_API.Controllers.__Pascal__
{
    /// <summary>
    /// Items of the current tenant. The tenant comes from the schema context (headers, or
    /// ?projectId= / ?subProjectId= to override); failures are real status codes with the
    /// platform envelope in the body; exception text goes to the log, never to the client.
    /// </summary>
    [ApiController]
    [Route("api/__kebab__/items")]
    [Authorize]
    [RequiresPermission("__PERM__M")]
    public class __Short__ItemController : ControllerBase
    {
        private readonly I__Short__ItemRepository _items;
        private readonly I__Short__SchemaContext _schema;
        private readonly ILogger<__Short__ItemController> _logger;

        public __Short__ItemController(I__Short__ItemRepository items, I__Short__SchemaContext schema, ILogger<__Short__ItemController> logger)
        {
            _items = items;
            _schema = schema;
            _logger = logger;
        }

        [HttpGet]
        public Task<IActionResult> GetAll([FromQuery] long? projectId, [FromQuery] long? subProjectId, [FromQuery] bool includeInactive = false)
            => Run(async schema => Ok(Envelope(await _items.GetAllAsync(schema, includeInactive), "Items fetched.")), projectId, subProjectId);

        [HttpGet("{id:long}")]
        public Task<IActionResult> GetById(long id, [FromQuery] long? projectId, [FromQuery] long? subProjectId)
            => Run(async schema =>
            {
                var item = await _items.GetByIdAsync(schema, id);
                return item == null ? NotFound(Envelope<__Short__Item?>(null, "Item not found.")) : Ok(Envelope(item, "Item fetched."));
            }, projectId, subProjectId);

        [HttpPost]
        [RequiresPermission("__PERM__C")]
        public Task<IActionResult> Create([FromBody] __Short__ItemInput input, [FromQuery] long? projectId, [FromQuery] long? subProjectId)
            => Run(async schema =>
            {
                var problem = input.Validate();
                if (problem != null) return BadRequest(Envelope<long?>(null, problem));
                var id = await _items.CreateAsync(schema, input, _schema.CurrentUserId());
                return CreatedAtAction(nameof(GetById), new { id }, Envelope(await _items.GetByIdAsync(schema, id), "Item created."));
            }, projectId, subProjectId);

        [HttpPut("{id:long}")]
        [RequiresPermission("__PERM__E")]
        public Task<IActionResult> Update(long id, [FromBody] __Short__ItemInput input, [FromQuery] long? projectId, [FromQuery] long? subProjectId)
            => Run(async schema =>
            {
                var problem = input.Validate();
                if (problem != null) return BadRequest(Envelope<bool?>(null, problem));
                return await _items.UpdateAsync(schema, id, input, _schema.CurrentUserId())
                    ? Ok(Envelope(await _items.GetByIdAsync(schema, id), "Item updated."))
                    : NotFound(Envelope<bool?>(null, "Item not found."));
            }, projectId, subProjectId);

        [HttpDelete("{id:long}")]
        [RequiresPermission("__PERM__R")]
        public Task<IActionResult> Delete(long id, [FromQuery] long? projectId, [FromQuery] long? subProjectId)
            => Run(async schema => await _items.SoftDeleteAsync(schema, id, _schema.CurrentUserId())
                    ? Ok(Envelope(true, "Item deleted."))
                    : NotFound(Envelope<bool?>(null, "Item not found.")), projectId, subProjectId);

        private async Task<IActionResult> Run(Func<string, Task<IActionResult>> action, long? projectId, long? subProjectId)
        {
            try
            {
                var schema = await _schema.RequireAsync(_schema.ProjectIdOrHeader(projectId), _schema.SubProjectIdOrHeader(subProjectId));
                return await action(schema);
            }
            catch (__Short__NotEnabledException ex) { return NotFound(Envelope<object?>(null, ex.Message)); }
            catch (__Short__DuplicateException ex) { return Conflict(Envelope<object?>(null, ex.Message)); }
            catch (Exception ex)
            {
                _logger.LogError(ex, "__Name__ request failed: {Method} {Path}", Request.Method, Request.Path);
                return StatusCode(StatusCodes.Status500InternalServerError, Envelope<object?>(null, "The request could not be completed. The error has been logged."));
            }
        }

        private static ServiceResponse<T> Envelope<T>(T data, string message) => new() { Data = data, Message = message, Success = data != null };
    }
}

using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Primworth_API.IRepository;
using Primworth_API.Models.RawMaterialPlanner;
using Primworth_API.Repository.RawMaterialPlanner;
using Primworth_API.Services.Permissions;
using Primworth_API.ViewModels;

namespace Primworth_API.Controllers.RawMaterialPlanner
{
    /// <summary>
    /// Raw materials of the current project.
    ///
    /// Two things every RMP controller does the same way:
    ///   - the tenant comes from IRmpSchemaContext (X-Project-Id header, or ?projectId= to override),
    ///   - failures are real HTTP status codes with the platform's ServiceResponse envelope in the
    ///     body. Never 200 with Success=false, never the exception text — that goes to the log.
    /// </summary>
    [ApiController]
    [Route("api/raw-material-planner/raw-materials")]
    [Authorize]
    [RequiresPermission("RMPM")]
    public class RmpRawMaterialController : ControllerBase
    {
        private readonly IRmpRawMaterialRepository _materials;
        private readonly IRmpSchemaContext _schema;
        private readonly ILogger<RmpRawMaterialController> _logger;

        public RmpRawMaterialController(
            IRmpRawMaterialRepository materials,
            IRmpSchemaContext schema,
            ILogger<RmpRawMaterialController> logger)
        {
            _materials = materials;
            _schema = schema;
            _logger = logger;
        }

        /// <summary>GET api/raw-material-planner/raw-materials?categoryId=&amp;includeInactive=</summary>
        [HttpGet]
        public Task<IActionResult> GetAll([FromQuery] long? projectId, [FromQuery] long? categoryId, [FromQuery] bool includeInactive = false)
            => Run(async schema =>
                Ok(Envelope(await _materials.GetAllAsync(schema, categoryId, includeInactive), "Raw materials fetched.")), projectId);

        [HttpGet("{id:long}")]
        public Task<IActionResult> GetById(long id, [FromQuery] long? projectId)
            => Run(async schema =>
            {
                var item = await _materials.GetByIdAsync(schema, id);
                return item == null
                    ? NotFound(Envelope<RmpRawMaterial?>(null, "Raw material not found."))
                    : Ok(Envelope(item, "Raw material fetched."));
            }, projectId);

        [HttpPost]
        [RequiresPermission("RMPC")]
        public Task<IActionResult> Create([FromBody] RmpRawMaterialInput input, [FromQuery] long? projectId)
            => Run(async schema =>
            {
                var problem = input.Validate();
                if (problem != null) return BadRequest(Envelope<long?>(null, problem));

                var id = await _materials.CreateAsync(schema, input, _schema.CurrentUserId());
                var created = await _materials.GetByIdAsync(schema, id);
                return CreatedAtAction(nameof(GetById), new { id }, Envelope(created, "Raw material created."));
            }, projectId);

        [HttpPut("{id:long}")]
        [RequiresPermission("RMPE")]
        public Task<IActionResult> Update(long id, [FromBody] RmpRawMaterialInput input, [FromQuery] long? projectId)
            => Run(async schema =>
            {
                var problem = input.Validate();
                if (problem != null) return BadRequest(Envelope<bool?>(null, problem));

                var updated = await _materials.UpdateAsync(schema, id, input, _schema.CurrentUserId());
                return updated
                    ? Ok(Envelope(await _materials.GetByIdAsync(schema, id), "Raw material updated."))
                    : NotFound(Envelope<bool?>(null, "Raw material not found."));
            }, projectId);

        [HttpDelete("{id:long}")]
        [RequiresPermission("RMPR")]
        public Task<IActionResult> Delete(long id, [FromQuery] long? projectId)
            => Run(async schema =>
            {
                var deleted = await _materials.SoftDeleteAsync(schema, id, _schema.CurrentUserId());
                return deleted
                    ? Ok(Envelope(true, "Raw material deleted."))
                    : NotFound(Envelope<bool?>(null, "Raw material not found."));
            }, projectId);

        // ── shared plumbing ────────────────────────────────────────────────────────────────

        /// <summary>
        /// Resolves the tenant schema, runs the action, and turns the module's known failure
        /// modes into status codes. Anything unexpected is logged and answered with a plain 500.
        /// </summary>
        private async Task<IActionResult> Run(Func<string, Task<IActionResult>> action, long? projectId)
        {
            try
            {
                var schema = await _schema.RequireAsync(_schema.ProjectIdOrHeader(projectId));
                return await action(schema);
            }
            catch (RmpNotEnabledException ex)
            {
                return NotFound(Envelope<object?>(null, ex.Message));
            }
            catch (RmpDuplicateException ex)
            {
                return Conflict(Envelope<object?>(null, ex.Message));
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Raw Material Planner request failed: {Method} {Path}", Request.Method, Request.Path);
                return StatusCode(StatusCodes.Status500InternalServerError,
                    Envelope<object?>(null, "The request could not be completed. The error has been logged."));
            }
        }

        private static ServiceResponse<T> Envelope<T>(T data, string message)
            => new() { Data = data, Message = message, Success = data != null };
    }
}

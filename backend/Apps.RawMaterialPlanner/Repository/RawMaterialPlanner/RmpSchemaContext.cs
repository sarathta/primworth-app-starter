using System.Security.Claims;
using Dapper;
using Microsoft.AspNetCore.Http;
using Primworth_API.IRepository;
using Primworth_API.Queries.RawMaterialPlanner;

namespace Primworth_API.Repository.RawMaterialPlanner
{
    /// <summary>
    /// The one place the module learns which tenant a request is for. Controllers and
    /// repositories never read headers or claims themselves — they ask this.
    /// </summary>
    public interface IRmpSchemaContext
    {
        /// <summary>
        /// The project id for the current request: explicit query value if the caller passed
        /// one, otherwise the X-Project-Id header the platform's API client sends on every call.
        /// </summary>
        long? ProjectIdOrHeader(long? explicitProjectId);

        /// <summary>Project schema if the module is provisioned there; null if not enabled.</summary>
        Task<string?> ResolveAsync(long? projectId);

        /// <summary>As ResolveAsync, but throws a clear message when the module is not enabled.</summary>
        Task<string> RequireAsync(long? projectId);

        /// <summary>
        /// Schema of one of the project's sub-projects. Needed only to validate equipment
        /// references, which live in the sub-project schema (see README).
        /// </summary>
        Task<string?> SubProjectSchemaAsync(long? projectId, long subProjectId);

        long CurrentUserId();
    }

    public class RmpSchemaContext : IRmpSchemaContext
    {
        private readonly DapperContext _context;
        private readonly ISchemaResolverService _schemaResolver;
        private readonly IHttpContextAccessor _httpContextAccessor;

        public RmpSchemaContext(
            DapperContext context,
            ISchemaResolverService schemaResolver,
            IHttpContextAccessor httpContextAccessor)
        {
            _context = context;
            _schemaResolver = schemaResolver;
            _httpContextAccessor = httpContextAccessor;
        }

        public long? ProjectIdOrHeader(long? explicitProjectId)
        {
            if (explicitProjectId is > 0) return explicitProjectId;
            var raw = _httpContextAccessor.HttpContext?.Request.Headers["X-Project-Id"].ToString();
            return long.TryParse(raw, out var id) && id > 0 ? id : null;
        }

        public async Task<string?> ResolveAsync(long? projectId)
        {
            // Project-scoped: no sub-project is involved in resolving the schema.
            if (!projectId.HasValue || projectId.Value <= 0) return null;
            var schema = await _schemaResolver.ResolveSchema(projectId, null);
            if (string.IsNullOrWhiteSpace(schema)) return null;

            using var connection = _context.CreateConnection();
            var provisioned = await connection.ExecuteScalarAsync<int>(
                RmpDdl.ModuleTableExists, new { schemaName = schema });
            return provisioned > 0 ? schema : null;
        }

        public async Task<string> RequireAsync(long? projectId)
            => await ResolveAsync(projectId)
               ?? throw new RmpNotEnabledException("Raw Material Planner is not enabled for this project. Map the application to it first.");

        public Task<string?> SubProjectSchemaAsync(long? projectId, long subProjectId)
            => _schemaResolver.ResolveSubProjectSchema(projectId, subProjectId);

        public long CurrentUserId()
        {
            var raw = _httpContextAccessor.HttpContext?.User.FindFirstValue(ClaimTypes.NameIdentifier);
            return long.TryParse(raw, out var id) ? id : 0;
        }
    }

    /// <summary>Raised when a request names a project the module is not mapped to. Controllers map it to 404.</summary>
    public class RmpNotEnabledException : Exception
    {
        public RmpNotEnabledException(string message) : base(message) { }
    }
}

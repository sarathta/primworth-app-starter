using System.Security.Claims;
using Dapper;
using Microsoft.AspNetCore.Http;
using Primworth_API.IRepository;
using Primworth_API.Queries.__Pascal__;

namespace Primworth_API.Repository.__Pascal__
{
    /// <summary>
    /// The one place __Name__ learns which tenant a request is for. Controllers and repositories
    /// never read headers or claims themselves — they ask this.
    /// </summary>
    public interface I__Short__SchemaContext
    {
        long? ProjectIdOrHeader(long? explicitProjectId);
        long? SubProjectIdOrHeader(long? explicitSubProjectId);

        /// <summary>The tenant schema if the module is provisioned there; null if not enabled.</summary>
        Task<string?> ResolveAsync(long? projectId, long? subProjectId);

        /// <summary>As ResolveAsync, but throws a clear message when the module is not enabled.</summary>
        Task<string> RequireAsync(long? projectId, long? subProjectId);

        long CurrentUserId();
    }

    public class __Short__SchemaContext : I__Short__SchemaContext
    {
        private readonly DapperContext _context;
        private readonly ISchemaResolverService _schemaResolver;
        private readonly IHttpContextAccessor _httpContextAccessor;

        public __Short__SchemaContext(DapperContext context, ISchemaResolverService schemaResolver, IHttpContextAccessor httpContextAccessor)
        {
            _context = context;
            _schemaResolver = schemaResolver;
            _httpContextAccessor = httpContextAccessor;
        }

        public long? ProjectIdOrHeader(long? explicitProjectId) => explicitProjectId is > 0 ? explicitProjectId : Header("X-Project-Id");
        public long? SubProjectIdOrHeader(long? explicitSubProjectId) => explicitSubProjectId is > 0 ? explicitSubProjectId : Header("X-Sub-Project-Id");

        public async Task<string?> ResolveAsync(long? projectId, long? subProjectId)
        {
            if (projectId is not > 0) return null;
            var schema = __Short__Provisioner.Key == null ? null :
                ApplicationScopeTarget.__Scope__ == ApplicationScopeTarget.SubProject
                    ? await _schemaResolver.ResolveSubProjectSchema(projectId, subProjectId)
                    : await _schemaResolver.ResolveSchema(projectId, null);
            if (string.IsNullOrWhiteSpace(schema)) return null;

            using var connection = _context.CreateConnection();
            var provisioned = await connection.ExecuteScalarAsync<int>(__Short__Ddl.ModuleTableExists, new { schemaName = schema });
            return provisioned > 0 ? schema : null;
        }

        public async Task<string> RequireAsync(long? projectId, long? subProjectId)
            => await ResolveAsync(projectId, subProjectId)
               ?? throw new __Short__NotEnabledException("__Name__ is not enabled here. Map the application first.");

        public long CurrentUserId()
        {
            var raw = _httpContextAccessor.HttpContext?.User.FindFirstValue(ClaimTypes.NameIdentifier);
            return long.TryParse(raw, out var id) ? id : 0;
        }

        private long? Header(string name)
        {
            var raw = _httpContextAccessor.HttpContext?.Request.Headers[name].ToString();
            return long.TryParse(raw, out var id) && id > 0 ? id : null;
        }
    }

    /// <summary>Raised when a request names a tenant the module is not mapped to. Controllers answer 404.</summary>
    public class __Short__NotEnabledException : Exception
    {
        public __Short__NotEnabledException(string message) : base(message) { }
    }
}

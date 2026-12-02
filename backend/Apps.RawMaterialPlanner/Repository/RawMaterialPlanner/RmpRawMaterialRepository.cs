using Dapper;
using Npgsql;
using Primworth_API.IRepository;
using Primworth_API.Models.RawMaterialPlanner;
using Primworth_API.Queries.RawMaterialPlanner;

namespace Primworth_API.Repository.RawMaterialPlanner
{
    public class RmpRawMaterialRepository : IRmpRawMaterialRepository
    {
        private const string UniqueViolation = "23505";
        private readonly DapperContext _context;

        public RmpRawMaterialRepository(DapperContext context) => _context = context;

        public async Task<IEnumerable<RmpRawMaterial>> GetAllAsync(string schema, long? categoryId, bool includeInactive)
        {
            using var connection = _context.CreateConnection();
            return await connection.QueryAsync<RmpRawMaterial>(
                Sql(RmpRawMaterialQueries.GetAll, schema),
                new { category_id = categoryId, include_inactive = includeInactive });
        }

        public async Task<RmpRawMaterial?> GetByIdAsync(string schema, long id)
        {
            using var connection = _context.CreateConnection();
            return await connection.QueryFirstOrDefaultAsync<RmpRawMaterial>(
                Sql(RmpRawMaterialQueries.GetById, schema), new { id });
        }

        public async Task<long> CreateAsync(string schema, RmpRawMaterialInput input, long userId)
        {
            using var connection = _context.CreateConnection();
            try
            {
                return await connection.ExecuteScalarAsync<long>(
                    Sql(RmpRawMaterialQueries.Insert, schema), Param(input, userId));
            }
            catch (PostgresException ex) when (ex.SqlState == UniqueViolation)
            {
                throw new RmpDuplicateException($"A raw material with code '{input.code}' already exists.");
            }
        }

        public async Task<bool> UpdateAsync(string schema, long id, RmpRawMaterialInput input, long userId)
        {
            using var connection = _context.CreateConnection();
            try
            {
                var rows = await connection.ExecuteAsync(
                    Sql(RmpRawMaterialQueries.Update, schema), Param(input, userId, id));
                return rows > 0;
            }
            catch (PostgresException ex) when (ex.SqlState == UniqueViolation)
            {
                throw new RmpDuplicateException($"A raw material with code '{input.code}' already exists.");
            }
        }

        public async Task<bool> SoftDeleteAsync(string schema, long id, long userId)
        {
            using var connection = _context.CreateConnection();
            var rows = await connection.ExecuteAsync(
                Sql(RmpRawMaterialQueries.SoftDelete, schema), new { id, user_id = userId });
            return rows > 0;
        }

        // The schema name reaches us already validated by the platform's resolver; it is the only
        // thing ever spliced into SQL text.
        private static string Sql(string sql, string schema) => sql.Replace("{schema}", schema);

        private static object Param(RmpRawMaterialInput i, long userId, long? id = null) => new
        {
            id,
            code = i.code.Trim(),
            name = i.name.Trim(),
            i.category_id,
            i.unit_id,
            description = string.IsNullOrWhiteSpace(i.description) ? null : i.description.Trim(),
            i.is_active,
            user_id = userId == 0 ? (long?)null : userId,
        };
    }
}

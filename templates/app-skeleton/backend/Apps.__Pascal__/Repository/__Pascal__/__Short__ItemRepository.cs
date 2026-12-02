using Dapper;
using Npgsql;
using Primworth_API.IRepository;
using Primworth_API.Models.__Pascal__;
using Primworth_API.Queries.__Pascal__;

namespace Primworth_API.Repository.__Pascal__
{
    public class __Short__ItemRepository : I__Short__ItemRepository
    {
        private const string UniqueViolation = "23505";
        private readonly DapperContext _context;

        public __Short__ItemRepository(DapperContext context) => _context = context;

        public async Task<IEnumerable<__Short__Item>> GetAllAsync(string schema, bool includeInactive)
        {
            using var connection = _context.CreateConnection();
            return await connection.QueryAsync<__Short__Item>(Sql(__Short__ItemQueries.GetAll, schema), new { include_inactive = includeInactive });
        }

        public async Task<__Short__Item?> GetByIdAsync(string schema, long id)
        {
            using var connection = _context.CreateConnection();
            return await connection.QueryFirstOrDefaultAsync<__Short__Item>(Sql(__Short__ItemQueries.GetById, schema), new { id });
        }

        public async Task<long> CreateAsync(string schema, __Short__ItemInput input, long userId)
        {
            using var connection = _context.CreateConnection();
            try { return await connection.ExecuteScalarAsync<long>(Sql(__Short__ItemQueries.Insert, schema), Param(input, userId)); }
            catch (PostgresException ex) when (ex.SqlState == UniqueViolation)
            { throw new __Short__DuplicateException($"An item with code '{input.code}' already exists."); }
        }

        public async Task<bool> UpdateAsync(string schema, long id, __Short__ItemInput input, long userId)
        {
            using var connection = _context.CreateConnection();
            try { return await connection.ExecuteAsync(Sql(__Short__ItemQueries.Update, schema), Param(input, userId, id)) > 0; }
            catch (PostgresException ex) when (ex.SqlState == UniqueViolation)
            { throw new __Short__DuplicateException($"An item with code '{input.code}' already exists."); }
        }

        public async Task<bool> SoftDeleteAsync(string schema, long id, long userId)
        {
            using var connection = _context.CreateConnection();
            return await connection.ExecuteAsync(Sql(__Short__ItemQueries.SoftDelete, schema), new { id, user_id = userId }) > 0;
        }

        private static string Sql(string sql, string schema) => sql.Replace("{schema}", schema);

        private static object Param(__Short__ItemInput i, long userId, long? id = null) => new
        {
            id,
            code = i.code.Trim(),
            name = i.name.Trim(),
            description = string.IsNullOrWhiteSpace(i.description) ? null : i.description.Trim(),
            i.is_active,
            user_id = userId == 0 ? (long?)null : userId,
        };
    }
}

using Primworth_API.Models.RawMaterialPlanner;

namespace Primworth_API.IRepository
{
    /// <summary>
    /// Raw-material persistence. Every method takes the already-resolved project schema; the
    /// repository never decides which tenant it is talking to.
    /// </summary>
    public interface IRmpRawMaterialRepository
    {
        Task<IEnumerable<RmpRawMaterial>> GetAllAsync(string schema, long? categoryId, bool includeInactive);
        Task<RmpRawMaterial?> GetByIdAsync(string schema, long id);
        Task<long> CreateAsync(string schema, RmpRawMaterialInput input, long userId);
        Task<bool> UpdateAsync(string schema, long id, RmpRawMaterialInput input, long userId);
        Task<bool> SoftDeleteAsync(string schema, long id, long userId);
    }
}

using Primworth_API.Models.__Pascal__;

namespace Primworth_API.IRepository
{
    /// <summary>Item persistence. Every method takes the already-resolved tenant schema.</summary>
    public interface I__Short__ItemRepository
    {
        Task<IEnumerable<__Short__Item>> GetAllAsync(string schema, bool includeInactive);
        Task<__Short__Item?> GetByIdAsync(string schema, long id);
        Task<long> CreateAsync(string schema, __Short__ItemInput input, long userId);
        Task<bool> UpdateAsync(string schema, long id, __Short__ItemInput input, long userId);
        Task<bool> SoftDeleteAsync(string schema, long id, long userId);
    }
}

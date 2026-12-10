using Microsoft.EntityFrameworkCore;
using Npgsql;
using Primworth_API.OrderManagement.Data;

namespace Primworth_API.OrderManagement.Rolling;

public interface IRecipeAttacher
{
    Task Attach(long rollingScheduleId, CancellationToken cancellationToken);
}

public sealed class RecipeAttacher : IRecipeAttacher
{
    private readonly OrderManagementDbContext _db;

    public RecipeAttacher(OrderManagementDbContext db) => _db = db;

    public async Task Attach(long rollingScheduleId, CancellationToken cancellationToken)
    {
        var schedule = await _db.RollingSchedules.FirstOrDefaultAsync(row => row.Id == rollingScheduleId, cancellationToken)
            ?? throw new InvalidOperationException($"Rolling schedule {rollingScheduleId} was not found.");
        if (schedule.RecipeId != null) return;

        var family = await _db.ProductFamilyMasters
            .FirstOrDefaultAsync(row => row.Name == schedule.Family, cancellationToken);
        var recipe = await FindAsync(family?.Id, schedule.BilletGrade, schedule.Family, cancellationToken);
        if (recipe == null)
        {
            var now = DateTimeOffset.UtcNow;
            recipe = new Recipe
            {
                Name = family?.Name ?? schedule.Family,
                ProductFamilyId = family?.Id,
                BilletTypeId = schedule.BilletTypeId,
                BilletGrade = schedule.BilletGrade,
                BdmSetupSpeed = 0,
                TmSetupSpeed = 0,
                IsActive = true,
                CreatedAt = now,
                UpdatedAt = now,
            };
            _db.Recipes.Add(recipe);
            try
            {
                await _db.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateException ex) when (IsUniqueViolation(ex))
            {
                _db.Entry(recipe).State = EntityState.Detached;
                recipe = await FindAsync(family?.Id, schedule.BilletGrade, schedule.Family, cancellationToken);
                if (recipe == null) throw;
            }
        }

        schedule.Recipe = recipe;
        schedule.RecipeId = recipe.Id;
        if (schedule.BdmSetupSpeed == 0) schedule.BdmSetupSpeed = recipe.BdmSetupSpeed;
        if (schedule.TmSetupSpeed == 0) schedule.TmSetupSpeed = recipe.TmSetupSpeed;
        await _db.SaveChangesAsync(cancellationToken);
    }

    private Task<Recipe?> FindAsync(long? productFamilyId, string? billetGrade, string familyName, CancellationToken cancellationToken)
    {
        var query = _db.Recipes.Where(row => row.ProductFamilyId == productFamilyId && row.BilletGrade == billetGrade);
        if (productFamilyId == null)
            query = query.Where(row => row.Name == familyName);
        return query.OrderByDescending(row => row.IsActive).ThenBy(row => row.Id).FirstOrDefaultAsync(cancellationToken);
    }

    private static bool IsUniqueViolation(DbUpdateException exception)
        => exception.InnerException is PostgresException postgres && postgres.SqlState == PostgresErrorCodes.UniqueViolation;
}

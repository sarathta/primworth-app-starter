using Microsoft.EntityFrameworkCore;
using Npgsql;
using Primworth_API.OrderManagement.Data;

namespace Primworth_API.OrderManagement;

public class RecipeView
{
    public long Id { get; set; }
    public string Name { get; set; } = "";
    public string? Family { get; set; }
    public string? BilletGrade { get; set; }
    public string? BilletType { get; set; }
    public decimal BdmSetupSpeed { get; set; }
    public decimal TmSetupSpeed { get; set; }
    public bool IsActive { get; set; }
    public int RollingScheduleCount { get; set; }
}

public sealed class RecipeParameterView
{
    public long Id { get; set; }
    public string Name { get; set; } = "";
    public string? Value { get; set; }
}

public sealed class RecipeDetail : RecipeView
{
    public string? Description { get; set; }
    public long? ProductFamilyId { get; set; }
    public long? BilletTypeId { get; set; }
    public List<RecipeParameterView> Values { get; set; } = new();
}

public sealed class RecipeLookups
{
    public List<MasterRecord> Families { get; set; } = new();
    public List<MasterRecord> BilletTypes { get; set; } = new();
}

public sealed class RecipeWrite
{
    public string? Name { get; set; }
    public string? Description { get; set; }
    public long? ProductFamilyId { get; set; }
    public long? BilletTypeId { get; set; }
    public string? BilletGrade { get; set; }
    public decimal? BdmSetupSpeed { get; set; }
    public decimal? TmSetupSpeed { get; set; }
    public bool? IsActive { get; set; }
}

public sealed class RecipeService
{
    private readonly OrderManagementDbContext _db;

    public RecipeService(OrderManagementDbContext db) => _db = db;

    public async Task<PageResult<RecipeView>> SearchAsync(string? family, string? billetGrade, int page, int pageSize, CancellationToken cancellationToken)
    {
        page = page < 1 ? 1 : page;
        pageSize = pageSize is < 1 or > 100 ? 25 : pageSize;
        var query = _db.Recipes.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(family))
        {
            var term = $"%{family.Trim()}%";
            query = query.Where(recipe =>
                (recipe.ProductFamily != null && EF.Functions.ILike(recipe.ProductFamily.Name, term))
                || (recipe.ProductFamilyId == null && EF.Functions.ILike(recipe.Name, term)));
        }
        if (!string.IsNullOrWhiteSpace(billetGrade))
        {
            var term = $"%{billetGrade.Trim()}%";
            query = query.Where(recipe => recipe.BilletGrade != null && EF.Functions.ILike(recipe.BilletGrade, term));
        }

        var total = await query.CountAsync(cancellationToken);
        var rows = await query
            .OrderBy(recipe => recipe.Name)
            .ThenBy(recipe => recipe.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(recipe => new RecipeView
            {
                Id = recipe.Id,
                Name = recipe.Name,
                Family = recipe.ProductFamily != null ? recipe.ProductFamily.Name : null,
                BilletGrade = recipe.BilletGrade,
                BilletType = recipe.BilletType != null ? recipe.BilletType.Name : null,
                BdmSetupSpeed = recipe.BdmSetupSpeed,
                TmSetupSpeed = recipe.TmSetupSpeed,
                IsActive = recipe.IsActive,
                RollingScheduleCount = recipe.RollingSchedules.Count,
            })
            .ToListAsync(cancellationToken);
        return new PageResult<RecipeView> { Items = rows, Total = total, Page = page, PageSize = pageSize };
    }

    public async Task<RecipeDetail?> GetAsync(long id, CancellationToken cancellationToken)
    {
        var row = await _db.Recipes.AsNoTracking()
            .Where(recipe => recipe.Id == id)
            .Select(recipe => new RecipeDetail
            {
                Id = recipe.Id,
                Name = recipe.Name,
                Description = recipe.Description,
                ProductFamilyId = recipe.ProductFamilyId,
                BilletTypeId = recipe.BilletTypeId,
                Family = recipe.ProductFamily != null ? recipe.ProductFamily.Name : null,
                BilletGrade = recipe.BilletGrade,
                BilletType = recipe.BilletType != null ? recipe.BilletType.Name : null,
                BdmSetupSpeed = recipe.BdmSetupSpeed,
                TmSetupSpeed = recipe.TmSetupSpeed,
                IsActive = recipe.IsActive,
                RollingScheduleCount = recipe.RollingSchedules.Count,
            })
            .FirstOrDefaultAsync(cancellationToken);
        if (row != null) row.Values = new List<RecipeParameterView>();
        return row;
    }

    public async Task<RecipeLookups> LookupsAsync(CancellationToken cancellationToken)
    {
        return new RecipeLookups
        {
            Families = await _db.ProductFamilyMasters.AsNoTracking().OrderBy(row => row.Name).Select(row => new MasterRecord { Id = row.Id, Name = row.Name }).ToListAsync(cancellationToken),
            BilletTypes = await _db.BilletTypes.AsNoTracking().OrderBy(row => row.Name).Select(row => new MasterRecord { Id = row.Id, Name = row.Name }).ToListAsync(cancellationToken),
        };
    }

    public async Task<(RecipeDetail? Row, string? Error)> CreateAsync(RecipeWrite write, CancellationToken cancellationToken)
    {
        var error = await ValidateAsync(write, null, cancellationToken);
        if (error != null) return (null, error);
        var now = DateTimeOffset.UtcNow;
        var recipe = new Recipe { CreatedAt = now };
        Apply(recipe, write, now);
        _db.Recipes.Add(recipe);
        if (!await SaveAsync(cancellationToken)) return (null, "A recipe already exists for this family and billet grade.");
        return (await GetAsync(recipe.Id, cancellationToken), null);
    }

    public async Task<(RecipeDetail? Row, string? Error, bool Missing)> UpdateAsync(long id, RecipeWrite write, CancellationToken cancellationToken)
    {
        var recipe = await _db.Recipes.FirstOrDefaultAsync(row => row.Id == id, cancellationToken);
        if (recipe == null) return (null, null, true);
        var error = await ValidateAsync(write, id, cancellationToken);
        if (error != null) return (null, error, false);
        Apply(recipe, write, DateTimeOffset.UtcNow);
        if (!await SaveAsync(cancellationToken)) return (null, "A recipe already exists for this family and billet grade.", false);
        return (await GetAsync(recipe.Id, cancellationToken), null, false);
    }

    public async Task<bool> DeleteAsync(long id, CancellationToken cancellationToken)
    {
        var recipe = await _db.Recipes.FirstOrDefaultAsync(row => row.Id == id, cancellationToken);
        if (recipe == null) return false;
        _db.Recipes.Remove(recipe);
        await _db.SaveChangesAsync(cancellationToken);
        return true;
    }

    private async Task<string?> ValidateAsync(RecipeWrite write, long? id, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(write.Name)) return "Name is required.";
        if (write.BdmSetupSpeed is < 0 || write.TmSetupSpeed is < 0) return "Speeds cannot be negative.";
        if (write.ProductFamilyId is long familyId && !await _db.ProductFamilyMasters.AnyAsync(row => row.Id == familyId, cancellationToken))
            return "Family was not found.";
        if (write.BilletTypeId is long typeId && !await _db.BilletTypes.AnyAsync(row => row.Id == typeId, cancellationToken))
            return "Billet type was not found.";
        var grade = string.IsNullOrWhiteSpace(write.BilletGrade) ? null : write.BilletGrade.Trim();
        if (write.ProductFamilyId is long productFamilyId && grade != null)
        {
            var taken = _db.Recipes.Where(row => row.ProductFamilyId == productFamilyId && row.BilletGrade == grade);
            if (id is long current) taken = taken.Where(row => row.Id != current);
            if (await taken.AnyAsync(cancellationToken)) return "A recipe already exists for this family and billet grade.";
        }
        return null;
    }

    private static void Apply(Recipe recipe, RecipeWrite write, DateTimeOffset updatedAt)
    {
        recipe.Name = write.Name!.Trim();
        recipe.Description = string.IsNullOrWhiteSpace(write.Description) ? null : write.Description.Trim();
        recipe.ProductFamilyId = write.ProductFamilyId;
        recipe.BilletTypeId = write.BilletTypeId;
        recipe.BilletGrade = string.IsNullOrWhiteSpace(write.BilletGrade) ? null : write.BilletGrade.Trim();
        recipe.BdmSetupSpeed = write.BdmSetupSpeed ?? 0;
        recipe.TmSetupSpeed = write.TmSetupSpeed ?? 0;
        recipe.IsActive = write.IsActive ?? true;
        recipe.UpdatedAt = updatedAt;
    }

    private async Task<bool> SaveAsync(CancellationToken cancellationToken)
    {
        try
        {
            await _db.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException postgres && postgres.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            foreach (var entry in _db.ChangeTracker.Entries<Recipe>().Where(entry => entry.State is EntityState.Added or EntityState.Modified))
                entry.State = EntityState.Detached;
            return false;
        }
    }
}

using Microsoft.EntityFrameworkCore;
using Primworth_API.OrderManagement.Data;
using Primworth_API.OrderManagement.Rolling;

namespace Primworth_API.OrderManagement;

public sealed class RollingScheduleService
{
    private readonly OrderManagementDbContext _db;
    private readonly IRollingScheduleEngine _rolling;
    private readonly IRecipeAttacher _recipes;

    public RollingScheduleService(OrderManagementDbContext db, IRollingScheduleEngine rolling, IRecipeAttacher recipes)
    {
        _db = db;
        _rolling = rolling;
        _recipes = recipes;
    }

    public async Task<PageResult<RollingScheduleView>> SearchAsync(string? status, string? family, int page, int pageSize, CancellationToken cancellationToken)
    {
        page = page < 1 ? 1 : page;
        pageSize = pageSize is < 1 or > 100 ? 25 : pageSize;
        var query = _db.RollingSchedules.AsNoTracking().AsQueryable();
        if (ProductionOrderService.TryStatus(status, out var statusCode))
            query = query.Where(schedule => schedule.Status == statusCode);
        if (!string.IsNullOrWhiteSpace(family))
        {
            var term = $"%{family.Trim()}%";
            query = query.Where(schedule => EF.Functions.ILike(schedule.Family, term));
        }

        var total = await query.CountAsync(cancellationToken);
        var rows = await query
            .OrderBy(schedule => schedule.SequenceNumber)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(schedule => new RollingScheduleView
            {
                Id = schedule.Id,
                SequenceNumber = schedule.SequenceNumber,
                Family = schedule.Family,
                ProductId = schedule.ProductId,
                BilletType = schedule.BilletType != null ? schedule.BilletType.Name : null,
                BilletTypeId = schedule.BilletTypeId,
                BilletGrade = schedule.BilletGrade,
                RecipeId = schedule.RecipeId,
                RecipeName = schedule.Recipe != null ? schedule.Recipe.Name : null,
                BdmSetupSpeed = schedule.BdmSetupSpeed,
                TmSetupSpeed = schedule.TmSetupSpeed,
                Tonnage = schedule.Tonnage,
                PlannedBilletCount = schedule.PlannedBilletCount,
                NoOfPo = schedule.NoOfPo,
                StatusCode = schedule.Status,
                StartTime = schedule.StartTime,
                EndTime = schedule.EndTime,
                Orders = schedule.Orders
                    .OrderBy(order => order.ProductionOrder.SequenceNumber)
                    .Select(order => new RollingScheduleOrderView
                    {
                        ProductionOrderNo = order.ProductionOrder.ProductionOrderNo,
                        SalesOrderNo = order.ProductionOrder.So,
                        LineItemNo = order.ProductionOrder.LineItemNo,
                        PlannedTonnage = order.ProductionOrder.PlannedTonnage,
                    })
                    .ToList(),
            })
            .ToListAsync(cancellationToken);
        foreach (var row in rows) row.Status = ProductionOrderService.StatusName(row.StatusCode);
        return new PageResult<RollingScheduleView> { Items = rows, Total = total, Page = page, PageSize = pageSize };
    }

    public async Task<RollingRebuildResult> RebuildAsync(CancellationToken cancellationToken)
    {
        var ids = await _db.ProductionOrders.AsNoTracking()
            .Where(order => order.Status <= (int)ProductionOrderStatus.InProgress && order.RollingScheduleId == null)
            .OrderBy(order => order.SequenceNumber)
            .Select(order => order.Id)
            .ToListAsync(cancellationToken);

        var result = new RollingRebuildResult();
        foreach (var id in ids)
        {
            var assignment = await _rolling.Assign(id, 0, 0, allowCreate: true, cancellationToken);
            if (assignment == RollingAssignment.Joined) result.Joined += 1;
            else if (assignment == RollingAssignment.Created) result.Created += 1;
        }

        var missingRecipes = await _db.RollingSchedules
            .Where(schedule => schedule.Status <= (int)ProductionOrderStatus.InProgress && schedule.RecipeId == null)
            .Select(schedule => schedule.Id)
            .ToListAsync(cancellationToken);
        foreach (var scheduleId in missingRecipes)
            await _recipes.Attach(scheduleId, cancellationToken);
        return result;
    }

    public async Task<RollingScheduleLookups> LookupsAsync(CancellationToken cancellationToken)
    {
        var products = await _db.Products.AsNoTracking()
            .OrderBy(product => product.Name)
            .ThenBy(product => product.Id)
            .Select(product => new ScheduleProductOption
            {
                Id = product.Id,
                Name = product.Name,
                FamilyId = product.ProductFamilyId,
                Family = product.ProductFamily.Name,
                Grade = product.Grade,
            })
            .ToListAsync(cancellationToken);
        var grades = await _db.Grades.AsNoTracking()
            .OrderBy(grade => grade.Name)
            .Select(grade => new MasterRecord { Id = grade.Id, Name = grade.Name })
            .ToListAsync(cancellationToken);
        var billets = await _db.BilletTypes.AsNoTracking()
            .OrderBy(billet => billet.Name)
            .Select(billet => new MasterRecord { Id = billet.Id, Name = billet.Name })
            .ToListAsync(cancellationToken);
        return new RollingScheduleLookups { Products = products, Grades = grades, Billets = billets };
    }

    public async Task<List<ScheduleRecipeOption>> RecipesForProductAsync(long productId, CancellationToken cancellationToken)
    {
        var familyId = await _db.Products.AsNoTracking()
            .Where(product => product.Id == productId)
            .Select(product => (long?)product.ProductFamilyId)
            .FirstOrDefaultAsync(cancellationToken);
        if (familyId == null) return new List<ScheduleRecipeOption>();
        return await _db.Recipes.AsNoTracking()
            .Where(recipe => recipe.IsActive && recipe.ProductFamilyId == familyId)
            .OrderBy(recipe => recipe.Name)
            .ThenBy(recipe => recipe.Id)
            .Select(recipe => new ScheduleRecipeOption { Id = recipe.Id, Name = recipe.Name })
            .ToListAsync(cancellationToken);
    }

    public async Task<(RollingScheduleView? Row, string? Error)> CreateAsync(RollingScheduleWrite write, CancellationToken cancellationToken)
    {
        var schedule = new RollingSchedule { Status = (int)ProductionOrderStatus.Planning };
        var error = await ApplyAsync(schedule, write, cancellationToken);
        if (error != null) return (null, error);
        var next = await _db.RollingSchedules.MaxAsync(row => (int?)row.SequenceNumber, cancellationToken) ?? 0;
        schedule.SequenceNumber = next + 1;
        _db.RollingSchedules.Add(schedule);
        await _db.SaveChangesAsync(cancellationToken);
        return (await FindViewAsync(schedule.Id, cancellationToken), null);
    }

    public async Task<(RollingScheduleView? Row, string? Error, bool Missing)> UpdateAsync(long id, RollingScheduleWrite write, CancellationToken cancellationToken)
    {
        var schedule = await _db.RollingSchedules.FirstOrDefaultAsync(row => row.Id == id, cancellationToken);
        if (schedule == null) return (null, null, true);
        var error = await ApplyAsync(schedule, write, cancellationToken);
        if (error != null) return (null, error, false);
        await _db.SaveChangesAsync(cancellationToken);
        return (await FindViewAsync(schedule.Id, cancellationToken), null, false);
    }

    public async Task<bool> DeleteAsync(long id, CancellationToken cancellationToken)
    {
        var schedule = await _db.RollingSchedules.FirstOrDefaultAsync(row => row.Id == id, cancellationToken);
        if (schedule == null) return false;
        _db.RollingSchedules.Remove(schedule);
        await _db.SaveChangesAsync(cancellationToken);
        return true;
    }

    private async Task<string?> ApplyAsync(RollingSchedule schedule, RollingScheduleWrite write, CancellationToken cancellationToken)
    {
        if (write.ProductId is not long productId)
            return "Product is required.";
        var product = await _db.Products.Include(row => row.ProductFamily)
            .FirstOrDefaultAsync(row => row.Id == productId, cancellationToken);
        if (product == null) return "Product was not found.";

        var grade = string.IsNullOrWhiteSpace(write.Grade) ? null : write.Grade.Trim();
        if (grade != null && !await _db.Grades.AnyAsync(row => row.Name == grade, cancellationToken))
            return "Grade was not found.";

        if (write.BilletTypeId is long billetTypeId && !await _db.BilletTypes.AnyAsync(row => row.Id == billetTypeId, cancellationToken))
            return "Billet was not found.";

        if (write.RecipeId is long recipeId)
        {
            var recipe = await _db.Recipes.FirstOrDefaultAsync(row => row.Id == recipeId && row.IsActive, cancellationToken);
            if (recipe == null) return "Recipe was not found.";
            if (recipe.ProductFamilyId != product.ProductFamilyId)
                return "Recipe is not available for this product.";
        }

        var bdm = write.BdmSetupSpeed ?? 0;
        var tm = write.TmSetupSpeed ?? 0;
        var tonnage = write.Tonnage ?? 0;
        if (bdm < 0 || tm < 0 || tonnage < 0)
            return "Speed and tonnage cannot be negative.";

        schedule.ProductId = product.Id;
        schedule.Family = product.ProductFamily.Name;
        schedule.BilletGrade = grade;
        schedule.BilletTypeId = write.BilletTypeId;
        schedule.RecipeId = write.RecipeId;
        schedule.BdmSetupSpeed = bdm;
        schedule.TmSetupSpeed = tm;
        schedule.Tonnage = tonnage;
        return null;
    }

    private async Task<RollingScheduleView?> FindViewAsync(long id, CancellationToken cancellationToken)
    {
        var row = await _db.RollingSchedules.AsNoTracking()
            .Where(schedule => schedule.Id == id)
            .Select(schedule => new RollingScheduleView
            {
                Id = schedule.Id,
                SequenceNumber = schedule.SequenceNumber,
                Family = schedule.Family,
                ProductId = schedule.ProductId,
                BilletType = schedule.BilletType != null ? schedule.BilletType.Name : null,
                BilletTypeId = schedule.BilletTypeId,
                BilletGrade = schedule.BilletGrade,
                RecipeId = schedule.RecipeId,
                RecipeName = schedule.Recipe != null ? schedule.Recipe.Name : null,
                BdmSetupSpeed = schedule.BdmSetupSpeed,
                TmSetupSpeed = schedule.TmSetupSpeed,
                Tonnage = schedule.Tonnage,
                PlannedBilletCount = schedule.PlannedBilletCount,
                NoOfPo = schedule.NoOfPo,
                StatusCode = schedule.Status,
                StartTime = schedule.StartTime,
                EndTime = schedule.EndTime,
            })
            .FirstOrDefaultAsync(cancellationToken);
        if (row != null) row.Status = ProductionOrderService.StatusName(row.StatusCode);
        return row;
    }
}

public sealed class RollingScheduleLookups
{
    public List<ScheduleProductOption> Products { get; set; } = new();
    public List<MasterRecord> Grades { get; set; } = new();
    public List<MasterRecord> Billets { get; set; } = new();
}

public sealed class ScheduleProductOption
{
    public long Id { get; set; }
    public string Name { get; set; } = "";
    public long FamilyId { get; set; }
    public string Family { get; set; } = "";
    public string? Grade { get; set; }
}

public sealed class ScheduleRecipeOption
{
    public long Id { get; set; }
    public string Name { get; set; } = "";
}

public sealed class RollingScheduleWrite
{
    public long? ProductId { get; set; }
    public string? Grade { get; set; }
    public long? BilletTypeId { get; set; }
    public long? RecipeId { get; set; }
    public decimal? BdmSetupSpeed { get; set; }
    public decimal? TmSetupSpeed { get; set; }
    public decimal? Tonnage { get; set; }
}

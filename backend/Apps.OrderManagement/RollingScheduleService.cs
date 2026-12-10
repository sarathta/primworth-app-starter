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
                BilletType = schedule.BilletType != null ? schedule.BilletType.Name : null,
                BilletGrade = schedule.BilletGrade,
                RecipeId = schedule.RecipeId,
                RecipeName = schedule.Recipe != null ? schedule.Recipe.Name : null,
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
}

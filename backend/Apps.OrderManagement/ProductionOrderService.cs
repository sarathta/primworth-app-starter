using Microsoft.EntityFrameworkCore;
using Primworth_API.OrderManagement.Data;
using Primworth_API.OrderManagement.Rolling;

namespace Primworth_API.OrderManagement;

public sealed class ProductionOrderService
{
    private readonly OrderManagementDbContext _db;
    private readonly SalesOrderIntakeService _intake;
    private readonly IRollingScheduleEngine _rolling;

    public ProductionOrderService(OrderManagementDbContext db, SalesOrderIntakeService intake, IRollingScheduleEngine rolling)
    {
        _db = db;
        _intake = intake;
        _rolling = rolling;
    }

    public async Task<OrderLookups> LookupsAsync(CancellationToken cancellationToken)
    {
        var sales = await _db.SalesOrders.AsNoTracking()
            .Select(s => new { s.SalesOrderNo, s.Customer })
            .ToListAsync(cancellationToken);
        var lines = await _db.SalesOrderLines.AsNoTracking()
            .Select(l => new { l.Family, l.Grade, l.Size, l.MaterialCode, l.Standard, l.BilletCode, l.RollMode })
            .ToListAsync(cancellationToken);
        var products = await _db.Products.AsNoTracking()
            .Select(p => new { Family = p.ProductFamily.Name, p.Grade, p.MaterialCode })
            .ToListAsync(cancellationToken);
        var billets = await _db.BilletCodes.AsNoTracking()
            .Select(b => b.MaterialCode)
            .ToListAsync(cancellationToken);
        var customers = await _db.Customers.AsNoTracking().Select(c => c.Name).ToListAsync(cancellationToken);
        var families = await _db.ProductFamilyMasters.AsNoTracking().Select(f => f.Name).ToListAsync(cancellationToken);
        var grades = await _db.Grades.AsNoTracking().Select(g => g.Name).ToListAsync(cancellationToken);
        var sizes = await _db.Sizes.AsNoTracking().Select(s => s.Name).ToListAsync(cancellationToken);
        var rollModes = await _db.RollModes.AsNoTracking().Select(m => m.Code).ToListAsync(cancellationToken);

        return new OrderLookups
        {
            SalesOrderNos = Distinct(sales.Select(s => s.SalesOrderNo)),
            Customers = Distinct(customers.Concat(sales.Select(s => s.Customer))),
            Families = Distinct(families.Concat(lines.Select(l => (string?)l.Family)).Concat(products.Select(p => (string?)p.Family))),
            Grades = Distinct(grades.Concat(lines.Select(l => l.Grade)).Concat(products.Select(p => p.Grade))),
            Sizes = Distinct(sizes.Concat(lines.Select(l => (string?)l.Size))),
            MaterialCodes = Distinct(lines.Select(l => l.MaterialCode).Concat(products.Select(p => p.MaterialCode))),
            Standards = Distinct(lines.Select(l => l.Standard)),
            BilletCodes = Distinct(lines.Select(l => l.BilletCode).Concat(billets.Select(code => (string?)code))),
            RollModes = Distinct(rollModes.Concat(lines.Select(l => l.RollMode)).Append("M").Append("A")),
        };
    }

    public async Task<PageResult<SalesOrderTableRow>> SearchSalesOrdersAsync(string? search, int page, int pageSize, CancellationToken cancellationToken)
    {
        page = page < 1 ? 1 : page;
        pageSize = pageSize is < 1 or > 100 ? 25 : pageSize;
        var query = _db.SalesOrderLines.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = $"%{search.Trim()}%";
            query = query.Where(l =>
                EF.Functions.ILike(l.SalesOrder.SalesOrderNo, term) ||
                (l.SalesOrder.Customer != null && EF.Functions.ILike(l.SalesOrder.Customer, term)) ||
                EF.Functions.ILike(l.Family, term) ||
                (l.Grade != null && EF.Functions.ILike(l.Grade, term)) ||
                EF.Functions.ILike(l.Size, term) ||
                (l.MaterialCode != null && EF.Functions.ILike(l.MaterialCode, term)));
        }

        var total = await query.CountAsync(cancellationToken);
        var rows = await query
            .OrderBy(l => l.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(l => new SalesOrderTableRow
            {
                Id = l.Id,
                SalesOrderNo = l.SalesOrder.SalesOrderNo,
                Customer = l.SalesOrder.Customer,
                LineItemNo = l.LineItemNo,
                MaterialCode = l.MaterialCode,
                Family = l.Family,
                Grade = l.Grade,
                Size = l.Size,
                Wpm = l.Wpm,
                RollMode = l.RollMode,
                CutLength = l.CutLength,
                Tons = l.Tons,
                Status = l.Status,
                ProductionOrderNo = l.ProductionOrder != null ? l.ProductionOrder.ProductionOrderNo : null,
            })
            .ToListAsync(cancellationToken);

        return new PageResult<SalesOrderTableRow> { Items = rows, Total = total, Page = page, PageSize = pageSize };
    }

    public async Task<PageResult<ProductionOrderView>> SearchProductionOrdersAsync(string? status, string? family, int page, int pageSize, CancellationToken cancellationToken)
    {
        page = page < 1 ? 1 : page;
        pageSize = pageSize is < 1 or > 100 ? 25 : pageSize;
        var query = _db.ProductionOrders.AsNoTracking().AsQueryable();
        if (TryStatus(status, out var statusCode))
            query = query.Where(p => p.Status == statusCode);
        if (!string.IsNullOrWhiteSpace(family))
        {
            var term = $"%{family.Trim()}%";
            query = query.Where(p => EF.Functions.ILike(p.Family, term));
        }

        var total = await query.CountAsync(cancellationToken);
        var rows = await query
            .OrderBy(p => p.SequenceNumber)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(p => new ProductionOrderView
            {
                Id = p.Id,
                SequenceNumber = p.SequenceNumber,
                StatusCode = p.Status,
                ProductionOrderNo = p.ProductionOrderNo,
                PlannedTonnage = p.PlannedTonnage,
                So = p.So,
                Customer = p.SalesOrderLine.SalesOrder.Customer,
                LineItemNo = p.LineItemNo,
                MaterialCode = p.MaterialCode,
                Family = p.Family,
                Wpm = p.Wpm,
                RollMode = p.RollMode,
                Size = p.Size,
                ProductGrade = p.ProductGrade,
                CutLength = p.CutLength,
                BilletType = p.BilletType != null ? p.BilletType.Name : null,
                BilletDescription = p.ResolvedBillet != null ? p.ResolvedBillet.Description : null,
                Standard = p.Standard,
                SpecialInstruction = p.SpecialInstruction,
                BilletCode = p.BilletCode,
                PlannedBars = p.PlannedBars,
                PlannedBundles = p.PlannedBundles,
                PlannedBilletCount = p.PlannedBilletCount,
                StartTime = p.StartTime,
                EndTime = p.EndTime,
                RollingScheduleId = p.RollingScheduleId,
                RollingScheduleSequence = p.RollingSchedule != null ? p.RollingSchedule.SequenceNumber : null,
            })
            .ToListAsync(cancellationToken);
        foreach (var item in rows) item.Status = StatusName(item.StatusCode);
        return new PageResult<ProductionOrderView> { Items = rows, Total = total, Page = page, PageSize = pageSize };
    }

    public async Task<ProductionOrderView?> GetAsync(long id, CancellationToken cancellationToken)
    {
        var order = await _db.ProductionOrders.AsNoTracking()
            .Where(p => p.Id == id)
            .Select(p => new ProductionOrderView
            {
                Id = p.Id,
                SequenceNumber = p.SequenceNumber,
                StatusCode = p.Status,
                ProductionOrderNo = p.ProductionOrderNo,
                PlannedTonnage = p.PlannedTonnage,
                So = p.So,
                Customer = p.SalesOrderLine.SalesOrder.Customer,
                LineItemNo = p.LineItemNo,
                MaterialCode = p.MaterialCode,
                Family = p.Family,
                Wpm = p.Wpm,
                RollMode = p.RollMode,
                Size = p.Size,
                ProductGrade = p.ProductGrade,
                CutLength = p.CutLength,
                BilletType = p.BilletType != null ? p.BilletType.Name : null,
                BilletDescription = p.ResolvedBillet != null ? p.ResolvedBillet.Description : null,
                Standard = p.Standard,
                SpecialInstruction = p.SpecialInstruction,
                BilletCode = p.BilletCode,
                PlannedBars = p.PlannedBars,
                PlannedBundles = p.PlannedBundles,
                PlannedBilletCount = p.PlannedBilletCount,
                StartTime = p.StartTime,
                EndTime = p.EndTime,
                RollingScheduleId = p.RollingScheduleId,
                RollingScheduleSequence = p.RollingSchedule != null ? p.RollingSchedule.SequenceNumber : null,
            })
            .FirstOrDefaultAsync(cancellationToken);
        if (order != null) order.Status = StatusName(order.StatusCode);
        return order;
    }

    public Task<List<SalesOrderRowResult>> ReceiveAsync(SalesOrderRow row, CancellationToken cancellationToken)
        => _intake.ProcessAsync([(row, null)], cancellationToken);

    public async Task<(ProductionOrderView? Order, string? FieldError, bool Missing)> UpdateAsync(long id, ProductionOrderUpdate update, CancellationToken cancellationToken)
    {
        var missing = SalesOrderIntakeService.RequiredUpdateField(update);
        if (missing != null) return (null, missing, false);
        var order = await _db.ProductionOrders
            .Include(p => p.SalesOrderLine)
            .ThenInclude(l => l.SalesOrder)
            .FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
        if (order == null) return (null, null, true);
        if (order.Status != (int)ProductionOrderStatus.Planning) return (null, "status", false);
        var placement = await PlaceLineAsync(order, update, cancellationToken);
        if (placement != null) return (null, placement, false);
        var numberError = await ApplyProductionOrderNoAsync(order, update.ProductionOrderNo, cancellationToken);
        if (numberError != null) return (null, numberError, false);
        var previousTonnage = order.PlannedTonnage;
        var previousBillets = order.PlannedBilletCount ?? 0;
        await _intake.ApplyPlanningAsync(order, update, cancellationToken);
        CopyLine(order);
        await _db.SaveChangesAsync(cancellationToken);
        await _rolling.Assign(order.Id, previousTonnage, previousBillets, allowCreate: false, cancellationToken);
        return (await GetAsync(id, cancellationToken), null, false);
    }

    public async Task<(bool Deleted, bool Missing, string? FieldError)> DeleteAsync(long id, CancellationToken cancellationToken)
    {
        var order = await _db.ProductionOrders.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);
        if (order == null) return (false, true, null);
        if (order.Status != (int)ProductionOrderStatus.Planning) return (false, false, "status");
        await _rolling.Unassign(order.Id, cancellationToken);
        _db.ProductionOrders.Remove(order);
        await _db.SaveChangesAsync(cancellationToken);
        return (true, false, null);
    }

    private async Task<string?> PlaceLineAsync(ProductionOrder order, ProductionOrderUpdate update, CancellationToken cancellationToken)
    {
        var line = order.SalesOrderLine;
        var sales = line.SalesOrder;
        var targetNo = string.IsNullOrWhiteSpace(update.SalesOrderNo) ? sales.SalesOrderNo : update.SalesOrderNo.Trim();
        var targetLine = update.LineItemNo ?? line.LineItemNo;
        var target = sales;
        if (!string.Equals(targetNo, sales.SalesOrderNo, StringComparison.Ordinal))
        {
            var existing = await _db.SalesOrders.FirstOrDefaultAsync(item => item.SalesOrderNo == targetNo, cancellationToken);
            if (existing == null)
            {
                var siblings = await _db.SalesOrderLines.CountAsync(item => item.SalesOrderId == sales.Id, cancellationToken);
                if (siblings <= 1)
                    sales.SalesOrderNo = targetNo;
                else
                {
                    target = new SalesOrder { SalesOrderNo = targetNo, CreatedAt = DateTimeOffset.UtcNow, Customer = sales.Customer };
                    _db.SalesOrders.Add(target);
                    line.SalesOrder = target;
                }
            }
            else
            {
                target = existing;
                line.SalesOrder = existing;
            }
        }

        if (update.Customer != null)
            target.Customer = string.IsNullOrWhiteSpace(update.Customer) ? null : update.Customer.Trim();

        if (target.Id != 0)
        {
            var clash = await _db.SalesOrderLines.AnyAsync(
                item => item.SalesOrderId == target.Id && item.LineItemNo == targetLine && item.Id != line.Id,
                cancellationToken);
            if (clash) return "Line item is already used on this sales order.";
        }

        line.LineItemNo = targetLine;
        order.So = targetNo;
        order.LineItemNo = targetLine;
        return null;
    }

    private async Task<string?> ApplyProductionOrderNoAsync(ProductionOrder order, string? productionOrderNo, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(productionOrderNo)) return null;
        var number = productionOrderNo.Trim();
        if (string.Equals(number, order.ProductionOrderNo, StringComparison.Ordinal)) return null;
        var taken = await _db.ProductionOrders.AnyAsync(item => item.ProductionOrderNo == number && item.Id != order.Id, cancellationToken);
        return taken ? "PO number is already used." : SetNumber(order, number);
    }

    private static string? SetNumber(ProductionOrder order, string number)
    {
        order.ProductionOrderNo = number;
        return null;
    }

    private static void CopyLine(ProductionOrder order)
    {
        var line = order.SalesOrderLine;
        line.MaterialCode = order.MaterialCode;
        line.Family = order.Family;
        line.Grade = order.ProductGrade;
        line.Size = order.Size;
        line.Wpm = order.Wpm;
        line.RollMode = order.RollMode;
        line.CutLength = order.CutLength;
        line.Tons = order.PlannedTonnage;
        line.Standard = order.Standard;
        line.SpecialInstruction = order.SpecialInstruction;
        line.BilletCode = order.BilletCode;
        line.LineItemNo = order.LineItemNo;
    }

    private static List<string> Distinct(IEnumerable<string?> values)
        => values
            .Where(value => !string.IsNullOrWhiteSpace(value))
            .Select(value => value!.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(value => value)
            .ToList();

    public static bool TryStatus(string? status, out int code)
    {
        code = 0;
        if (string.IsNullOrWhiteSpace(status)) return false;
        if (int.TryParse(status, out code) && Enum.IsDefined(typeof(ProductionOrderStatus), code)) return true;
        if (Enum.TryParse<ProductionOrderStatus>(status, true, out var named))
        {
            code = (int)named;
            return true;
        }
        return false;
    }

    public static string StatusName(int status)
        => Enum.IsDefined(typeof(ProductionOrderStatus), status)
            ? ((ProductionOrderStatus)status).ToString()
            : status.ToString();
}

using System.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Primworth_API.OrderManagement.Data;
using Primworth_API.OrderManagement.Rolling;

namespace Primworth_API.OrderManagement;

public sealed class SalesOrderIntakeService
{
    private readonly OrderManagementDbContext _db;
    private readonly IRollingScheduleEngine _rolling;
    private readonly ILogger<SalesOrderIntakeService> _logger;

    public SalesOrderIntakeService(OrderManagementDbContext db, IRollingScheduleEngine rolling, ILogger<SalesOrderIntakeService> logger)
    {
        _db = db;
        _rolling = rolling;
        _logger = logger;
    }

    public async Task<List<SalesOrderRowResult>> ProcessAsync(IReadOnlyList<(SalesOrderRow? Row, string? FieldError)> rows, CancellationToken cancellationToken)
    {
        var results = new List<SalesOrderRowResult>();
        foreach (var (row, fieldError) in rows)
        {
            if (fieldError != null || row == null)
            {
                results.Add(Fail(row, fieldError ?? "body"));
                continue;
            }
            var missing = RequiredField(row);
            if (missing != null)
            {
                results.Add(Fail(row, missing));
                continue;
            }
            try
            {
                results.Add(await ApplyAsync(row, cancellationToken));
            }
            catch (Exception ex)
            {
                _db.ChangeTracker.Clear();
                _logger.LogError(ex, "Sales order {SalesOrderNo} line {Line} failed", row.SalesOrderNo, row.LineItemNo);
                results.Add(Fail(row, "The row could not be saved."));
            }
        }
        return results;
    }

    private async Task<SalesOrderRowResult> ApplyAsync(SalesOrderRow row, CancellationToken cancellationToken)
    {
        var flag = string.IsNullOrWhiteSpace(row.ActionFlag) ? "C" : row.ActionFlag.Trim().ToUpperInvariant();
        if (flag is not ("C" or "M" or "D")) return Fail(row, "actionFlag");

        await using var tx = await _db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted, cancellationToken);
        var order = await _db.SalesOrders.FirstOrDefaultAsync(s => s.SalesOrderNo == row.SalesOrderNo, cancellationToken);
        SalesOrderLine? line = null;
        if (order != null)
            line = await _db.SalesOrderLines.FirstOrDefaultAsync(l => l.SalesOrderId == order.Id && l.LineItemNo == row.LineItemNo, cancellationToken);
        ProductionOrder? production = null;
        if (line != null)
            production = await _db.ProductionOrders.FirstOrDefaultAsync(p => p.SalesOrderLineId == line.Id, cancellationToken);

        if (flag == "C" && line != null && !SameRow(order!, line, row))
        {
            var max = await _db.SalesOrderLines.Where(l => l.SalesOrderId == order!.Id).MaxAsync(l => (int?)l.LineItemNo, cancellationToken) ?? 0;
            row.LineItemNo = max + 10;
            line = null;
            production = null;
        }
        else if (flag == "C" && production != null)
        {
            await tx.CommitAsync(cancellationToken);
            return Ok(row, production.ProductionOrderNo, "Production order already exists.");
        }
        if (flag == "D")
        {
            if (production == null) return Fail(row, "No Planning production order exists for this sales order line.");
            if (production.Status > (int)ProductionOrderStatus.Planning)
                return Fail(row, "status is past Planning");
            await _rolling.Unassign(production.Id, cancellationToken);
            _db.ProductionOrders.Remove(production);
            await _db.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
            return Ok(row, production.ProductionOrderNo, "Production order deleted.");
        }
        var previousTonnage = 0m;
        var previousBillets = 0;
        if (flag == "M")
        {
            if (production == null) return Fail(row, "No Planning production order exists for this sales order line.");
            if (production.Status != (int)ProductionOrderStatus.Planning)
                return Fail(row, "status is past Planning");
            previousTonnage = production.PlannedTonnage;
            previousBillets = production.PlannedBilletCount ?? 0;
            var requestedNo = Blank(row.ProductionOrderNo);
            if (requestedNo != null && !string.Equals(requestedNo, production.ProductionOrderNo, StringComparison.Ordinal))
            {
                if (await _db.ProductionOrders.AnyAsync(p => p.ProductionOrderNo == requestedNo && p.Id != production.Id, cancellationToken))
                    return Fail(row, "PO number is already used.");
                production.ProductionOrderNo = requestedNo;
            }
        }

        await EnsureMastersAsync(row, cancellationToken);
        order = UpsertOrder(order, row);
        line = UpsertLine(order, line, row);
        var resolved = await ResolveProductAsync(row, cancellationToken);
        var quantities = WithBillet(Quantities(row, resolved.Product), row, resolved.Billet);
        if (flag == "C")
        {
            await _db.Database.ExecuteSqlInterpolatedAsync($"SELECT pg_advisory_xact_lock({804201L})", cancellationToken);
            var requestedNo = Blank(row.ProductionOrderNo);
            if (requestedNo != null && await _db.ProductionOrders.AnyAsync(p => p.ProductionOrderNo == requestedNo, cancellationToken))
                return Fail(row, "PO number is already used.");
            production = new ProductionOrder
            {
                ProductionOrderNo = requestedNo ?? await NextProductionOrderNoAsync(cancellationToken),
                SequenceNumber = await NextSequenceAsync(cancellationToken),
                Status = (int)ProductionOrderStatus.Planning,
                SalesOrderLine = line,
            };
            _db.ProductionOrders.Add(production);
        }
        CopyPlanning(production!, row, resolved, quantities);
        await _db.SaveChangesAsync(cancellationToken);
        await _rolling.Assign(production!.Id, previousTonnage, previousBillets, allowCreate: flag == "C", cancellationToken);
        await tx.CommitAsync(cancellationToken);
        return Ok(row, production!.ProductionOrderNo, flag == "C" ? "Production order created." : "Production order updated.");
    }

    private SalesOrder UpsertOrder(SalesOrder? order, SalesOrderRow row)
    {
        if (order == null)
        {
            order = new SalesOrder { SalesOrderNo = row.SalesOrderNo!.Trim(), CreatedAt = DateTimeOffset.UtcNow };
            _db.SalesOrders.Add(order);
        }
        order.Customer = Blank(row.Customer);
        order.SoDate = row.SoDate;
        return order;
    }

    private SalesOrderLine UpsertLine(SalesOrder order, SalesOrderLine? line, SalesOrderRow row)
    {
        if (line == null)
        {
            line = new SalesOrderLine { SalesOrder = order, LineItemNo = row.LineItemNo!.Value };
            _db.SalesOrderLines.Add(line);
        }
        line.MaterialCode = Blank(row.MaterialCode);
        line.Family = row.Family!.Trim();
        line.Grade = Blank(row.Grade);
        line.Size = row.Size!.Trim();
        line.Wpm = row.Wpm;
        line.RollMode = Blank(row.RollMode);
        line.CutLength = row.CutLength!.Value;
        line.Tons = row.Tons!.Value;
        line.NoOfBars = row.NoOfBars;
        line.NoOfBundles = row.NoOfBundles;
        line.Standard = Blank(row.Standard);
        line.StartTime = row.StartTime;
        line.EndTime = row.EndTime;
        line.SpecialInstruction = Blank(row.SpecialInstruction);
        line.BilletCode = Blank(row.BilletCode);
        line.ProductId = Blank(row.ProductId);
        line.Status = "Open";
        return line;
    }

    public async Task ApplyPlanningAsync(ProductionOrder production, ProductionOrderUpdate update, CancellationToken cancellationToken)
    {
        var row = new SalesOrderRow
        {
            SalesOrderNo = string.IsNullOrWhiteSpace(update.SalesOrderNo) ? production.So : update.SalesOrderNo.Trim(),
            LineItemNo = update.LineItemNo ?? production.LineItemNo,
            Tons = update.PlannedTonnage,
            MaterialCode = update.MaterialCode,
            Family = update.Family,
            Grade = update.ProductGrade,
            Size = update.Size,
            Wpm = update.Wpm,
            RollMode = update.RollMode,
            CutLength = update.CutLength,
            NoOfBars = update.NoOfBars,
            NoOfBundles = update.NoOfBundles,
            Standard = update.Standard,
            SpecialInstruction = update.SpecialInstruction,
            BilletCode = update.BilletCode,
            StartTime = update.StartTime,
            EndTime = update.EndTime,
        };
        var resolved = await ResolveProductAsync(row, cancellationToken);
        CopyPlanning(production, row, resolved, WithBillet(Quantities(row, resolved.Product), row, resolved.Billet));
    }

    private void CopyPlanning(ProductionOrder production, SalesOrderRow row, ResolvedProduct resolved, PlannedQuantities quantities)
    {
        production.PlannedTonnage = row.Tons!.Value;
        production.So = row.SalesOrderNo!.Trim();
        production.LineItemNo = row.LineItemNo!.Value;
        production.MaterialCode = Blank(row.MaterialCode);
        production.Family = row.Family!.Trim();
        production.ProductGrade = Blank(row.Grade);
        production.Size = row.Size!.Trim();
        production.Wpm = row.Wpm;
        production.RollMode = Blank(row.RollMode);
        production.CutLength = row.CutLength!.Value;
        production.Standard = Blank(row.Standard);
        production.SpecialInstruction = Blank(row.SpecialInstruction);
        production.BilletCode = resolved.BilletText;
        production.OutputProduct = resolved.Product;
        production.ProductFamily = resolved.Family;
        if (resolved.Product.Id != 0) production.OutputProductId = resolved.Product.Id;
        if (resolved.Family.Id != 0) production.ProductFamilyId = resolved.Family.Id;
        production.ResolvedBillet = resolved.Billet;
        production.BilletType = resolved.Billet?.BilletType;
        if (resolved.Billet == null)
        {
            production.BilletCodeId = null;
            production.BilletTypeId = null;
        }
        else
        {
            if (resolved.Billet.Id != 0) production.BilletCodeId = resolved.Billet.Id;
            if (resolved.Billet.BilletTypeId != 0) production.BilletTypeId = resolved.Billet.BilletTypeId;
        }
        production.BilletGrade = resolved.Billet?.Grade;
        production.BilletLength = resolved.Billet?.Length;
        production.PlannedBars = quantities.Bars;
        production.PlannedBundles = quantities.Bundles;
        production.PlannedBilletCount = quantities.BilletCount;
        production.StartTime = row.StartTime;
        production.EndTime = row.EndTime;
        production.ScheduleDate = DateTimeOffset.UtcNow;
    }

    private async Task<ResolvedProduct> ResolveProductAsync(SalesOrderRow row, CancellationToken cancellationToken)
    {
        var familyMaster = await _db.ProductFamilyMasters.FirstOrDefaultAsync(item => item.Name == row.Family!.Trim(), cancellationToken)
            ?? _db.ProductFamilyMasters.Local.FirstOrDefault(item => item.Name == row.Family!.Trim());
        if (familyMaster == null)
        {
            familyMaster = new ProductFamilyMaster { Name = row.Family!.Trim(), Wpm = row.Wpm };
            _db.ProductFamilyMasters.Add(familyMaster);
        }
        else if (row.Wpm is null && familyMaster.Wpm is not null)
            row.Wpm = familyMaster.Wpm;

        Product? product = null;
        if (!string.IsNullOrWhiteSpace(row.MaterialCode))
            product = await _db.Products.Include(p => p.ProductFamily)
                .FirstOrDefaultAsync(p => p.MaterialCode == row.MaterialCode.Trim(), cancellationToken);

        var grade = Blank(row.Grade);
        if (product == null)
        {
            product = await _db.Products.Include(p => p.ProductFamily)
                .FirstOrDefaultAsync(p => p.ProductFamily.Name == row.Family!.Trim()
                    && p.Length == row.CutLength
                    && p.Grade == grade, cancellationToken);
        }

        ProductFamilyMaster family;
        if (product == null)
        {
            var familyName = row.Family!.Trim();
            family = familyMaster
                ?? await _db.ProductFamilyMasters.FirstOrDefaultAsync(f => f.Name == familyName, cancellationToken)
                ?? _db.ProductFamilyMasters.Local.FirstOrDefault(f => f.Name == familyName)
                ?? new ProductFamilyMaster { Name = familyName, Wpm = row.Wpm };
            if (family.Id == 0 && _db.Entry(family).State == EntityState.Detached)
                _db.ProductFamilyMasters.Add(family);

            var weight = row.Wpm is > 0 && row.CutLength is > 0 ? row.Wpm.Value * row.CutLength.Value : (decimal?)null;
            product = new Product
            {
                ProductFamily = family,
                Name = familyName.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? familyName,
                Grade = grade,
                Length = row.CutLength!.Value,
                MaterialCode = Blank(row.MaterialCode),
                Wpm = row.Wpm,
                PiecesPerBundle = 30,
                WeightPerPiece = weight,
            };
            _db.Products.Add(product);
        }
        else family = product.ProductFamily;

        BilletCode? billet = null;
        var billetText = Blank(row.BilletCode);
        if (billetText != null)
        {
            billet = await _db.BilletCodes.Include(b => b.BilletType)
                .FirstOrDefaultAsync(b => b.MaterialCode == billetText, cancellationToken);
            if (billet == null)
            {
                var type = await _db.BilletTypes.FirstOrDefaultAsync(t => t.Name == "DUMMY", cancellationToken)
                    ?? _db.BilletTypes.Local.FirstOrDefault(t => t.Name == "DUMMY")
                    ?? new BilletType { Name = "DUMMY" };
                if (type.Id == 0 && _db.Entry(type).State == EntityState.Detached)
                    _db.BilletTypes.Add(type);
                billet = new BilletCode
                {
                    MaterialCode = billetText,
                    Description = "150x150x6M DUMMY",
                    Length = 6,
                    Grade = "DUMMY",
                    BilletType = type,
                };
                _db.BilletCodes.Add(billet);
            }
        }

        return new ResolvedProduct(product, family, billet, billetText);
    }

    private static PlannedQuantities Quantities(SalesOrderRow row, Product product)
    {
        int? bars = row.NoOfBars;
        if (bars == null && product.WeightPerPiece is > 0)
            bars = Ceil(row.Tons!.Value / (product.WeightPerPiece.Value / 1000m));

        int? bundles = row.NoOfBundles;
        if (bundles == null && product.PiecesPerBundle > 0 && bars is > 0)
            bundles = Ceil(bars.Value / (decimal)product.PiecesPerBundle);

        int? billets = null;
        return new PlannedQuantities(bars, bundles, billets);
    }

    private static PlannedQuantities WithBillet(PlannedQuantities quantities, SalesOrderRow row, BilletCode? billet)
    {
        if (billet?.Weight is not > 0) return quantities;
        return quantities with { BilletCount = Ceil(row.Tons!.Value / billet.Weight.Value) };
    }

    private async Task<string> NextProductionOrderNoAsync(CancellationToken cancellationToken)
    {
        var connection = _db.Database.GetDbConnection();
        if (connection.State != ConnectionState.Open) await connection.OpenAsync(cancellationToken);
        await using var command = connection.CreateCommand();
        command.CommandText = "SELECT nextval('order_management.production_order_seq')";
        command.Transaction = _db.Database.CurrentTransaction?.GetDbTransaction();
        var value = await command.ExecuteScalarAsync(cancellationToken);
        var sequence = Convert.ToInt64(value, System.Globalization.CultureInfo.InvariantCulture);
        var year = DateTime.UtcNow.ToString("yy", System.Globalization.CultureInfo.InvariantCulture);
        return $"PO{year}{sequence:D6}";
    }

    private async Task<int> NextSequenceAsync(CancellationToken cancellationToken)
    {
        var max = await _db.ProductionOrders
            .Where(p => p.Status <= (int)ProductionOrderStatus.InProgress)
            .Select(p => (int?)p.SequenceNumber)
            .MaxAsync(cancellationToken);
        return (max ?? 0) + 1;
    }

    public static string? RequiredField(SalesOrderRow row)
    {
        if (string.IsNullOrWhiteSpace(row.SalesOrderNo)) return "salesOrderNo";
        if (row.LineItemNo is null or < 0) return "lineItemNo";
        if (row.Tons is null or < 0) return "tons";
        if (string.IsNullOrWhiteSpace(row.Family)) return "family";
        if (string.IsNullOrWhiteSpace(row.Size)) return "size";
        if (row.CutLength is null or <= 0) return "cutLength";
        return null;
    }

    public static string? RequiredUpdateField(ProductionOrderUpdate update)
    {
        if (update.PlannedTonnage is null or < 0) return "plannedTonnage";
        if (string.IsNullOrWhiteSpace(update.Family)) return "family";
        if (string.IsNullOrWhiteSpace(update.Size)) return "size";
        if (update.CutLength is null or <= 0) return "cutLength";
        return null;
    }

    private static int Ceil(decimal value)
    {
        var ceiling = Math.Ceiling(value);
        if (ceiling > int.MaxValue) return int.MaxValue;
        if (ceiling < int.MinValue) return int.MinValue;
        return (int)ceiling;
    }

    private async Task EnsureMastersAsync(SalesOrderRow row, CancellationToken cancellationToken)
    {
        await EnsureNameAsync(_db.Customers, row.Customer, name => new Customer { Name = name }, cancellationToken);
        await EnsureNameAsync(_db.Grades, row.Grade, name => new Grade { Name = name }, cancellationToken);
        await EnsureNameAsync(_db.Sizes, row.Size, name => new Size { Name = name }, cancellationToken);
        var roll = Blank(row.RollMode)?.ToUpperInvariant();
        if (roll != null
            && !await _db.RollModes.AnyAsync(mode => mode.Code == roll, cancellationToken)
            && !_db.RollModes.Local.Any(mode => mode.Code == roll))
            _db.RollModes.Add(new RollMode { Code = roll, Name = roll });
    }

    private async Task EnsureNameAsync<T>(DbSet<T> set, string? value, Func<string, T> create, CancellationToken cancellationToken) where T : class
    {
        var name = Blank(value);
        if (name == null) return;
        var parameter = System.Linq.Expressions.Expression.Parameter(typeof(T), "row");
        var property = System.Linq.Expressions.Expression.Property(parameter, nameof(Customer.Name));
        var body = System.Linq.Expressions.Expression.Equal(property, System.Linq.Expressions.Expression.Constant(name));
        var predicate = System.Linq.Expressions.Expression.Lambda<Func<T, bool>>(body, parameter);
        if (await set.AnyAsync(predicate, cancellationToken) || set.Local.Any(predicate.Compile())) return;
        set.Add(create(name));
    }

    private static bool SameRow(SalesOrder order, SalesOrderLine line, SalesOrderRow row)
        => Same(order.Customer, row.Customer)
            && Same(line.Family, row.Family)
            && Same(line.Grade, row.Grade)
            && Same(line.Size, row.Size)
            && line.Tons == row.Tons
            && line.CutLength == row.CutLength
            && Same(line.MaterialCode, row.MaterialCode)
            && line.Wpm == row.Wpm
            && Same(line.RollMode, row.RollMode)
            && Same(line.BilletCode, row.BilletCode)
            && Same(line.Standard, row.Standard)
            && Same(line.SpecialInstruction, row.SpecialInstruction);

    private static bool Same(string? left, string? right)
        => string.Equals((left ?? "").Trim(), (right ?? "").Trim(), StringComparison.OrdinalIgnoreCase);

    private static string? Blank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static SalesOrderRowResult Ok(SalesOrderRow row, string productionOrderNo, string message) => new()
    {
        Success = true,
        Message = message,
        SalesOrderNo = row.SalesOrderNo,
        LineItemNo = row.LineItemNo,
        ProductionOrderNo = productionOrderNo,
    };

    private static SalesOrderRowResult Fail(SalesOrderRow? row, string field) => new()
    {
        Success = false,
        Message = field,
        SalesOrderNo = row?.SalesOrderNo,
        LineItemNo = row?.LineItemNo,
    };

    private sealed record ResolvedProduct(Product Product, ProductFamilyMaster Family, BilletCode? Billet, string? BilletText);
    private sealed record PlannedQuantities(int? Bars, int? Bundles, int? BilletCount);
}

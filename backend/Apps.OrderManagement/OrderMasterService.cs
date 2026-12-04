using Microsoft.EntityFrameworkCore;
using Primworth_API.OrderManagement.Data;

namespace Primworth_API.OrderManagement;

public sealed class MasterRecord
{
    public long Id { get; set; }
    public string Name { get; set; } = "";
    public string? Code { get; set; }
    public decimal? Wpm { get; set; }
}

public sealed class MasterWrite
{
    public string? Name { get; set; }
    public string? Code { get; set; }
    public decimal? Wpm { get; set; }
}

public sealed class OrderMasterService
{
    private readonly OrderManagementDbContext _db;

    public OrderMasterService(OrderManagementDbContext db) => _db = db;

    public async Task<List<MasterRecord>?> ListAsync(string kind, CancellationToken cancellationToken)
    {
        return kind switch
        {
            "customers" => await _db.Customers.AsNoTracking().OrderBy(row => row.Name).Select(row => new MasterRecord { Id = row.Id, Name = row.Name }).ToListAsync(cancellationToken),
            "families" => await _db.ProductFamilyMasters.AsNoTracking().OrderBy(row => row.Name).Select(row => new MasterRecord { Id = row.Id, Name = row.Name, Wpm = row.Wpm }).ToListAsync(cancellationToken),
            "grades" => await _db.Grades.AsNoTracking().OrderBy(row => row.Name).Select(row => new MasterRecord { Id = row.Id, Name = row.Name }).ToListAsync(cancellationToken),
            "sizes" => await _db.Sizes.AsNoTracking().OrderBy(row => row.Name).Select(row => new MasterRecord { Id = row.Id, Name = row.Name }).ToListAsync(cancellationToken),
            "roll-modes" => await _db.RollModes.AsNoTracking().OrderBy(row => row.Code).Select(row => new MasterRecord { Id = row.Id, Name = row.Name, Code = row.Code }).ToListAsync(cancellationToken),
            _ => null,
        };
    }

    public async Task<(MasterRecord? Row, string? Error)> CreateAsync(string kind, MasterWrite write, CancellationToken cancellationToken)
    {
        var error = Validate(kind, write);
        if (error != null) return (null, error);
        switch (kind)
        {
            case "customers":
                if (await _db.Customers.AnyAsync(row => row.Name == write.Name!.Trim(), cancellationToken)) return (null, "name");
                var customer = new Customer { Name = write.Name!.Trim() };
                _db.Customers.Add(customer);
                await _db.SaveChangesAsync(cancellationToken);
                return (new MasterRecord { Id = customer.Id, Name = customer.Name }, null);
            case "families":
                if (await _db.ProductFamilyMasters.AnyAsync(row => row.Name == write.Name!.Trim(), cancellationToken)) return (null, "name");
                var family = new ProductFamilyMaster { Name = write.Name!.Trim(), Wpm = write.Wpm };
                _db.ProductFamilyMasters.Add(family);
                await _db.SaveChangesAsync(cancellationToken);
                return (new MasterRecord { Id = family.Id, Name = family.Name, Wpm = family.Wpm }, null);
            case "grades":
                if (await _db.Grades.AnyAsync(row => row.Name == write.Name!.Trim(), cancellationToken)) return (null, "name");
                var grade = new Grade { Name = write.Name!.Trim() };
                _db.Grades.Add(grade);
                await _db.SaveChangesAsync(cancellationToken);
                return (new MasterRecord { Id = grade.Id, Name = grade.Name }, null);
            case "sizes":
                if (await _db.Sizes.AnyAsync(row => row.Name == write.Name!.Trim(), cancellationToken)) return (null, "name");
                var size = new Size { Name = write.Name!.Trim() };
                _db.Sizes.Add(size);
                await _db.SaveChangesAsync(cancellationToken);
                return (new MasterRecord { Id = size.Id, Name = size.Name }, null);
            case "roll-modes":
                var code = write.Code!.Trim().ToUpperInvariant();
                if (await _db.RollModes.AnyAsync(row => row.Code == code, cancellationToken)) return (null, "code");
                var mode = new RollMode { Code = code, Name = write.Name!.Trim() };
                _db.RollModes.Add(mode);
                await _db.SaveChangesAsync(cancellationToken);
                return (new MasterRecord { Id = mode.Id, Name = mode.Name, Code = mode.Code }, null);
            default:
                return (null, "kind");
        }
    }

    public async Task<(MasterRecord? Row, string? Error, bool Missing)> UpdateAsync(string kind, long id, MasterWrite write, CancellationToken cancellationToken)
    {
        var error = Validate(kind, write);
        if (error != null) return (null, error, false);
        switch (kind)
        {
            case "customers":
                var customer = await _db.Customers.FirstOrDefaultAsync(row => row.Id == id, cancellationToken);
                if (customer == null) return (null, null, true);
                if (await _db.Customers.AnyAsync(row => row.Id != id && row.Name == write.Name!.Trim(), cancellationToken)) return (null, "name", false);
                customer.Name = write.Name!.Trim();
                await _db.SaveChangesAsync(cancellationToken);
                return (new MasterRecord { Id = customer.Id, Name = customer.Name }, null, false);
            case "families":
                var family = await _db.ProductFamilyMasters.FirstOrDefaultAsync(row => row.Id == id, cancellationToken);
                if (family == null) return (null, null, true);
                if (await _db.ProductFamilyMasters.AnyAsync(row => row.Id != id && row.Name == write.Name!.Trim(), cancellationToken)) return (null, "name", false);
                family.Name = write.Name!.Trim();
                family.Wpm = write.Wpm;
                await _db.SaveChangesAsync(cancellationToken);
                return (new MasterRecord { Id = family.Id, Name = family.Name, Wpm = family.Wpm }, null, false);
            case "grades":
                var grade = await _db.Grades.FirstOrDefaultAsync(row => row.Id == id, cancellationToken);
                if (grade == null) return (null, null, true);
                if (await _db.Grades.AnyAsync(row => row.Id != id && row.Name == write.Name!.Trim(), cancellationToken)) return (null, "name", false);
                grade.Name = write.Name!.Trim();
                await _db.SaveChangesAsync(cancellationToken);
                return (new MasterRecord { Id = grade.Id, Name = grade.Name }, null, false);
            case "sizes":
                var size = await _db.Sizes.FirstOrDefaultAsync(row => row.Id == id, cancellationToken);
                if (size == null) return (null, null, true);
                if (await _db.Sizes.AnyAsync(row => row.Id != id && row.Name == write.Name!.Trim(), cancellationToken)) return (null, "name", false);
                size.Name = write.Name!.Trim();
                await _db.SaveChangesAsync(cancellationToken);
                return (new MasterRecord { Id = size.Id, Name = size.Name }, null, false);
            case "roll-modes":
                var mode = await _db.RollModes.FirstOrDefaultAsync(row => row.Id == id, cancellationToken);
                if (mode == null) return (null, null, true);
                var code = write.Code!.Trim().ToUpperInvariant();
                if (await _db.RollModes.AnyAsync(row => row.Id != id && row.Code == code, cancellationToken)) return (null, "code", false);
                mode.Code = code;
                mode.Name = write.Name!.Trim();
                await _db.SaveChangesAsync(cancellationToken);
                return (new MasterRecord { Id = mode.Id, Name = mode.Name, Code = mode.Code }, null, false);
            default:
                return (null, "kind", false);
        }
    }

    public async Task<(bool Deleted, bool Missing, string? Error)> DeleteAsync(string kind, long id, CancellationToken cancellationToken)
    {
        switch (kind)
        {
            case "customers":
                var customer = await _db.Customers.FirstOrDefaultAsync(row => row.Id == id, cancellationToken);
                if (customer == null) return (false, true, null);
                _db.Customers.Remove(customer);
                break;
            case "families":
                var family = await _db.ProductFamilyMasters.FirstOrDefaultAsync(row => row.Id == id, cancellationToken);
                if (family == null) return (false, true, null);
                _db.ProductFamilyMasters.Remove(family);
                break;
            case "grades":
                var grade = await _db.Grades.FirstOrDefaultAsync(row => row.Id == id, cancellationToken);
                if (grade == null) return (false, true, null);
                _db.Grades.Remove(grade);
                break;
            case "sizes":
                var size = await _db.Sizes.FirstOrDefaultAsync(row => row.Id == id, cancellationToken);
                if (size == null) return (false, true, null);
                _db.Sizes.Remove(size);
                break;
            case "roll-modes":
                var mode = await _db.RollModes.FirstOrDefaultAsync(row => row.Id == id, cancellationToken);
                if (mode == null) return (false, true, null);
                _db.RollModes.Remove(mode);
                break;
            default:
                return (false, false, "kind");
        }

        try
        {
            await _db.SaveChangesAsync(cancellationToken);
            return (true, false, null);
        }
        catch (DbUpdateException)
        {
            return (false, false, "in use");
        }
    }

    private static string? Validate(string kind, MasterWrite write)
    {
        if (kind is not ("customers" or "families" or "grades" or "sizes" or "roll-modes")) return "kind";
        if (string.IsNullOrWhiteSpace(write.Name)) return "name";
        if (kind == "roll-modes" && string.IsNullOrWhiteSpace(write.Code)) return "code";
        if (kind == "families" && write.Wpm is < 0) return "wpm";
        return null;
    }
}

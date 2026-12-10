using System.Globalization;
using System.Text.Json;

namespace Primworth_API.OrderManagement;

public sealed class SalesOrderRow
{
    public string? SalesOrderNo { get; set; }
    public int? LineItemNo { get; set; }
    public DateOnly? SoDate { get; set; }
    public string? Customer { get; set; }
    public string? MaterialCode { get; set; }
    public string? Family { get; set; }
    public string? Grade { get; set; }
    public string? Size { get; set; }
    public decimal? Wpm { get; set; }
    public string? RollMode { get; set; }
    public decimal? CutLength { get; set; }
    public decimal? Tons { get; set; }
    public int? NoOfBars { get; set; }
    public int? NoOfBundles { get; set; }
    public string? Standard { get; set; }
    public DateTimeOffset? StartTime { get; set; }
    public DateTimeOffset? EndTime { get; set; }
    public string? SpecialInstruction { get; set; }
    public string? BilletCode { get; set; }
    public string? ProductId { get; set; }
    public string? ActionFlag { get; set; }
    public string? ProductionOrderNo { get; set; }
}

public sealed class SalesOrderRowResult
{
    public bool Success { get; set; }
    public string Message { get; set; } = "";
    public string? SalesOrderNo { get; set; }
    public int? LineItemNo { get; set; }
    public string? ProductionOrderNo { get; set; }
}

public sealed class SalesOrderTableRow
{
    public long Id { get; set; }
    public string SalesOrderNo { get; set; } = "";
    public string? Customer { get; set; }
    public int LineItemNo { get; set; }
    public string? MaterialCode { get; set; }
    public string Family { get; set; } = "";
    public string? Grade { get; set; }
    public string Size { get; set; } = "";
    public decimal? Wpm { get; set; }
    public string? RollMode { get; set; }
    public decimal CutLength { get; set; }
    public decimal Tons { get; set; }
    public string Status { get; set; } = "";
    public string? ProductionOrderNo { get; set; }
}

public sealed class ProductionOrderView
{
    public long Id { get; set; }
    public int SequenceNumber { get; set; }
    public string Status { get; set; } = "";
    public int StatusCode { get; set; }
    public string ProductionOrderNo { get; set; } = "";
    public decimal PlannedTonnage { get; set; }
    public string So { get; set; } = "";
    public string? Customer { get; set; }
    public int LineItemNo { get; set; }
    public string? MaterialCode { get; set; }
    public string Family { get; set; } = "";
    public decimal? Wpm { get; set; }
    public string? RollMode { get; set; }
    public string Size { get; set; } = "";
    public string? ProductGrade { get; set; }
    public decimal CutLength { get; set; }
    public string? BilletType { get; set; }
    public string? BilletDescription { get; set; }
    public string? Standard { get; set; }
    public string? SpecialInstruction { get; set; }
    public string? BilletCode { get; set; }
    public int? PlannedBars { get; set; }
    public int? PlannedBundles { get; set; }
    public int? PlannedBilletCount { get; set; }
    public DateTimeOffset? StartTime { get; set; }
    public DateTimeOffset? EndTime { get; set; }
    public long? RollingScheduleId { get; set; }
    public int? RollingScheduleSequence { get; set; }
}

public sealed class RollingScheduleOrderView
{
    public string ProductionOrderNo { get; set; } = "";
    public string SalesOrderNo { get; set; } = "";
    public int LineItemNo { get; set; }
    public decimal PlannedTonnage { get; set; }
}

public sealed class RollingScheduleView
{
    public long Id { get; set; }
    public int SequenceNumber { get; set; }
    public string Family { get; set; } = "";
    public long? ProductId { get; set; }
    public string? BilletType { get; set; }
    public long? BilletTypeId { get; set; }
    public string? BilletGrade { get; set; }
    public long? RecipeId { get; set; }
    public string? RecipeName { get; set; }
    public decimal BdmSetupSpeed { get; set; }
    public decimal TmSetupSpeed { get; set; }
    public decimal Tonnage { get; set; }
    public int PlannedBilletCount { get; set; }
    public int NoOfPo { get; set; }
    public string Status { get; set; } = "";
    public int StatusCode { get; set; }
    public DateTimeOffset? StartTime { get; set; }
    public DateTimeOffset? EndTime { get; set; }
    public List<RollingScheduleOrderView> Orders { get; set; } = new();
}

public sealed class RollingRebuildResult
{
    public int Joined { get; set; }
    public int Created { get; set; }
}

public sealed class ProductionOrderUpdate
{
    public decimal? PlannedTonnage { get; set; }
    public string? ProductionOrderNo { get; set; }
    public string? SalesOrderNo { get; set; }
    public int? LineItemNo { get; set; }
    public string? Customer { get; set; }
    public string? MaterialCode { get; set; }
    public string? Family { get; set; }
    public string? ProductGrade { get; set; }
    public string? Size { get; set; }
    public decimal? Wpm { get; set; }
    public string? RollMode { get; set; }
    public decimal? CutLength { get; set; }
    public string? Standard { get; set; }
    public string? SpecialInstruction { get; set; }
    public string? BilletCode { get; set; }
    public int? NoOfBars { get; set; }
    public int? NoOfBundles { get; set; }
    public DateTimeOffset? StartTime { get; set; }
    public DateTimeOffset? EndTime { get; set; }
}

public sealed class OrderLookups
{
    public List<string> SalesOrderNos { get; set; } = new();
    public List<string> Customers { get; set; } = new();
    public List<string> Families { get; set; } = new();
    public List<string> Grades { get; set; } = new();
    public List<string> Sizes { get; set; } = new();
    public List<string> MaterialCodes { get; set; } = new();
    public List<string> Standards { get; set; } = new();
    public List<string> BilletCodes { get; set; } = new();
    public List<string> RollModes { get; set; } = new();
}

public sealed class PageResult<T>
{
    public List<T> Items { get; set; } = new();
    public int Total { get; set; }
    public int Page { get; set; }
    public int PageSize { get; set; }
}

public static class SalesOrderRows
{
    private static readonly string[] Fields =
    {
        "salesOrderNo", "lineItemNo", "soDate", "customer", "materialCode", "family", "grade", "size",
        "wpm", "rollMode", "cutLength", "tons", "noOfBars", "noOfBundles", "standard", "startTime",
        "endTime", "specialInstruction", "billetCode", "productId", "actionFlag",
    };

    public static List<(SalesOrderRow? Row, string? FieldError)> FromJson(JsonElement body, out string? errorField)
    {
        errorField = null;
        var rows = new List<(SalesOrderRow?, string?)>();
        if (body.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in body.EnumerateArray())
            {
                if (item.ValueKind != JsonValueKind.Object) { errorField = "body"; return rows; }
                rows.Add(ReadObject(item));
            }
            return rows;
        }
        if (body.ValueKind == JsonValueKind.Object)
        {
            rows.Add(ReadObject(body));
            return rows;
        }
        errorField = "body";
        return rows;
    }

    public static SalesOrderRow FromCells(IReadOnlyDictionary<string, string> cells)
    {
        var row = new SalesOrderRow
        {
            SalesOrderNo = Text(cells, "salesOrderNo"),
            Customer = Text(cells, "customer"),
            MaterialCode = Text(cells, "materialCode"),
            Family = Text(cells, "family"),
            Grade = Text(cells, "grade"),
            Size = Text(cells, "size"),
            RollMode = Text(cells, "rollMode"),
            Standard = Text(cells, "standard"),
            SpecialInstruction = Text(cells, "specialInstruction"),
            BilletCode = Text(cells, "billetCode"),
            ProductId = Text(cells, "productId"),
            ActionFlag = NormalizeAction(Text(cells, "actionFlag")),
        };
        if (TryInt(cells, "lineItemNo", out var line, out _)) row.LineItemNo = line;
        if (TryDecimal(cells, "tons", out var tons, out _)) row.Tons = tons;
        if (TryDecimal(cells, "cutLength", out var cut, out _)) row.CutLength = cut;
        if (TryDecimal(cells, "wpm", out var wpm, out _)) row.Wpm = wpm;
        if (TryInt(cells, "noOfBars", out var bars, out _)) row.NoOfBars = bars;
        if (TryInt(cells, "noOfBundles", out var bundles, out _)) row.NoOfBundles = bundles;
        if (TryDate(cells, "soDate", out var soDate)) row.SoDate = soDate;
        if (TryTimestamp(cells, "startTime", out var start)) row.StartTime = start;
        if (TryTimestamp(cells, "endTime", out var end)) row.EndTime = end;
        return row;
    }

    public static string? InvalidField(IReadOnlyDictionary<string, string> cells)
    {
        foreach (var field in new[] { "lineItemNo", "tons", "wpm", "cutLength", "noOfBars", "noOfBundles" })
        {
            if (!cells.TryGetValue(field, out var raw) || string.IsNullOrWhiteSpace(raw)) continue;
            if (field is "lineItemNo" or "noOfBars" or "noOfBundles")
            {
                if (!TryInt(cells, field, out _, out _)) return field;
            }
            else if (!decimal.TryParse(raw.Trim(), NumberStyles.Number, CultureInfo.InvariantCulture, out _))
                return field;
        }
        if (cells.TryGetValue("soDate", out var date) && !string.IsNullOrWhiteSpace(date) && !TryDate(cells, "soDate", out _))
            return "soDate";
        if (cells.TryGetValue("startTime", out var start) && !string.IsNullOrWhiteSpace(start) && !TryTimestamp(cells, "startTime", out _))
            return "startTime";
        if (cells.TryGetValue("endTime", out var end) && !string.IsNullOrWhiteSpace(end) && !TryTimestamp(cells, "endTime", out _))
            return "endTime";
        return null;
    }

    public static string CanonicalHeader(string header)
    {
        var name = header.Trim();
        return name.ToLowerInvariant() switch
        {
            "sales order" or "salesorder" => "salesOrderNo",
            "line item" or "lineitem" => "lineItemNo",
            "customer" => "customer",
            "family" => "family",
            "grade" => "grade",
            "size" => "size",
            "tons" => "tons",
            "cut length" or "cutlength" => "cutLength",
            "material code" or "materialcode" => "materialCode",
            "wpm" => "wpm",
            "roll mode" or "rollmode" => "rollMode",
            "billet code" or "billetcode" => "billetCode",
            "standard" => "standard",
            "special instruction" or "specialinstruction" => "specialInstruction",
            "action" => "actionFlag",
            _ => name,
        };
    }

    public static IReadOnlyList<string> HeaderNames => Fields;

    private static string? NormalizeAction(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        return value.Trim().ToLowerInvariant() switch
        {
            "c" or "create" => "C",
            "m" or "modify" => "M",
            "d" or "delete" => "D",
            _ => value.Trim(),
        };
    }

    private static (SalesOrderRow? Row, string? FieldError) ReadObject(JsonElement item)
    {
        var cells = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var property in item.EnumerateObject())
        {
            cells[property.Name] = property.Value.ValueKind switch
            {
                JsonValueKind.Null => "",
                JsonValueKind.String => property.Value.GetString() ?? "",
                _ => property.Value.ToString(),
            };
        }
        return (FromCells(cells), InvalidField(cells));
    }

    private static string? Text(IReadOnlyDictionary<string, string> cells, string name)
        => cells.TryGetValue(name, out var value) && !string.IsNullOrWhiteSpace(value) ? value.Trim() : null;

    private static bool TryInt(IReadOnlyDictionary<string, string> cells, string name, out int value, out bool present)
    {
        present = cells.TryGetValue(name, out var raw) && !string.IsNullOrWhiteSpace(raw);
        value = 0;
        if (!present) return false;
        var text = raw!.Trim();
        if (int.TryParse(text, NumberStyles.Integer, CultureInfo.InvariantCulture, out value)) return true;
        if (!decimal.TryParse(text, NumberStyles.Number, CultureInfo.InvariantCulture, out var number)) return false;
        if (number != decimal.Truncate(number) || number > int.MaxValue || number < int.MinValue) return false;
        value = (int)number;
        return true;
    }

    private static bool TryDecimal(IReadOnlyDictionary<string, string> cells, string name, out decimal value, out bool present)
    {
        present = cells.TryGetValue(name, out var raw) && !string.IsNullOrWhiteSpace(raw);
        value = 0;
        return present && decimal.TryParse(raw!.Trim(), NumberStyles.Number, CultureInfo.InvariantCulture, out value);
    }

    private static bool TryDate(IReadOnlyDictionary<string, string> cells, string name, out DateOnly value)
    {
        value = default;
        if (!cells.TryGetValue(name, out var raw) || string.IsNullOrWhiteSpace(raw)) return false;
        return DateOnly.TryParse(raw.Trim(), CultureInfo.InvariantCulture, DateTimeStyles.None, out value);
    }

    private static bool TryTimestamp(IReadOnlyDictionary<string, string> cells, string name, out DateTimeOffset value)
    {
        value = default;
        if (!cells.TryGetValue(name, out var raw) || string.IsNullOrWhiteSpace(raw)) return false;
        return DateTimeOffset.TryParse(raw.Trim(), CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out value);
    }
}

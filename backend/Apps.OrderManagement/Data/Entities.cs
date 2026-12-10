namespace Primworth_API.OrderManagement.Data;

public enum ProductionOrderStatus
{
    Initial = -1,
    Planning = 0,
    Schedule = 1,
    InProgress = 2,
    Finish = 3,
    Reject = 4,
    Cobble = 5,
}

public sealed class SalesOrder
{
    public long Id { get; set; }
    public string SalesOrderNo { get; set; } = "";
    public string? Customer { get; set; }
    public DateOnly? SoDate { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
    public List<SalesOrderLine> Lines { get; set; } = new();
}

public sealed class SalesOrderLine
{
    public long Id { get; set; }
    public long SalesOrderId { get; set; }
    public SalesOrder SalesOrder { get; set; } = null!;
    public int LineItemNo { get; set; }
    public string? MaterialCode { get; set; }
    public string Family { get; set; } = "";
    public string? Grade { get; set; }
    public string Size { get; set; } = "";
    public decimal? Wpm { get; set; }
    public string? RollMode { get; set; }
    public decimal CutLength { get; set; }
    public decimal Tons { get; set; }
    public int? NoOfBars { get; set; }
    public int? NoOfBundles { get; set; }
    public string? Standard { get; set; }
    public DateTimeOffset? StartTime { get; set; }
    public DateTimeOffset? EndTime { get; set; }
    public string? SpecialInstruction { get; set; }
    public string? BilletCode { get; set; }
    public string? ProductId { get; set; }
    public string Status { get; set; } = "Open";
    public ProductionOrder? ProductionOrder { get; set; }
}

public sealed class ProductionOrder
{
    public long Id { get; set; }
    public string ProductionOrderNo { get; set; } = "";
    public long SalesOrderLineId { get; set; }
    public SalesOrderLine SalesOrderLine { get; set; } = null!;
    public int SequenceNumber { get; set; }
    public int Status { get; set; }
    public decimal PlannedTonnage { get; set; }
    public string So { get; set; } = "";
    public int LineItemNo { get; set; }
    public string? MaterialCode { get; set; }
    public string Family { get; set; } = "";
    public string? ProductGrade { get; set; }
    public string Size { get; set; } = "";
    public decimal? Wpm { get; set; }
    public string? RollMode { get; set; }
    public decimal CutLength { get; set; }
    public string? Standard { get; set; }
    public string? SpecialInstruction { get; set; }
    public string? BilletCode { get; set; }
    public long? OutputProductId { get; set; }
    public Product? OutputProduct { get; set; }
    public long? ProductFamilyId { get; set; }
    public ProductFamilyMaster? ProductFamily { get; set; }
    public long? BilletCodeId { get; set; }
    public BilletCode? ResolvedBillet { get; set; }
    public long? BilletTypeId { get; set; }
    public BilletType? BilletType { get; set; }
    public string? BilletGrade { get; set; }
    public decimal? BilletLength { get; set; }
    public int? PlannedBars { get; set; }
    public int? PlannedBundles { get; set; }
    public int? PlannedBilletCount { get; set; }
    public int? ScheduleBilletCount { get; set; }
    public DateTimeOffset? StartTime { get; set; }
    public DateTimeOffset? EndTime { get; set; }
    public DateTimeOffset ScheduleDate { get; set; }
    public long? RollingScheduleId { get; set; }
    public RollingSchedule? RollingSchedule { get; set; }
}

public sealed class RollingSchedule
{
    public long Id { get; set; }
    public int SequenceNumber { get; set; }
    public string Family { get; set; } = "";
    public long? ProductId { get; set; }
    public Product? Product { get; set; }
    public long? BilletTypeId { get; set; }
    public BilletType? BilletType { get; set; }
    public string? BilletGrade { get; set; }
    public int Status { get; set; }
    public DateTimeOffset? StartTime { get; set; }
    public DateTimeOffset? EndTime { get; set; }
    public decimal Tonnage { get; set; }
    public int PlannedBilletCount { get; set; }
    public int ScheduleBilletCount { get; set; }
    public int NoOfPo { get; set; }
    public decimal BdmSetupSpeed { get; set; }
    public decimal TmSetupSpeed { get; set; }
    public long? RecipeId { get; set; }
    public Recipe? Recipe { get; set; }
    public List<RollingOrder> Orders { get; set; } = new();
    public List<ProductionOrder> ProductionOrders { get; set; } = new();
}

public sealed class Recipe
{
    public long Id { get; set; }
    public string Name { get; set; } = "";
    public string? Description { get; set; }
    public long? ProductFamilyId { get; set; }
    public ProductFamilyMaster? ProductFamily { get; set; }
    public long? BilletTypeId { get; set; }
    public BilletType? BilletType { get; set; }
    public string? BilletGrade { get; set; }
    public decimal BdmSetupSpeed { get; set; }
    public decimal TmSetupSpeed { get; set; }
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
    public List<RollingSchedule> RollingSchedules { get; set; } = new();
}

public sealed class RollingScheduleRule
{
    public long Id { get; set; }
    public string Key { get; set; } = "rolling-schedule";
    public string Name { get; set; } = "Rolling schedule";
    public string Content { get; set; } = "";
    public DateTimeOffset UpdatedAt { get; set; }
}

public sealed class RollingOrder
{
    public long Id { get; set; }
    public long RollingScheduleId { get; set; }
    public RollingSchedule RollingSchedule { get; set; } = null!;
    public long ProductionOrderId { get; set; }
    public ProductionOrder ProductionOrder { get; set; } = null!;
    public int Status { get; set; }
}

public sealed class ProductFamilyMaster
{
    public long Id { get; set; }
    public string Name { get; set; } = "";
    public decimal? Wpm { get; set; }
    public List<Product> Products { get; set; } = new();
}

public sealed class Customer
{
    public long Id { get; set; }
    public string Name { get; set; } = "";
}

public sealed class Grade
{
    public long Id { get; set; }
    public string Name { get; set; } = "";
}

public sealed class Size
{
    public long Id { get; set; }
    public string Name { get; set; } = "";
}

public sealed class RollMode
{
    public long Id { get; set; }
    public string Code { get; set; } = "";
    public string Name { get; set; } = "";
}

public sealed class Product
{
    public long Id { get; set; }
    public long ProductFamilyId { get; set; }
    public ProductFamilyMaster ProductFamily { get; set; } = null!;
    public string Name { get; set; } = "";
    public string? Grade { get; set; }
    public decimal Length { get; set; }
    public string? MaterialCode { get; set; }
    public decimal? Wpm { get; set; }
    public int PiecesPerBundle { get; set; } = 30;
    public decimal? WeightPerPiece { get; set; }
}

public sealed class BilletType
{
    public long Id { get; set; }
    public string Name { get; set; } = "";
}

public sealed class BilletCode
{
    public long Id { get; set; }
    public string MaterialCode { get; set; } = "";
    public string Description { get; set; } = "";
    public decimal Length { get; set; }
    public string Grade { get; set; } = "";
    public decimal? Weight { get; set; }
    public long BilletTypeId { get; set; }
    public BilletType BilletType { get; set; } = null!;
}

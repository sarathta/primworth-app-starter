using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class MmsMasterPart
{
    public int Id { get; set; }

    public string PartCode { get; set; } = null!;

    public string PartName { get; set; } = null!;

    public string? Category { get; set; }

    public string? SubCategory { get; set; }

    public string? PartType { get; set; }

    public string? Manufacturer { get; set; }

    public string? Specification { get; set; }

    public string? Uom { get; set; }

    public decimal? MinStockQty { get; set; }

    public decimal? MaxStockQty { get; set; }

    public bool IsStockItem { get; set; }

    public bool IsActive { get; set; }

    public string? Remarks { get; set; }

    public DateTime CreatedOn { get; set; }

    public string? CreatedBy { get; set; }

    public virtual ICollection<PartsRequestItem> PartsRequestItems { get; set; } = new List<PartsRequestItem>();
}

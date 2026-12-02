using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class PartsRequestItem
{
    public int Id { get; set; }

    public int PartsRequestId { get; set; }

    public int PartId { get; set; }

    public decimal RequestedQty { get; set; }

    public decimal AllocatedQty { get; set; }

    public decimal ConsumedQty { get; set; }

    public decimal ReturnedQty { get; set; }

    public DateTime? AllocatedOn { get; set; }

    public string? AllocatedBy { get; set; }

    public DateTime? ConsumedOn { get; set; }

    public string? ConsumedBy { get; set; }

    public string? Remarks { get; set; }

    public DateTime CreatedOn { get; set; }

    public string? CreatedBy { get; set; }

    public virtual MmsMasterPart Part { get; set; } = null!;

    public virtual PartsRequest PartsRequest { get; set; } = null!;
}

using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class PartsRequest
{
    public int Id { get; set; }

    public string Code { get; set; } = null!;

    public string RequestFrom { get; set; } = null!;

    public int ParentId { get; set; }

    public int ProjectSubsystemId { get; set; }

    public int StatusId { get; set; }

    public DateTime RequestedOn { get; set; }

    public string? RequestedBy { get; set; }

    public string? Remarks { get; set; }

    public DateTime? UpdatedOn { get; set; }

    public string? UpdatedBy { get; set; }

    public virtual ICollection<PartsRequestItem> PartsRequestItems { get; set; } = new List<PartsRequestItem>();

    public virtual ProjectSubsystem ProjectSubsystem { get; set; } = null!;

    public virtual GlobalMasterStatus Status { get; set; } = null!;
}

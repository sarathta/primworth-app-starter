using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class BreakdownLog
{
    public int Id { get; set; }

    public string BreakdownCode { get; set; } = null!;

    public int ProjectEquipmentId { get; set; }

    public int SeverityId { get; set; }

    public int StatusId { get; set; }

    public DateTime ReportedOn { get; set; }

    public DateTime? StartTime { get; set; }

    public DateTime? EndTime { get; set; }

    public string FailureDescription { get; set; } = null!;

    public string? AssignedTo { get; set; }

    public string? Remarks { get; set; }

    public DateTime CreatedOn { get; set; }

    public string? CreatedBy { get; set; }

    public DateTime? UpdatedOn { get; set; }

    public string? UpdatedBy { get; set; }

    public DateTime? OccurredOn { get; set; }

    public DateTime? ActualStartTime { get; set; }

    public DateTime? ActualEndTime { get; set; }

    public virtual ICollection<BreakdownLogItem> BreakdownLogItems { get; set; } = new List<BreakdownLogItem>();

    public virtual BreakdownResolution? BreakdownResolution { get; set; }

    public virtual GmEquipmentInstance ProjectEquipment { get; set; } = null!;

    public virtual GlobalMasterSeverity Severity { get; set; } = null!;

    public virtual GlobalMasterStatus Status { get; set; } = null!;
}

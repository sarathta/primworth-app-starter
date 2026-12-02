using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class GlobalMasterStatus
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public string? Description { get; set; }

    public bool IsActive { get; set; }

    public virtual ICollection<BreakdownLog> BreakdownLogs { get; set; } = new List<BreakdownLog>();

    public virtual ICollection<PartsRequest> PartsRequests { get; set; } = new List<PartsRequest>();

    public virtual ICollection<PmScheduleItem> PmScheduleItems { get; set; } = new List<PmScheduleItem>();

    public virtual ICollection<PmSchedule> PmSchedules { get; set; } = new List<PmSchedule>();
}

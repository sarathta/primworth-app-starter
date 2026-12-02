using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class BreakdownLogItem
{
    public int Id { get; set; }

    public int BreakdownLogId { get; set; }

    public int ProjectSubsystemId { get; set; }

    public virtual BreakdownLog BreakdownLog { get; set; } = null!;

    public virtual ProjectSubsystem ProjectSubsystem { get; set; } = null!;
}

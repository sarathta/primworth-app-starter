using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class ShiftMaster
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public TimeOnly StartTime { get; set; }

    public TimeOnly EndTime { get; set; }

    public string Code { get; set; } = null!;

    public virtual ICollection<CrewPlan> CrewPlans { get; set; } = new List<CrewPlan>();
}

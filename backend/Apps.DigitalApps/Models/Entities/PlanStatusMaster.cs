using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class PlanStatusMaster
{
    public int Id { get; set; }

    public string Code { get; set; } = null!;

    public string Name { get; set; } = null!;

    public virtual ICollection<CrewPlan> CrewPlans { get; set; } = new List<CrewPlan>();
}

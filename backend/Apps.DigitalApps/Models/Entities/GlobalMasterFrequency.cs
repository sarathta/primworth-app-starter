using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class GlobalMasterFrequency
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public string? Description { get; set; }

    public bool IsActive { get; set; }

    public virtual ICollection<PmSchedule> PmSchedules { get; set; } = new List<PmSchedule>();
}

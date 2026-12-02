using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class GlobalMasterDiscipline
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public string? Description { get; set; }

    public bool IsActive { get; set; }

    public virtual ICollection<MmsMasterSubsystem> MmsMasterSubsystems { get; set; } = new List<MmsMasterSubsystem>();

    public virtual ICollection<PmScheduleItem> PmScheduleItems { get; set; } = new List<PmScheduleItem>();

    public virtual ICollection<ProjectSubsystem> ProjectSubsystems { get; set; } = new List<ProjectSubsystem>();
}

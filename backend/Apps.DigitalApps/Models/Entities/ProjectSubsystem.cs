using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class ProjectSubsystem
{
    public int Id { get; set; }

    public int ProjectEquipmentId { get; set; }

    public int SubsystemId { get; set; }

    public string Name { get; set; } = null!;

    public string? Description { get; set; }

    public bool IsActive { get; set; }

    public int? DisciplineId { get; set; }

    public virtual ICollection<BreakdownLogItem> BreakdownLogItems { get; set; } = new List<BreakdownLogItem>();

    public virtual GlobalMasterDiscipline? Discipline { get; set; }

    public virtual ICollection<PartsRequest> PartsRequests { get; set; } = new List<PartsRequest>();

    public virtual ICollection<PmChecklistHistory> PmChecklistHistories { get; set; } = new List<PmChecklistHistory>();

    public virtual ICollection<PmScheduleItem> PmScheduleItems { get; set; } = new List<PmScheduleItem>();

    public virtual GmEquipmentInstance ProjectEquipment { get; set; } = null!;

    public virtual MmsMasterSubsystem Subsystem { get; set; } = null!;
}

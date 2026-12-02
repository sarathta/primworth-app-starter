using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class MmsMasterSubsystem
{
    public int Id { get; set; }

    public int EquipmentId { get; set; }

    public int DisciplineId { get; set; }

    public string Name { get; set; } = null!;

    public string? Description { get; set; }

    public bool IsActive { get; set; }

    public virtual GlobalMasterDiscipline Discipline { get; set; } = null!;

    public virtual GmEquipmentType Equipment { get; set; } = null!;

    public virtual ICollection<ProjectSubsystem> ProjectSubsystems { get; set; } = new List<ProjectSubsystem>();

    public virtual ICollection<SubsystemChecklist> SubsystemChecklists { get; set; } = new List<SubsystemChecklist>();
}

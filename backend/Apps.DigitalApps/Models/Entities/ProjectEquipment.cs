using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class ProjectEquipment
{
    public int Id { get; set; }

    public int ProjectFacilityId { get; set; }

    public int EquipmentId { get; set; }

    public string Name { get; set; } = null!;

    public string? Model { get; set; }

    public string? Manufacturer { get; set; }

    public string? SerialNumber { get; set; }

    public DateOnly? InstallationDate { get; set; }

    public int? SeverityId { get; set; }

    public string? Description { get; set; }

    public bool IsActive { get; set; }

    public virtual ICollection<BreakdownLog> BreakdownLogs { get; set; } = new List<BreakdownLog>();

    public virtual MmsMasterEquipment Equipment { get; set; } = null!;

    public virtual ICollection<PmSchedule> PmSchedules { get; set; } = new List<PmSchedule>();

    public virtual ProjectFacility ProjectFacility { get; set; } = null!;

    public virtual ICollection<ProjectSubsystem> ProjectSubsystems { get; set; } = new List<ProjectSubsystem>();

    public virtual MmsMasterSeverity? Severity { get; set; }
}

using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class PmScheduleItem
{
    public int Id { get; set; }

    public int PmScheduleId { get; set; }

    public int ProjectSubsystemId { get; set; }

    public int DisciplineId { get; set; }

    public string AssignedEmployeeId { get; set; } = null!;

    public int StatusId { get; set; }

    public string? Remarks { get; set; }

    public DateTime CreatedOn { get; set; }

    public string? CreatedBy { get; set; }

    public DateOnly NextDueDate { get; set; }

    /// <summary>
    /// Set on Start; cleared end_time at the same time. Overwritten next cycle.
    /// </summary>
    public DateTime? StartTime { get; set; }

    /// <summary>
    /// Set on Close. Cleared on the next Start.
    /// </summary>
    public DateTime? EndTime { get; set; }

    public virtual EmployeeMaster AssignedEmployee { get; set; } = null!;

    public virtual GlobalMasterDiscipline Discipline { get; set; } = null!;

    public virtual ICollection<PmChecklistHistory> PmChecklistHistories { get; set; } = new List<PmChecklistHistory>();

    public virtual PmSchedule PmSchedule { get; set; } = null!;

    public virtual ProjectSubsystem ProjectSubsystem { get; set; } = null!;

    public virtual GlobalMasterStatus Status { get; set; } = null!;
}

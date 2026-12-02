using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class PmChecklistHistory
{
    public int Id { get; set; }

    public int ChecklistId { get; set; }

    public int ProjectSubsystemId { get; set; }

    public bool IsChecked { get; set; }

    public string? Value { get; set; }

    public string? Remarks { get; set; }

    public DateTime CreatedOn { get; set; }

    public string? CreatedBy { get; set; }

    public int? PmScheduleItemId { get; set; }

    /// <summary>
    /// Copied from pm_schedule_item.start_time at close.
    /// </summary>
    public DateTime? StartTime { get; set; }

    /// <summary>
    /// Close time (insert-only snapshot).
    /// </summary>
    public DateTime? EndTime { get; set; }

    public virtual MmsMasterChecklist Checklist { get; set; } = null!;

    public virtual PmScheduleItem? PmScheduleItem { get; set; }

    public virtual ProjectSubsystem ProjectSubsystem { get; set; } = null!;
}

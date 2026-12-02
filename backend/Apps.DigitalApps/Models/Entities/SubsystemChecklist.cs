using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class SubsystemChecklist
{
    public int Id { get; set; }

    public int SubsystemId { get; set; }

    public int ChecklistId { get; set; }

    public int SequenceNo { get; set; }

    public bool IsMandatory { get; set; }

    public bool IsActive { get; set; }

    public DateTime CreatedOn { get; set; }

    public string? CreatedBy { get; set; }

    public virtual MmsMasterChecklist Checklist { get; set; } = null!;

    public virtual MmsMasterSubsystem Subsystem { get; set; } = null!;
}

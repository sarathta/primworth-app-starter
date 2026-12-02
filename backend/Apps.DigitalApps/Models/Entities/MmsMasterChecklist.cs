using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class MmsMasterChecklist
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public string? Description { get; set; }

    public bool InputRequired { get; set; }

    public bool IsMandatory { get; set; }

    public bool IsActive { get; set; }

    public DateTime CreatedOn { get; set; }

    public string? CreatedBy { get; set; }

    /// <summary>
    /// What should be inspected (item/condition)
    /// </summary>
    public string? WhatToCheck { get; set; }

    /// <summary>
    /// How to perform the check (steps/method)
    /// </summary>
    public string? HowToCheck { get; set; }

    public string? InputType { get; set; }

    public virtual ICollection<PmChecklistHistory> PmChecklistHistories { get; set; } = new List<PmChecklistHistory>();

    public virtual ICollection<SubsystemChecklist> SubsystemChecklists { get; set; } = new List<SubsystemChecklist>();
}

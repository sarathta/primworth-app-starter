using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class CrewPlan
{
    public int Id { get; set; }

    public DateOnly PlanDate { get; set; }

    public string EmployeeId { get; set; } = null!;

    public int? ShiftId { get; set; }

    public int? StatusId { get; set; }

    public string? Remarks { get; set; }

    public DateTime CreatedOn { get; set; }

    public string CreatedBy { get; set; } = null!;

    public DateTime? UpdatedOn { get; set; }

    public string? UpdatedBy { get; set; }

    public bool? Isdeleted { get; set; }

    public virtual EmployeeMaster Employee { get; set; } = null!;

    public virtual ShiftMaster? Shift { get; set; }

    public virtual PlanStatusMaster? Status { get; set; }
}

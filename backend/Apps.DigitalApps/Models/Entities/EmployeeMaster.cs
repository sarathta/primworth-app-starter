using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class EmployeeMaster
{
    public string Id { get; set; } = null!;

    public string Name { get; set; } = null!;

    public int DepartmentId { get; set; }

    public int DesignationId { get; set; }

    public string? MobileNo { get; set; }

    public bool? IsActive { get; set; }

    public DateTime? CreatedOn { get; set; }

    public string? CreatedBy { get; set; }

    public bool? Isdeleted { get; set; }

    public string? Type { get; set; }

    public int AreaId { get; set; }
    
    public int Seqno { get; set; } = 0;


    public virtual AreaMaster Area { get; set; } = null!;

    public virtual ICollection<CrewPlan> CrewPlans { get; set; } = new List<CrewPlan>();

    public virtual DepartmentMaster Department { get; set; } = null!;

    public virtual DesignationMaster Designation { get; set; } = null!;

    public virtual ICollection<PmScheduleItem> PmScheduleItems { get; set; } = new List<PmScheduleItem>();
}

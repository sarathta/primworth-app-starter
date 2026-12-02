using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class DesignationMaster
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public virtual ICollection<EmployeeMaster> EmployeeMasters { get; set; } = new List<EmployeeMaster>();
}

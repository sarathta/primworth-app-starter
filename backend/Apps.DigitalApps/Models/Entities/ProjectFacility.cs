using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class ProjectFacility
{
    public int Id { get; set; }

    public int ProjectId { get; set; }

    public int FacilityId { get; set; }

    public string Name { get; set; } = null!;

    public string? Description { get; set; }

    public bool IsActive { get; set; }

    public virtual MmsMasterFacility Facility { get; set; } = null!;

    public virtual Project Project { get; set; } = null!;

    public virtual ICollection<ProjectEquipment> ProjectEquipments { get; set; } = new List<ProjectEquipment>();
}

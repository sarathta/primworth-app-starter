using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class MmsMasterFacility
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public string? Description { get; set; }

    public bool IsActive { get; set; }

    public virtual ICollection<MmsMasterEquipment> MmsMasterEquipments { get; set; } = new List<MmsMasterEquipment>();

    public virtual ICollection<ProjectFacility> ProjectFacilities { get; set; } = new List<ProjectFacility>();
}

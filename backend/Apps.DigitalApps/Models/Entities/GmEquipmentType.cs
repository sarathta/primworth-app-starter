using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class GmEquipmentType
{
    public int Id { get; set; }

    public int FacilityId { get; set; }

    public string Name { get; set; } = null!;

    public string? Description { get; set; }

    public bool IsActive { get; set; }

    public virtual GmFacilityType Facility { get; set; } = null!;

    public virtual ICollection<GmEquipmentInstance> GmEquipmentInstances { get; set; } = new List<GmEquipmentInstance>();

    public virtual ICollection<MmsMasterSubsystem> MmsMasterSubsystems { get; set; } = new List<MmsMasterSubsystem>();
}

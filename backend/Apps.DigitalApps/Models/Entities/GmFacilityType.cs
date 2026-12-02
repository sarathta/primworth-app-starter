using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class GmFacilityType
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public string? Description { get; set; }

    public bool IsActive { get; set; }

    public virtual ICollection<GmEquipmentType> GmEquipmentTypes { get; set; } = new List<GmEquipmentType>();

    public virtual ICollection<GmFacilityInstance> GmFacilityInstances { get; set; } = new List<GmFacilityInstance>();
}

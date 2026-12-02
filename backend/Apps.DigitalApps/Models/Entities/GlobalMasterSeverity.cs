using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class GlobalMasterSeverity
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public string? Description { get; set; }

    public bool IsActive { get; set; }

    public virtual ICollection<BreakdownLog> BreakdownLogs { get; set; } = new List<BreakdownLog>();

    public virtual ICollection<GmEquipmentInstance> GmEquipmentInstances { get; set; } = new List<GmEquipmentInstance>();
}

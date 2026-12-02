using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class EquipmentTree
{
    public long Id { get; set; }

    public string EquipmentId { get; set; } = null!;

    public string EquipmentName { get; set; } = null!;

    public string Definition { get; set; } = null!;

    public int Revision { get; set; }

    public DateTime CreatedAt { get; set; }

    public DateTime UpdatedAt { get; set; }
}

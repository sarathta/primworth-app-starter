using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class MasterSubCategory
{
    public int Id { get; set; }

    public int DisciplineId { get; set; }

    public string Name { get; set; } = null!;

    public virtual MasterDiscipline Discipline { get; set; } = null!;

    public virtual ICollection<MasterComponentType> MasterComponentTypes { get; set; } = new List<MasterComponentType>();
}

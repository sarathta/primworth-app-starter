using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class MasterDiscipline
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public virtual ICollection<MasterSubCategory> MasterSubCategories { get; set; } = new List<MasterSubCategory>();
}

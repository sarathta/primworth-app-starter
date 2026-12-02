using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class MasterComponentType
{
    public int Id { get; set; }

    public int SubCategoryId { get; set; }

    public string Name { get; set; } = null!;

    public virtual ICollection<MasterDocumentType> MasterDocumentTypes { get; set; } = new List<MasterDocumentType>();

    public virtual MasterSubCategory SubCategory { get; set; } = null!;
}

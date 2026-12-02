using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class MasterDocumentType
{
    public int Id { get; set; }

    public int ComponentTypeId { get; set; }

    public string Name { get; set; } = null!;

    public virtual MasterComponentType ComponentType { get; set; } = null!;

    public virtual ICollection<Document> Documents { get; set; } = new List<Document>();
}

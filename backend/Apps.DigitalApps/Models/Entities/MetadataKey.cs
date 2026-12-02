using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class MetadataKey
{
    public int Id { get; set; }

    public string KeyName { get; set; } = null!;

    public string DisplayName { get; set; } = null!;

    public int? DisplayOrder { get; set; }

    public bool? IsActive { get; set; }

    public string? ControlType { get; set; }

    public bool? IsMultiselect { get; set; }

    public bool? IsRequired { get; set; }

    public virtual ICollection<DocumentMetadatum> DocumentMetadata { get; set; } = new List<DocumentMetadatum>();
}

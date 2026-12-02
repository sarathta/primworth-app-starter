using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class DocumentMetadatum
{
    public int Id { get; set; }

    public int DocumentId { get; set; }

    public int MetadataKeyId { get; set; }

    public string? MetadataValue { get; set; }

    public virtual Document Document { get; set; } = null!;

    public virtual MetadataKey MetadataKey { get; set; } = null!;
}

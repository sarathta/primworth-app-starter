using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class Document
{
    public int Id { get; set; }

    public string? DocumentNumber { get; set; }

    public string Title { get; set; } = null!;

    public string? Description { get; set; }

    public int DocumentTypeId { get; set; }

    public string OriginalFileName { get; set; } = null!;

    public string StoredFileName { get; set; } = null!;

    public string? FileExtension { get; set; }

    public string? FileSize { get; set; }

    public string FileServerpath { get; set; } = null!;

    public string? VersionNo { get; set; }

    public string? Status { get; set; }

    public string? UploadedBy { get; set; }

    public DateTime? UploadedOn { get; set; }

    public string? Remarks { get; set; }

    public virtual ICollection<DocumentMetadatum> DocumentMetadata { get; set; } = new List<DocumentMetadatum>();

    public virtual MasterDocumentType DocumentType { get; set; } = null!;
}

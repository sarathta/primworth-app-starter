namespace NewFramework_Api.Models.Dto
{
    public class UpdateDocumentFullDto
    {
        public int DocumentId { get; set; }

        public string Title { get; set; } = null!;

        public string? Description { get; set; }

        public string? Version { get; set; }

        public string? Remarks { get; set; }

        public int DocumentTypeId { get; set; }

        /// <summary>JSON-serialized list of CreateDocumentMetadataDto.</summary>
        public string? Metadata { get; set; }

        public IFormFile? File { get; set; }
    }
}

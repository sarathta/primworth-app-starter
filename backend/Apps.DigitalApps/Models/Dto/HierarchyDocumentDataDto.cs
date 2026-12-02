namespace NewFramework_Api.Models.Dto
{
    public class HierarchyDocumentDataDto
    {
        public int DocumentId { get; set; }

        public string? DocumentNumber { get; set; }

        public string? Title { get; set; }

        public string? Discipline { get; set; }

        public string? SubCategory { get; set; }

        public string? ComponentType { get; set; }

        public string? DocumentType { get; set; }

        public string? Manufacturer { get; set; }

        public string? Plant { get; set; }

        public string? Area { get; set; }

        public string? Version { get; set; }

        public DateTime? UploadedOn { get; set; }

        public string? OriginalFileName { get; set; }

        public string? StoredFileName { get; set; }

        public string? FileExtension { get; set; }

        public string? FileSize { get; set; }

        public string? FileServerpath { get; set; }

        public string? Description { get; set; }

        public string? Remarks { get; set; }
    }
}

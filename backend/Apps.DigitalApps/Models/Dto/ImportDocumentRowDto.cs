namespace NewFramework_Api.Models.Dto
{
    public class ImportDocumentRowDto
    {
        public string? Title { get; set; }

        public string? Discipline { get; set; }

        public string? SubCategory { get; set; }

        public string? ComponentType { get; set; }

        public string? DocumentType { get; set; }

        public string? Version { get; set; }

        public string? Description { get; set; }

        public string? Remarks { get; set; }

        public string? OriginalFileName { get; set; }

        public string? FileExtension { get; set; }

        public string? FileSize { get; set; }

        public string? FileServerpath { get; set; }

        public Dictionary<string, string?> Metadata { get; set; } = new(StringComparer.OrdinalIgnoreCase);
    }
}

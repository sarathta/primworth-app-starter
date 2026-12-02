using System.Text.Json;

namespace NewFramework_Api.Models.Dto
{
    public class CreateDocumentRequestDto
    {
        public int DisciplineId { get; set; }

        public int SubCategoryId { get; set; }

        public int ComponentTypeId { get; set; }

        public int DocumentTypeId { get; set; }

        public string Title { get; set; } = null!;

        public string? Description { get; set; }

        public string? Version { get; set; }

        public string? Remarks { get; set; }

        public string FileName { get; set; } = null!;

        public string? FileExtension { get; set; }

        public long? FileSize { get; set; }

        public string? FileType { get; set; }

        /// <summary>Optional base64 file content when file is not sent as multipart.</summary>
        public string? FileContentBase64 { get; set; }

        public List<CreateDocumentMetadataDto> Metadata { get; set; } = [];
    }

    public class CreateDocumentMetadataDto
    {
        public int MetadataKeyId { get; set; }

        public string? KeyName { get; set; }

        public string? ControlType { get; set; }

        public bool IsMultiselect { get; set; }

        public JsonElement? Value { get; set; }

        public List<JsonElement> Values { get; set; } = [];

        public List<string> DisplayValues { get; set; } = [];
    }
}

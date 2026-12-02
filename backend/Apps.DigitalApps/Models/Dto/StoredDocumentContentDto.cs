namespace NewFramework_Api.Models.Dto
{
    public class StoredDocumentContentDto
    {
        public byte[] Content { get; set; } = [];

        public string ContentType { get; set; } = "application/octet-stream";
    }
}

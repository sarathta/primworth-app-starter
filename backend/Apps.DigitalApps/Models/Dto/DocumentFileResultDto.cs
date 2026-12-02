namespace NewFramework_Api.Models.Dto
{
    public class DocumentFileResultDto
    {
        public string OriginalName { get; set; } = "";

        public string StoredName { get; set; } = "";

        public string RelativePath { get; set; } = "";

        public string FullPath { get; set; } = "";

        public string Extension { get; set; } = "";

        public string MimeType { get; set; } = "";

        public long Size { get; set; }
    }
}

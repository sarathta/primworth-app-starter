namespace NewFramework_Api.Models.Dto
{
    public class HierarchyDocumentCountDto
    {
        public int Id { get; set; }

        public string Name { get; set; }

        public string Type { get; set; }

        public int DocumentCount { get; set; }

        public List<HierarchyDocumentCountDto> Children { get; set; } = new();
    }
}

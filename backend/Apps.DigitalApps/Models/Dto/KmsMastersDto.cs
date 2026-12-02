namespace NewFramework_Api.Models.Dto
{
    public class KmsMastersResponseDto
    {
        public List<KmsMasterTableDto> Masters { get; set; } = new();
    }

    public class KmsMasterTableDto
    {
        public string MasterName { get; set; } = null!;

        public string TableKey { get; set; } = null!;

        public object? Data { get; set; }
    }

    public class KmsMasterInfoDto
    {
        public string MasterName { get; set; } = null!;

        public string TableKey { get; set; } = null!;

        public int Level { get; set; }
    }

    public class KmsMasterHierarchyResponseDto
    {
        public List<KmsMasterInfoDto> Masters { get; set; } = new();

        public List<KmsDisciplineHierarchyDto> Disciplines { get; set; } = new();
    }

    public class KmsDisciplineHierarchyDto
    {
        public int Id { get; set; }

        public string Name { get; set; } = null!;

        public List<KmsSubCategoryHierarchyDto> SubCategories { get; set; } = new();
    }

    public class KmsSubCategoryHierarchyDto
    {
        public int Id { get; set; }

        public string Name { get; set; } = null!;

        public List<KmsComponentTypeHierarchyDto> ComponentTypes { get; set; } = new();
    }

    public class KmsComponentTypeHierarchyDto
    {
        public int Id { get; set; }

        public string Name { get; set; } = null!;

        public List<KmsDocumentTypeHierarchyDto> DocumentTypes { get; set; } = new();
    }

    public class KmsDocumentTypeHierarchyDto
    {
        public int Id { get; set; }

        public string Name { get; set; } = null!;
    }
}

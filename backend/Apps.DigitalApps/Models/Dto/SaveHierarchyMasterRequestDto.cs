namespace NewFramework_Api.Models.Dto
{
    public class SaveHierarchyMasterRequestDto
    {
        public int? Id { get; set; }

        public string TableKey { get; set; } = null!;

        public string Name { get; set; } = null!;

        public int? DisciplineId { get; set; }

        public int? SubCategoryId { get; set; }

        public int? ComponentTypeId { get; set; }
    }
}

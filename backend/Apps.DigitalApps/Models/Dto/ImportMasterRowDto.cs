namespace NewFramework_Api.Models.Dto
{
    public class ImportMasterRowDto
    {
        public string? Name { get; set; }

        public string? KeyName { get; set; }

        public string? DisplayName { get; set; }

        public int? DisplayOrder { get; set; }

        public string? ControlType { get; set; }

        public bool? IsActive { get; set; }

        public bool? IsMultiselect { get; set; }

        public bool? IsRequired { get; set; }

        public string? DisciplineName { get; set; }

        public string? SubCategoryName { get; set; }

        public string? ComponentTypeName { get; set; }
    }
}

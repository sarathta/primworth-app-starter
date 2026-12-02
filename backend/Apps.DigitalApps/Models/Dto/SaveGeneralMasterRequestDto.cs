namespace NewFramework_Api.Models.Dto
{
    public class SaveGeneralMasterRequestDto
    {
        public int? Id { get; set; }

        public string TableKey { get; set; } = null!;

        public string? Name { get; set; }

        public string? KeyName { get; set; }

        public string? DisplayName { get; set; }

        public int? DisplayOrder { get; set; }

        public bool? IsActive { get; set; }

        public bool? IsMultiselect { get; set; }

        public string? ControlType { get; set; }

        public bool? IsRequired { get; set; }
    }
}

namespace NewFramework_Api.Models.Dto
{
    public class DepartmentMasterDto
    {
        public int Id { get; set; }

        public string? Name { get; set; }

        public bool? IsActive { get; set; }

        public DateTime? CreatedOn { get; set; }
    }
}

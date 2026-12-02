namespace NewFramework_Api.Models.Dto
{
    public class UpdateCrewPlanRequestDto
    {
        public string EmployeeId { get; set; } = null!;

        public int Year { get; set; }

        public int Month { get; set; }

        public List<CrewPlanCellDto> Plans { get; set; } = new();
    }
}

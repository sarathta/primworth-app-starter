namespace NewFramework_Api.Models.Dto
{
    public class CrewPlanCalendarDto
    {
        public int Year { get; set; }

        public int Month { get; set; }

        public List<CrewPlanDayDto> Days { get; set; } = new();

        public List<CrewPlanEmployeeDto> Employees { get; set; } = new();
    }

    public class CrewPlanDayDto
    {
        public DateOnly Date { get; set; }

        public int Day { get; set; }

        public string DayName { get; set; } = null!;

        public string Label { get; set; } = null!;
        public int WeekNo { get; set; }
        public bool IsCurrentWeek { get; set; }


    }

    public class CrewPlanEmployeeDto
    {
        public string EmployeeId { get; set; } = null!;

        public string EmployeeName { get; set; } = null!;

        public int? DepartmentId { get; set; }

        public string? Department { get; set; }

        public int? AreaId { get; set; }

        public string? Area { get; set; }

        public string? MobileNo { get; set; }

        public int? DesignationId { get; set; }

        public string? Designation { get; set; }

        public List<CrewPlanCellDto> Plans { get; set; } = new();
    }

    public class CrewPlanCellDto
    {
        public DateOnly Date { get; set; }

        public string Label { get; set; } = null!;

        public int? ShiftId { get; set; }

        public string? ShiftName { get; set; }

        public string Code { get; set; } = string.Empty;

        public int? StatusId { get; set; }

        public string? StatusCode { get; set; }
        public string? Status { get; set; }

        public string? Remarks { get; set; }
 
    }

    public class CrewPlanRequestDto
    {
        public string employeeId { get; set; } = null!;

        public int Year { get; set; }

        public int Month { get; set; }

    }


}

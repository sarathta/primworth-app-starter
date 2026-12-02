namespace NewFramework_Api.Models.Dto
{
    public class DashboardSummaryDto
    {
        public DateOnly FromDate { get; set; }

        public DateOnly ToDate { get; set; }

        public int TotalEmployees { get; set; }

        public int TotalPlans { get; set; }

        public List<DashboardStatusCountDto> StatusCounts { get; set; } = new();

        public DashboardOnDutyDto OnDuty { get; set; } = new();
    }

    public class DashboardOnDutyDto
    {
        public DateOnly CurrentDate { get; set; }

        public TimeOnly CurrentTime { get; set; }

        public List<DashboardActiveShiftDto> ActiveShifts { get; set; } = new();

        public int TotalOnDutyCount { get; set; }
    }

    public class DashboardActiveShiftDto
    {
        public int ShiftId { get; set; }

        public string ShiftName { get; set; } = null!;

        public string ShiftCode { get; set; } = null!;

        public TimeOnly ShiftStartTime { get; set; }

        public TimeOnly ShiftEndTime { get; set; }

        public int OnDutyCount { get; set; }
    }

    public class DashboardStatusCountDto
    {
        public string Code { get; set; } = null!;

        public string Name { get; set; } = null!;

        public int Count { get; set; }

        public decimal Percentage { get; set; }
    }

    public class DashboardEmployeeDetailsDto
    {
        public DateOnly FromDate { get; set; }

        public DateOnly ToDate { get; set; }

        public int TotalRecords { get; set; }

        public List<DashboardEmployeeDetailDto> Employees { get; set; } = new();
    }

    public class DashboardEmployeeDetailDto
    {
        public string EmployeeId { get; set; } = null!;

        public string EmployeeName { get; set; } = null!;

        public string Department { get; set; } = null!;

        public string Area { get; set; } = null!;

        public string Designation { get; set; } = null!;

        public string? MobileNo { get; set; }

        public DateOnly? PlanDate { get; set; }

        public string? Status { get; set; }

        public string? StatusCode { get; set; }

        public string? Shift { get; set; }
    }
}

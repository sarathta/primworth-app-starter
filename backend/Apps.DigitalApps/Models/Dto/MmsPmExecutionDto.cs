namespace NewFramework_Api.Models.Dto
{
    public class PmAssignedScheduleListResponseDto
    {
        public List<PmAssignedScheduleDto> Schedules { get; set; } = new();
    }

    public class PmAssignedScheduleDto
    {
        public int Id { get; set; }

        public string ScheduleCode { get; set; } = null!;

        public int ProjectEquipmentId { get; set; }

        public string EquipmentName { get; set; } = null!;

        public string EquipmentPath { get; set; } = null!;

        public string Title { get; set; } = null!;

        public int FrequencyId { get; set; }

        public string FrequencyName { get; set; } = null!;

        public string NextDueDate { get; set; } = null!;

        public decimal? EstimatedHours { get; set; }

        public int StatusId { get; set; }

        public string StatusName { get; set; } = null!;

        public bool IsActive { get; set; }

        public string DueStatus { get; set; } = null!;

        public int ItemCount { get; set; }

        public List<PmAssignedScheduleItemDto> Items { get; set; } = new();
    }

    public class PmAssignedScheduleItemDto
    {
        public int Id { get; set; }

        public int ProjectSubsystemId { get; set; }

        public string SubsystemName { get; set; } = null!;

        public int DisciplineId { get; set; }

        public string DisciplineName { get; set; } = null!;

        public int StatusId { get; set; }

        public string StatusName { get; set; } = null!;

        public string NextDueDate { get; set; } = null!;

        public string DueStatus { get; set; } = null!;
    }

    public class StartAssignedPmExecutionRequestDto
    {
        public string EmployeeId { get; set; } = null!;
    }
}

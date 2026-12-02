namespace NewFramework_Api.Models.Dto
{
    public class PmScheduleListResponseDto
    {
        public List<PmScheduleListItemDto> Schedules { get; set; } = new();
    }

    public class PmScheduleListItemDto
    {
        public int Id { get; set; }

        public string ScheduleCode { get; set; } = null!;

        public int ProjectEquipmentId { get; set; }

        public string EquipmentName { get; set; } = null!;

        public string EquipmentPath { get; set; } = null!;

        public string Title { get; set; } = null!;

        public string? Description { get; set; }

        public int FrequencyId { get; set; }

        public string FrequencyName { get; set; } = null!;

        public string NextDueDate { get; set; } = null!;

        public decimal? EstimatedHours { get; set; }

        public int StatusId { get; set; }

        public string StatusName { get; set; } = null!;

        public int ItemCount { get; set; }

        public int AssigneeCount { get; set; }

        public string? AssignedSummary { get; set; }

        public bool IsActive { get; set; }

        public string DueStatus { get; set; } = null!;
    }

    public class SavePmScheduleRequestDto
    {
        public int ProjectEquipmentId { get; set; }

        public string Title { get; set; } = null!;

        public string? Description { get; set; }

        public int FrequencyId { get; set; }

        public string NextDueDate { get; set; } = null!;

        public decimal? EstimatedHours { get; set; }

        public bool IsActive { get; set; } = true;
    }

    public class UpdatePmScheduleRequestDto
    {
        public string Title { get; set; } = null!;

        public string? Description { get; set; }

        public int FrequencyId { get; set; }

        public string NextDueDate { get; set; } = null!;

        public decimal? EstimatedHours { get; set; }

        public bool IsActive { get; set; } = true;

        public List<SavePmScheduleItemDto>? Items { get; set; }
    }

    public class SavePmScheduleItemsRequestDto
    {
        public List<SavePmScheduleItemDto> Items { get; set; } = new();
    }

    public class SavePmScheduleItemDto
    {
        public int ProjectSubsystemId { get; set; }

        public string AssignedEmployeeId { get; set; } = null!;
    }

    public class PmScheduleDetailDto
    {
        public int Id { get; set; }

        public string ScheduleCode { get; set; } = null!;

        public int ProjectEquipmentId { get; set; }

        public string EquipmentName { get; set; } = null!;

        public string EquipmentPath { get; set; } = null!;

        public string Title { get; set; } = null!;

        public string? Description { get; set; }

        public int FrequencyId { get; set; }

        public string FrequencyName { get; set; } = null!;

        public string NextDueDate { get; set; } = null!;

        public decimal? EstimatedHours { get; set; }

        public int StatusId { get; set; }

        public string StatusName { get; set; } = null!;

        public bool IsActive { get; set; }

        public string DueStatus { get; set; } = null!;

        public List<PmScheduleDisciplineGroupDto> Disciplines { get; set; } = new();
    }

    public class PmScheduleDisciplineGroupDto
    {
        public int DisciplineId { get; set; }

        public string DisciplineName { get; set; } = null!;

        public List<PmScheduleAssignedItemDto> Items { get; set; } = new();
    }

    public class PmScheduleAssignedItemDto
    {
        public int Id { get; set; }

        public int ProjectSubsystemId { get; set; }

        public string SubsystemName { get; set; } = null!;

        public string AssignedEmployeeId { get; set; } = null!;

        public string AssignedEmployeeLabel { get; set; } = null!;

        public int StatusId { get; set; }

        public string StatusName { get; set; } = null!;

        public string NextDueDate { get; set; } = null!;

        public string DueStatus { get; set; } = null!;
    }

    public class PmEngineerListResponseDto
    {
        public List<PmEngineerOptionDto> Engineers { get; set; } = new();
    }

    public class PmEngineerOptionDto
    {
        public string Id { get; set; } = null!;

        public string Name { get; set; } = null!;

        public string Label { get; set; } = null!;
    }

    public class PmEquipmentSubsystemGroupResponseDto
    {
        public int ProjectEquipmentId { get; set; }

        public List<PmAvailableDisciplineGroupDto> Disciplines { get; set; } = new();
    }

    public class PmAvailableDisciplineGroupDto
    {
        public int DisciplineId { get; set; }

        public string DisciplineName { get; set; } = null!;

        public List<PmAvailableSubsystemDto> Subsystems { get; set; } = new();
    }

    public class PmAvailableSubsystemDto
    {
        public int ProjectSubsystemId { get; set; }

        public string SubsystemName { get; set; } = null!;
    }

    public class PmScheduleDeleteImpactDto
    {
        public int ScheduleId { get; set; }

        public string ScheduleCode { get; set; } = null!;

        public string Title { get; set; } = null!;

        public int ExecutionCount { get; set; }

        public int ChecklistHistoryCount { get; set; }
    }
}

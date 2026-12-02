namespace NewFramework_Api.Models.Dto
{
    public class PmInProgressExecutionListResponseDto
    {
        public List<PmInProgressExecutionItemDto> Executions { get; set; } = new();
    }

    public class PmInProgressExecutionItemDto
    {
        public int Id { get; set; }

        public string ExecutionCode { get; set; } = null!;

        public int PmScheduleId { get; set; }

        public string ScheduleCode { get; set; } = null!;

        public int ProjectEquipmentId { get; set; }

        public int? ProjectSubsystemId { get; set; }

        public string? SubsystemName { get; set; }

        public string EquipmentName { get; set; } = null!;

        public string EquipmentPath { get; set; } = null!;

        public string Title { get; set; } = null!;

        public string FrequencyName { get; set; } = null!;

        public string PlannedDueDate { get; set; } = null!;

        public string? StartTime { get; set; }

        public string? AssignedTo { get; set; }

        public int ChecklistItemCount { get; set; }

        public int SubsystemCount { get; set; }
    }

    public class PmExecutionChecklistResponseDto
    {
        public int ExecutionId { get; set; }

        public string ExecutionCode { get; set; } = null!;

        public int PmScheduleId { get; set; }

        public string ScheduleCode { get; set; } = null!;

        public string EquipmentName { get; set; } = null!;

        public string EquipmentPath { get; set; } = null!;

        public string Title { get; set; } = null!;

        public string FrequencyName { get; set; } = null!;

        public string PlannedDueDate { get; set; } = null!;

        public string? StartTime { get; set; }

        public string? AssignedTo { get; set; }

        public List<PmExecutionChecklistSubsystemDto> Subsystems { get; set; } = new();
    }

    public class PmExecutionChecklistSubsystemDto
    {
        public int ProjectSubsystemId { get; set; }

        public string SubsystemName { get; set; } = null!;

        public string? DisciplineName { get; set; }

        public List<PmExecutionChecklistItemDto> Items { get; set; } = new();
    }

    public class PmExecutionChecklistItemDto
    {
        public int ChecklistId { get; set; }

        public int ProjectSubsystemId { get; set; }

        public string Name { get; set; } = null!;

        public string? WhatToCheck { get; set; }

        public string? HowToCheck { get; set; }

        public int SequenceNo { get; set; }

        public bool IsMandatory { get; set; }

        public bool InputRequired { get; set; }

        public string? InputType { get; set; }
    }

    public class ClosePmExecutionRequestDto
    {
        public string? EmployeeId { get; set; }

        public int? ProjectSubsystemId { get; set; }

        public string? Remarks { get; set; }

        public List<ClosePmExecutionChecklistItemDto> Items { get; set; } = new();

        public List<ClosePmExecutionPartItemDto> PartItems { get; set; } = new();
    }

    public class ClosePmExecutionPartItemDto
    {
        public int ItemId { get; set; }

        public decimal ConsumedQty { get; set; }

        public decimal ReturnedQty { get; set; }
    }

    public class ClosePmExecutionChecklistItemDto
    {
        public int ChecklistId { get; set; }

        public int ProjectSubsystemId { get; set; }

        public bool IsChecked { get; set; }

        public string? Value { get; set; }
    }

    public class PmScheduleExecutionHistoryResponseDto
    {
        public int ScheduleId { get; set; }

        public string ScheduleCode { get; set; } = null!;

        public string Title { get; set; } = null!;

        public string EquipmentName { get; set; } = null!;

        public List<PmScheduleExecutionHistoryRecordDto> Records { get; set; } = new();
    }

    public class PmScheduleExecutionHistoryRecordDto
    {
        public string ClosedOn { get; set; } = null!;

        public string? ClosedBy { get; set; }

        public string? StartTime { get; set; }

        public string? Remarks { get; set; }

        public List<PmScheduleExecutionHistorySubsystemDto> Subsystems { get; set; } = new();

        public List<PartRequestByParentDto> PartRequests { get; set; } = new();
    }

    public class PmScheduleExecutionHistorySubsystemDto
    {
        public int ProjectSubsystemId { get; set; }

        public string SubsystemName { get; set; } = null!;

        public List<PmScheduleExecutionHistoryItemDto> Items { get; set; } = new();
    }

    public class PmScheduleExecutionHistoryItemDto
    {
        public int ChecklistId { get; set; }

        public string Name { get; set; } = null!;

        public string? WhatToCheck { get; set; }

        public string? HowToCheck { get; set; }

        public bool IsMandatory { get; set; }

        public bool IsChecked { get; set; }

        public string? Value { get; set; }
    }
}

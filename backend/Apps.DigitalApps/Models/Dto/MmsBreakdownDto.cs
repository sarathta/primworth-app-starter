namespace NewFramework_Api.Models.Dto
{
    public class BreakdownListResponseDto
    {
        public List<BreakdownListItemDto> Breakdowns { get; set; } = new();
    }

    public class BreakdownListItemDto
    {
        public int Id { get; set; }

        public string BreakdownCode { get; set; } = null!;

        public int ProjectEquipmentId { get; set; }

        public string EquipmentName { get; set; } = null!;

        public string EquipmentPath { get; set; } = null!;

        public int SeverityId { get; set; }

        public string SeverityName { get; set; } = null!;

        public string ReportedOn { get; set; } = null!;

        public string? OccurredOn { get; set; }

        public string? StartTime { get; set; }

        public string? EndTime { get; set; }

        public string? ActualStartTime { get; set; }

        public string? ActualEndTime { get; set; }

        public string FailureDescription { get; set; } = null!;

        public string? AssignedTo { get; set; }

        public int StatusId { get; set; }

        public string StatusName { get; set; } = null!;

        public string? Remarks { get; set; }

        public int SubsystemCount { get; set; }

        public string SubsystemSummary { get; set; } = null!;

        public List<BreakdownSubsystemDto> Subsystems { get; set; } = new();

        public BreakdownResolutionDto? Resolution { get; set; }
    }

    public class BreakdownResolutionDto
    {
        public string RootCause { get; set; } = null!;

        public string? CorrectiveAction { get; set; }

        public string? ResolutionDetails { get; set; }

        public string? PreventiveSuggestion { get; set; }

        public string? Remarks { get; set; }

        public decimal? LabourHours { get; set; }

        public decimal? LabourCost { get; set; }

        public string? ClosedOn { get; set; }

        public string? ClosedBy { get; set; }
    }

    public class BreakdownSubsystemDto
    {
        public int ProjectSubsystemId { get; set; }

        public string SubsystemName { get; set; } = null!;
    }

    public class SaveBreakdownRequestDto
    {
        public int ProjectEquipmentId { get; set; }

        public int SeverityId { get; set; }

        public string FailureDescription { get; set; } = null!;

        public string? AssignedTo { get; set; }

        public string? Remarks { get; set; }

        public string? OccurredOn { get; set; }

        public List<int> ProjectSubsystemIds { get; set; } = new();
    }

    public class UpdateBreakdownRequestDto
    {
        public int SeverityId { get; set; }

        public string FailureDescription { get; set; } = null!;

        public string? AssignedTo { get; set; }

        public string? Remarks { get; set; }

        public string? OccurredOn { get; set; }

        public List<int> ProjectSubsystemIds { get; set; } = new();
    }

    public class CloseBreakdownPartItemDto
    {
        public int ItemId { get; set; }

        public decimal ConsumedQty { get; set; }

        public decimal ReturnedQty { get; set; }
    }

    public class CloseBreakdownRequestDto
    {
        public string RootCause { get; set; } = null!;

        public string? CorrectiveAction { get; set; }

        public string? ResolutionDetails { get; set; }

        public string? PreventiveSuggestion { get; set; }

        public string? Remarks { get; set; }

        public decimal? LabourHours { get; set; }

        public decimal? LabourCost { get; set; }

        public string? ActualStartTime { get; set; }

        public string? ActualEndTime { get; set; }

        public List<CloseBreakdownPartItemDto> PartItems { get; set; } = new();
    }
}

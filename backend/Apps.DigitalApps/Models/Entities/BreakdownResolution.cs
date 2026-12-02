using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class BreakdownResolution
{
    public int Id { get; set; }

    public int BreakdownLogId { get; set; }

    public string RootCause { get; set; } = null!;

    public string? CorrectiveAction { get; set; }

    public string? ResolutionDetails { get; set; }

    public string? PreventiveSuggestion { get; set; }

    public string? Remarks { get; set; }

    public decimal? LabourHours { get; set; }

    public decimal? LabourCost { get; set; }

    public DateTime? ClosedOn { get; set; }

    public string? ClosedBy { get; set; }

    public DateTime CreatedOn { get; set; }

    public string? CreatedBy { get; set; }

    public DateTime? UpdatedOn { get; set; }

    public string? UpdatedBy { get; set; }

    public virtual BreakdownLog BreakdownLog { get; set; } = null!;
}

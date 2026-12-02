using System;
using System.Collections.Generic;

namespace NewFramework_Api.Models.Entities;

public partial class PmSchedule
{
    public int Id { get; set; }

    public string ScheduleCode { get; set; } = null!;

    public int ProjectEquipmentId { get; set; }

    public string Title { get; set; } = null!;

    public string? Description { get; set; }

    public int FrequencyId { get; set; }

    public DateOnly NextDueDate { get; set; }

    public decimal? EstimatedHours { get; set; }

    public int StatusId { get; set; }

    public bool IsActive { get; set; }

    public DateTime CreatedOn { get; set; }

    public string? CreatedBy { get; set; }

    public virtual GlobalMasterFrequency Frequency { get; set; } = null!;

    public virtual ICollection<PmScheduleItem> PmScheduleItems { get; set; } = new List<PmScheduleItem>();

    public virtual GmEquipmentInstance ProjectEquipment { get; set; } = null!;

    public virtual GlobalMasterStatus Status { get; set; } = null!;
}

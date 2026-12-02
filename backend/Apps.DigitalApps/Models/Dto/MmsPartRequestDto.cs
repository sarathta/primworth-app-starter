namespace NewFramework_Api.Models.Dto
{
    public class SavePartRequestDto
    {
        public string RequestFrom { get; set; } = null!;

        public int ParentId { get; set; }

        public int ProjectSubsystemId { get; set; }

        public string? Remarks { get; set; }

        public List<SavePartRequestItemDto> Items { get; set; } = new();
    }

    public class SavePartRequestItemDto
    {
        public int PartId { get; set; }

        public decimal RequestedQty { get; set; }
    }

    public class PartRequestByParentListResponseDto
    {
        public List<PartRequestByParentDto> Requests { get; set; } = new();
    }

    public class PartRequestByParentDto
    {
        public int Id { get; set; }

        public string Code { get; set; } = null!;

        public string RequestFrom { get; set; } = null!;

        public int? ParentId { get; set; }

        public int ProjectSubsystemId { get; set; }

        public string SubsystemName { get; set; } = null!;

        public int StatusId { get; set; }

        public string StatusName { get; set; } = null!;

        public string RequestedOn { get; set; } = null!;

        public string? Remarks { get; set; }

        public List<PartRequestItemByParentDto> Items { get; set; } = new();
    }

    public class PartRequestItemByParentDto
    {
        public int Id { get; set; }

        public int PartId { get; set; }

        public string PartName { get; set; } = null!;

        public string? PartNumber { get; set; }

        public string? PartDescription { get; set; }

        public string? Uom { get; set; }

        public decimal RequestedQty { get; set; }

        public decimal AllocatedQty { get; set; }

        public decimal ConsumedQty { get; set; }

        public decimal ReturnedQty { get; set; }
    }

    public class MasterPartListResponseDto
    {
        public List<MasterPartDto> Parts { get; set; } = new();
    }

    public class MasterPartDto
    {
        public int Id { get; set; }

        public string PartCode { get; set; } = null!;

        public string PartName { get; set; } = null!;

        public string? Specification { get; set; }

        public string? Uom { get; set; }

        public decimal? MinStockQty { get; set; }

        public decimal? MaxStockQty { get; set; }
    }
}

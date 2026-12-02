namespace NewFramework_Api.Models.Dto
{
    public class MmsEquipmentHierarchyViewResponseDto
    {
        public List<MmsEquipmentTreeNodeDto> MasterHierarchy { get; set; } = new();

        public List<MmsEquipmentTreeNodeDto> ProjectHierarchy { get; set; } = new();

        public int TotalMasterEquipments { get; set; }

        public int TotalProjectEquipments { get; set; }
    }

    public class MmsEquipmentTreeNodeDto
    {
        public string Key { get; set; } = null!;

        public string NodeType { get; set; } = null!;

        public int Id { get; set; }

        public string Name { get; set; } = null!;

        public int Count { get; set; }

        public List<MmsEquipmentTreeNodeDto> Children { get; set; } = new();
    }

    public class MmsMasterEquipmentDetailDto
    {
        public int Id { get; set; }

        public string Name { get; set; } = null!;

        public string? Description { get; set; }

        public bool IsActive { get; set; }

        public string FacilityName { get; set; } = null!;

        public string Path { get; set; } = null!;

        public int SubsystemCount { get; set; }

        public List<MmsEquipmentSubsystemItemDto> Subsystems { get; set; } = new();
    }

    public class MmsProjectEquipmentDetailDto
    {
        public int Id { get; set; }

        public string Name { get; set; } = null!;

        public string? Description { get; set; }

        public bool IsActive { get; set; }

        public string ProjectName { get; set; } = null!;

        public string FacilityName { get; set; } = null!;

        public string EquipmentTypeName { get; set; } = null!;

        public string? Model { get; set; }

        public string? Manufacturer { get; set; }

        public string? SerialNumber { get; set; }

        public string? InstallationDate { get; set; }

        public string? SeverityName { get; set; }

        public string Path { get; set; } = null!;

        public int SubsystemCount { get; set; }

        public List<MmsEquipmentSubsystemItemDto> Subsystems { get; set; } = new();
    }

    public class MmsProjectSubsystemDetailDto
    {
        public int Id { get; set; }

        public string Name { get; set; } = null!;

        public string MasterSubsystemName { get; set; } = null!;

        public string? DisciplineName { get; set; }

        public bool IsActive { get; set; }

        public string ProjectName { get; set; } = null!;

        public string FacilityName { get; set; } = null!;

        public string EquipmentInstanceName { get; set; } = null!;

        public string EquipmentTypeName { get; set; } = null!;

        public string Path { get; set; } = null!;

        public List<MmsEquipmentChecklistItemDto> Checklists { get; set; } = new();
    }

    public class MmsEquipmentSubsystemItemDto
    {
        public int Id { get; set; }

        public string Name { get; set; } = null!;

        public string? DisciplineName { get; set; }

        public bool IsActive { get; set; }

        public int ChecklistCount { get; set; }

        public List<MmsEquipmentChecklistItemDto> Checklists { get; set; } = new();
    }

    public class MmsEquipmentChecklistItemDto
    {
        public int Id { get; set; }

        public int ChecklistId { get; set; }

        public string Name { get; set; } = null!;

        public int SequenceNo { get; set; }

        public bool IsMandatory { get; set; }
    }
}

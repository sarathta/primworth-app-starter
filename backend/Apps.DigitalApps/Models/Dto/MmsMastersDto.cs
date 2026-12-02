namespace NewFramework_Api.Models.Dto
{
    public class MmsMastersResponseDto
    {
        public List<MmsMasterTableDto> Masters { get; set; } = new();
    }

    public class MmsMasterTableDto
    {
        public string MasterName { get; set; } = null!;

        public string TableKey { get; set; } = null!;

        public object? Data { get; set; }
    }

    public class MmsMasterHierarchyResponseDto
    {
        public List<MmsMasterInfoDto> Masters { get; set; } = new();

        public List<MmsFacilityHierarchyDto> Facilities { get; set; } = new();
    }

    public class MmsMasterInfoDto
    {
        public string MasterName { get; set; } = null!;

        public string TableKey { get; set; } = null!;

        public int Level { get; set; }
    }

    public class MmsFacilityHierarchyDto
    {
        public int Id { get; set; }

        public string Name { get; set; } = null!;

        public string Description { get; set; } = null!;

        public List<MmsEquipmentHierarchyDto> Equipments { get; set; } = new();
    }

    public class MmsEquipmentHierarchyDto
    {
        public int Id { get; set; }

        public int FacilityId { get; set; }

        public string Name { get; set; } = null!;

        public string Description { get; set; } = null!;

        public List<MmsSubsystemHierarchyDto> Subsystems { get; set; } = new();
    }

    public class MmsSubsystemHierarchyDto
    {
        public int Id { get; set; }

        public int EquipmentId { get; set; }

        public int DisciplineId { get; set; }

        public string DisciplineName { get; set; } = null!;

        public string Name { get; set; } = null!;

        public string Description { get; set; } = null!;

        public List<MmsChecklistHierarchyDto> Checklists { get; set; } = new();
    }

    public class MmsChecklistHierarchyDto
    {
        public int Id { get; set; }

        public int ChecklistId { get; set; }

        public string Name { get; set; } = null!;

        public int SequenceNo { get; set; }

        public bool IsMandatory { get; set; }

        public string Description { get; set; } = null!;
    }

    public class MmsProjectMastersResponseDto
    {
        public List<MmsMasterInfoDto> Masters { get; set; } = new();

        public List<MmsProjectHierarchyResponseDto> Projects { get; set; } = new();
    }
}

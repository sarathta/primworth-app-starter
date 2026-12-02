namespace NewFramework_Api.Models.Dto
{
    public class MmsProjectHierarchyResponseDto
    {
        public int ProjectId { get; set; }

        public string ProjectName { get; set; } = null!;

        public string? Description { get; set; }

        public List<MmsProjectFacilityHierarchyDto> Facilities { get; set; } = new();
    }

    public class MmsProjectFacilityHierarchyDto
    {
        public int Id { get; set; }

        public int FacilityTypeId { get; set; }

        public string FacilityTypeName { get; set; } = null!;

        public string Name { get; set; } = null!;

        public string? Description { get; set; }

        public List<MmsProjectEquipmentHierarchyDto> Equipments { get; set; } = new();
    }

    public class MmsProjectEquipmentHierarchyDto
    {
        public int Id { get; set; }

        public int EquipmentTypeId { get; set; }

        public string EquipmentTypeName { get; set; } = null!;

        public string Name { get; set; } = null!;

        public string? Model { get; set; }

        public string? Manufacturer { get; set; }

        public string? Description { get; set; }

        public List<MmsProjectSubsystemHierarchyDto> Subsystems { get; set; } = new();
    }

    public class MmsProjectSubsystemHierarchyDto
    {
        public int Id { get; set; }

        public int SubsystemTypeId { get; set; }

        public int? DisciplineId { get; set; }

        public string? DisciplineName { get; set; }

        public string Name { get; set; } = null!;
    }
}

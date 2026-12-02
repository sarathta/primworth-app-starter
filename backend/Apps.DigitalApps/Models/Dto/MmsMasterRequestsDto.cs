namespace NewFramework_Api.Models.Dto
{
    public class SaveMmsHierarchyMasterRequestDto
    {
        public int? Id { get; set; }

        public string TableKey { get; set; } = null!;

        public string Name { get; set; } = null!;

        public string? Description { get; set; }

        public bool IsActive { get; set; } = true;

        public int? FacilityId { get; set; }

        public int? EquipmentId { get; set; }

        public int? DisciplineId { get; set; }

        public int? SubsystemId { get; set; }

        public int? ChecklistId { get; set; }

        public List<int>? ChecklistIds { get; set; }

        public int? SequenceNo { get; set; }

        public bool IsMandatory { get; set; } = true;
    }

    public class SaveMmsGlobalMasterRequestDto
    {
        public int? Id { get; set; }

        public string TableKey { get; set; } = null!;

        public string Name { get; set; } = null!;

        public string? Description { get; set; }

        public bool IsActive { get; set; } = true;

        public bool InputRequired { get; set; }

        public bool IsMandatory { get; set; }

        public string? WhatToCheck { get; set; }

        public string? HowToCheck { get; set; }

        public string? InputType { get; set; }
    }

    public class SaveMmsProjectMasterRequestDto
    {
        public int? Id { get; set; }

        public string TableKey { get; set; } = null!;

        public string Name { get; set; } = null!;

        public string? Description { get; set; }

        public bool IsActive { get; set; } = true;

        public int? ProjectId { get; set; }

        public int? FacilityId { get; set; }

        public int? ProjectFacilityId { get; set; }

        public int? EquipmentId { get; set; }

        public string? Model { get; set; }

        public string? Manufacturer { get; set; }

        public string? SerialNumber { get; set; }

        public DateOnly? InstallationDate { get; set; }

        public int? SeverityId { get; set; }
    }

}

using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NewFramework_Api.Models.Context;
using NewFramework_Api.Models.Dto;

namespace NewFramework_Api.Controllers.MMS
{
    [Route("api/MMS/[controller]")]
    [ApiController]
    public class EquipmentsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public EquipmentsController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet("GetProjectEquipment/{id:int}")]
        public async Task<IActionResult> GetProjectEquipment(int id, [FromQuery] int? projectSubsystemId = null)
        {
            try
            {
                var equipment = await _context.GmEquipmentInstances
                    .AsNoTracking()
                    .Include(e => e.Equipment)
                    .Include(e => e.Severity)
                    .Include(e => e.ProjectFacility)
                        .ThenInclude(f => f.Project)
                    .Include(e => e.ProjectSubsystems)
                        .ThenInclude(s => s.Discipline)
                    .Include(e => e.ProjectSubsystems)
                        .ThenInclude(s => s.Subsystem)
                            .ThenInclude(ms => ms.SubsystemChecklists)
                                .ThenInclude(c => c.Checklist)
                    .FirstOrDefaultAsync(e => e.Id == id);

                if (equipment is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "Project equipment not found." });
                }

                var projectSubsystems = equipment.ProjectSubsystems.AsEnumerable();

                if (projectSubsystemId.HasValue)
                {
                    projectSubsystems = projectSubsystems.Where(s => s.Id == projectSubsystemId.Value);
                    if (!projectSubsystems.Any())
                    {
                        return BadRequest(new MasterApiResponseDto
                        {
                            Message = "The selected subsystem does not belong to this equipment instance."
                        });
                    }
                }

                var subsystems = projectSubsystems
                    .OrderBy(s => s.Id)
                    .Select(s =>
                    {
                        var checklists = s.Subsystem.SubsystemChecklists
                            .OrderBy(c => c.SequenceNo)
                            .ThenBy(c => c.Checklist.Name)
                            .Select(c => new MmsEquipmentChecklistItemDto
                            {
                                Id = c.Id,
                                ChecklistId = c.ChecklistId,
                                Name = c.Checklist.Name,
                                SequenceNo = c.SequenceNo,
                                IsMandatory = c.IsMandatory
                            })
                            .ToList();

                        return new MmsEquipmentSubsystemItemDto
                        {
                            Id = s.Id,
                            Name = s.Name,
                            DisciplineName = s.Discipline?.Name,
                            IsActive = s.IsActive,
                            ChecklistCount = checklists.Count,
                            Checklists = checklists
                        };
                    })
                    .ToList();

                var detail = new MmsProjectEquipmentDetailDto
                {
                    Id = equipment.Id,
                    Name = equipment.Name,
                    Description = equipment.Description,
                    IsActive = equipment.IsActive,
                    ProjectName = equipment.ProjectFacility.Project.Name,
                    FacilityName = equipment.ProjectFacility.Name,
                    EquipmentTypeName = equipment.Equipment.Name,
                    Model = equipment.Model,
                    Manufacturer = equipment.Manufacturer,
                    SerialNumber = equipment.SerialNumber,
                    InstallationDate = equipment.InstallationDate?.ToString("yyyy-MM-dd"),
                    SeverityName = equipment.Severity?.Name,
                    Path = $"{equipment.ProjectFacility.Project.Name} / {equipment.ProjectFacility.Name} / {equipment.Name}",
                    SubsystemCount = subsystems.Count,
                    Subsystems = subsystems
                };

                return Ok(detail);
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to load project equipment details.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpGet("GetProjectSubsystem/{id:int}")]
        public async Task<IActionResult> GetProjectSubsystem(int id)
        {
            try
            {
                var subsystem = await _context.ProjectSubsystems
                    .AsNoTracking()
                    .Include(s => s.Discipline)
                    .Include(s => s.Subsystem)
                        .ThenInclude(ms => ms.SubsystemChecklists)
                            .ThenInclude(c => c.Checklist)
                    .Include(s => s.ProjectEquipment)
                        .ThenInclude(e => e.Equipment)
                    .Include(s => s.ProjectEquipment)
                        .ThenInclude(e => e.ProjectFacility)
                            .ThenInclude(f => f.Project)
                    .FirstOrDefaultAsync(s => s.Id == id);

                if (subsystem is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "Project subsystem not found." });
                }

                var checklists = subsystem.Subsystem.SubsystemChecklists
                    .OrderBy(c => c.SequenceNo)
                    .ThenBy(c => c.Checklist.Name)
                    .Select(c => new MmsEquipmentChecklistItemDto
                    {
                        Id = c.Id,
                        ChecklistId = c.ChecklistId,
                        Name = c.Checklist.Name,
                        SequenceNo = c.SequenceNo,
                        IsMandatory = c.IsMandatory
                    })
                    .ToList();

                var equipment = subsystem.ProjectEquipment;
                var facility = equipment.ProjectFacility;
                var project = facility.Project;

                var detail = new MmsProjectSubsystemDetailDto
                {
                    Id = subsystem.Id,
                    Name = subsystem.Name,
                    MasterSubsystemName = subsystem.Subsystem.Name,
                    DisciplineName = subsystem.Discipline?.Name,
                    IsActive = subsystem.IsActive,
                    ProjectName = project.Name,
                    FacilityName = facility.Name,
                    EquipmentInstanceName = equipment.Name,
                    EquipmentTypeName = equipment.Equipment.Name,
                    Path = $"{project.Name} / {facility.Name} / {equipment.Name} / {subsystem.Name}",
                    Checklists = checklists
                };

                return Ok(detail);
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to load project subsystem details.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }
    }
}

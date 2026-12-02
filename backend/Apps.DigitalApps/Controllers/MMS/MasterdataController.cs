using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NewFramework_Api.Models.Context;
using NewFramework_Api.Models.Dto;
using NewFramework_Api.Models.Entities;
using Npgsql;

namespace NewFramework_Api.Controllers.MMS
{
    [Route("api/MMS/[controller]")]
    [ApiController]
    public partial class MasterdataController : ControllerBase
    {
        private readonly AppDbContext _context;

        private static readonly List<(string MasterName, string TableKey)> HierarchyMasterTables =
        [
            ("Facility", "gm_facility_type"),
            ("Equipment", "gm_equipment_type"),
            ("Subsystem", "mms_master_subsystem"),
            ("Checklist Mapping", "subsystem_checklist"),
        ];

        private static readonly List<(string MasterName, string TableKey)> GlobalMasterTables =
        [
            ("Disciplines", "global_master_disciplines"),
            ("Frequency", "global_master_frequency"),
            ("Severity", "global_master_severity"),
            ("Status", "global_master_status"),
            ("Checklist", "mms_master_checklist"),
        ];

        private static readonly List<(string MasterName, string TableKey)> ProjectMasterTables =
        [
            ("Project", "projects"),
            ("Project Facility", "gm_facility_instance"),
            ("Project Equipment", "gm_equipment_instance"),
            ("Project Subsystem", "project_subsystem"),
        ];

        public MasterdataController(AppDbContext context)
        {
            _context = context;
        }

        private static MasterApiResponseDto MasterResponse(string message, string? tableKey = null, object? data = null) =>
            new() { Message = message, TableKey = tableKey, Data = data };

        // ─── Load (3 GET — one per tab) ────────────────────────────────────

        [HttpGet("GetHierarchyMasters")]
        public async Task<IActionResult> GetHierarchyMasters()
        {
            try
            {
                var facilities = await _context.GmFacilityTypes
                    .AsNoTracking()
                    .OrderBy(f => f.Id)
                    .Select(f => new MmsFacilityHierarchyDto
                    {
                        Id = f.Id,
                        Name = f.Name,
                        Description = f.Description  ?? "",
                        Equipments = f.GmEquipmentTypes
                            .OrderBy(e => e.Id)
                            .Select(e => new MmsEquipmentHierarchyDto
                            {
                                Id = e.Id,
                                FacilityId = e.FacilityId,
                                Name = e.Name,
                                Description = e.Description ?? "",
                                Subsystems = e.MmsMasterSubsystems
                                    .OrderBy(s => s.Id)
                                    .Select(s => new MmsSubsystemHierarchyDto
                                    {
                                        Id = s.Id,
                                        EquipmentId = s.EquipmentId,
                                        DisciplineId = s.DisciplineId,
                                        DisciplineName = s.Discipline.Name,
                                        Name = s.Name,
                                        Description = s.Description??"",
                                        Checklists = s.SubsystemChecklists
                                            .OrderBy(c => c.SequenceNo)
                                            .Select(c => new MmsChecklistHierarchyDto
                                            {
                                                Id = c.Id,
                                                ChecklistId = c.ChecklistId,
                                                Name = c.Checklist.Name,
                                                Description = c.Checklist.Description ?? "",
                                                SequenceNo = c.SequenceNo,
                                                IsMandatory = c.Checklist.IsMandatory
                                            })
                                            .ToList()
                                    })
                                    .ToList()
                            })
                            .ToList()
                    })
                    .ToListAsync();

                return Ok(new MmsMasterHierarchyResponseDto
                {
                    Masters = HierarchyMasterTables
                        .Select((m, i) => new MmsMasterInfoDto { MasterName = m.MasterName, TableKey = m.TableKey, Level = i + 1 })
                        .ToList(),
                    Facilities = facilities
                });
            }
            catch (Exception ex)
            {
                return Error("Failed to load MMS hierarchy masters.", ex);
            }
        }

        [HttpGet("GetGlobalMasters")]
        public async Task<IActionResult> GetGlobalMasters()
        {
            try
            {
                var response = new MmsMastersResponseDto();
                foreach (var master in GlobalMasterTables)
                {
                    response.Masters.Add(new MmsMasterTableDto
                    {
                        MasterName = master.MasterName,
                        TableKey = master.TableKey,
                        Data = await GetGlobalMasterDataAsync(master.TableKey)
                    });
                }
                return Ok(response);
            }
            catch (Exception ex)
            {
                return Error("Failed to load MMS global masters.", ex);
            }
        }

        [HttpGet("GetProjectMasters")]
        public async Task<IActionResult> GetProjectMasters()
        {
            try
            {
                var projects = await _context.Projects
                    .AsNoTracking()
                    .OrderBy(x => x.Name)
                    .Select(x => new MmsProjectHierarchyResponseDto
                    {
                        ProjectId = x.Id,
                        ProjectName = x.Name,
                        Description = x.Description,
                        Facilities = x.GmFacilityInstances
                            .OrderBy(f => f.Id)
                            .Select(f => new MmsProjectFacilityHierarchyDto
                            {
                                Id = f.Id,
                                FacilityTypeId = f.FacilityId,
                                FacilityTypeName = f.Facility.Name,
                                Name = f.Name,
                                Description = f.Description,
                                Equipments = f.GmEquipmentInstances
                                    .OrderBy(e => e.Id)
                                    .Select(e => new MmsProjectEquipmentHierarchyDto
                                    {
                                        Id = e.Id,
                                        EquipmentTypeId = e.EquipmentId,
                                        EquipmentTypeName = e.Equipment.Name,
                                        Name = e.Name,
                                        Model = e.Model,
                                        Manufacturer = e.Manufacturer,
                                        Description = e.Description,
                                        Subsystems = e.ProjectSubsystems
                                            .OrderBy(s => s.Id)
                                            .Select(s => new MmsProjectSubsystemHierarchyDto
                                            {
                                                Id = s.Id,
                                                SubsystemTypeId = s.SubsystemId,
                                                DisciplineId = s.DisciplineId,
                                                DisciplineName = s.Discipline != null ? s.Discipline.Name : null,
                                                Name = s.Name
                                            })
                                            .ToList()
                                    })
                                    .ToList()
                            })
                            .ToList()
                    })
                    .ToListAsync();

                return Ok(new MmsProjectMastersResponseDto
                {
                    Masters = ProjectMasterTables
                        .Select((m, i) => new MmsMasterInfoDto { MasterName = m.MasterName, TableKey = m.TableKey, Level = i + 1 })
                        .ToList(),
                    Projects = projects
                });
            }
            catch (Exception ex)
            {
                return Error("Failed to load MMS project masters.", ex);
            }
        }

        // ─── Hierarchy CRUD (tableKey) ─────────────────────────────────────

        [HttpPost("SaveHierarchyMaster")]
        public async Task<IActionResult> SaveHierarchyMaster([FromBody] SaveMmsHierarchyMasterRequestDto request)
        {
            string? tableKey = null;
            try
            {
                tableKey = NormalizeTableKey(request.TableKey);
                if (!IsValidHierarchyTable(tableKey))
                    return BadRequest(MasterResponse($"Invalid tableKey '{request.TableKey}'.", tableKey));

                if (string.IsNullOrWhiteSpace(request.Name) && tableKey != "subsystem_checklist")
                    return BadRequest(MasterResponse("name is required.", tableKey));

                if (tableKey == "mms_master_subsystem")
                    return await SaveSubsystemMasterAsync(request);

                object saved = tableKey switch
                {
                    "gm_facility_type" => await SaveFacilityAsync(request),
                    "gm_equipment_type" => await SaveEquipmentAsync(request),
                    "subsystem_checklist" => await SaveSubsystemChecklistAsync(request),
                    _ => throw new InvalidOperationException()
                };

                return await SaveAndReturn("Hierarchy master saved successfully.", tableKey, saved);
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(MasterResponse(ex.Message, tableKey));
            }
            catch (Exception ex)
            {
                return Error("Failed to save hierarchy master.", ex, tableKey);
            }
        }

        [HttpPut("UpdateHierarchyMaster/{id:int}")]
        public async Task<IActionResult> UpdateHierarchyMaster(int id, [FromBody] SaveMmsHierarchyMasterRequestDto request)
        {
            string? tableKey = null;
            try
            {
                if (request.Id.HasValue && request.Id.Value != id)
                    return BadRequest(MasterResponse("Route id does not match request id."));

                tableKey = NormalizeTableKey(request.TableKey);
                if (!IsValidHierarchyTable(tableKey))
                    return BadRequest(MasterResponse($"Invalid tableKey '{request.TableKey}'.", tableKey));

                if (tableKey == "mms_master_subsystem")
                    return await UpdateSubsystemMasterAsync(id, request);

                if (tableKey == "gm_equipment_type")
                    return await UpdateEquipmentMasterAsync(id, request);

                if (tableKey == "gm_facility_type")
                    return await UpdateFacilityMasterAsync(id, request);

                object? updated = tableKey switch
                {
                    "subsystem_checklist" => await UpdateSubsystemChecklistAsync(id, request),
                    _ => null
                };

                if (updated is null) return NotFound(MasterResponse("Record not found.", tableKey));
                return await SaveAndReturn("Hierarchy master updated successfully.", tableKey, updated);
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(MasterResponse(ex.Message, tableKey));
            }
            catch (Exception ex)
            {
                return Error("Failed to update hierarchy master.", ex, tableKey);
            }
        }

        [HttpDelete("DeleteHierarchyMaster/{id:int}")]
        public async Task<IActionResult> DeleteHierarchyMaster(int id, [FromQuery] string tableKey)
        {
            var key = NormalizeTableKey(tableKey);
            if (!IsValidHierarchyTable(key))
                return BadRequest(MasterResponse($"Invalid tableKey '{tableKey}'.", key));

            return key switch
            {
                "gm_facility_type" => await DeleteFacilityAsync(id),
                "gm_equipment_type" => await DeleteEquipmentAsync(id),
                "mms_master_subsystem" => await DeleteSubsystemAsync(id),
                "subsystem_checklist" => await DeleteSubsystemChecklistAsync(id),
                _ => BadRequest(MasterResponse("Delete failed.", key))
            };
        }

        // ─── Global CRUD (tableKey) ──────────────────────────────────────

        [HttpPost("SaveGlobalMaster")]
        public async Task<IActionResult> SaveGlobalMaster([FromBody] SaveMmsGlobalMasterRequestDto request)
        {
            string? tableKey = null;
            try
            {
                tableKey = NormalizeTableKey(request.TableKey);
                if (!IsValidGlobalTable(tableKey))
                    return BadRequest(MasterResponse($"Invalid tableKey '{request.TableKey}'.", tableKey));

                if (string.IsNullOrWhiteSpace(request.Name))
                    return BadRequest(MasterResponse("name is required.", tableKey));

                if (tableKey == "mms_master_checklist" && request.InputRequired && string.IsNullOrWhiteSpace(request.InputType))
                    return BadRequest(MasterResponse("Input type is required when input is required.", tableKey));

                object saved = tableKey switch
                {
                    "global_master_disciplines" => AddDiscipline(request),
                    "global_master_frequency" => AddFrequency(request),
                    "global_master_severity" => AddSeverity(request),
                    "global_master_status" => AddStatus(request),
                    "mms_master_checklist" => AddChecklist(request),
                    _ => throw new InvalidOperationException()
                };

                return await SaveAndReturn("Global master saved successfully.", tableKey, saved);
            }
            catch (Exception ex)
            {
                return Error("Failed to save global master.", ex, tableKey);
            }
        }

        [HttpPut("UpdateGlobalMaster/{id:int}")]
        public async Task<IActionResult> UpdateGlobalMaster(int id, [FromBody] SaveMmsGlobalMasterRequestDto request)
        {
            string? tableKey = null;
            try
            {
                if (request.Id.HasValue && request.Id.Value != id)
                    return BadRequest(MasterResponse("Route id does not match request id."));

                tableKey = NormalizeTableKey(request.TableKey);
                if (!IsValidGlobalTable(tableKey))
                    return BadRequest(MasterResponse($"Invalid tableKey '{request.TableKey}'.", tableKey));

                if (tableKey == "mms_master_checklist" && request.InputRequired && string.IsNullOrWhiteSpace(request.InputType))
                    return BadRequest(MasterResponse("Input type is required when input is required.", tableKey));

                object? updated = tableKey switch
                {
                    "global_master_disciplines" => await UpdateDiscipline(id, request),
                    "global_master_frequency" => await UpdateFrequency(id, request),
                    "global_master_severity" => await UpdateSeverity(id, request),
                    "global_master_status" => await UpdateStatus(id, request),
                    "mms_master_checklist" => await UpdateChecklist(id, request),
                    _ => null
                };

                if (updated is null) return NotFound(MasterResponse("Record not found.", tableKey));
                return await SaveAndReturn("Global master updated successfully.", tableKey, updated);
            }
            catch (Exception ex)
            {
                return Error("Failed to update global master.", ex, tableKey);
            }
        }

        [HttpDelete("DeleteGlobalMaster/{id:int}")]
        public async Task<IActionResult> DeleteGlobalMaster(int id, [FromQuery] string tableKey)
        {
            var key = NormalizeTableKey(tableKey);
            if (!IsValidGlobalTable(key))
                return BadRequest(MasterResponse($"Invalid tableKey '{tableKey}'.", key));

            var result = key switch
            {
                "global_master_disciplines" => await DeleteDiscipline(id),
                "global_master_frequency" => await DeleteFrequency(id),
                "global_master_severity" => await DeleteSeverity(id),
                "global_master_status" => await DeleteStatus(id),
                "mms_master_checklist" => await DeleteChecklist(id),
                _ => (IActionResult?)null
            };

            return result ?? BadRequest(MasterResponse("Delete failed.", key));
        }

        // ─── Project CRUD (tableKey) ─────────────────────────────────────

        [HttpPost("SaveProjectMaster")]
        public async Task<IActionResult> SaveProjectMaster([FromBody] SaveMmsProjectMasterRequestDto request)
        {
            string? tableKey = null;
            try
            {
                tableKey = NormalizeTableKey(request.TableKey);
                if (!IsValidProjectTable(tableKey))
                    return BadRequest(MasterResponse($"Invalid tableKey '{request.TableKey}'.", tableKey));

                if (tableKey == "project_subsystem")
                    return BadRequest(MasterResponse("Project subsystems are auto-created when project equipment is saved.", tableKey));

                if (string.IsNullOrWhiteSpace(request.Name))
                    return BadRequest(MasterResponse("name is required.", tableKey));

                if (tableKey == "gm_equipment_instance")
                    return await SaveProjectEquipmentWithSubsystemsAsync(request);

                object saved = tableKey switch
                {
                    "projects" => await SaveProjectAsync(request),
                    "gm_facility_instance" => await SaveProjectFacilityAsync(request),
                    _ => throw new InvalidOperationException()
                };

                return await SaveAndReturn("Project master saved successfully.", tableKey, saved);
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(MasterResponse(ex.Message, tableKey));
            }
            catch (Exception ex)
            {
                return Error("Failed to save project master.", ex, tableKey);
            }
        }

        [HttpPut("UpdateProjectMaster/{id:int}")]
        public async Task<IActionResult> UpdateProjectMaster(int id, [FromBody] SaveMmsProjectMasterRequestDto request)
        {
            string? tableKey = null;
            try
            {
                if (request.Id.HasValue && request.Id.Value != id)
                    return BadRequest(MasterResponse("Route id does not match request id."));

                tableKey = NormalizeTableKey(request.TableKey);
                if (!IsValidProjectTable(tableKey))
                    return BadRequest(MasterResponse($"Invalid tableKey '{request.TableKey}'.", tableKey));

                if (tableKey == "project_subsystem")
                    return BadRequest(MasterResponse("Project subsystems are auto-created and cannot be updated directly.", tableKey));

                if (tableKey == "gm_equipment_instance")
                    return await UpdateProjectEquipmentMasterAsync(id, request);

                object? updated = tableKey switch
                {
                    "projects" => await UpdateProjectAsync(id, request),
                    "gm_facility_instance" => await UpdateProjectFacilityAsync(id, request),
                    _ => null
                };

                if (updated is null) return NotFound(MasterResponse("Record not found.", tableKey));
                return await SaveAndReturn("Project master updated successfully.", tableKey, updated);
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(MasterResponse(ex.Message, tableKey));
            }
            catch (Exception ex)
            {
                return Error("Failed to update project master.", ex, tableKey);
            }
        }

        [HttpDelete("DeleteProjectMaster/{id:int}")]
        public async Task<IActionResult> DeleteProjectMaster(int id, [FromQuery] string tableKey)
        {
            var key = NormalizeTableKey(tableKey);
            if (!IsValidProjectTable(key))
                return BadRequest(MasterResponse($"Invalid tableKey '{tableKey}'.", key));

            if (key == "project_subsystem")
                return BadRequest(MasterResponse("Project subsystems are removed when project equipment is deleted.", key));

            return key switch
            {
                "projects" => await DeleteProjectAsync(id),
                "gm_facility_instance" => await DeleteProjectFacilityAsync(id),
                "gm_equipment_instance" => await DeleteProjectEquipmentAsync(id),
                _ => BadRequest(MasterResponse("Delete failed.", key))
            };
        }

        // ─── Validation helpers ────────────────────────────────────────────

        private static string NormalizeTableKey(string? tableKey) =>
            tableKey?.Trim().ToLowerInvariant() ?? string.Empty;

        private static bool IsValidHierarchyTable(string? tableKey) =>
            HierarchyMasterTables.Any(x => x.TableKey == tableKey);

        private static bool IsValidGlobalTable(string? tableKey) =>
            GlobalMasterTables.Any(x => x.TableKey == tableKey);

        private static bool IsValidProjectTable(string? tableKey) =>
            ProjectMasterTables.Any(x => x.TableKey == tableKey);

        // ─── Global master data & CRUD helpers ─────────────────────────────

        private async Task<object> GetGlobalMasterDataAsync(string tableKey) => tableKey switch
        {
            "global_master_disciplines" => await _context.GlobalMasterDisciplines.AsNoTracking().OrderBy(x => x.Id)
                .Select(x => new { x.Id, x.Name, x.Description, x.IsActive }).ToListAsync(),
            "global_master_frequency" => await _context.GlobalMasterFrequencies.AsNoTracking().OrderBy(x => x.Id)
                .Select(x => new { x.Id, x.Name, x.Description, x.IsActive }).ToListAsync(),
            "global_master_severity" => await _context.GlobalMasterSeverities.AsNoTracking().OrderBy(x => x.Id)
                .Select(x => new { x.Id, x.Name, x.Description, x.IsActive }).ToListAsync(),
            "global_master_status" => await _context.GlobalMasterStatuses.AsNoTracking().OrderBy(x => x.Id)
                .Select(x => new { x.Id, x.Name, x.Description, x.IsActive }).ToListAsync(),
            "mms_master_checklist" => await _context.MmsMasterChecklists.AsNoTracking().OrderBy(x => x.Id)
                .Select(x => new
                {
                    x.Id,
                    x.Name,
                    x.Description,
                    x.WhatToCheck,
                    x.HowToCheck,
                    x.InputRequired,
                    x.InputType,
                    x.IsMandatory,
                    x.IsActive
                }).ToListAsync(),
            _ => throw new InvalidOperationException($"Master table '{tableKey}' is not configured.")
        };

        private static string? NormalizeChecklistInputType(bool inputRequired, string? inputType)
        {
            if (!inputRequired)
            {
                return null;
            }

            return string.IsNullOrWhiteSpace(inputType) ? null : inputType.Trim();
        }

        private static string NormalizeName(string name) => name.Trim();

        private async Task EnsureUniqueNameAsync(
            string tableKey,
            string name,
            int? excludeId = null,
            int? facilityId = null,
            int? equipmentId = null,
            int? projectId = null,
            int? projectFacilityId = null)
        {
            var normalized = NormalizeName(name);

            switch (tableKey)
            {
                case "gm_facility_type":
                    if (await _context.GmFacilityTypes.AnyAsync(x =>
                            x.Name == normalized && (excludeId == null || x.Id != excludeId)))
                        throw new InvalidOperationException($"Facility '{normalized}' already exists.");
                    break;

                case "gm_equipment_type":
                    if (!facilityId.HasValue)
                        throw new InvalidOperationException("facilityId is required for gm_equipment_type.");
                    if (await _context.GmEquipmentTypes.AnyAsync(x =>
                            x.FacilityId == facilityId.Value &&
                            x.Name == normalized &&
                            (excludeId == null || x.Id != excludeId)))
                        throw new InvalidOperationException($"Equipment '{normalized}' already exists for this facility.");
                    break;

                case "mms_master_subsystem":
                    if (!equipmentId.HasValue)
                        throw new InvalidOperationException("equipmentId is required for mms_master_subsystem.");
                    if (await _context.MmsMasterSubsystems.AnyAsync(x =>
                            x.EquipmentId == equipmentId.Value &&
                            x.Name == normalized &&
                            (excludeId == null || x.Id != excludeId)))
                        throw new InvalidOperationException($"Subsystem '{normalized}' already exists for this equipment.");
                    break;

                case "projects":
                    if (await _context.Projects.AnyAsync(x =>
                            x.Name == normalized && (excludeId == null || x.Id != excludeId)))
                        throw new InvalidOperationException($"Project '{normalized}' already exists.");
                    break;

                case "gm_facility_instance":
                    if (!projectId.HasValue)
                        throw new InvalidOperationException("projectId is required for project_facility.");
                    if (await _context.GmFacilityInstances.AnyAsync(x =>
                            x.ProjectId == projectId.Value &&
                            x.Name == normalized &&
                            (excludeId == null || x.Id != excludeId)))
                        throw new InvalidOperationException($"Project facility '{normalized}' already exists for this project.");
                    break;

                case "gm_equipment_instance":
                    if (!projectFacilityId.HasValue)
                        throw new InvalidOperationException("projectFacilityId is required for project_equipment.");
                    if (await _context.GmEquipmentInstances.AnyAsync(x =>
                            x.ProjectFacilityId == projectFacilityId.Value &&
                            x.Name == normalized &&
                            (excludeId == null || x.Id != excludeId)))
                        throw new InvalidOperationException($"Project equipment '{normalized}' already exists for this project facility.");
                    break;
            }
        }

        // ─── Hierarchy save/update/delete ──────────────────────────────────

        private async Task<object> SaveFacilityAsync(SaveMmsHierarchyMasterRequestDto r)
        {
            await EnsureUniqueNameAsync("gm_facility_type", r.Name);
            var item = new GmFacilityType
            {
                Name = r.Name.Trim(),
                Description = r.Description,
                IsActive = r.IsActive
            };
            _context.GmFacilityTypes.Add(item);
            return item;
        }

        private async Task<object?> UpdateFacilityAsync(int id, SaveMmsHierarchyMasterRequestDto r)
        {
            var item = await _context.GmFacilityTypes.FindAsync(id);
            if (item is null) return null;
            await EnsureUniqueNameAsync("gm_facility_type", r.Name, id);
            item.Name = r.Name.Trim();
            item.Description = r.Description;
            item.IsActive = r.IsActive;
            return item;
        }

        private async Task<IActionResult> UpdateFacilityMasterAsync(int id, SaveMmsHierarchyMasterRequestDto request)
        {
            const string tableKey = "gm_facility_type";

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var updated = await UpdateFacilityAsync(id, request);
                if (updated is null)
                {
                    await transaction.RollbackAsync();
                    return NotFound(MasterResponse("Record not found.", tableKey));
                }

                var master = (GmFacilityType)updated;
                await _context.SaveChangesAsync();
                await SyncProjectFacilitiesFromMasterAsync(master);
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                return Ok(MasterResponse("Hierarchy master updated successfully.", tableKey, new { updated = master }));
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                await transaction.RollbackAsync();
                return Conflict(MasterResponse("Duplicate record. Name already exists.", tableKey));
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.ForeignKeyViolation)
            {
                await transaction.RollbackAsync();
                return Conflict(MasterResponse("This record is already in use and cannot be saved/deleted.", tableKey));
            }
            catch (InvalidOperationException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(ex.Message, tableKey));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse("Save failed.", tableKey, ex.InnerException?.Message ?? ex.Message));
            }
        }

        private sealed class MmsCascadeDeleteCounts
        {
            public int Facilities { get; set; }

            public int Equipments { get; set; }

            public int Subsystems { get; set; }

            public int ChecklistMappings { get; set; }

            public int ProjectFacilities { get; set; }

            public int ProjectEquipments { get; set; }

            public int ProjectSubsystems { get; set; }

            public int PmSchedules { get; set; }

            public int PmExecutions { get; set; }

            public int PmChecklistHistories { get; set; }

            public int BreakdownLogs { get; set; }

            public int BreakdownResolutions { get; set; }
        }

        private async Task RemovePmChecklistHistoriesForScheduleItemIdsAsync(
            IReadOnlyList<int> scheduleItemIds,
            MmsCascadeDeleteCounts counts)
        {
            if (scheduleItemIds.Count == 0)
            {
                return;
            }

            var histories = await _context.PmChecklistHistories
                .Where(item => item.PmScheduleItemId != null && scheduleItemIds.Contains(item.PmScheduleItemId.Value))
                .ToListAsync();
            counts.PmChecklistHistories += histories.Count;
            _context.PmChecklistHistories.RemoveRange(histories);
        }

        private async Task RemovePmChecklistHistoriesForProjectSubsystemIdsAsync(
            IReadOnlyList<int> projectSubsystemIds,
            MmsCascadeDeleteCounts counts)
        {
            if (projectSubsystemIds.Count == 0)
            {
                return;
            }

            var histories = await _context.PmChecklistHistories
                .Where(item => projectSubsystemIds.Contains(item.ProjectSubsystemId))
                .ToListAsync();
            counts.PmChecklistHistories += histories.Count;
            _context.PmChecklistHistories.RemoveRange(histories);
        }

        private async Task RemovePmWorkForScheduleIdsAsync(
            IReadOnlyList<int> scheduleIds,
            MmsCascadeDeleteCounts counts)
        {
            if (scheduleIds.Count == 0)
            {
                return;
            }

            var scheduleItemIds = await _context.PmScheduleItems
                .Where(item => scheduleIds.Contains(item.PmScheduleId))
                .Select(item => item.Id)
                .ToListAsync();
            await RemovePmChecklistHistoriesForScheduleItemIdsAsync(scheduleItemIds, counts);
        }

        private async Task RemovePmSchedulesByIdsAsync(
            IReadOnlyList<int> scheduleIds,
            MmsCascadeDeleteCounts counts)
        {
            if (scheduleIds.Count == 0)
            {
                return;
            }

            await RemovePmWorkForScheduleIdsAsync(scheduleIds, counts);

            var scheduleItems = await _context.PmScheduleItems
                .Where(item => scheduleIds.Contains(item.PmScheduleId))
                .ToListAsync();
            _context.PmScheduleItems.RemoveRange(scheduleItems);

            var schedules = await _context.PmSchedules
                .Where(item => scheduleIds.Contains(item.Id))
                .ToListAsync();
            counts.PmSchedules += schedules.Count;
            _context.PmSchedules.RemoveRange(schedules);
        }

        private async Task RemovePmSchedulesByMasterEquipmentIdAsync(int equipmentId, MmsCascadeDeleteCounts counts)
        {
            var projectEquipmentIds = await _context.GmEquipmentInstances
                .Where(item => item.EquipmentId == equipmentId)
                .Select(item => item.Id)
                .ToListAsync();

            if (projectEquipmentIds.Count == 0)
            {
                return;
            }

            var scheduleIds = await _context.PmSchedules
                .Where(item => projectEquipmentIds.Contains(item.ProjectEquipmentId))
                .Select(item => item.Id)
                .ToListAsync();
            await RemovePmSchedulesByIdsAsync(scheduleIds, counts);
        }

        private async Task RemovePmSchedulesByProjectEquipmentIdAsync(int projectEquipmentId, MmsCascadeDeleteCounts counts)
        {
            var scheduleIds = await _context.PmSchedules
                .Where(item => item.ProjectEquipmentId == projectEquipmentId)
                .Select(item => item.Id)
                .ToListAsync();
            await RemovePmSchedulesByIdsAsync(scheduleIds, counts);
        }

        private async Task RemovePmSchedulesByFrequencyIdAsync(int frequencyId, MmsCascadeDeleteCounts counts)
        {
            var scheduleIds = await _context.PmSchedules
                .Where(item => item.FrequencyId == frequencyId)
                .Select(item => item.Id)
                .ToListAsync();
            await RemovePmSchedulesByIdsAsync(scheduleIds, counts);
        }

        private async Task RemovePmSchedulesByStatusIdAsync(int statusId, MmsCascadeDeleteCounts counts)
        {
            var scheduleIds = await _context.PmSchedules
                .Where(item => item.StatusId == statusId)
                .Select(item => item.Id)
                .ToListAsync();
            await RemovePmSchedulesByIdsAsync(scheduleIds, counts);
        }

        private async Task RemovePmScheduleItemsByStatusIdAsync(int statusId, MmsCascadeDeleteCounts counts)
        {
            var scheduleItemIds = await _context.PmScheduleItems
                .Where(item => item.StatusId == statusId)
                .Select(item => item.Id)
                .ToListAsync();
            await RemovePmChecklistHistoriesForScheduleItemIdsAsync(scheduleItemIds, counts);

            var items = await _context.PmScheduleItems
                .Where(item => item.StatusId == statusId)
                .ToListAsync();
            _context.PmScheduleItems.RemoveRange(items);
        }

        private async Task RemoveBreakdownLogsByIdsAsync(
            IReadOnlyList<int> breakdownIds,
            MmsCascadeDeleteCounts counts)
        {
            if (breakdownIds.Count == 0)
            {
                return;
            }

            var resolutions = await _context.BreakdownResolutions
                .Where(item => breakdownIds.Contains(item.BreakdownLogId))
                .ToListAsync();
            counts.BreakdownResolutions += resolutions.Count;
            _context.BreakdownResolutions.RemoveRange(resolutions);

            var items = await _context.BreakdownLogItems
                .Where(item => breakdownIds.Contains(item.BreakdownLogId))
                .ToListAsync();
            _context.BreakdownLogItems.RemoveRange(items);

            var logs = await _context.BreakdownLogs
                .Where(item => breakdownIds.Contains(item.Id))
                .ToListAsync();
            counts.BreakdownLogs += logs.Count;
            _context.BreakdownLogs.RemoveRange(logs);
        }

        private async Task RemoveBreakdownLogsForProjectEquipmentIdsAsync(
            IReadOnlyList<int> projectEquipmentIds,
            MmsCascadeDeleteCounts counts)
        {
            if (projectEquipmentIds.Count == 0)
            {
                return;
            }

            var breakdownIds = await _context.BreakdownLogs
                .Where(item => projectEquipmentIds.Contains(item.ProjectEquipmentId))
                .Select(item => item.Id)
                .ToListAsync();
            await RemoveBreakdownLogsByIdsAsync(breakdownIds, counts);
        }

        private async Task RemoveBreakdownLogsBySeverityIdAsync(int severityId, MmsCascadeDeleteCounts counts)
        {
            var breakdownIds = await _context.BreakdownLogs
                .Where(item => item.SeverityId == severityId)
                .Select(item => item.Id)
                .ToListAsync();
            await RemoveBreakdownLogsByIdsAsync(breakdownIds, counts);
        }

        private async Task RemoveBreakdownLogsByStatusIdAsync(int statusId, MmsCascadeDeleteCounts counts)
        {
            var breakdownIds = await _context.BreakdownLogs
                .Where(item => item.StatusId == statusId)
                .Select(item => item.Id)
                .ToListAsync();
            await RemoveBreakdownLogsByIdsAsync(breakdownIds, counts);
        }

        private async Task RemoveProjectSubsystemsForProjectEquipmentIdsAsync(
            IReadOnlyList<int> projectEquipmentIds,
            MmsCascadeDeleteCounts counts)
        {
            if (projectEquipmentIds.Count == 0)
            {
                return;
            }

            var projectSubsystemIds = await _context.ProjectSubsystems
                .Where(item => projectEquipmentIds.Contains(item.ProjectEquipmentId))
                .Select(item => item.Id)
                .ToListAsync();
            await RemovePmChecklistHistoriesForProjectSubsystemIdsAsync(projectSubsystemIds, counts);

            var subsystems = await _context.ProjectSubsystems
                .Where(item => projectSubsystemIds.Contains(item.Id))
                .ToListAsync();
            counts.ProjectSubsystems += subsystems.Count;
            _context.ProjectSubsystems.RemoveRange(subsystems);
        }

        private static ProjectSubsystem CreateProjectSubsystemFromMaster(int projectEquipmentId, MmsMasterSubsystem def) =>
            new ProjectSubsystem
            {
                ProjectEquipmentId = projectEquipmentId,
                SubsystemId = def.Id,
                Name = def.Name,
                Description = def.Description,
                DisciplineId = def.DisciplineId,
                IsActive = def.IsActive
            };

        private async Task<int> PropagateMasterSubsystemToProjectEquipmentsAsync(MmsMasterSubsystem def)
        {
            if (!def.IsActive || def.Id <= 0)
            {
                return 0;
            }

            var equipmentIdsWithSubsystem = await _context.ProjectSubsystems
                .AsNoTracking()
                .Where(item => item.SubsystemId == def.Id)
                .Select(item => item.ProjectEquipmentId)
                .ToListAsync();

            var projectEquipments = await _context.GmEquipmentInstances
                .Where(item => item.EquipmentId == def.EquipmentId && !equipmentIdsWithSubsystem.Contains(item.Id))
                .ToListAsync();

            foreach (var projectEquipment in projectEquipments)
            {
                _context.ProjectSubsystems.Add(CreateProjectSubsystemFromMaster(projectEquipment.Id, def));
            }

            return projectEquipments.Count;
        }

        private async Task SyncProjectSubsystemsFromMasterAsync(MmsMasterSubsystem def)
        {
            var linkedSubsystems = await _context.ProjectSubsystems
                .Where(item => item.SubsystemId == def.Id)
                .ToListAsync();

            foreach (var linkedSubsystem in linkedSubsystems)
            {
                linkedSubsystem.Name = def.Name;
                linkedSubsystem.Description = def.Description;
                linkedSubsystem.DisciplineId = def.DisciplineId;
                linkedSubsystem.IsActive = def.IsActive;
            }
        }

        private async Task SyncProjectFacilitiesFromMasterAsync(GmFacilityType master)
        {
            var linkedFacilities = await _context.GmFacilityInstances
                .Where(item => item.FacilityId == master.Id)
                .ToListAsync();

            foreach (var linkedFacility in linkedFacilities)
            {
                linkedFacility.IsActive = master.IsActive;
            }
        }

        private async Task SyncProjectEquipmentsFromMasterAsync(GmEquipmentType master)
        {
            var linkedEquipments = await _context.GmEquipmentInstances
                .Where(item => item.EquipmentId == master.Id)
                .ToListAsync();

            foreach (var linkedEquipment in linkedEquipments)
            {
                linkedEquipment.IsActive = master.IsActive;
            }
        }

        private async Task<int> EnsureProjectEquipmentSubsystemsAsync(int projectEquipmentId, int equipmentTypeId)
        {
            var masterSubsystems = await _context.MmsMasterSubsystems
                .AsNoTracking()
                .Where(item => item.EquipmentId == equipmentTypeId && item.IsActive)
                .ToListAsync();

            if (masterSubsystems.Count == 0)
            {
                return 0;
            }

            var existingSubsystemIds = await _context.ProjectSubsystems
                .AsNoTracking()
                .Where(item => item.ProjectEquipmentId == projectEquipmentId)
                .Select(item => item.SubsystemId)
                .ToListAsync();

            var added = 0;
            foreach (var def in masterSubsystems)
            {
                if (existingSubsystemIds.Contains(def.Id))
                {
                    continue;
                }

                _context.ProjectSubsystems.Add(CreateProjectSubsystemFromMaster(projectEquipmentId, def));
                added++;
            }

            return added;
        }

        private async Task<int> PropagateAllMasterSubsystemsForEquipmentTypeAsync(int equipmentTypeId)
        {
            var masterSubsystems = await _context.MmsMasterSubsystems
                .AsNoTracking()
                .Where(item => item.EquipmentId == equipmentTypeId && item.IsActive)
                .ToListAsync();

            var propagated = 0;
            foreach (var def in masterSubsystems)
            {
                propagated += await PropagateMasterSubsystemToProjectEquipmentsAsync(def);
            }

            return propagated;
        }

        private async Task<int> RemoveProjectSubsystemsByIdsAsync(
            IReadOnlyList<int> projectSubsystemIds,
            MmsCascadeDeleteCounts counts)
        {
            if (projectSubsystemIds.Count == 0)
            {
                return 0;
            }

            await RemovePmChecklistHistoriesForProjectSubsystemIdsAsync(projectSubsystemIds, counts);

            var scheduleItems = await _context.PmScheduleItems
                .Where(item => projectSubsystemIds.Contains(item.ProjectSubsystemId))
                .ToListAsync();
            _context.PmScheduleItems.RemoveRange(scheduleItems);

            var breakdownIds = await _context.BreakdownLogItems
                .Where(item => projectSubsystemIds.Contains(item.ProjectSubsystemId))
                .Select(item => item.BreakdownLogId)
                .Distinct()
                .ToListAsync();
            await RemoveBreakdownLogsByIdsAsync(breakdownIds, counts);

            var subsystems = await _context.ProjectSubsystems
                .Where(item => projectSubsystemIds.Contains(item.Id))
                .ToListAsync();
            counts.ProjectSubsystems += subsystems.Count;
            _context.ProjectSubsystems.RemoveRange(subsystems);
            return subsystems.Count;
        }

        private async Task<int> RemoveProjectSubsystemsForMasterOnEquipmentTypeAsync(
            int masterSubsystemId,
            int equipmentTypeId,
            MmsCascadeDeleteCounts counts)
        {
            var projectSubsystemIds = await _context.ProjectSubsystems
                .Where(item =>
                    item.SubsystemId == masterSubsystemId &&
                    item.ProjectEquipment.EquipmentId == equipmentTypeId)
                .Select(item => item.Id)
                .ToListAsync();

            return await RemoveProjectSubsystemsByIdsAsync(projectSubsystemIds, counts);
        }

        private async Task<(int Removed, int Added)> ResyncProjectSubsystemsOnEquipmentTypeChangeAsync(
            int projectEquipmentId,
            int oldEquipmentTypeId,
            int newEquipmentTypeId)
        {
            if (oldEquipmentTypeId == newEquipmentTypeId)
            {
                var ensured = await EnsureProjectEquipmentSubsystemsAsync(projectEquipmentId, newEquipmentTypeId);
                return (0, ensured);
            }

            var oldMasterSubsystemIds = await _context.MmsMasterSubsystems
                .AsNoTracking()
                .Where(item => item.EquipmentId == oldEquipmentTypeId)
                .Select(item => item.Id)
                .ToListAsync();

            var counts = new MmsCascadeDeleteCounts();
            var projectSubsystemIds = await _context.ProjectSubsystems
                .Where(item =>
                    item.ProjectEquipmentId == projectEquipmentId &&
                    oldMasterSubsystemIds.Contains(item.SubsystemId))
                .Select(item => item.Id)
                .ToListAsync();
            var removed = await RemoveProjectSubsystemsByIdsAsync(projectSubsystemIds, counts);
            var added = await EnsureProjectEquipmentSubsystemsAsync(projectEquipmentId, newEquipmentTypeId);
            return (removed, added);
        }

        private async Task RemoveProjectSubsystemsForMasterSubsystemIdsAsync(
            IReadOnlyList<int> subsystemIds,
            MmsCascadeDeleteCounts counts)
        {
            if (subsystemIds.Count == 0)
            {
                return;
            }

            var projectSubsystemIds = await _context.ProjectSubsystems
                .Where(item => subsystemIds.Contains(item.SubsystemId))
                .Select(item => item.Id)
                .ToListAsync();
            await RemovePmChecklistHistoriesForProjectSubsystemIdsAsync(projectSubsystemIds, counts);

            var scheduleItems = await _context.PmScheduleItems
                .Where(item => projectSubsystemIds.Contains(item.ProjectSubsystemId))
                .ToListAsync();
            _context.PmScheduleItems.RemoveRange(scheduleItems);

            var breakdownIds = await _context.BreakdownLogItems
                .Where(item => projectSubsystemIds.Contains(item.ProjectSubsystemId))
                .Select(item => item.BreakdownLogId)
                .Distinct()
                .ToListAsync();
            await RemoveBreakdownLogsByIdsAsync(breakdownIds, counts);

            var subsystems = await _context.ProjectSubsystems
                .Where(item => projectSubsystemIds.Contains(item.Id))
                .ToListAsync();
            counts.ProjectSubsystems += subsystems.Count;
            _context.ProjectSubsystems.RemoveRange(subsystems);
        }

        private async Task RemoveProjectEquipmentsByIdsAsync(
            IReadOnlyList<int> projectEquipmentIds,
            MmsCascadeDeleteCounts counts)
        {
            if (projectEquipmentIds.Count == 0)
            {
                return;
            }

            foreach (var projectEquipmentId in projectEquipmentIds)
            {
                await RemoveBreakdownLogsForProjectEquipmentIdsAsync([projectEquipmentId], counts);
                await RemovePmSchedulesByProjectEquipmentIdAsync(projectEquipmentId, counts);
            }

            await RemoveProjectSubsystemsForProjectEquipmentIdsAsync(projectEquipmentIds, counts);

            var equipments = await _context.GmEquipmentInstances
                .Where(item => projectEquipmentIds.Contains(item.Id))
                .ToListAsync();
            counts.ProjectEquipments += equipments.Count;
            _context.GmEquipmentInstances.RemoveRange(equipments);
        }

        private async Task RemoveProjectEquipmentsForProjectFacilityIdsAsync(
            IReadOnlyList<int> projectFacilityIds,
            MmsCascadeDeleteCounts counts)
        {
            if (projectFacilityIds.Count == 0)
            {
                return;
            }

            var projectEquipmentIds = await _context.GmEquipmentInstances
                .Where(item => projectFacilityIds.Contains(item.ProjectFacilityId))
                .Select(item => item.Id)
                .ToListAsync();
            await RemoveProjectEquipmentsByIdsAsync(projectEquipmentIds, counts);
        }

        private async Task RemoveProjectFacilitiesByIdsAsync(
            IReadOnlyList<int> projectFacilityIds,
            MmsCascadeDeleteCounts counts)
        {
            if (projectFacilityIds.Count == 0)
            {
                return;
            }

            await RemoveProjectEquipmentsForProjectFacilityIdsAsync(projectFacilityIds, counts);

            var facilities = await _context.GmFacilityInstances
                .Where(item => projectFacilityIds.Contains(item.Id))
                .ToListAsync();
            counts.ProjectFacilities += facilities.Count;
            _context.GmFacilityInstances.RemoveRange(facilities);
        }

        private async Task RemoveProjectFacilitiesForMasterFacilityIdAsync(int facilityId, MmsCascadeDeleteCounts counts)
        {
            var projectFacilityIds = await _context.GmFacilityInstances
                .Where(item => item.FacilityId == facilityId)
                .Select(item => item.Id)
                .ToListAsync();
            await RemoveProjectFacilitiesByIdsAsync(projectFacilityIds, counts);
        }

        private async Task RemoveSubsystemChecklistsForSubsystemIdsAsync(
            IReadOnlyList<int> subsystemIds,
            MmsCascadeDeleteCounts counts)
        {
            if (subsystemIds.Count == 0)
            {
                return;
            }

            var mappings = await _context.SubsystemChecklists
                .Where(item => subsystemIds.Contains(item.SubsystemId))
                .ToListAsync();
            counts.ChecklistMappings += mappings.Count;
            _context.SubsystemChecklists.RemoveRange(mappings);
        }

        private async Task RemoveSubsystemChecklistsForChecklistIdAsync(int checklistId, MmsCascadeDeleteCounts counts)
        {
            var mappings = await _context.SubsystemChecklists
                .Where(item => item.ChecklistId == checklistId)
                .ToListAsync();
            counts.ChecklistMappings += mappings.Count;
            _context.SubsystemChecklists.RemoveRange(mappings);
        }

        private async Task RemoveMasterSubsystemsByIdsAsync(
            IReadOnlyList<int> subsystemIds,
            MmsCascadeDeleteCounts counts)
        {
            if (subsystemIds.Count == 0)
            {
                return;
            }

            await RemoveProjectSubsystemsForMasterSubsystemIdsAsync(subsystemIds, counts);
            await RemoveSubsystemChecklistsForSubsystemIdsAsync(subsystemIds, counts);

            var subsystems = await _context.MmsMasterSubsystems
                .Where(item => subsystemIds.Contains(item.Id))
                .ToListAsync();
            counts.Subsystems += subsystems.Count;
            _context.MmsMasterSubsystems.RemoveRange(subsystems);
        }

        private async Task RemoveMasterSubsystemsForEquipmentIdsAsync(
            IReadOnlyList<int> equipmentIds,
            MmsCascadeDeleteCounts counts)
        {
            if (equipmentIds.Count == 0)
            {
                return;
            }

            var subsystemIds = await _context.MmsMasterSubsystems
                .Where(item => equipmentIds.Contains(item.EquipmentId))
                .Select(item => item.Id)
                .ToListAsync();
            await RemoveMasterSubsystemsByIdsAsync(subsystemIds, counts);
        }

        private async Task RemoveMasterSubsystemsForDisciplineIdAsync(int disciplineId, MmsCascadeDeleteCounts counts)
        {
            var subsystemIds = await _context.MmsMasterSubsystems
                .Where(item => item.DisciplineId == disciplineId)
                .Select(item => item.Id)
                .ToListAsync();
            await RemoveMasterSubsystemsByIdsAsync(subsystemIds, counts);
        }

        private async Task RemoveMasterEquipmentsByIdsAsync(
            IReadOnlyList<int> equipmentIds,
            MmsCascadeDeleteCounts counts)
        {
            if (equipmentIds.Count == 0)
            {
                return;
            }

            await RemoveMasterSubsystemsForEquipmentIdsAsync(equipmentIds, counts);

            foreach (var equipmentId in equipmentIds)
            {
                await RemovePmSchedulesByMasterEquipmentIdAsync(equipmentId, counts);
            }

            var projectEquipmentIds = await _context.GmEquipmentInstances
                .Where(item => equipmentIds.Contains(item.EquipmentId))
                .Select(item => item.Id)
                .ToListAsync();
            await RemoveProjectEquipmentsByIdsAsync(projectEquipmentIds, counts);

            var equipments = await _context.GmEquipmentTypes
                .Where(item => equipmentIds.Contains(item.Id))
                .ToListAsync();
            counts.Equipments += equipments.Count;
            _context.GmEquipmentTypes.RemoveRange(equipments);
        }

        private async Task RemoveMasterEquipmentsForFacilityIdsAsync(
            IReadOnlyList<int> facilityIds,
            MmsCascadeDeleteCounts counts)
        {
            if (facilityIds.Count == 0)
            {
                return;
            }

            var equipmentIds = await _context.GmEquipmentTypes
                .Where(item => facilityIds.Contains(item.FacilityId))
                .Select(item => item.Id)
                .ToListAsync();
            await RemoveMasterEquipmentsByIdsAsync(equipmentIds, counts);
        }

        private async Task<IActionResult> DeleteFacilityAsync(int id)
        {
            var item = await _context.GmFacilityTypes.FindAsync(id);
            if (item is null) return NotFound(MasterResponse("Facility not found.", "gm_facility_type"));

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var deletedCounts = new MmsCascadeDeleteCounts();
                await RemoveMasterEquipmentsForFacilityIdsAsync([id], deletedCounts);
                await RemoveProjectFacilitiesForMasterFacilityIdAsync(id, deletedCounts);
                _context.GmFacilityTypes.Remove(item);
                deletedCounts.Facilities = 1;

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return Ok(MasterResponse(
                    "Hierarchy master deleted successfully.",
                    "gm_facility_type",
                    new { item.Id, item.Name, deletedCounts }));
            }
            catch (DbUpdateException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(
                    "Failed to delete hierarchy master.",
                    "gm_facility_type",
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return Error("Failed to delete hierarchy master.", ex, "gm_facility_type");
            }
        }

        private async Task<object> SaveEquipmentAsync(SaveMmsHierarchyMasterRequestDto r)
        {
            if (!r.FacilityId.HasValue)
                throw new InvalidOperationException("facilityId is required for gm_equipment_type.");
            if (!await _context.GmFacilityTypes.AnyAsync(x => x.Id == r.FacilityId.Value))
                throw new InvalidOperationException("Invalid facilityId.");

            await EnsureUniqueNameAsync("gm_equipment_type", r.Name, facilityId: r.FacilityId);

            var item = new GmEquipmentType
            {
                FacilityId = r.FacilityId.Value,
                Name = r.Name.Trim(),
                Description = r.Description,
                IsActive = r.IsActive
            };
            _context.GmEquipmentTypes.Add(item);
            return item;
        }

        private async Task<object?> UpdateEquipmentAsync(int id, SaveMmsHierarchyMasterRequestDto r)
        {
            var item = await _context.GmEquipmentTypes.FindAsync(id);
            if (item is null) return null;
            if (!r.FacilityId.HasValue)
                throw new InvalidOperationException("facilityId is required for gm_equipment_type.");
            await EnsureUniqueNameAsync("gm_equipment_type", r.Name, id, r.FacilityId);
            item.FacilityId = r.FacilityId.Value;
            item.Name = r.Name.Trim();
            item.Description = r.Description;
            item.IsActive = r.IsActive;
            return item;
        }

        private async Task<IActionResult> UpdateEquipmentMasterAsync(int id, SaveMmsHierarchyMasterRequestDto request)
        {
            const string tableKey = "gm_equipment_type";

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var updated = await UpdateEquipmentAsync(id, request);
                if (updated is null)
                {
                    await transaction.RollbackAsync();
                    return NotFound(MasterResponse("Record not found.", tableKey));
                }

                var master = (GmEquipmentType)updated;
                await _context.SaveChangesAsync();
                await SyncProjectEquipmentsFromMasterAsync(master);
                var propagated = await PropagateAllMasterSubsystemsForEquipmentTypeAsync(master.Id);
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                var message = propagated > 0
                    ? $"Hierarchy master updated. Inherited subsystems added to {propagated} existing equipment instance(s)."
                    : "Hierarchy master updated successfully.";

                return Ok(MasterResponse(message, tableKey, new { updated = master, SubsystemsPropagated = propagated }));
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                await transaction.RollbackAsync();
                return Conflict(MasterResponse("Duplicate record. Name already exists.", tableKey));
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.ForeignKeyViolation)
            {
                await transaction.RollbackAsync();
                return Conflict(MasterResponse("This record is already in use and cannot be saved/deleted.", tableKey));
            }
            catch (InvalidOperationException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(ex.Message, tableKey));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse("Save failed.", tableKey, ex.InnerException?.Message ?? ex.Message));
            }
        }

        private async Task<IActionResult> DeleteEquipmentAsync(int id)
        {
            var item = await _context.GmEquipmentTypes.FindAsync(id);
            if (item is null) return NotFound(MasterResponse("Equipment not found.", "gm_equipment_type"));

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var deletedCounts = new MmsCascadeDeleteCounts();
                await RemoveMasterEquipmentsByIdsAsync([id], deletedCounts);

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return Ok(MasterResponse(
                    "Hierarchy master deleted successfully.",
                    "gm_equipment_type",
                    new { item.Id, item.Name, deletedCounts }));
            }
            catch (DbUpdateException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(
                    "Failed to delete hierarchy master.",
                    "gm_equipment_type",
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return Error("Failed to delete hierarchy master.", ex, "gm_equipment_type");
            }
        }

        private async Task<object> SaveSubsystemAsync(SaveMmsHierarchyMasterRequestDto r)
        {
            if (!r.EquipmentId.HasValue)
                throw new InvalidOperationException("equipmentId is required for mms_master_subsystem.");
            if (!r.DisciplineId.HasValue)
                throw new InvalidOperationException("disciplineId is required for mms_master_subsystem.");

            await EnsureUniqueNameAsync("mms_master_subsystem", r.Name, equipmentId: r.EquipmentId);

            var item = new MmsMasterSubsystem
            {
                EquipmentId = r.EquipmentId.Value,
                DisciplineId = r.DisciplineId.Value,
                Name = r.Name.Trim(),
                Description = r.Description,
                IsActive = r.IsActive
            };
            _context.MmsMasterSubsystems.Add(item);
            return item;
        }

        private async Task<IActionResult> SaveSubsystemMasterAsync(SaveMmsHierarchyMasterRequestDto request)
        {
            const string tableKey = "mms_master_subsystem";

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var saved = (MmsMasterSubsystem)await SaveSubsystemAsync(request);
                await _context.SaveChangesAsync();

                var propagated = await PropagateMasterSubsystemToProjectEquipmentsAsync(saved);
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                var message = propagated > 0
                    ? $"Hierarchy master saved. Inherited subsystem added to {propagated} existing equipment instance(s)."
                    : "Hierarchy master saved successfully.";

                return Ok(MasterResponse(message, tableKey, new { saved, SubsystemsPropagated = propagated }));
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                await transaction.RollbackAsync();
                return Conflict(MasterResponse("Duplicate record. Name already exists.", tableKey));
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.ForeignKeyViolation)
            {
                await transaction.RollbackAsync();
                return Conflict(MasterResponse("This record is already in use and cannot be saved/deleted.", tableKey));
            }
            catch (InvalidOperationException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(ex.Message, tableKey));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse("Save failed.", tableKey, ex.InnerException?.Message ?? ex.Message));
            }
        }

        private async Task<IActionResult> UpdateSubsystemMasterAsync(int id, SaveMmsHierarchyMasterRequestDto request)
        {
            const string tableKey = "mms_master_subsystem";

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var previousEquipmentId = await _context.MmsMasterSubsystems
                    .AsNoTracking()
                    .Where(item => item.Id == id)
                    .Select(item => (int?)item.EquipmentId)
                    .FirstOrDefaultAsync();

                var updated = await UpdateSubsystemAsync(id, request);
                if (updated is null)
                {
                    await transaction.RollbackAsync();
                    return NotFound(MasterResponse("Record not found.", tableKey));
                }

                var master = (MmsMasterSubsystem)updated;
                await _context.SaveChangesAsync();

                if (previousEquipmentId.HasValue && previousEquipmentId.Value != master.EquipmentId)
                {
                    var counts = new MmsCascadeDeleteCounts();
                    await RemoveProjectSubsystemsForMasterOnEquipmentTypeAsync(
                        master.Id,
                        previousEquipmentId.Value,
                        counts);
                }

                var propagated = await PropagateMasterSubsystemToProjectEquipmentsAsync(master);
                await SyncProjectSubsystemsFromMasterAsync(master);
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                var message = propagated > 0
                    ? $"Hierarchy master updated. Inherited subsystem added to {propagated} existing equipment instance(s)."
                    : "Hierarchy master updated successfully.";

                return Ok(MasterResponse(message, tableKey, new { updated = master, SubsystemsPropagated = propagated }));
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                await transaction.RollbackAsync();
                return Conflict(MasterResponse("Duplicate record. Name already exists.", tableKey));
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.ForeignKeyViolation)
            {
                await transaction.RollbackAsync();
                return Conflict(MasterResponse("This record is already in use and cannot be saved/deleted.", tableKey));
            }
            catch (InvalidOperationException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(ex.Message, tableKey));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse("Save failed.", tableKey, ex.InnerException?.Message ?? ex.Message));
            }
        }

        private async Task<object?> UpdateSubsystemAsync(int id, SaveMmsHierarchyMasterRequestDto r)
        {
            var item = await _context.MmsMasterSubsystems.FindAsync(id);
            if (item is null) return null;
            if (!r.EquipmentId.HasValue || !r.DisciplineId.HasValue)
                throw new InvalidOperationException("equipmentId and disciplineId are required for mms_master_subsystem.");
            await EnsureUniqueNameAsync("mms_master_subsystem", r.Name, id, equipmentId: r.EquipmentId);
            item.EquipmentId = r.EquipmentId.Value;
            item.DisciplineId = r.DisciplineId.Value;
            item.Name = r.Name.Trim();
            item.Description = r.Description;
            item.IsActive = r.IsActive;
            return item;
        }

        private async Task<IActionResult> DeleteSubsystemAsync(int id)
        {
            var item = await _context.MmsMasterSubsystems.FindAsync(id);
            if (item is null) return NotFound(MasterResponse("Subsystem not found.", "mms_master_subsystem"));

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var deletedCounts = new MmsCascadeDeleteCounts();
                await RemoveMasterSubsystemsByIdsAsync([id], deletedCounts);

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return Ok(MasterResponse(
                    "Hierarchy master deleted successfully.",
                    "mms_master_subsystem",
                    new { item.Id, item.Name, deletedCounts }));
            }
            catch (DbUpdateException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(
                    "Failed to delete hierarchy master.",
                    "mms_master_subsystem",
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return Error("Failed to delete hierarchy master.", ex, "mms_master_subsystem");
            }
        }

        private async Task<object> SaveSubsystemChecklistAsync(SaveMmsHierarchyMasterRequestDto r)
        {
            if (!r.SubsystemId.HasValue)
                throw new InvalidOperationException("subsystemId is required for subsystem_checklist.");

            var checklistIds = ResolveChecklistIds(r);
            if (checklistIds.Count == 0)
                throw new InvalidOperationException("At least one checklist is required for subsystem_checklist.");

            if (checklistIds.Count == 1)
            {
                var checklistId = checklistIds[0];
                if (await _context.SubsystemChecklists.AnyAsync(x =>
                        x.SubsystemId == r.SubsystemId.Value && x.ChecklistId == checklistId))
                    throw new InvalidOperationException("Checklist is already mapped to this subsystem.");

                var isMandatory = await ResolveChecklistIsMandatoryAsync(checklistId, r.IsMandatory);

                var item = new SubsystemChecklist
                {
                    SubsystemId = r.SubsystemId.Value,
                    ChecklistId = checklistId,
                    SequenceNo = r.SequenceNo ?? 1,
                    IsMandatory = isMandatory,
                    IsActive = r.IsActive,
                    CreatedOn = DateTime.UtcNow
                };
                _context.SubsystemChecklists.Add(item);
                return item;
            }

            return await SaveSubsystemChecklistsBulkAsync(r, checklistIds);
        }

        private static List<int> ResolveChecklistIds(SaveMmsHierarchyMasterRequestDto r)
        {
            if (r.ChecklistIds is { Count: > 0 })
                return r.ChecklistIds.Where(id => id > 0).Distinct().ToList();

            if (r.ChecklistId.HasValue)
                return new List<int> { r.ChecklistId.Value };

            return new List<int>();
        }

        private async Task<object> SaveSubsystemChecklistsBulkAsync(
            SaveMmsHierarchyMasterRequestDto r,
            List<int> checklistIds)
        {
            var subsystemId = r.SubsystemId!.Value;

            var existingIds = await _context.SubsystemChecklists
                .AsNoTracking()
                .Where(x => x.SubsystemId == subsystemId)
                .Select(x => x.ChecklistId)
                .ToListAsync();

            var maxSequence = await _context.SubsystemChecklists
                .AsNoTracking()
                .Where(x => x.SubsystemId == subsystemId)
                .Select(x => (int?)x.SequenceNo)
                .MaxAsync() ?? 0;

            var toAdd = checklistIds.Where(id => !existingIds.Contains(id)).ToList();
            if (toAdd.Count == 0)
                throw new InvalidOperationException("All selected checklists are already mapped to this subsystem.");

            var mandatoryByChecklistId = await _context.MmsMasterChecklists
                .AsNoTracking()
                .Where(c => toAdd.Contains(c.Id))
                .ToDictionaryAsync(c => c.Id, c => c.IsMandatory);

            var sequence = r.SequenceNo ?? maxSequence + 1;
            var created = new List<SubsystemChecklist>();

            foreach (var checklistId in toAdd)
            {
                created.Add(new SubsystemChecklist
                {
                    SubsystemId = subsystemId,
                    ChecklistId = checklistId,
                    SequenceNo = sequence++,
                    IsMandatory = mandatoryByChecklistId.GetValueOrDefault(checklistId, r.IsMandatory),
                    IsActive = r.IsActive,
                    CreatedOn = DateTime.UtcNow
                });
            }

            _context.SubsystemChecklists.AddRange(created);

            return new
            {
                Created = created.Count,
                Skipped = checklistIds.Count - toAdd.Count,
                Items = created
            };
        }

        private async Task<object?> UpdateSubsystemChecklistAsync(int id, SaveMmsHierarchyMasterRequestDto r)
        {
            var item = await _context.SubsystemChecklists.FindAsync(id);
            if (item is null) return null;
            if (!r.SubsystemId.HasValue || !r.ChecklistId.HasValue)
                throw new InvalidOperationException("subsystemId and checklistId are required for subsystem_checklist.");
            item.SubsystemId = r.SubsystemId.Value;
            item.ChecklistId = r.ChecklistId.Value;
            item.SequenceNo = r.SequenceNo ?? item.SequenceNo;
            item.IsMandatory = r.IsMandatory;
            item.IsActive = r.IsActive;

            await SyncChecklistMandatoryAsync(item.ChecklistId, r.IsMandatory);

            return item;
        }

        private async Task<bool> ResolveChecklistIsMandatoryAsync(int checklistId, bool fallback)
        {
            var isMandatory = await _context.MmsMasterChecklists
                .AsNoTracking()
                .Where(c => c.Id == checklistId)
                .Select(c => (bool?)c.IsMandatory)
                .FirstOrDefaultAsync();

            return isMandatory ?? fallback;
        }

        private async Task SyncChecklistMandatoryAsync(int checklistId, bool isMandatory)
        {
            var master = await _context.MmsMasterChecklists.FindAsync(checklistId);
            if (master is not null)
            {
                master.IsMandatory = isMandatory;
            }

            var mappings = await _context.SubsystemChecklists
                .Where(x => x.ChecklistId == checklistId)
                .ToListAsync();

            foreach (var mapping in mappings)
            {
                mapping.IsMandatory = isMandatory;
            }
        }

        private async Task<IActionResult> DeleteSubsystemChecklistAsync(int id)
        {
            var item = await _context.SubsystemChecklists.FindAsync(id);
            if (item is null) return NotFound(MasterResponse("Mapping not found.", "subsystem_checklist"));
            _context.SubsystemChecklists.Remove(item);
            return await SaveAndReturn("Hierarchy master deleted successfully.", "subsystem_checklist", new { id });
        }

        // ─── Global save helpers ───────────────────────────────────────────

        private GlobalMasterDiscipline AddDiscipline(SaveMmsGlobalMasterRequestDto r)
        {
            var item = new GlobalMasterDiscipline { Name = r.Name.Trim(), Description = r.Description, IsActive = r.IsActive };
            _context.GlobalMasterDisciplines.Add(item);
            return item;
        }

        private GlobalMasterFrequency AddFrequency(SaveMmsGlobalMasterRequestDto r)
        {
            var item = new GlobalMasterFrequency { Name = r.Name.Trim(), Description = r.Description, IsActive = r.IsActive };
            _context.GlobalMasterFrequencies.Add(item);
            return item;
        }

        private GlobalMasterSeverity AddSeverity(SaveMmsGlobalMasterRequestDto r)
        {
            var item = new GlobalMasterSeverity { Name = r.Name.Trim(), Description = r.Description, IsActive = r.IsActive };
            _context.GlobalMasterSeverities.Add(item);
            return item;
        }

        private GlobalMasterStatus AddStatus(SaveMmsGlobalMasterRequestDto r)
        {
            var item = new GlobalMasterStatus { Name = r.Name.Trim(), Description = r.Description, IsActive = r.IsActive };
            _context.GlobalMasterStatuses.Add(item);
            return item;
        }

        private MmsMasterChecklist AddChecklist(SaveMmsGlobalMasterRequestDto r)
        {
            var item = new MmsMasterChecklist
            {
                Name = r.Name.Trim(),
                Description = r.Description,
                WhatToCheck = r.WhatToCheck,
                HowToCheck = r.HowToCheck,
                InputRequired = r.InputRequired,
                InputType = NormalizeChecklistInputType(r.InputRequired, r.InputType),
                IsMandatory = r.IsMandatory,
                IsActive = r.IsActive,
                CreatedOn = DateTime.UtcNow
            };
            _context.MmsMasterChecklists.Add(item);
            return item;
        }

        private async Task<object?> UpdateDiscipline(int id, SaveMmsGlobalMasterRequestDto r)
        {
            var item = await _context.GlobalMasterDisciplines.FindAsync(id);
            if (item is null) return null;
            item.Name = r.Name.Trim(); item.Description = r.Description; item.IsActive = r.IsActive;
            return item;
        }

        private async Task<object?> UpdateFrequency(int id, SaveMmsGlobalMasterRequestDto r)
        {
            var item = await _context.GlobalMasterFrequencies.FindAsync(id);
            if (item is null) return null;
            item.Name = r.Name.Trim(); item.Description = r.Description; item.IsActive = r.IsActive;
            return item;
        }

        private async Task<object?> UpdateSeverity(int id, SaveMmsGlobalMasterRequestDto r)
        {
            var item = await _context.GlobalMasterSeverities.FindAsync(id);
            if (item is null) return null;
            item.Name = r.Name.Trim(); item.Description = r.Description; item.IsActive = r.IsActive;
            return item;
        }

        private async Task<object?> UpdateStatus(int id, SaveMmsGlobalMasterRequestDto r)
        {
            var item = await _context.GlobalMasterStatuses.FindAsync(id);
            if (item is null) return null;
            item.Name = r.Name.Trim(); item.Description = r.Description; item.IsActive = r.IsActive;
            return item;
        }

        private async Task<object?> UpdateChecklist(int id, SaveMmsGlobalMasterRequestDto r)
        {
            var item = await _context.MmsMasterChecklists.FindAsync(id);
            if (item is null) return null;
            item.Name = r.Name.Trim();
            item.Description = r.Description;
            item.WhatToCheck = r.WhatToCheck;
            item.HowToCheck = r.HowToCheck;
            item.InputRequired = r.InputRequired;
            item.InputType = NormalizeChecklistInputType(r.InputRequired, r.InputType);
            item.IsMandatory = r.IsMandatory;
            item.IsActive = r.IsActive;

            await SyncChecklistMandatoryAsync(id, r.IsMandatory);

            return item;
        }

        private async Task<IActionResult?> DeleteDiscipline(int id)
        {
            var item = await _context.GlobalMasterDisciplines.FindAsync(id);
            if (item is null) return NotFound(MasterResponse("Discipline not found.", "global_master_disciplines"));

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var deletedCounts = new MmsCascadeDeleteCounts();
                await RemoveMasterSubsystemsForDisciplineIdAsync(id, deletedCounts);
                _context.GlobalMasterDisciplines.Remove(item);

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return Ok(MasterResponse(
                    "Global master deleted successfully.",
                    "global_master_disciplines",
                    new { item.Id, item.Name, deletedCounts }));
            }
            catch (DbUpdateException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(
                    "Failed to delete global master.",
                    "global_master_disciplines",
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return Error("Failed to delete global master.", ex, "global_master_disciplines");
            }
        }

        private async Task<IActionResult?> DeleteFrequency(int id)
        {
            var item = await _context.GlobalMasterFrequencies.FindAsync(id);
            if (item is null) return NotFound(MasterResponse("Frequency not found.", "global_master_frequency"));

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var deletedCounts = new MmsCascadeDeleteCounts();
                await RemovePmSchedulesByFrequencyIdAsync(id, deletedCounts);
                _context.GlobalMasterFrequencies.Remove(item);

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return Ok(MasterResponse(
                    "Global master deleted successfully.",
                    "global_master_frequency",
                    new { item.Id, item.Name, deletedCounts }));
            }
            catch (DbUpdateException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(
                    "Failed to delete global master.",
                    "global_master_frequency",
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return Error("Failed to delete global master.", ex, "global_master_frequency");
            }
        }

        private async Task<IActionResult?> DeleteSeverity(int id)
        {
            var item = await _context.GlobalMasterSeverities.FindAsync(id);
            if (item is null) return NotFound(MasterResponse("Severity not found.", "global_master_severity"));

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var deletedCounts = new MmsCascadeDeleteCounts();
                await RemoveBreakdownLogsBySeverityIdAsync(id, deletedCounts);
                _context.GlobalMasterSeverities.Remove(item);

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return Ok(MasterResponse(
                    "Global master deleted successfully.",
                    "global_master_severity",
                    new { item.Id, item.Name, deletedCounts }));
            }
            catch (DbUpdateException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(
                    "Failed to delete global master.",
                    "global_master_severity",
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return Error("Failed to delete global master.", ex, "global_master_severity");
            }
        }

        private async Task<IActionResult?> DeleteStatus(int id)
        {
            var item = await _context.GlobalMasterStatuses.FindAsync(id);
            if (item is null) return NotFound(MasterResponse("Status not found.", "global_master_status"));

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var deletedCounts = new MmsCascadeDeleteCounts();
                await RemoveBreakdownLogsByStatusIdAsync(id, deletedCounts);
                await RemovePmSchedulesByStatusIdAsync(id, deletedCounts);
                await RemovePmScheduleItemsByStatusIdAsync(id, deletedCounts);
                _context.GlobalMasterStatuses.Remove(item);

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return Ok(MasterResponse(
                    "Global master deleted successfully.",
                    "global_master_status",
                    new { item.Id, item.Name, deletedCounts }));
            }
            catch (DbUpdateException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(
                    "Failed to delete global master.",
                    "global_master_status",
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return Error("Failed to delete global master.", ex, "global_master_status");
            }
        }

        private async Task<IActionResult?> DeleteChecklist(int id)
        {
            var item = await _context.MmsMasterChecklists.FindAsync(id);
            if (item is null) return NotFound(MasterResponse("Checklist not found.", "mms_master_checklist"));

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var deletedCounts = new MmsCascadeDeleteCounts();
                await RemoveSubsystemChecklistsForChecklistIdAsync(id, deletedCounts);
                _context.MmsMasterChecklists.Remove(item);

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return Ok(MasterResponse(
                    "Global master deleted successfully.",
                    "mms_master_checklist",
                    new { item.Id, item.Name, deletedCounts }));
            }
            catch (DbUpdateException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(
                    "Failed to delete global master.",
                    "mms_master_checklist",
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return Error("Failed to delete global master.", ex, "mms_master_checklist");
            }
        }

        // ─── Project save/update/delete ────────────────────────────────────

        private async Task<object> SaveProjectAsync(SaveMmsProjectMasterRequestDto r)
        {
            await EnsureUniqueNameAsync("projects", r.Name);
            var item = new Project
            {
                Name = r.Name.Trim(),
                Description = r.Description,
                IsActive = r.IsActive
            };
            _context.Projects.Add(item);
            return item;
        }

        private async Task<object?> UpdateProjectAsync(int id, SaveMmsProjectMasterRequestDto r)
        {
            var item = await _context.Projects.FindAsync(id);
            if (item is null) return null;
            await EnsureUniqueNameAsync("projects", r.Name, id);
            item.Name = r.Name.Trim();
            item.Description = r.Description;
            item.IsActive = r.IsActive;
            return item;
        }

        private async Task<IActionResult> DeleteProjectAsync(int id)
        {
            var item = await _context.Projects.FindAsync(id);
            if (item is null) return NotFound(MasterResponse("Project not found.", "projects"));

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var deletedCounts = new MmsCascadeDeleteCounts();
                var projectFacilityIds = await _context.GmFacilityInstances
                    .Where(x => x.ProjectId == id)
                    .Select(x => x.Id)
                    .ToListAsync();
                await RemoveProjectFacilitiesByIdsAsync(projectFacilityIds, deletedCounts);
                _context.Projects.Remove(item);

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return Ok(MasterResponse(
                    "Project master deleted successfully.",
                    "projects",
                    new { item.Id, item.Name, deletedCounts }));
            }
            catch (DbUpdateException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(
                    "Failed to delete project master.",
                    "projects",
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return Error("Failed to delete project master.", ex, "projects");
            }
        }

        private async Task<object> SaveProjectFacilityAsync(SaveMmsProjectMasterRequestDto r)
        {
            if (!r.ProjectId.HasValue)
                throw new InvalidOperationException("projectId is required for project_facility.");
            if (!r.FacilityId.HasValue)
                throw new InvalidOperationException("facilityId is required for project_facility.");

            await EnsureUniqueNameAsync("gm_facility_instance", r.Name, projectId: r.ProjectId);

            var item = new GmFacilityInstance
            {
                ProjectId = r.ProjectId.Value,
                FacilityId = r.FacilityId.Value,
                Name = r.Name.Trim(),
                Description = r.Description,
                IsActive = r.IsActive
            };
            _context.GmFacilityInstances.Add(item);
            return item;
        }

        private async Task<object?> UpdateProjectFacilityAsync(int id, SaveMmsProjectMasterRequestDto r)
        {
            var item = await _context.GmFacilityInstances.FindAsync(id);
            if (item is null) return null;
            if (!r.ProjectId.HasValue || !r.FacilityId.HasValue)
                throw new InvalidOperationException("projectId and facilityId are required for project_facility.");
            await EnsureUniqueNameAsync("gm_facility_instance", r.Name, id, projectId: r.ProjectId);
            item.ProjectId = r.ProjectId.Value;
            item.FacilityId = r.FacilityId.Value;
            item.Name = r.Name.Trim();
            item.Description = r.Description;
            item.IsActive = r.IsActive;
            return item;
        }

        private async Task<IActionResult> DeleteProjectFacilityAsync(int id)
        {
            var item = await _context.GmFacilityInstances.FindAsync(id);
            if (item is null) return NotFound(MasterResponse("Project facility not found.", "gm_facility_instance"));

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var deletedCounts = new MmsCascadeDeleteCounts();
                await RemoveProjectFacilitiesByIdsAsync([id], deletedCounts);

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return Ok(MasterResponse(
                    "Project master deleted successfully.",
                    "gm_facility_instance",
                    new { item.Id, item.Name, deletedCounts }));
            }
            catch (DbUpdateException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(
                    "Failed to delete project master.",
                    "gm_facility_instance",
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return Error("Failed to delete project master.", ex, "gm_facility_instance");
            }
        }

        private async Task<IActionResult> SaveProjectEquipmentWithSubsystemsAsync(SaveMmsProjectMasterRequestDto r)
        {
            if (!r.ProjectFacilityId.HasValue)
                throw new InvalidOperationException("projectFacilityId is required for project_equipment.");
            if (!r.EquipmentId.HasValue)
                throw new InvalidOperationException("equipmentId is required for project_equipment.");

            await EnsureUniqueNameAsync("gm_equipment_instance", r.Name, projectFacilityId: r.ProjectFacilityId);

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var equipment = new GmEquipmentInstance
                {
                    ProjectFacilityId = r.ProjectFacilityId.Value,
                    EquipmentId = r.EquipmentId.Value,
                    Name = r.Name.Trim(),
                    Model = r.Model,
                    Manufacturer = r.Manufacturer,
                    SerialNumber = r.SerialNumber,
                    InstallationDate = r.InstallationDate,
                    SeverityId = r.SeverityId,
                    Description = r.Description,
                    IsActive = r.IsActive
                };
                _context.GmEquipmentInstances.Add(equipment);
                await _context.SaveChangesAsync();

                var subsystemDefinitions = await _context.MmsMasterSubsystems
                    .AsNoTracking()
                    .Where(s => s.EquipmentId == r.EquipmentId.Value && s.IsActive)
                    .ToListAsync();

                foreach (var def in subsystemDefinitions)
                {
                    _context.ProjectSubsystems.Add(CreateProjectSubsystemFromMaster(equipment.Id, def));
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                return Ok(MasterResponse(
                    "Project equipment saved. Subsystems auto-created from master definitions.",
                    "gm_equipment_instance",
                    new { equipment, SubsystemsCreated = subsystemDefinitions.Count }));
            }
            catch
            {
                await transaction.RollbackAsync();
                throw;
            }
        }

        private async Task<object?> UpdateProjectEquipmentAsync(int id, SaveMmsProjectMasterRequestDto r)
        {
            var item = await _context.GmEquipmentInstances.FindAsync(id);
            if (item is null) return null;
            if (!r.ProjectFacilityId.HasValue || !r.EquipmentId.HasValue)
                throw new InvalidOperationException("projectFacilityId and equipmentId are required for project_equipment.");
            await EnsureUniqueNameAsync("gm_equipment_instance", r.Name, id, projectFacilityId: r.ProjectFacilityId);
            item.ProjectFacilityId = r.ProjectFacilityId.Value;
            item.EquipmentId = r.EquipmentId.Value;
            item.Name = r.Name.Trim();
            item.Model = r.Model;
            item.Manufacturer = r.Manufacturer;
            item.SerialNumber = r.SerialNumber;
            item.InstallationDate = r.InstallationDate;
            item.SeverityId = r.SeverityId;
            item.Description = r.Description;
            item.IsActive = r.IsActive;
            return item;
        }

        private async Task<IActionResult> UpdateProjectEquipmentMasterAsync(int id, SaveMmsProjectMasterRequestDto request)
        {
            const string tableKey = "gm_equipment_instance";

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var previousEquipmentTypeId = await _context.GmEquipmentInstances
                    .AsNoTracking()
                    .Where(item => item.Id == id)
                    .Select(item => (int?)item.EquipmentId)
                    .FirstOrDefaultAsync();

                if (!previousEquipmentTypeId.HasValue)
                {
                    await transaction.RollbackAsync();
                    return NotFound(MasterResponse("Record not found.", tableKey));
                }

                var updated = await UpdateProjectEquipmentAsync(id, request);
                if (updated is null)
                {
                    await transaction.RollbackAsync();
                    return NotFound(MasterResponse("Record not found.", tableKey));
                }

                var equipment = (GmEquipmentInstance)updated;
                await _context.SaveChangesAsync();

                var (removed, added) = await ResyncProjectSubsystemsOnEquipmentTypeChangeAsync(
                    equipment.Id,
                    previousEquipmentTypeId.Value,
                    equipment.EquipmentId);

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                string message;
                if (previousEquipmentTypeId.Value != equipment.EquipmentId)
                {
                    message = added > 0 || removed > 0
                        ? $"Project equipment updated. Inherited subsystems resynced ({removed} removed, {added} added)."
                        : "Project equipment updated successfully.";
                }
                else if (added > 0)
                {
                    message = $"Project equipment updated. {added} inherited subsystem(s) added.";
                }
                else
                {
                    message = "Project equipment updated successfully.";
                }

                return Ok(MasterResponse(
                    message,
                    tableKey,
                    new
                    {
                        updated = equipment,
                        SubsystemsRemoved = removed,
                        SubsystemsPropagated = added
                    }));
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                await transaction.RollbackAsync();
                return Conflict(MasterResponse("Duplicate record. Name already exists.", tableKey));
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.ForeignKeyViolation)
            {
                await transaction.RollbackAsync();
                return Conflict(MasterResponse("This record is already in use and cannot be saved/deleted.", tableKey));
            }
            catch (InvalidOperationException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(ex.Message, tableKey));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse("Save failed.", tableKey, ex.InnerException?.Message ?? ex.Message));
            }
        }

        private async Task<IActionResult> DeleteProjectEquipmentAsync(int id)
        {
            var item = await _context.GmEquipmentInstances.FindAsync(id);
            if (item is null) return NotFound(MasterResponse("Project equipment not found.", "gm_equipment_instance"));

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var deletedCounts = new MmsCascadeDeleteCounts();
                await RemoveProjectEquipmentsByIdsAsync([id], deletedCounts);

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                return Ok(MasterResponse(
                    "Project master deleted successfully.",
                    "gm_equipment_instance",
                    new { item.Id, item.Name, deletedCounts }));
            }
            catch (DbUpdateException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(MasterResponse(
                    "Failed to delete project master.",
                    "gm_equipment_instance",
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return Error("Failed to delete project master.", ex, "gm_equipment_instance");
            }
        }

        // ─── Common helpers ────────────────────────────────────────────────

        private async Task<IActionResult> SaveAndReturn(string message, string? tableKey, object data)
        {
            try
            {
                await _context.SaveChangesAsync();
                return Ok(MasterResponse(message, tableKey, data));
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.UniqueViolation)
            {
                return Conflict(MasterResponse("Duplicate record. Name already exists.", tableKey));
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException pg && pg.SqlState == PostgresErrorCodes.ForeignKeyViolation)
            {
                return Conflict(MasterResponse("This record is already in use and cannot be saved/deleted.", tableKey));
            }
            catch (Exception ex)
            {
                return BadRequest(MasterResponse("Save failed.", tableKey, ex.InnerException?.Message ?? ex.Message));
            }
        }

        private ObjectResult Error(string message, Exception ex, string? tableKey = null) =>
            StatusCode(StatusCodes.Status500InternalServerError, MasterResponse(
                message,
                tableKey,
                ex.InnerException?.Message ?? ex.Message));
    }
}

using System.Globalization;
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
    public class PMController : ControllerBase
    {
        private readonly AppDbContext _context;

        public PMController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet("GetSchedules")]
        public async Task<IActionResult> GetSchedules()
        {
            try
            {
                var schedules = await _context.PmSchedules
                    .AsNoTracking()
                    .Include(s => s.ProjectEquipment)
                        .ThenInclude(e => e.ProjectFacility)
                            .ThenInclude(f => f.Project)
                    .Include(s => s.Frequency)
                    .Include(s => s.Status)
                    .Include(s => s.PmScheduleItems)
                        .ThenInclude(i => i.AssignedEmployee)
                    .Include(s => s.PmScheduleItems)
                        .ThenInclude(i => i.Status)
                    .OrderByDescending(s => s.Id)
                    .ToListAsync();

                var items = schedules.Select(s =>
                {
                    var assignedLabels = s.PmScheduleItems
                        .Select(i => FormatEmployeeLabel(i.AssignedEmployee.Name, i.AssignedEmployeeId))
                        .Distinct()
                        .OrderBy(label => label)
                        .ToList();
                    var headerStatus = DeriveHeaderStatus(s.PmScheduleItems, s.StatusId, s.Status.Name);

                    return new PmScheduleListItemDto
                    {
                        Id = s.Id,
                        ScheduleCode = s.ScheduleCode,
                        ProjectEquipmentId = s.ProjectEquipmentId,
                        EquipmentName = s.ProjectEquipment.Name,
                        EquipmentPath = $"{s.ProjectEquipment.ProjectFacility.Project.Name} / {s.ProjectEquipment.ProjectFacility.Name} / {s.ProjectEquipment.Name}",
                        Title = s.Title,
                        Description = s.Description,
                        FrequencyId = s.FrequencyId,
                        FrequencyName = s.Frequency.Name,
                        NextDueDate = GetEarliestItemDueDate(s.PmScheduleItems) is { } earliest
                            ? earliest.ToString("dd-MMM-yyyy")
                            : s.NextDueDate.ToString("dd-MMM-yyyy"),
                        EstimatedHours = s.EstimatedHours,
                        StatusId = headerStatus.StatusId,
                        StatusName = headerStatus.StatusName,
                        ItemCount = s.PmScheduleItems.Count,
                        AssigneeCount = assignedLabels.Count,
                        AssignedSummary = assignedLabels.Count == 0 ? null : string.Join(", ", assignedLabels),
                        IsActive = s.IsActive,
                        DueStatus = ComputeDueStatusFromItems(s.PmScheduleItems, headerStatus.StatusName, s.IsActive, s.NextDueDate)
                    };
                }).ToList();

                return Ok(new PmScheduleListResponseDto
                {
                    Schedules = items
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to load PM schedules.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpGet("GetSchedule/{id:int}")]
        public async Task<IActionResult> GetSchedule(int id)
        {
            try
            {
                var schedule = await LoadScheduleDetailAsync(id);
                if (schedule is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "PM schedule was not found." });
                }

                return Ok(MapScheduleDetail(schedule));
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to load PM schedule.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpGet("GetEngineers")]
        public async Task<IActionResult> GetEngineers()
        {
            try
            {
                var employees = await _context.EmployeeMasters
                    .AsNoTracking()
                    .Where(e => e.IsActive != false && e.Isdeleted != true)
                    .OrderBy(e => e.Name)
                    .Select(e => new { e.Id, e.Name })
                    .ToListAsync();

                var engineers = employees
                    .Select(e => new PmEngineerOptionDto
                    {
                        Id = e.Id,
                        Name = e.Name,
                        Label = FormatEmployeeLabel(e.Name, e.Id)
                    })
                    .ToList();

                return Ok(new PmEngineerListResponseDto { Engineers = engineers });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to load engineers.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpGet("GetEquipmentSubsystems/{equipmentId:int}")]
        public async Task<IActionResult> GetEquipmentSubsystems(int equipmentId)
        {
            try
            {
                var subsystems = await _context.ProjectSubsystems
                    .AsNoTracking()
                    .Include(s => s.Discipline)
                    .Where(s => s.ProjectEquipmentId == equipmentId && s.IsActive && s.DisciplineId != null)
                    .OrderBy(s => s.Discipline != null ? s.Discipline.Name : s.Name)
                    .ThenBy(s => s.Name)
                    .ToListAsync();

                var disciplines = subsystems
                    .GroupBy(s => new
                    {
                        DisciplineId = s.DisciplineId ?? 0,
                        DisciplineName = s.Discipline?.Name ?? "Unassigned"
                    })
                    .Select(group => new PmAvailableDisciplineGroupDto
                    {
                        DisciplineId = group.Key.DisciplineId,
                        DisciplineName = group.Key.DisciplineName,
                        Subsystems = group.Select(s => new PmAvailableSubsystemDto
                        {
                            ProjectSubsystemId = s.Id,
                            SubsystemName = s.Name
                        }).ToList()
                    })
                    .ToList();

                return Ok(new PmEquipmentSubsystemGroupResponseDto
                {
                    ProjectEquipmentId = equipmentId,
                    Disciplines = disciplines
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to load equipment subsystems.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpGet("GetAssignedSchedules/{employeeId}")]
        public async Task<IActionResult> GetAssignedSchedules(string employeeId)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(employeeId))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Employee is required." });
                }

                var assignedEmployeeId = employeeId.Trim();
                var items = await _context.PmScheduleItems
                    .AsNoTracking()
                    .Include(i => i.Status)
                    .Include(i => i.Discipline)
                    .Include(i => i.ProjectSubsystem)
                    .Include(i => i.PmSchedule)
                        .ThenInclude(s => s.Status)
                    .Include(i => i.PmSchedule)
                        .ThenInclude(s => s.Frequency)
                    .Include(i => i.PmSchedule)
                        .ThenInclude(s => s.ProjectEquipment)
                            .ThenInclude(e => e.ProjectFacility)
                                .ThenInclude(f => f.Project)
                    .Where(i => EF.Functions.ILike(i.AssignedEmployeeId, assignedEmployeeId))
                    .ToListAsync();

                var schedules = items
                    .Where(i => i.PmSchedule.ProjectEquipment != null)
                    .GroupBy(i => i.PmScheduleId)
                    .Select(group => new
                    {
                        Schedule = group.First().PmSchedule,
                        Items = group.ToList()
                    })
                    .OrderBy(group => group.Schedule.Id)
                    .Select(group => MapAssignedSchedule(group.Schedule, group.Items))
                    .ToList();

                return Ok(new PmAssignedScheduleListResponseDto { Schedules = schedules });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to load assigned PM schedules.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpPost("SaveSchedule")]
        public async Task<IActionResult> SaveSchedule([FromBody] SavePmScheduleRequestDto request)
        {
            try
            {
                if (request.ProjectEquipmentId <= 0)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Equipment instance is required." });
                }

                if (string.IsNullOrWhiteSpace(request.Title))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Title is required." });
                }

                if (request.FrequencyId <= 0)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Frequency is required." });
                }

                if (string.IsNullOrWhiteSpace(request.NextDueDate) ||
                    !DateOnly.TryParse(request.NextDueDate, out var nextDueDate))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "A valid next due date is required." });
                }

                var projectEquipmentExists = await _context.GmEquipmentInstances
                    .AsNoTracking()
                    .AnyAsync(e => e.Id == request.ProjectEquipmentId);

                if (!projectEquipmentExists)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Selected equipment instance was not found." });
                }

                var frequencyExists = await _context.GlobalMasterFrequencies
                    .AsNoTracking()
                    .AnyAsync(f => f.Id == request.FrequencyId);

                if (!frequencyExists)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Selected frequency was not found." });
                }

                var openStatusId = await GetOpenStatusIdAsync();
                if (openStatusId is null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Open status is not configured in master data." });
                }

                var duplicateSchedule = await FindBlockingScheduleForEquipmentAsync(request.ProjectEquipmentId, request.FrequencyId);
                if (duplicateSchedule is not null)
                {
                    return BadRequest(new MasterApiResponseDto
                    {
                        Message = BuildDuplicateScheduleMessage(duplicateSchedule, "create")
                    });
                }

                const int maxInsertAttempts = 5;
                PmSchedule? schedule = null;

                for (var attempt = 0; attempt < maxInsertAttempts; attempt++)
                {
                    schedule = new PmSchedule
                    {
                        ScheduleCode = await GenerateScheduleCodeAsync(),
                        ProjectEquipmentId = request.ProjectEquipmentId,
                        Title = request.Title.Trim(),
                        Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
                        FrequencyId = request.FrequencyId,
                        NextDueDate = nextDueDate,
                        EstimatedHours = request.EstimatedHours,
                        StatusId = openStatusId.Value,
                        IsActive = request.IsActive,
                        CreatedOn = ToUtcTimestamp(),
                        CreatedBy = "admin"
                    };

                    _context.PmSchedules.Add(schedule);

                    try
                    {
                        await _context.SaveChangesAsync();
                        break;
                    }
                    catch (DbUpdateException ex) when (IsScheduleCodeUniqueViolation(ex) && attempt < maxInsertAttempts - 1)
                    {
                        _context.Entry(schedule).State = EntityState.Detached;
                        schedule = null;
                    }
                }

                if (schedule is null)
                {
                    return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                    {
                        Message = "Failed to generate a unique PM schedule code."
                    });
                }

                return Ok(new MasterApiResponseDto
                {
                    Message = "PM schedule created successfully.",
                    Data = new { schedule.Id, schedule.ScheduleCode }
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to save PM schedule.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpPut("UpdateSchedule/{id:int}")]
        public async Task<IActionResult> UpdateSchedule(int id, [FromBody] UpdatePmScheduleRequestDto request)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(request.Title))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Title is required." });
                }

                if (request.FrequencyId <= 0)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Frequency is required." });
                }

                if (string.IsNullOrWhiteSpace(request.NextDueDate) ||
                    !DateOnly.TryParse(request.NextDueDate, out var nextDueDate))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "A valid next due date is required." });
                }

                var schedule = await _context.PmSchedules
                    .Include(s => s.Status)
                    .Include(s => s.PmScheduleItems)
                        .ThenInclude(i => i.Status)
                    .FirstOrDefaultAsync(s => s.Id == id);

                if (schedule is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "PM schedule was not found." });
                }

                if (!IsEffectivelyOpen(schedule))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Only schedules with Open status can be updated." });
                }

                var frequencyExists = await _context.GlobalMasterFrequencies
                    .AsNoTracking()
                    .AnyAsync(f => f.Id == request.FrequencyId);

                if (!frequencyExists)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Selected frequency was not found." });
                }

                var duplicateSchedule = await FindBlockingScheduleForEquipmentAsync(
                    schedule.ProjectEquipmentId,
                    request.FrequencyId,
                    schedule.Id);
                if (duplicateSchedule is not null)
                {
                    return BadRequest(new MasterApiResponseDto
                    {
                        Message = BuildDuplicateScheduleMessage(duplicateSchedule, "update")
                    });
                }

                schedule.Title = request.Title.Trim();
                schedule.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
                schedule.FrequencyId = request.FrequencyId;
                schedule.NextDueDate = nextDueDate;
                schedule.EstimatedHours = request.EstimatedHours;
                schedule.IsActive = request.IsActive;

                if (request.Items != null)
                {
                    var openStatusId = await GetOpenStatusIdAsync();
                    if (openStatusId is null)
                    {
                        return BadRequest(new MasterApiResponseDto { Message = "Open status is not configured in master data." });
                    }

                    var itemsError = await ReplaceScheduleItemsAsync(schedule, request.Items, openStatusId.Value);
                    if (itemsError is not null)
                    {
                        return BadRequest(new MasterApiResponseDto { Message = itemsError });
                    }
                }

                await ApplyHeaderStatusFromSubsystemsAsync(schedule);
                await _context.SaveChangesAsync();

                return Ok(new MasterApiResponseDto
                {
                    Message = "PM schedule updated successfully.",
                    Data = new { schedule.Id, schedule.ScheduleCode }
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to update PM schedule.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpPut("SaveScheduleItems/{id:int}")]
        public async Task<IActionResult> SaveScheduleItems(int id, [FromBody] SavePmScheduleItemsRequestDto request)
        {
            try
            {
                var schedule = await _context.PmSchedules
                    .Include(s => s.Status)
                    .Include(s => s.PmScheduleItems)
                        .ThenInclude(i => i.Status)
                    .FirstOrDefaultAsync(s => s.Id == id);

                if (schedule is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "PM schedule was not found." });
                }

                if (!IsEffectivelyOpen(schedule))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Subsystems can only be assigned when the schedule is Open." });
                }

                var openStatusId = await GetOpenStatusIdAsync();
                if (openStatusId is null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Open status is not configured in master data." });
                }

                var itemsError = await ReplaceScheduleItemsAsync(schedule, request.Items ?? new List<SavePmScheduleItemDto>(), openStatusId.Value);
                if (itemsError is not null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = itemsError });
                }

                await ApplyHeaderStatusFromSubsystemsAsync(schedule);
                await _context.SaveChangesAsync();

                return Ok(new MasterApiResponseDto
                {
                    Message = "Schedule assignments saved successfully.",
                    Data = new { schedule.Id, schedule.ScheduleCode, ItemCount = schedule.PmScheduleItems.Count }
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to save schedule assignments.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpGet("GetScheduleDeleteImpact/{id:int}")]
        public async Task<IActionResult> GetScheduleDeleteImpact(int id)
        {
            try
            {
                var schedule = await _context.PmSchedules
                    .AsNoTracking()
                    .FirstOrDefaultAsync(s => s.Id == id);

                if (schedule is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "PM schedule was not found." });
                }

                var itemIds = await _context.PmScheduleItems
                    .AsNoTracking()
                    .Where(item => item.PmScheduleId == id)
                    .Select(item => item.Id)
                    .ToListAsync();

                var checklistHistoryCount = itemIds.Count == 0
                    ? 0
                    : await _context.PmChecklistHistories
                        .AsNoTracking()
                        .CountAsync(h => h.PmScheduleItemId != null && itemIds.Contains(h.PmScheduleItemId.Value));

                return Ok(new PmScheduleDeleteImpactDto
                {
                    ScheduleId = schedule.Id,
                    ScheduleCode = schedule.ScheduleCode,
                    Title = schedule.Title,
                    ExecutionCount = 0,
                    ChecklistHistoryCount = checklistHistoryCount
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to load PM schedule delete impact.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpDelete("DeleteSchedule/{id:int}")]
        public async Task<IActionResult> DeleteSchedule(int id)
        {
            try
            {
                var schedule = await _context.PmSchedules
                    .Include(s => s.Status)
                    .Include(s => s.PmScheduleItems)
                        .ThenInclude(i => i.Status)
                    .FirstOrDefaultAsync(s => s.Id == id);

                if (schedule is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "PM schedule was not found." });
                }

                if (!IsEffectivelyOpen(schedule))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Only schedules with Open status can be deleted." });
                }

                var itemIds = schedule.PmScheduleItems.Select(item => item.Id).ToList();
                var deletedChecklistHistories = 0;

                if (itemIds.Count > 0)
                {
                    var histories = await _context.PmChecklistHistories
                        .Where(h => h.PmScheduleItemId != null && itemIds.Contains(h.PmScheduleItemId.Value))
                        .ToListAsync();
                    deletedChecklistHistories = histories.Count;
                    _context.PmChecklistHistories.RemoveRange(histories);
                }

                var partRequests = await _context.PartsRequests
                    .Include(request => request.PartsRequestItems)
                    .Where(request => request.RequestFrom == "PM" && request.ParentId == id)
                    .ToListAsync();
                if (partRequests.Count > 0)
                {
                    _context.PartsRequestItems.RemoveRange(partRequests.SelectMany(request => request.PartsRequestItems));
                    _context.PartsRequests.RemoveRange(partRequests);
                }

                if (schedule.PmScheduleItems.Count > 0)
                {
                    _context.PmScheduleItems.RemoveRange(schedule.PmScheduleItems);
                }

                _context.PmSchedules.Remove(schedule);
                await _context.SaveChangesAsync();

                return Ok(new MasterApiResponseDto
                {
                    Message = "PM schedule deleted successfully.",
                    Data = new
                    {
                        id,
                        deletedChecklistHistories
                    }
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to delete PM schedule.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpPost("StartAssignedExecution/{scheduleId:int}")]
        public async Task<IActionResult> StartAssignedExecution(int scheduleId, [FromBody] StartAssignedPmExecutionRequestDto request)
        {
            try
            {
                var employeeId = request.EmployeeId?.Trim();
                if (string.IsNullOrWhiteSpace(employeeId))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Employee is required." });
                }

                var schedule = await _context.PmSchedules
                    .Include(s => s.Status)
                    .Include(s => s.PmScheduleItems)
                        .ThenInclude(i => i.Status)
                    .FirstOrDefaultAsync(s => s.Id == scheduleId);

                if (schedule is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "PM schedule was not found." });
                }

                var items = schedule.PmScheduleItems
                    .Where(item => IsSameEmployee(item.AssignedEmployeeId, employeeId))
                    .ToList();

                return await StartAssignedItemsAsync(schedule, items, employeeId);
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to start PM execution.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpPost("StartAssignedItem/{itemId:int}")]
        public async Task<IActionResult> StartAssignedItem(int itemId, [FromBody] StartAssignedPmExecutionRequestDto request)
        {
            try
            {
                var employeeId = request.EmployeeId?.Trim();
                if (string.IsNullOrWhiteSpace(employeeId))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Employee is required." });
                }

                var item = await _context.PmScheduleItems
                    .Include(i => i.Status)
                    .Include(i => i.PmSchedule)
                        .ThenInclude(s => s.Status)
                    .FirstOrDefaultAsync(i => i.Id == itemId);

                if (item is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "Assigned subsystem was not found." });
                }

                if (!IsSameEmployee(item.AssignedEmployeeId, employeeId))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "This subsystem is not assigned to the current engineer." });
                }

                return await StartAssignedItemsAsync(item.PmSchedule, new List<PmScheduleItem> { item }, employeeId);
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to start subsystem execution.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpGet("GetInProgressExecutions/{employeeId}")]
        public async Task<IActionResult> GetInProgressExecutions(string employeeId)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(employeeId))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Employee is required." });
                }

                var assignedEmployeeId = employeeId.Trim();
                var inProgressStatusId = await GetInProgressStatusIdAsync();
                if (inProgressStatusId is null)
                {
                    return Ok(new PmInProgressExecutionListResponseDto());
                }

                var workItems = await _context.PmScheduleItems
                    .AsNoTracking()
                    .Include(item => item.Status)
                    .Include(item => item.ProjectSubsystem)
                    .Include(item => item.AssignedEmployee)
                    .Include(item => item.PmSchedule)
                        .ThenInclude(s => s.Frequency)
                    .Include(item => item.PmSchedule)
                        .ThenInclude(s => s.Status)
                    .Include(item => item.PmSchedule)
                        .ThenInclude(s => s.ProjectEquipment)
                            .ThenInclude(pe => pe!.ProjectFacility)
                                .ThenInclude(pf => pf.Project)
                    .Where(item => item.StatusId == inProgressStatusId.Value)
                    .ToListAsync();

                var items = new List<PmInProgressExecutionItemDto>();

                foreach (var scheduleGroup in workItems
                    .Where(item => IsSameEmployee(item.AssignedEmployeeId, assignedEmployeeId))
                    .GroupBy(item => item.PmScheduleId)
                    .OrderByDescending(group => group.Key))
                {
                    var assignedItems = scheduleGroup.ToList();
                    var schedule = assignedItems[0].PmSchedule;
                    var equipment = schedule.ProjectEquipment;
                    if (equipment is null)
                    {
                        continue;
                    }

                    var assignedSubsystemIds = assignedItems.Select(i => i.ProjectSubsystemId).Distinct().ToList();
                    var checklistCount = await CountChecklistItemsForProjectSubsystemsAsync(
                        assignedSubsystemIds,
                        equipment.Id);
                    var earliestStart = assignedItems
                        .Select(item => item.StartTime)
                        .Where(value => value.HasValue)
                        .Select(value => value!.Value)
                        .DefaultIfEmpty()
                        .Min();

                    items.Add(new PmInProgressExecutionItemDto
                    {
                        Id = schedule.Id,
                        ExecutionCode = schedule.ScheduleCode,
                        PmScheduleId = schedule.Id,
                        ScheduleCode = schedule.ScheduleCode,
                        ProjectEquipmentId = equipment.Id,
                        ProjectSubsystemId = assignedSubsystemIds.FirstOrDefault(),
                        SubsystemName = string.Join(", ", assignedItems.Select(i => i.ProjectSubsystem.Name).Distinct()),
                        EquipmentName = equipment.Name,
                        EquipmentPath = $"{equipment.ProjectFacility.Project.Name} / {equipment.ProjectFacility.Name} / {equipment.Name}",
                        Title = schedule.Title,
                        FrequencyName = schedule.Frequency.Name,
                        PlannedDueDate = GetEarliestItemDueDate(assignedItems)?.ToString("dd-MMM-yyyy")
                            ?? schedule.NextDueDate.ToString("dd-MMM-yyyy"),
                        StartTime = earliestStart == default ? null : FormatDateTime(earliestStart),
                        AssignedTo = FormatAssignedSummary(assignedItems),
                        ChecklistItemCount = checklistCount,
                        SubsystemCount = assignedSubsystemIds.Count
                    });
                }

                return Ok(new PmInProgressExecutionListResponseDto { Executions = items });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to load in-progress PM executions.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpGet("GetScheduleExecutionHistory/{id:int}/{employeeId}")]
        public async Task<IActionResult> GetScheduleExecutionHistory(
            int id,
            string employeeId,
            [FromQuery] int take = 5)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(employeeId))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Employee is required." });
                }

                take = Math.Clamp(take, 1, 8);
                var assignedEmployeeId = employeeId.Trim();
                var schedule = await _context.PmSchedules
                    .AsNoTracking()
                    .Include(s => s.ProjectEquipment)
                    .Include(s => s.PmScheduleItems)
                    .FirstOrDefaultAsync(s => s.Id == id);

                if (schedule is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "PM schedule was not found." });
                }

                var assignedItems = GetEmployeeScheduleItems(schedule, assignedEmployeeId);
                var assignedItemIds = assignedItems.Select(item => item.Id).ToHashSet();
                var assignedSubsystemIds = assignedItems.Select(item => item.ProjectSubsystemId).ToHashSet();

                var historyRows = assignedItemIds.Count == 0
                    ? new List<PmChecklistHistory>()
                    : await _context.PmChecklistHistories
                        .AsNoTracking()
                        .Include(h => h.Checklist)
                        .Include(h => h.ProjectSubsystem)
                        .Where(h => h.PmScheduleItemId != null && assignedItemIds.Contains(h.PmScheduleItemId.Value))
                        .ToListAsync();

                var partRequests = assignedSubsystemIds.Count == 0
                    ? new List<PartsRequest>()
                    : await _context.PartsRequests
                        .AsNoTracking()
                        .Include(r => r.Status)
                        .Include(r => r.ProjectSubsystem)
                        .Include(r => r.PartsRequestItems)
                            .ThenInclude(i => i.Part)
                        .Where(r =>
                            r.RequestFrom == "PM"
                            && r.ParentId == id
                            && assignedSubsystemIds.Contains(r.ProjectSubsystemId))
                        .ToListAsync();

                var cycles = historyRows
                    .GroupBy(h => new
                    {
                        ClosedOn = TruncateToMinute(h.EndTime ?? h.CreatedOn),
                        ClosedBy = h.CreatedBy ?? string.Empty,
                    })
                    .Select(group =>
                    {
                        var rows = group.ToList();
                        var createdOn = rows.Max(row => row.CreatedOn);
                        var startTimes = rows
                            .Select(row => row.StartTime)
                            .Where(value => value.HasValue)
                            .Select(value => value!.Value)
                            .ToList();
                        return new
                        {
                            group.Key.ClosedOn,
                            group.Key.ClosedBy,
                            CreatedOn = createdOn,
                            StartTime = startTimes.Count == 0 ? (DateTime?)null : startTimes.Min(),
                            Remarks = rows.Select(row => row.Remarks).FirstOrDefault(value => !string.IsNullOrWhiteSpace(value)),
                            Rows = rows,
                        };
                    })
                    .OrderByDescending(cycle => cycle.CreatedOn)
                    .ToList();

                var cyclesOldestFirst = cycles.OrderBy(cycle => cycle.CreatedOn).ToList();
                var records = cycles
                    .Take(take)
                    .Select(cycle =>
                {
                    var matchingParts = partRequests
                        .Where(request =>
                        {
                            var matched = cyclesOldestFirst
                                .Where(candidate => candidate.CreatedOn >= request.RequestedOn)
                                .OrderBy(candidate => candidate.CreatedOn)
                                .FirstOrDefault();
                            return matched != null
                                && matched.CreatedOn == cycle.CreatedOn
                                && string.Equals(matched.ClosedBy, cycle.ClosedBy, StringComparison.Ordinal);
                        })
                        .Select(MapHistoryPartRequest)
                        .ToList();

                    return new PmScheduleExecutionHistoryRecordDto
                    {
                        ClosedOn = FormatDateTime(cycle.ClosedOn) ?? "—",
                        ClosedBy = string.IsNullOrWhiteSpace(cycle.ClosedBy) ? null : cycle.ClosedBy,
                        StartTime = FormatDateTime(cycle.StartTime),
                        Remarks = cycle.Remarks,
                        Subsystems = cycle.Rows
                            .GroupBy(row => row.ProjectSubsystemId)
                            .OrderBy(group => group.First().ProjectSubsystem.Name)
                            .Select(group => new PmScheduleExecutionHistorySubsystemDto
                            {
                                ProjectSubsystemId = group.Key,
                                SubsystemName = group.First().ProjectSubsystem.Name,
                                Items = group
                                    .OrderBy(row => row.Checklist.Name)
                                    .Select(row => new PmScheduleExecutionHistoryItemDto
                                    {
                                        ChecklistId = row.ChecklistId,
                                        Name = row.Checklist.Name,
                                        WhatToCheck = row.Checklist.WhatToCheck,
                                        HowToCheck = row.Checklist.HowToCheck,
                                        IsMandatory = row.Checklist.IsMandatory,
                                        IsChecked = row.IsChecked,
                                        Value = row.Value,
                                    })
                                    .ToList(),
                            })
                            .ToList(),
                        PartRequests = matchingParts,
                    };
                }).ToList();

                return Ok(new PmScheduleExecutionHistoryResponseDto
                {
                    ScheduleId = schedule.Id,
                    ScheduleCode = schedule.ScheduleCode,
                    Title = schedule.Title,
                    EquipmentName = schedule.ProjectEquipment?.Name ?? "—",
                    Records = records,
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to load previous checklist history.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpGet("GetExecutionChecklist/{id:int}/{employeeId}")]
        public async Task<IActionResult> GetExecutionChecklist(int id, string employeeId)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(employeeId))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Employee is required." });
                }

                var assignedEmployeeId = employeeId.Trim();
                var schedule = await LoadScheduleDetailAsync(id);

                if (schedule is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "PM schedule was not found." });
                }

                var equipment = schedule.ProjectEquipment;
                if (equipment is null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Schedule is not linked to project equipment." });
                }

                var assignedItems = GetEmployeeScheduleItems(schedule, assignedEmployeeId)
                    .Where(item => IsInProgressStatus(item.Status.Name))
                    .ToList();
                if (assignedItems.Count == 0)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "No in-progress subsystems are assigned to the current engineer." });
                }

                var subsystems = await BuildExecutionChecklistSubsystemsAsync(
                    assignedItems.Select(item => item.ProjectSubsystemId).Distinct().ToList(),
                    equipment.Id);
                var earliestStart = assignedItems
                    .Select(item => item.StartTime)
                    .Where(value => value.HasValue)
                    .Select(value => value!.Value)
                    .DefaultIfEmpty()
                    .Min();

                return Ok(new PmExecutionChecklistResponseDto
                {
                    ExecutionId = schedule.Id,
                    ExecutionCode = schedule.ScheduleCode,
                    PmScheduleId = schedule.Id,
                    ScheduleCode = schedule.ScheduleCode,
                    EquipmentName = equipment.Name,
                    EquipmentPath = $"{equipment.ProjectFacility.Project.Name} / {equipment.ProjectFacility.Name} / {equipment.Name}",
                    Title = schedule.Title,
                    FrequencyName = schedule.Frequency.Name,
                    PlannedDueDate = GetEarliestItemDueDate(assignedItems)?.ToString("dd-MMM-yyyy")
                        ?? schedule.NextDueDate.ToString("dd-MMM-yyyy"),
                    StartTime = earliestStart == default ? null : FormatDateTime(earliestStart),
                    AssignedTo = FormatAssignedSummary(assignedItems),
                    Subsystems = subsystems
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to load execution checklist.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpPost("CloseExecution/{id:int}")]
        public async Task<IActionResult> CloseExecution(int id, [FromBody] ClosePmExecutionRequestDto request)
        {
            try
            {
                var employeeId = request.EmployeeId?.Trim();
                if (string.IsNullOrWhiteSpace(employeeId))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Employee is required." });
                }

                var schedule = await _context.PmSchedules
                    .Include(s => s.Status)
                    .Include(s => s.Frequency)
                    .Include(s => s.ProjectEquipment)
                    .Include(s => s.PmScheduleItems)
                        .ThenInclude(i => i.Status)
                    .FirstOrDefaultAsync(s => s.Id == id);

                if (schedule is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "PM schedule was not found." });
                }

                var equipment = schedule.ProjectEquipment;
                if (equipment is null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Schedule is not linked to project equipment." });
                }

                var assignedItems = GetEmployeeScheduleItems(schedule, employeeId)
                    .Where(item => IsInProgressStatus(item.Status.Name))
                    .Where(item => request.ProjectSubsystemId is null || item.ProjectSubsystemId == request.ProjectSubsystemId)
                    .ToList();
                if (assignedItems.Count == 0)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "No in-progress subsystems are assigned to the current engineer." });
                }

                var expectedItems = (await BuildExecutionChecklistSubsystemsAsync(
                        assignedItems.Select(item => item.ProjectSubsystemId).Distinct().ToList(),
                        equipment.Id))
                    .SelectMany(s => s.Items)
                    .ToList();

                if (expectedItems.Count == 0)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "No checklist items are configured for this equipment." });
                }

                var submittedItems = request.Items ?? new List<ClosePmExecutionChecklistItemDto>();
                var validationError = ValidateCloseExecutionItems(expectedItems, submittedItems);
                if (validationError is not null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = validationError });
                }

                var completingItemIds = assignedItems.Select(item => item.Id).ToHashSet();
                var remainingAfterClose = schedule.PmScheduleItems.Any(item =>
                    !completingItemIds.Contains(item.Id)
                    && IsInProgressStatus(item.Status.Name));

                var partItemsValidationError = await ValidateAndApplyCloseExecutionPartsAsync(
                    schedule.Id,
                    request.PartItems,
                    request.ProjectSubsystemId);
                if (partItemsValidationError is not null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = partItemsValidationError });
                }

                var openStatusId = await GetOpenStatusIdAsync();
                if (openStatusId is null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Open status is not configured in master data." });
                }

                var closedOnLocal = ToLocalTimestamp(DateTime.Now);
                var closedOnUtc = ToUtcTimestamp();
                var executionRemarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : request.Remarks.Trim();
                var submittedLookup = submittedItems.ToDictionary(
                    item => (item.ChecklistId, item.ProjectSubsystemId));
                var itemsBySubsystem = assignedItems.ToDictionary(item => item.ProjectSubsystemId);

                await using var transaction = await _context.Database.BeginTransactionAsync();
                try
                {
                foreach (var expected in expectedItems)
                {
                    submittedLookup.TryGetValue((expected.ChecklistId, expected.ProjectSubsystemId), out var submitted);
                    itemsBySubsystem.TryGetValue(expected.ProjectSubsystemId, out var scheduleItem);
                    var history = new PmChecklistHistory
                    {
                        PmScheduleItemId = scheduleItem?.Id,
                        ChecklistId = expected.ChecklistId,
                        ProjectSubsystemId = expected.ProjectSubsystemId,
                        IsChecked = submitted?.IsChecked ?? false,
                        Value = string.IsNullOrWhiteSpace(submitted?.Value) ? null : submitted!.Value.Trim(),
                        Remarks = executionRemarks,
                            StartTime = ToLocalTimestamp(scheduleItem?.StartTime),
                            EndTime = closedOnLocal,
                            CreatedOn = closedOnUtc,
                        CreatedBy = employeeId
                    };
                    _context.PmChecklistHistories.Add(history);
                }

                var closeDueBase = DateOnly.FromDateTime(DateTime.Today);
                foreach (var item in assignedItems)
                {
                    item.NextDueDate = ComputeNextDueDate(schedule.Frequency.Name, closeDueBase);
                    item.StatusId = openStatusId.Value;
                    item.EndTime = closedOnLocal;
                }

                await ApplyHeaderStatusFromSubsystemsAsync(schedule, schedule.PmScheduleItems.ToList());

                var partRequestsCloseError = await CloseExecutionPartRequestsAsync(
                    schedule.Id,
                    closedOnUtc,
                    request.ProjectSubsystemId);
                if (partRequestsCloseError is not null)
                {
                    await transaction.RollbackAsync();
                    return BadRequest(new MasterApiResponseDto { Message = partRequestsCloseError });
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
                }
                catch (Exception ex)
                {
                    await transaction.RollbackAsync();
                    return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                    {
                        Message = "Failed to close PM execution.",
                        Data = ex.InnerException?.Message ?? ex.Message
                    });
                }


                return Ok(new MasterApiResponseDto
                {
                    Message = remainingAfterClose
                        ? request.ProjectSubsystemId is null
                            ? "Assigned checklist completed. Remaining subsystems are still in progress."
                            : "Subsystem checklist closed successfully."
                        : "PM checklist closed successfully. Closed assignments reopened with updated due dates.",
                    Data = new
                    {
                        ExecutionId = schedule.Id,
                        ExecutionCode = schedule.ScheduleCode,
                        ScheduleId = schedule.Id,
                        schedule.ScheduleCode,
                        NextDueDate = (GetEarliestItemDueDate(assignedItems) ?? schedule.NextDueDate).ToString("dd-MMM-yyyy")
                    }
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to close PM execution.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        private async Task<int> CountChecklistItemsForProjectSubsystemsAsync(
            IReadOnlyCollection<int> projectSubsystemIds,
            int projectEquipmentId)
        {
            if (projectSubsystemIds.Count == 0)
            {
                return 0;
            }

            var subsystemTypeIds = await _context.ProjectSubsystems
                .AsNoTracking()
                .Where(s =>
                    s.ProjectEquipmentId == projectEquipmentId &&
                    s.IsActive &&
                    projectSubsystemIds.Contains(s.Id))
                .Select(s => s.SubsystemId)
                .Distinct()
                .ToListAsync();

            if (subsystemTypeIds.Count == 0)
            {
                return 0;
            }

            return await _context.SubsystemChecklists
                .AsNoTracking()
                .Where(sc => subsystemTypeIds.Contains(sc.SubsystemId) && sc.IsActive)
                .Join(
                    _context.MmsMasterChecklists.AsNoTracking().Where(c => c.IsActive),
                    sc => sc.ChecklistId,
                    c => c.Id,
                    (sc, _) => sc.Id)
                .CountAsync();
        }

        private async Task<List<PmExecutionChecklistSubsystemDto>> BuildExecutionChecklistSubsystemsAsync(
            IReadOnlyCollection<int> projectSubsystemIds,
            int projectEquipmentId)
        {
            if (projectSubsystemIds.Count == 0)
            {
                return new List<PmExecutionChecklistSubsystemDto>();
            }

            var projectSubsystems = await _context.ProjectSubsystems
                .AsNoTracking()
                .Include(s => s.Discipline)
                .Include(s => s.Subsystem)
                    .ThenInclude(ms => ms.SubsystemChecklists)
                        .ThenInclude(sc => sc.Checklist)
                .Where(s =>
                    s.ProjectEquipmentId == projectEquipmentId &&
                    s.IsActive &&
                    projectSubsystemIds.Contains(s.Id))
                .OrderBy(s => s.Id)
                .ToListAsync();

            var result = new List<PmExecutionChecklistSubsystemDto>();

            foreach (var subsystem in projectSubsystems)
            {
                var items = subsystem.Subsystem.SubsystemChecklists
                    .Where(sc => sc.IsActive && sc.Checklist.IsActive)
                    .OrderBy(sc => sc.SequenceNo)
                    .ThenBy(sc => sc.Checklist.Name)
                    .Select(sc => new PmExecutionChecklistItemDto
                    {
                        ChecklistId = sc.ChecklistId,
                        ProjectSubsystemId = subsystem.Id,
                        Name = sc.Checklist.Name,
                        WhatToCheck = sc.Checklist.WhatToCheck,
                        HowToCheck = sc.Checklist.HowToCheck,
                        SequenceNo = sc.SequenceNo,
                        IsMandatory = sc.Checklist.IsMandatory,
                        InputRequired = sc.Checklist.InputRequired,
                        InputType = sc.Checklist.InputType
                    })
                    .ToList();

                if (items.Count == 0)
                {
                    continue;
                }

                result.Add(new PmExecutionChecklistSubsystemDto
                {
                    ProjectSubsystemId = subsystem.Id,
                    SubsystemName = subsystem.Name,
                    DisciplineName = subsystem.Discipline?.Name,
                    Items = items
                });
            }

            return result;
        }

        private static string? ValidateCloseExecutionItems(
            IReadOnlyList<PmExecutionChecklistItemDto> expectedItems,
            IReadOnlyList<ClosePmExecutionChecklistItemDto> submittedItems)
        {
            var submittedLookup = submittedItems.ToDictionary(
                item => (item.ChecklistId, item.ProjectSubsystemId),
                item => item);

            foreach (var expected in expectedItems)
            {
                if (!submittedLookup.TryGetValue((expected.ChecklistId, expected.ProjectSubsystemId), out var submitted))
                {
                    return $"Missing checklist response for \"{expected.Name}\".";
                }

                if (expected.IsMandatory && !submitted.IsChecked)
                {
                    return $"Mandatory checklist \"{expected.Name}\" must be checked.";
                }

                if (expected.InputRequired && submitted.IsChecked &&
                    string.IsNullOrWhiteSpace(submitted.Value))
                {
                    return $"Input value is required for \"{expected.Name}\".";
                }
            }

            if (submittedItems.Count != expectedItems.Count)
            {
                return "Submitted checklist responses do not match configured checklist items.";
            }

            return null;
        }

        private async Task<string?> ValidateAndApplyCloseExecutionPartsAsync(
            int executionId,
            List<ClosePmExecutionPartItemDto>? submittedPartItems,
            int? projectSubsystemId)
        {
            var allocatedQuery = _context.PartsRequestItems
                .Include(i => i.Part)
                .Include(i => i.PartsRequest)
                .Where(i =>
                    i.PartsRequest.RequestFrom == "PM"
                    && i.PartsRequest.ParentId == executionId
                    && i.AllocatedQty > 0);

            if (projectSubsystemId is > 0)
            {
                allocatedQuery = allocatedQuery.Where(i => i.PartsRequest.ProjectSubsystemId == projectSubsystemId.Value);
            }

            var allocatedItems = await allocatedQuery.ToListAsync();

            if (allocatedItems.Count == 0)
            {
                return null;
            }

            var submittedLookup = (submittedPartItems ?? new List<ClosePmExecutionPartItemDto>())
                .GroupBy(item => item.ItemId)
                .ToDictionary(group => group.Key, group => group.Last());

            var closeTime = ToUtcTimestamp();

            foreach (var allocated in allocatedItems)
            {
                var partName = allocated.Part?.PartName ?? $"Part #{allocated.PartId}";
                if (!submittedLookup.TryGetValue(allocated.Id, out var submitted))
                {
                    return $"Missing consume and return quantities for allocated part \"{partName}\".";
                }

                if (submitted.ConsumedQty < 0 || submitted.ReturnedQty < 0)
                {
                    return $"Consumed and returned quantities must be zero or greater for \"{partName}\".";
                }

                if (submitted.ConsumedQty + submitted.ReturnedQty != allocated.AllocatedQty)
                {
                    return
                        $"Consumed and returned quantities must total allocated quantity ({allocated.AllocatedQty:0.##}) for \"{partName}\".";
                }

                allocated.ConsumedQty = submitted.ConsumedQty;
                allocated.ReturnedQty = submitted.ReturnedQty;
                allocated.ConsumedOn = closeTime;
                allocated.ConsumedBy = "admin";
            }

            return null;
        }

        private async Task<string?> CloseExecutionPartRequestsAsync(int executionId, DateTime closeTime, int? projectSubsystemId)
        {
            var query = _context.PartsRequests
                .Where(r => r.RequestFrom == "PM" && r.ParentId == executionId);

            if (projectSubsystemId is > 0)
            {
                query = query.Where(r => r.ProjectSubsystemId == projectSubsystemId.Value);
            }

            var partRequests = await query.ToListAsync();

            if (partRequests.Count == 0)
            {
                return null;
            }

            var closedStatusId = await GetClosedStatusIdAsync();
            if (closedStatusId is null)
            {
                return "Closed status is not configured in master data.";
            }

            foreach (var partRequest in partRequests)
            {
                partRequest.StatusId = closedStatusId.Value;
                partRequest.UpdatedOn = closeTime;
                partRequest.UpdatedBy = "admin";
            }

            return null;
        }

        private static DateOnly ComputeNextDueDate(string frequencyName, DateOnly currentDueDate)
        {
            var normalized = frequencyName.Trim().ToLowerInvariant();

            if (normalized.Contains("daily") || normalized.Contains("day"))
            {
                return currentDueDate.AddDays(1);
            }

            if (normalized.Contains("week"))
            {
                return currentDueDate.AddDays(7);
            }

            if (normalized.Contains("quarter") || normalized.Contains("3 month") || normalized.Contains("3-month"))
            {
                return currentDueDate.AddMonths(3);
            }

            if (normalized.Contains("year") || normalized.Contains("annual"))
            {
                return currentDueDate.AddYears(1);
            }

            if (normalized.Contains("month"))
            {
                return currentDueDate.AddMonths(1);
            }

            return currentDueDate.AddMonths(1);
        }

        private async Task<int?> GetCompletedStatusIdAsync()
        {
            var statusId = await _context.GlobalMasterStatuses
                .AsNoTracking()
                .Where(s => s.IsActive && EF.Functions.ILike(s.Name, "completed"))
                .Select(s => s.Id)
                .FirstOrDefaultAsync();

            return statusId == 0 ? null : statusId;
        }

        private async Task<int?> GetClosedStatusIdAsync()
        {
            var statusId = await _context.GlobalMasterStatuses
                .AsNoTracking()
                .Where(s => s.IsActive && EF.Functions.ILike(s.Name, "closed"))
                .Select(s => s.Id)
                .FirstOrDefaultAsync();

            return statusId == 0 ? null : statusId;
        }

        private static bool IsInProgressStatus(string? statusName)
        {
            var normalized = statusName?.Trim().ToLowerInvariant() ?? string.Empty;
            return normalized.Contains("in progress");
        }

        private async Task<PmSchedule?> FindBlockingScheduleForEquipmentAsync(
            int projectEquipmentId,
            int frequencyId,
            int? excludeScheduleId = null)
        {
            var schedules = await _context.PmSchedules
                .AsNoTracking()
                .Include(s => s.Status)
                .Include(s => s.Frequency)
                .Include(s => s.PmScheduleItems)
                    .ThenInclude(i => i.Status)
                .Where(s =>
                    s.ProjectEquipmentId == projectEquipmentId &&
                    s.FrequencyId == frequencyId &&
                    (!excludeScheduleId.HasValue || s.Id != excludeScheduleId.Value))
                .ToListAsync();

            return schedules.FirstOrDefault(s =>
            {
                var header = DeriveHeaderStatus(s.PmScheduleItems, s.StatusId, s.Status.Name);
                return !IsTerminalScheduleStatus(header.StatusName);
            });
        }

        private static string BuildDuplicateScheduleMessage(PmSchedule schedule, string action)
        {
            var header = DeriveHeaderStatus(schedule.PmScheduleItems, schedule.StatusId, schedule.Status.Name);
            var frequencyName = string.IsNullOrWhiteSpace(schedule.Frequency?.Name)
                ? "this frequency"
                : schedule.Frequency.Name.Trim();

            return $"Cannot {action} schedule. An active schedule already exists for this equipment instance and frequency ({schedule.ScheduleCode} - {frequencyName} - {header.StatusName}).";
        }

        private async Task<PmSchedule?> LoadScheduleDetailAsync(int id)
        {
            return await _context.PmSchedules
                .AsNoTracking()
                .Include(s => s.ProjectEquipment)
                    .ThenInclude(e => e.ProjectFacility)
                        .ThenInclude(f => f.Project)
                .Include(s => s.Frequency)
                .Include(s => s.Status)
                .Include(s => s.PmScheduleItems)
                    .ThenInclude(i => i.AssignedEmployee)
                .Include(s => s.PmScheduleItems)
                    .ThenInclude(i => i.ProjectSubsystem)
                .Include(s => s.PmScheduleItems)
                    .ThenInclude(i => i.Discipline)
                .Include(s => s.PmScheduleItems)
                    .ThenInclude(i => i.Status)
                .FirstOrDefaultAsync(s => s.Id == id);
        }

        private async Task<IActionResult> StartAssignedItemsAsync(
            PmSchedule schedule,
            List<PmScheduleItem> assignedItems,
            string employeeId)
        {
            if (!schedule.IsActive)
            {
                return BadRequest(new MasterApiResponseDto { Message = "Inactive schedules cannot start execution." });
            }

            if (IsTerminalScheduleStatus(schedule.Status.Name))
            {
                return BadRequest(new MasterApiResponseDto { Message = "Closed schedules cannot start execution." });
            }

            if (assignedItems.Count == 0)
            {
                return BadRequest(new MasterApiResponseDto { Message = "No subsystems are assigned to the current engineer." });
            }

            var startableItems = assignedItems
                .Where(item => IsOpenStatus(item.Status.Name) && IsItemStartableDue(item, schedule))
                .ToList();
            if (startableItems.Count == 0)
            {
                return BadRequest(new MasterApiResponseDto { Message = "Only Due Today and Overdue subsystems can be started." });
            }

            var inProgressStatusId = await GetInProgressStatusIdAsync();
            if (inProgressStatusId is null)
            {
                return BadRequest(new MasterApiResponseDto { Message = "In Progress status is not configured in master data." });
            }

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                var startedOn = ToLocalTimestamp(DateTime.Now);
                foreach (var item in startableItems)
                {
                    item.StatusId = inProgressStatusId.Value;
                    item.StartTime = startedOn;
                    item.EndTime = null;
                }

                await ApplyHeaderStatusFromSubsystemsAsync(schedule, schedule.PmScheduleItems.ToList());
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to start PM execution.",
                    Data = ex.InnerException?.Message ?? ex.Message
                });
            }

            return Ok(new MasterApiResponseDto
            {
                Message = startableItems.Count == 1
                    ? "Subsystem execution started successfully."
                    : "PM execution started for the Due Today and Overdue subsystems.",
                Data = new
                {
                    ExecutionId = schedule.Id,
                    ExecutionCode = schedule.ScheduleCode,
                    ScheduleId = schedule.Id,
                    schedule.ScheduleCode,
                    StartedItemCount = startableItems.Count
                }
            });
        }

        private static PmAssignedScheduleDto MapAssignedSchedule(PmSchedule schedule, List<PmScheduleItem> items)
        {
            var equipment = schedule.ProjectEquipment;
            var earliestDue = GetEarliestItemDueDate(items) ?? schedule.NextDueDate;
            var headerStatus = DeriveHeaderStatus(items, schedule.StatusId, schedule.Status.Name);

            return new PmAssignedScheduleDto
            {
                Id = schedule.Id,
                ScheduleCode = schedule.ScheduleCode,
                ProjectEquipmentId = schedule.ProjectEquipmentId,
                EquipmentName = equipment?.Name ?? string.Empty,
                EquipmentPath = equipment is null
                    ? string.Empty
                    : $"{equipment.ProjectFacility.Project.Name} / {equipment.ProjectFacility.Name} / {equipment.Name}",
                Title = schedule.Title,
                FrequencyId = schedule.FrequencyId,
                FrequencyName = schedule.Frequency.Name,
                NextDueDate = earliestDue.ToString("dd-MMM-yyyy"),
                EstimatedHours = schedule.EstimatedHours,
                StatusId = headerStatus.StatusId,
                StatusName = headerStatus.StatusName,
                IsActive = schedule.IsActive,
                DueStatus = ComputeDueStatusFromItems(items, headerStatus.StatusName, schedule.IsActive, schedule.NextDueDate),
                ItemCount = items.Count,
                Items = items
                    .OrderBy(item => item.Discipline?.Name)
                    .ThenBy(item => item.ProjectSubsystem.Name)
                    .Select(item =>
                    {
                        var due = ResolveItemDueDate(item, schedule.NextDueDate);
                        return new PmAssignedScheduleItemDto
                        {
                            Id = item.Id,
                            ProjectSubsystemId = item.ProjectSubsystemId,
                            SubsystemName = item.ProjectSubsystem.Name,
                            DisciplineId = item.DisciplineId,
                            DisciplineName = item.Discipline?.Name ?? "Unassigned",
                            StatusId = item.StatusId,
                            StatusName = item.Status.Name,
                            NextDueDate = due.ToString("dd-MMM-yyyy"),
                            DueStatus = ComputeDueStatus(due, headerStatus.StatusName, schedule.IsActive)
                        };
                    })
                    .ToList()
            };
        }

        private static bool IsSameEmployee(string left, string right) =>
            string.Equals(left?.Trim(), right?.Trim(), StringComparison.OrdinalIgnoreCase);

        private static PmScheduleDetailDto MapScheduleDetail(PmSchedule schedule)
        {
            var disciplines = schedule.PmScheduleItems
                .GroupBy(item => new
                {
                    DisciplineId = item.DisciplineId,
                    DisciplineName = item.Discipline?.Name ?? "Unassigned"
                })
                .OrderBy(group => group.Key.DisciplineName)
                .Select(group => new PmScheduleDisciplineGroupDto
                {
                    DisciplineId = group.Key.DisciplineId,
                    DisciplineName = group.Key.DisciplineName,
                    Items = group
                        .OrderBy(item => item.ProjectSubsystem.Name)
                        .Select(item =>
                        {
                            var due = ResolveItemDueDate(item, schedule.NextDueDate);
                            return new PmScheduleAssignedItemDto
                            {
                                Id = item.Id,
                                ProjectSubsystemId = item.ProjectSubsystemId,
                                SubsystemName = item.ProjectSubsystem.Name,
                                AssignedEmployeeId = item.AssignedEmployeeId,
                                AssignedEmployeeLabel = FormatEmployeeLabel(item.AssignedEmployee.Name, item.AssignedEmployeeId),
                                StatusId = item.StatusId,
                                StatusName = item.Status.Name,
                                NextDueDate = due.ToString("dd-MMM-yyyy"),
                                DueStatus = ComputeDueStatus(due, schedule.Status.Name, schedule.IsActive)
                            };
                        })
                        .ToList()
                })
                .ToList();

            var headerStatus = DeriveHeaderStatus(schedule.PmScheduleItems, schedule.StatusId, schedule.Status.Name);

            return new PmScheduleDetailDto
            {
                Id = schedule.Id,
                ScheduleCode = schedule.ScheduleCode,
                ProjectEquipmentId = schedule.ProjectEquipmentId,
                EquipmentName = schedule.ProjectEquipment.Name,
                EquipmentPath = $"{schedule.ProjectEquipment.ProjectFacility.Project.Name} / {schedule.ProjectEquipment.ProjectFacility.Name} / {schedule.ProjectEquipment.Name}",
                Title = schedule.Title,
                Description = schedule.Description,
                FrequencyId = schedule.FrequencyId,
                FrequencyName = schedule.Frequency.Name,
                NextDueDate = schedule.NextDueDate.ToString("dd-MMM-yyyy"),
                EstimatedHours = schedule.EstimatedHours,
                StatusId = headerStatus.StatusId,
                StatusName = headerStatus.StatusName,
                IsActive = schedule.IsActive,
                DueStatus = ComputeDueStatusFromItems(schedule.PmScheduleItems, headerStatus.StatusName, schedule.IsActive, schedule.NextDueDate),
                Disciplines = disciplines
            };
        }

        private async Task RemoveScheduleItemsWithHistoryAsync(IReadOnlyCollection<PmScheduleItem> items)
        {
            if (items.Count == 0)
            {
                return;
            }

            var itemIds = items.Select(item => item.Id).Where(id => id > 0).ToList();
            if (itemIds.Count > 0)
            {
                var histories = await _context.PmChecklistHistories
                    .Where(h => h.PmScheduleItemId != null && itemIds.Contains(h.PmScheduleItemId.Value))
                    .ToListAsync();
                if (histories.Count > 0)
                {
                    _context.PmChecklistHistories.RemoveRange(histories);
                }
            }

            _context.PmScheduleItems.RemoveRange(items);
        }

        private async Task<string?> ReplaceScheduleItemsAsync(
            PmSchedule schedule,
            List<SavePmScheduleItemDto> items,
            int openStatusId)
        {
            if (items.Count == 0)
            {
                await RemoveScheduleItemsWithHistoryAsync(schedule.PmScheduleItems.ToList());
                schedule.PmScheduleItems.Clear();
                return null;
            }

            if (items.GroupBy(item => item.ProjectSubsystemId).Any(group => group.Count() > 1))
            {
                return "The same subsystem cannot be assigned more than once.";
            }

            foreach (var item in items)
            {
                if (item.ProjectSubsystemId <= 0)
                {
                    return "Subsystem is required for each assignment.";
                }

                if (string.IsNullOrWhiteSpace(item.AssignedEmployeeId))
                {
                    return "Engineer is required for each selected subsystem.";
                }
            }

            var subsystemIds = items.Select(item => item.ProjectSubsystemId).ToList();
            var employeeIds = items.Select(item => item.AssignedEmployeeId.Trim()).Distinct().ToList();

            var subsystems = await _context.ProjectSubsystems
                .AsNoTracking()
                .Where(s => subsystemIds.Contains(s.Id) && s.IsActive)
                .ToListAsync();

            if (subsystems.Count != subsystemIds.Distinct().Count())
            {
                return "One or more selected subsystems were not found.";
            }

            if (subsystems.Any(s => s.ProjectEquipmentId != schedule.ProjectEquipmentId))
            {
                return "Selected subsystems must belong to the schedule equipment.";
            }

            if (subsystems.Any(s => s.DisciplineId is null || s.DisciplineId <= 0))
            {
                return "Each selected subsystem must have a discipline.";
            }

            var existingEmployeeIds = await _context.EmployeeMasters
                .AsNoTracking()
                .Where(e => employeeIds.Contains(e.Id) && e.IsActive != false && e.Isdeleted != true)
                .Select(e => e.Id)
                .ToListAsync();

            if (existingEmployeeIds.Count != employeeIds.Count)
            {
                return "One or more selected engineers were not found.";
            }

            var now = ToUtcTimestamp();
            var subsystemById = subsystems.ToDictionary(s => s.Id);
            var incomingSubsystemIds = items.Select(item => item.ProjectSubsystemId).ToHashSet();
            var itemsToRemove = schedule.PmScheduleItems
                .Where(existing => !incomingSubsystemIds.Contains(existing.ProjectSubsystemId))
                .ToList();

            if (itemsToRemove.Count > 0)
            {
                await RemoveScheduleItemsWithHistoryAsync(itemsToRemove);
                foreach (var removed in itemsToRemove)
                {
                    schedule.PmScheduleItems.Remove(removed);
                }
            }

            var existingBySubsystem = schedule.PmScheduleItems
                .GroupBy(item => item.ProjectSubsystemId)
                .ToDictionary(group => group.Key, group => group.First());

            foreach (var item in items)
            {
                var subsystem = subsystemById[item.ProjectSubsystemId];
                var employeeId = item.AssignedEmployeeId.Trim();

                if (existingBySubsystem.TryGetValue(item.ProjectSubsystemId, out var existing))
                {
                    existing.AssignedEmployeeId = employeeId;
                    existing.DisciplineId = subsystem.DisciplineId!.Value;
                    continue;
                }

                schedule.PmScheduleItems.Add(new PmScheduleItem
                {
                    PmScheduleId = schedule.Id,
                    ProjectSubsystemId = item.ProjectSubsystemId,
                    DisciplineId = subsystem.DisciplineId!.Value,
                    AssignedEmployeeId = employeeId,
                    StatusId = openStatusId,
                    NextDueDate = schedule.NextDueDate,
                    CreatedOn = now,
                    CreatedBy = "admin"
                });
            }

            return null;
        }

        private static List<PmScheduleItem> GetEmployeeScheduleItems(PmSchedule schedule, string employeeId) =>
            schedule.PmScheduleItems
                .Where(item => IsSameEmployee(item.AssignedEmployeeId, employeeId))
                .ToList();

        private static List<int> GetAssignedSubsystemIds(PmSchedule schedule) =>
            schedule.PmScheduleItems.Select(item => item.ProjectSubsystemId).Distinct().ToList();

        private static string FormatEmployeeLabel(string? name, string employeeId)
        {
            var displayName = string.IsNullOrWhiteSpace(name) ? employeeId : name.Trim();
            return $"{displayName}-{employeeId}";
        }

        private static string? FormatAssignedSummary(IEnumerable<PmScheduleItem> items)
        {
            var labels = items
                .Select(item => FormatEmployeeLabel(item.AssignedEmployee?.Name, item.AssignedEmployeeId))
                .Distinct()
                .OrderBy(label => label)
                .ToList();

            return labels.Count == 0 ? null : string.Join(", ", labels);
        }

        private static bool IsTerminalScheduleStatus(string? statusName)
        {
            if (string.IsNullOrWhiteSpace(statusName))
            {
                return false;
            }

            var normalized = statusName.Trim().ToLowerInvariant();
            return normalized.Contains("complete")
                || normalized.Contains("cancel")
                || normalized.Contains("closed");
        }

        private async Task<int?> GetOpenStatusIdAsync()
        {
            var statusId = await _context.GlobalMasterStatuses
                .AsNoTracking()
                .Where(s => s.IsActive && EF.Functions.ILike(s.Name, "open"))
                .Select(s => s.Id)
                .FirstOrDefaultAsync();

            return statusId == 0 ? null : statusId;
        }

        private static bool IsOpenStatus(string? statusName) =>
            string.Equals(statusName?.Trim(), "Open", StringComparison.OrdinalIgnoreCase);

        private static (int StatusId, string StatusName) DeriveHeaderStatus(
            IEnumerable<PmScheduleItem> items,
            int fallbackStatusId,
            string fallbackStatusName)
        {
            var list = items?.ToList() ?? new List<PmScheduleItem>();
            if (list.Count == 0)
            {
                return (fallbackStatusId, fallbackStatusName);
            }

            var inProgress = list.FirstOrDefault(item => IsInProgressStatus(item.Status?.Name));
            if (inProgress is not null)
            {
                return (inProgress.StatusId, inProgress.Status.Name);
            }

            if (list.All(item => IsTerminalScheduleStatus(item.Status?.Name)))
            {
                var terminal = list[0];
                return (terminal.StatusId, terminal.Status.Name);
            }

            var open = list.FirstOrDefault(item => IsOpenStatus(item.Status?.Name));
            if (open is not null)
            {
                return (open.StatusId, open.Status.Name);
            }

            return (fallbackStatusId, fallbackStatusName);
        }

        private static bool IsEffectivelyOpen(PmSchedule schedule)
        {
            var header = DeriveHeaderStatus(schedule.PmScheduleItems, schedule.StatusId, schedule.Status.Name);
            return IsOpenStatus(header.StatusName);
        }

        private async Task ApplyHeaderStatusFromSubsystemsAsync(PmSchedule schedule, IReadOnlyCollection<PmScheduleItem>? items = null)
        {
            var source = items ?? schedule.PmScheduleItems.ToList();
            var inProgressStatusId = await GetInProgressStatusIdAsync();
            var openStatusId = await GetOpenStatusIdAsync();
            var closedStatusId = await GetClosedStatusIdAsync();
            var completedStatusId = await GetCompletedStatusIdAsync();

            bool ItemIsInProgress(PmScheduleItem item)
            {
                if (openStatusId is not null && item.StatusId == openStatusId.Value)
                {
                    return false;
                }

                if (inProgressStatusId is not null && item.StatusId == inProgressStatusId.Value)
                {
                    return true;
                }

                return IsInProgressStatus(item.Status?.Name);
            }

            bool ItemIsClosed(PmScheduleItem item)
            {
                if (closedStatusId is not null && item.StatusId == closedStatusId.Value)
                {
                    return true;
                }

                if (completedStatusId is not null && item.StatusId == completedStatusId.Value)
                {
                    return true;
                }

                return IsTerminalScheduleStatus(item.Status?.Name);
            }

            if (source.Any(ItemIsInProgress))
            {
                if (inProgressStatusId is not null)
                {
                    schedule.StatusId = inProgressStatusId.Value;
                }

                return;
            }

            if (source.Count > 0 && source.All(ItemIsClosed))
            {
                schedule.StatusId = closedStatusId ?? completedStatusId ?? schedule.StatusId;
                return;
            }

            if (openStatusId is not null)
            {
                schedule.StatusId = openStatusId.Value;
            }
        }

        private static bool IsItemStartableDue(PmScheduleItem item, PmSchedule schedule)
        {
            var due = ResolveItemDueDate(item, schedule.NextDueDate);
            var dueStatus = ComputeDueStatus(due, schedule.Status.Name, schedule.IsActive);
            return IsExecutionDueStatus(dueStatus);
        }

        private static bool IsExecutionDueStatus(string dueStatus) =>
            string.Equals(dueStatus, "Due Today", StringComparison.OrdinalIgnoreCase)
            || string.Equals(dueStatus, "Overdue", StringComparison.OrdinalIgnoreCase);

        private async Task<int?> GetInProgressStatusIdAsync()
        {
            var statusId = await _context.GlobalMasterStatuses
                .AsNoTracking()
                .Where(s => s.IsActive && EF.Functions.ILike(s.Name, "%in progress%"))
                .Select(s => s.Id)
                .FirstOrDefaultAsync();

            return statusId == 0 ? null : statusId;
        }

        private static DateTime ToLocalTimestamp(DateTime value)
        {
            if (value.Kind == DateTimeKind.Unspecified)
            {
                return value;
            }

            var local = value.Kind == DateTimeKind.Utc ? value.ToLocalTime() : value;
            return DateTime.SpecifyKind(local, DateTimeKind.Unspecified);
        }

        private static DateTime? ToLocalTimestamp(DateTime? value) =>
            value.HasValue ? ToLocalTimestamp(value.Value) : null;

        private static DateTime ToUtcTimestamp(DateTime? value = null)
        {
            var source = value ?? DateTime.UtcNow;
            if (source.Kind == DateTimeKind.Utc)
            {
                return source;
            }

            if (source.Kind == DateTimeKind.Local)
            {
                return source.ToUniversalTime();
            }

            return DateTime.SpecifyKind(source, DateTimeKind.Utc);
        }

        private static DateTime TruncateToMinute(DateTime value) =>
            new(value.Year, value.Month, value.Day, value.Hour, value.Minute, 0, value.Kind);

        private static PartRequestByParentDto MapHistoryPartRequest(PartsRequest request) =>
            new()
            {
                Id = request.Id,
                Code = request.Code,
                RequestFrom = request.RequestFrom,
                ParentId = request.ParentId,
                ProjectSubsystemId = request.ProjectSubsystemId,
                SubsystemName = request.ProjectSubsystem.Name,
                StatusId = request.StatusId,
                StatusName = request.Status.Name,
                RequestedOn = request.RequestedOn.ToString("dd-MMM-yyyy", CultureInfo.InvariantCulture),
                Remarks = request.Remarks,
                Items = request.PartsRequestItems
                    .OrderBy(item => item.Id)
                    .Select(item => new PartRequestItemByParentDto
                    {
                        Id = item.Id,
                        PartId = item.PartId,
                        PartName = item.Part.PartName,
                        PartNumber = item.Part.PartCode,
                        PartDescription = item.Part.Specification,
                        Uom = item.Part.Uom,
                        RequestedQty = item.RequestedQty,
                        AllocatedQty = item.AllocatedQty,
                        ConsumedQty = item.ConsumedQty,
                        ReturnedQty = item.ReturnedQty,
                    })
                    .ToList(),
            };

        private static string? FormatDateTime(DateTime? value) =>
            value?.ToString("dd-MMM-yyyy HH:mm", CultureInfo.InvariantCulture);

        private static string ComputeExecutionDueStatus(
            string executionStatusName,
            DateOnly scheduleNextDueDate,
            string? scheduleStatusName,
            bool scheduleIsActive)
        {
            if (IsTerminalExecutionStatus(executionStatusName))
            {
                var normalized = executionStatusName.Trim().ToLowerInvariant();
                if (normalized.Contains("cancel"))
                {
                    return "Cancelled";
                }

                return "Closed";
            }

            return ComputeDueStatus(scheduleNextDueDate, scheduleStatusName, scheduleIsActive);
        }

        private static bool IsTerminalExecutionStatus(string? statusName)
        {
            if (string.IsNullOrWhiteSpace(statusName))
            {
                return false;
            }

            var normalized = statusName.Trim().ToLowerInvariant();
            return normalized.Contains("complete")
                || normalized.Contains("closed")
                || normalized.Contains("cancel");
        }

        private static DateOnly ResolveItemDueDate(PmScheduleItem item, DateOnly scheduleNextDueDate) =>
            item.NextDueDate == default ? scheduleNextDueDate : item.NextDueDate;

        private static DateOnly? GetEarliestItemDueDate(IEnumerable<PmScheduleItem> items)
        {
            var dates = items
                .Select(item => item.NextDueDate)
                .Where(date => date != default)
                .ToList();

            return dates.Count == 0 ? null : dates.Min();
        }

        private static string ComputeDueStatusFromItems(
            IEnumerable<PmScheduleItem> items,
            string? scheduleStatusName,
            bool isActive,
            DateOnly scheduleNextDueDate)
        {
            var list = items.ToList();
            if (list.Count == 0)
            {
                return ComputeDueStatus(scheduleNextDueDate, scheduleStatusName, isActive);
            }

            var statuses = list
                .Select(item => ComputeDueStatus(
                    ResolveItemDueDate(item, scheduleNextDueDate),
                    scheduleStatusName,
                    isActive))
                .ToList();

            if (statuses.Any(status => status == "Overdue"))
            {
                return "Overdue";
            }

            if (statuses.Any(status => status == "Due Today"))
            {
                return "Due Today";
            }

            if (statuses.Any(status => status == "Upcoming"))
            {
                return "Upcoming";
            }

            if (statuses.Any(status => status == "Planned"))
            {
                return "Planned";
            }

            return statuses[0];
        }

        private static string ComputeDueStatus(DateOnly nextDueDate, string? statusName, bool isActive)
        {
            if (!isActive)
            {
                return "Inactive";
            }

            if (IsTerminalScheduleStatus(statusName))
            {
                var normalized = statusName!.Trim().ToLowerInvariant();
                if (normalized.Contains("complete"))
                {
                    return "Completed";
                }

                if (normalized.Contains("cancel"))
                {
                    return "Cancelled";
                }

                if (normalized.Contains("closed"))
                {
                    return "Closed";
                }
            }

            var today = DateOnly.FromDateTime(DateTime.Today);
            var dayDiff = nextDueDate.DayNumber - today.DayNumber;

            if (dayDiff < 0)
            {
                return "Overdue";
            }

            if (dayDiff == 0)
            {
                return "Due Today";
            }

            if (dayDiff <= 7)
            {
                return "Upcoming";
            }

            return "Planned";
        }

        private async Task<string> GenerateScheduleCodeAsync()
        {
            var existingCodes = await _context.PmSchedules
                .AsNoTracking()
                .Where(s => s.ScheduleCode.StartsWith("PMS-"))
                .Select(s => s.ScheduleCode)
                .ToListAsync();

            var nextNumber = existingCodes
                .Select(ParseScheduleCodeNumber)
                .DefaultIfEmpty(0)
                .Max() + 1;

            return FormatScheduleCode(nextNumber);
        }

        private static string FormatScheduleCode(int number) =>
            $"PMS-{number:D4}";

        private static int ParseScheduleCodeNumber(string scheduleCode)
        {
            const string prefix = "PMS-";

            if (!scheduleCode.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            {
                return 0;
            }

            var suffix = scheduleCode[prefix.Length..];
            return int.TryParse(suffix, NumberStyles.None, CultureInfo.InvariantCulture, out var number)
                ? number
                : 0;
        }

        private static bool IsScheduleCodeUniqueViolation(DbUpdateException exception) =>
            exception.InnerException is PostgresException postgresException &&
            postgresException.SqlState == PostgresErrorCodes.UniqueViolation &&
            postgresException.ConstraintName == "uq_pm_schedule_code";
    }
}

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
    public class BreakdownController : ControllerBase
    {
        private readonly AppDbContext _context;

        public BreakdownController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet("GetBreakdowns")]
        public async Task<IActionResult> GetBreakdowns()
        {
            try
            {
                var breakdowns = await _context.BreakdownLogs
                    .AsNoTracking()
                    .Include(b => b.ProjectEquipment)
                        .ThenInclude(e => e!.ProjectFacility)
                            .ThenInclude(f => f.Project)
                    .Include(b => b.BreakdownLogItems)
                        .ThenInclude(i => i.ProjectSubsystem)
                    .Include(b => b.Severity)
                    .Include(b => b.Status)
                    .Include(b => b.BreakdownResolution)
                    .OrderByDescending(b => b.Id)
                    .ToListAsync();

                var items = breakdowns
                    .Where(b => b.ProjectEquipment != null)
                    .Select(MapBreakdownListItem)
                    .ToList();

                return Ok(new BreakdownListResponseDto { Breakdowns = items });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to load breakdown logs.",
                    Data = ex.InnerException?.Message ?? ex.Message,
                });
            }
        }

        [HttpPost("SaveBreakdown")]
        public async Task<IActionResult> SaveBreakdown([FromBody] SaveBreakdownRequestDto request)
        {
            try
            {
                var validationError = await ValidateBreakdownPayloadAsync(
                    request.ProjectEquipmentId,
                    request.SeverityId,
                    request.FailureDescription,
                    request.ProjectSubsystemIds);
                if (validationError is not null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = validationError });
                }

                var openStatusId = await GetOpenStatusIdAsync();
                if (openStatusId is null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Open status is not configured in master data." });
                }

                var occurredOnError = TryReadManualDateTime(request.OccurredOn, "Breakdown occurred time", out var occurredOn);
                if (occurredOnError is not null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = occurredOnError });
                }

                var subsystemIds = DistinctPositiveIds(request.ProjectSubsystemIds);
                var reportedOn = ToUtcTimestamp();
                const int maxInsertAttempts = 5;
                BreakdownLog? breakdown = null;

                for (var attempt = 0; attempt < maxInsertAttempts; attempt++)
                {
                    breakdown = new BreakdownLog
                    {
                        BreakdownCode = await GenerateBreakdownCodeAsync(),
                        ProjectEquipmentId = request.ProjectEquipmentId,
                        SeverityId = request.SeverityId,
                        ReportedOn = reportedOn,
                        OccurredOn = occurredOn,
                        FailureDescription = request.FailureDescription.Trim(),
                        AssignedTo = string.IsNullOrWhiteSpace(request.AssignedTo) ? null : request.AssignedTo.Trim(),
                        StatusId = openStatusId.Value,
                        Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : request.Remarks.Trim(),
                        CreatedOn = reportedOn,
                        CreatedBy = "admin",
                    };

                    foreach (var subsystemId in subsystemIds)
                    {
                        breakdown.BreakdownLogItems.Add(new BreakdownLogItem
                        {
                            ProjectSubsystemId = subsystemId,
                        });
                    }

                    _context.BreakdownLogs.Add(breakdown);

                    try
                    {
                        await _context.SaveChangesAsync();
                        break;
                    }
                    catch (DbUpdateException ex) when (IsBreakdownCodeUniqueViolation(ex) && attempt < maxInsertAttempts - 1)
                    {
                        _context.Entry(breakdown).State = EntityState.Detached;
                        foreach (var item in breakdown.BreakdownLogItems)
                        {
                            _context.Entry(item).State = EntityState.Detached;
                        }

                        breakdown = null;
                    }
                }

                if (breakdown is null)
                {
                    return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                    {
                        Message = "Failed to generate a unique breakdown code.",
                    });
                }

                return Ok(new MasterApiResponseDto
                {
                    Message = "Breakdown logged successfully.",
                    Data = new { breakdown.Id, breakdown.BreakdownCode },
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to save breakdown log.",
                    Data = ex.InnerException?.Message ?? ex.Message,
                });
            }
        }

        [HttpPut("UpdateBreakdown/{id:int}")]
        public async Task<IActionResult> UpdateBreakdown(int id, [FromBody] UpdateBreakdownRequestDto request)
        {
            try
            {
                var breakdown = await _context.BreakdownLogs
                    .Include(b => b.Status)
                    .Include(b => b.BreakdownLogItems)
                    .FirstOrDefaultAsync(b => b.Id == id);

                if (breakdown is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "Breakdown log was not found." });
                }

                if (!IsOpenStatus(breakdown.Status.Name))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Only breakdown logs with Open status can be updated." });
                }

                var validationError = await ValidateBreakdownPayloadAsync(
                    breakdown.ProjectEquipmentId,
                    request.SeverityId,
                    request.FailureDescription,
                    request.ProjectSubsystemIds);
                if (validationError is not null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = validationError });
                }

                var occurredOnError = TryReadManualDateTime(request.OccurredOn, "Breakdown occurred time", out var occurredOn);
                if (occurredOnError is not null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = occurredOnError });
                }

                breakdown.SeverityId = request.SeverityId;
                breakdown.OccurredOn = occurredOn;
                breakdown.FailureDescription = request.FailureDescription.Trim();
                breakdown.AssignedTo = string.IsNullOrWhiteSpace(request.AssignedTo) ? null : request.AssignedTo.Trim();
                breakdown.Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : request.Remarks.Trim();
                breakdown.UpdatedOn = ToUtcTimestamp();
                breakdown.UpdatedBy = "admin";

                var subsystemIds = DistinctPositiveIds(request.ProjectSubsystemIds);
                ReplaceBreakdownItems(breakdown, subsystemIds);

                await _context.SaveChangesAsync();

                return Ok(new MasterApiResponseDto
                {
                    Message = "Breakdown log updated successfully.",
                    Data = new { breakdown.Id, breakdown.BreakdownCode },
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to update breakdown log.",
                    Data = ex.InnerException?.Message ?? ex.Message,
                });
            }
        }

        [HttpDelete("DeleteBreakdown/{id:int}")]
        public async Task<IActionResult> DeleteBreakdown(int id)
        {
            try
            {
                var breakdown = await _context.BreakdownLogs
                    .Include(b => b.Status)
                    .Include(b => b.BreakdownLogItems)
                    .Include(b => b.BreakdownResolution)
                    .FirstOrDefaultAsync(b => b.Id == id);

                if (breakdown is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "Breakdown log was not found." });
                }

                if (!IsOpenStatus(breakdown.Status.Name))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Only breakdown logs with Open status can be deleted." });
                }

                if (breakdown.BreakdownResolution is not null)
                {
                    _context.BreakdownResolutions.Remove(breakdown.BreakdownResolution);
                }

                _context.BreakdownLogItems.RemoveRange(breakdown.BreakdownLogItems);
                _context.BreakdownLogs.Remove(breakdown);
                await _context.SaveChangesAsync();

                return Ok(new MasterApiResponseDto
                {
                    Message = "Breakdown log deleted successfully.",
                    Data = new { breakdown.Id, breakdown.BreakdownCode },
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to delete breakdown log.",
                    Data = ex.InnerException?.Message ?? ex.Message,
                });
            }
        }

        [HttpPost("StartBreakdown/{id:int}")]
        public async Task<IActionResult> StartBreakdown(int id)
        {
            try
            {
                var breakdown = await _context.BreakdownLogs
                    .Include(b => b.Status)
                    .FirstOrDefaultAsync(b => b.Id == id);

                if (breakdown is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "Breakdown log was not found." });
                }

                if (!IsOpenStatus(breakdown.Status.Name))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Only breakdown logs with Open status can be started." });
                }

                var inProgressStatusId = await GetInProgressStatusIdAsync();
                if (inProgressStatusId is null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "In Progress status is not configured in master data." });
                }

                var startedOnLocal = ToLocalTimestamp(DateTime.Now);
                breakdown.StatusId = inProgressStatusId.Value;
                breakdown.StartTime = startedOnLocal;
                breakdown.EndTime = null;
                breakdown.UpdatedOn = ToUtcTimestamp();
                breakdown.UpdatedBy = "admin";

                await _context.SaveChangesAsync();

                return Ok(new MasterApiResponseDto
                {
                    Message = "Breakdown started successfully.",
                    Data = new { breakdown.Id, breakdown.BreakdownCode, StartTime = FormatDateTime(breakdown.StartTime) },
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to start breakdown log.",
                    Data = ex.InnerException?.Message ?? ex.Message,
                });
            }
        }

        [HttpPost("CloseBreakdown/{id:int}")]
        public async Task<IActionResult> CloseBreakdown(int id, [FromBody] CloseBreakdownRequestDto request)
        {
            try
            {
                var breakdown = await _context.BreakdownLogs
                    .Include(b => b.Status)
                    .Include(b => b.BreakdownResolution)
                    .FirstOrDefaultAsync(b => b.Id == id);

                if (breakdown is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "Breakdown log was not found." });
                }

                if (!IsInProgressStatus(breakdown.Status.Name))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Only breakdown logs with In Progress status can be closed." });
                }

                if (breakdown.BreakdownResolution is not null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Resolution details already exist for this breakdown." });
                }

                if (string.IsNullOrWhiteSpace(request.RootCause))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Root cause is required." });
                }

                if (request.LabourHours is < 0)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Labour hours cannot be negative." });
                }

                if (request.LabourCost is < 0)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Labour cost cannot be negative." });
                }

                var actualStartError = TryReadManualDateTime(request.ActualStartTime, "Actual start time", out var actualStartTime);
                if (actualStartError is not null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = actualStartError });
                }

                var actualEndError = TryReadManualDateTime(request.ActualEndTime, "Actual end time", out var actualEndTime);
                if (actualEndError is not null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = actualEndError });
                }

                if (actualEndTime < actualStartTime)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Actual end time must be on or after the actual start time." });
                }

                var closedStatusId = await GetClosedStatusIdAsync();
                if (closedStatusId is null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Closed status is not configured in master data." });
                }

                var partItemsValidationError = await ValidateAndApplyCloseBreakdownPartsAsync(breakdown.Id, request.PartItems);
                if (partItemsValidationError is not null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = partItemsValidationError });
                }

                var closedOnLocal = ToLocalTimestamp(DateTime.Now);
                var closedOnUtc = ToUtcTimestamp();
                breakdown.StatusId = closedStatusId.Value;
                breakdown.EndTime = closedOnLocal;
                breakdown.ActualStartTime = actualStartTime;
                breakdown.ActualEndTime = actualEndTime;
                breakdown.UpdatedOn = closedOnUtc;
                breakdown.UpdatedBy = "admin";

                breakdown.BreakdownResolution = new BreakdownResolution
                {
                    RootCause = request.RootCause.Trim(),
                    CorrectiveAction = string.IsNullOrWhiteSpace(request.CorrectiveAction) ? null : request.CorrectiveAction.Trim(),
                    ResolutionDetails = string.IsNullOrWhiteSpace(request.ResolutionDetails) ? null : request.ResolutionDetails.Trim(),
                    PreventiveSuggestion = string.IsNullOrWhiteSpace(request.PreventiveSuggestion) ? null : request.PreventiveSuggestion.Trim(),
                    Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : request.Remarks.Trim(),
                    LabourHours = request.LabourHours,
                    LabourCost = request.LabourCost,
                    ClosedOn = closedOnUtc,
                    ClosedBy = "admin",
                    CreatedOn = closedOnUtc,
                    CreatedBy = "admin",
                };

                var partRequestsCloseError = await CloseBreakdownPartRequestsAsync(breakdown.Id, closedOnUtc);
                if (partRequestsCloseError is not null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = partRequestsCloseError });
                }

                await _context.SaveChangesAsync();

                return Ok(new MasterApiResponseDto
                {
                    Message = "Breakdown closed successfully.",
                    Data = new { breakdown.Id, breakdown.BreakdownCode, EndTime = FormatDateTime(breakdown.EndTime) },
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to close breakdown log.",
                    Data = ex.InnerException?.Message ?? ex.Message,
                });
            }
        }

        private async Task<string?> ValidateAndApplyCloseBreakdownPartsAsync(
            int breakdownId,
            List<CloseBreakdownPartItemDto>? submittedPartItems)
        {
            var allocatedItems = await _context.PartsRequestItems
                .Include(i => i.Part)
                .Include(i => i.PartsRequest)
                .Where(i =>
                    i.PartsRequest.RequestFrom == "BREAKDOWN"
                    && i.PartsRequest.ParentId == breakdownId
                    && i.AllocatedQty > 0)
                .ToListAsync();

            if (allocatedItems.Count == 0)
            {
                return null;
            }

            var submittedLookup = (submittedPartItems ?? new List<CloseBreakdownPartItemDto>())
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

        private async Task<string?> CloseBreakdownPartRequestsAsync(int breakdownId, DateTime closeTime)
        {
            var partRequests = await _context.PartsRequests
                .Where(r => r.RequestFrom == "BREAKDOWN" && r.ParentId == breakdownId)
                .ToListAsync();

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

        private async Task<string?> ValidateBreakdownPayloadAsync(
            int projectEquipmentId,
            int severityId,
            string? failureDescription,
            List<int>? projectSubsystemIds)
        {
            if (projectEquipmentId <= 0)
            {
                return "Equipment instance is required.";
            }

            if (severityId <= 0)
            {
                return "Severity is required.";
            }

            if (string.IsNullOrWhiteSpace(failureDescription))
            {
                return "Failure description is required.";
            }

            var subsystemIds = DistinctPositiveIds(projectSubsystemIds);
            if (subsystemIds.Count == 0)
            {
                return "Select at least one subsystem.";
            }

            var projectEquipmentExists = await _context.GmEquipmentInstances
                .AsNoTracking()
                .AnyAsync(e => e.Id == projectEquipmentId);
            if (!projectEquipmentExists)
            {
                return "Selected equipment instance was not found.";
            }

            var severityExists = await _context.GlobalMasterSeverities
                .AsNoTracking()
                .AnyAsync(s => s.Id == severityId && s.IsActive);
            if (!severityExists)
            {
                return "Selected severity was not found.";
            }

            var validSubsystemCount = await _context.ProjectSubsystems
                .AsNoTracking()
                .CountAsync(s =>
                    s.ProjectEquipmentId == projectEquipmentId
                    && s.IsActive
                    && subsystemIds.Contains(s.Id));

            if (validSubsystemCount != subsystemIds.Count)
            {
                return "One or more subsystems do not belong to the selected equipment instance.";
            }

            return null;
        }

        private void ReplaceBreakdownItems(BreakdownLog breakdown, List<int> subsystemIds)
        {
            var currentIds = breakdown.BreakdownLogItems.Select(item => item.ProjectSubsystemId).ToHashSet();
            var nextIds = subsystemIds.ToHashSet();

            var removed = breakdown.BreakdownLogItems
                .Where(item => !nextIds.Contains(item.ProjectSubsystemId))
                .ToList();
            _context.BreakdownLogItems.RemoveRange(removed);

            foreach (var subsystemId in subsystemIds.Where(id => !currentIds.Contains(id)))
            {
                breakdown.BreakdownLogItems.Add(new BreakdownLogItem
                {
                    BreakdownLogId = breakdown.Id,
                    ProjectSubsystemId = subsystemId,
                });
            }
        }

        private static BreakdownListItemDto MapBreakdownListItem(BreakdownLog breakdown)
        {
            var equipment = breakdown.ProjectEquipment;
            var subsystems = breakdown.BreakdownLogItems
                .OrderBy(item => item.ProjectSubsystem.Name)
                .Select(item => new BreakdownSubsystemDto
                {
                    ProjectSubsystemId = item.ProjectSubsystemId,
                    SubsystemName = item.ProjectSubsystem.Name,
                })
                .ToList();

            return new BreakdownListItemDto
            {
                Id = breakdown.Id,
                BreakdownCode = breakdown.BreakdownCode,
                ProjectEquipmentId = breakdown.ProjectEquipmentId,
                EquipmentName = equipment.Name,
                EquipmentPath =
                    $"{equipment.ProjectFacility.Project.Name} / {equipment.ProjectFacility.Name} / {equipment.Name}",
                SeverityId = breakdown.SeverityId,
                SeverityName = breakdown.Severity.Name,
                ReportedOn = FormatDateTime(breakdown.ReportedOn) ?? "—",
                OccurredOn = FormatDateTime(breakdown.OccurredOn),
                StartTime = FormatDateTime(breakdown.StartTime),
                EndTime = FormatDateTime(breakdown.EndTime),
                ActualStartTime = FormatDateTime(breakdown.ActualStartTime),
                ActualEndTime = FormatDateTime(breakdown.ActualEndTime),
                FailureDescription = breakdown.FailureDescription,
                AssignedTo = breakdown.AssignedTo,
                StatusId = breakdown.StatusId,
                StatusName = breakdown.Status.Name,
                Remarks = breakdown.Remarks,
                SubsystemCount = subsystems.Count,
                SubsystemSummary = subsystems.Count == 0
                    ? "—"
                    : string.Join(", ", subsystems.Select(item => item.SubsystemName)),
                Subsystems = subsystems,
                Resolution = breakdown.BreakdownResolution is null
                    ? null
                    : new BreakdownResolutionDto
                    {
                        RootCause = breakdown.BreakdownResolution.RootCause,
                        CorrectiveAction = breakdown.BreakdownResolution.CorrectiveAction,
                        ResolutionDetails = breakdown.BreakdownResolution.ResolutionDetails,
                        PreventiveSuggestion = breakdown.BreakdownResolution.PreventiveSuggestion,
                        Remarks = breakdown.BreakdownResolution.Remarks,
                        LabourHours = breakdown.BreakdownResolution.LabourHours,
                        LabourCost = breakdown.BreakdownResolution.LabourCost,
                        ClosedOn = FormatDateTime(breakdown.BreakdownResolution.ClosedOn),
                        ClosedBy = breakdown.BreakdownResolution.ClosedBy,
                    },
            };
        }

        private static List<int> DistinctPositiveIds(IEnumerable<int>? values) =>
            (values ?? Enumerable.Empty<int>()).Where(id => id > 0).Distinct().ToList();

        private static bool IsOpenStatus(string? statusName) =>
            string.Equals(statusName?.Trim(), "Open", StringComparison.OrdinalIgnoreCase);

        private static bool IsInProgressStatus(string? statusName) =>
            string.Equals(statusName?.Trim(), "In Progress", StringComparison.OrdinalIgnoreCase);

        private async Task<int?> GetOpenStatusIdAsync()
        {
            var statusId = await _context.GlobalMasterStatuses
                .AsNoTracking()
                .Where(s => s.IsActive && EF.Functions.ILike(s.Name, "open"))
                .Select(s => s.Id)
                .FirstOrDefaultAsync();

            return statusId == 0 ? null : statusId;
        }

        private async Task<int?> GetInProgressStatusIdAsync()
        {
            var statusId = await _context.GlobalMasterStatuses
                .AsNoTracking()
                .Where(s => s.IsActive && EF.Functions.ILike(s.Name, "in progress"))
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

        private async Task<string> GenerateBreakdownCodeAsync()
        {
            var existingCodes = await _context.BreakdownLogs
                .AsNoTracking()
                .Where(b => b.BreakdownCode.StartsWith("BD-"))
                .Select(b => b.BreakdownCode)
                .ToListAsync();

            var nextNumber = existingCodes
                .Select(ParseBreakdownCodeNumber)
                .DefaultIfEmpty(0)
                .Max() + 1;

            return FormatBreakdownCode(nextNumber);
        }

        private static string FormatBreakdownCode(int number) =>
            $"BD-{number.ToString(CultureInfo.InvariantCulture).PadLeft(4, '0')}";

        private static int ParseBreakdownCodeNumber(string breakdownCode)
        {
            const string prefix = "BD-";
            if (!breakdownCode.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            {
                return 0;
            }

            return int.TryParse(breakdownCode[prefix.Length..], out var number) ? number : 0;
        }

        private static bool IsBreakdownCodeUniqueViolation(DbUpdateException exception) =>
            exception.InnerException is PostgresException postgresException
            && postgresException.SqlState == PostgresErrorCodes.UniqueViolation
            && postgresException.ConstraintName == "uq_breakdown_log_code";

        private static string? TryReadManualDateTime(string? value, string label, out DateTime parsed)
        {
            parsed = default;
            if (string.IsNullOrWhiteSpace(value))
            {
                return $"{label} is required.";
            }

            if (!TryParseManualDateTime(value, out parsed))
            {
                return $"{label} is not a valid date and time.";
            }

            if (parsed > ToLocalTimestamp(DateTime.Now).AddMinutes(1))
            {
                return $"{label} cannot be in the future.";
            }

            return null;
        }

        private static bool TryParseManualDateTime(string value, out DateTime parsed)
        {
            var formats = new[]
            {
                "yyyy-MM-ddTHH:mm:ss",
                "yyyy-MM-ddTHH:mm",
                "yyyy-MM-dd HH:mm:ss",
                "yyyy-MM-dd HH:mm",
                "dd-MMM-yyyy HH:mm",
            };

            if (!DateTime.TryParseExact(value.Trim(), formats, CultureInfo.InvariantCulture, DateTimeStyles.None, out parsed))
            {
                return false;
            }

            parsed = DateTime.SpecifyKind(parsed, DateTimeKind.Unspecified);
            return true;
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

        // timestamptz columns (reported_on, created_on, closed_on) come back as UTC.
        // PostgreSQL shows those in the server offset, so the screen must too.
        // timestamp-without-time-zone values are already the clock time that was entered.
        private static string? FormatDateTime(DateTime? value)
        {
            if (value is null)
            {
                return null;
            }

            var shown = value.Value.Kind == DateTimeKind.Utc ? value.Value.ToLocalTime() : value.Value;
            return shown.ToString("dd-MMM-yyyy HH:mm", CultureInfo.InvariantCulture);
        }
    }
}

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
    public class PartRequestController : ControllerBase
    {
        private readonly AppDbContext _context;

        public PartRequestController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet("GetMasterParts")]
        public async Task<IActionResult> GetMasterParts()
        {
            try
            {
                var parts = await _context.MmsMasterParts
                    .AsNoTracking()
                    .Where(part => part.IsActive)
                    .OrderBy(part => part.PartName)
                    .Select(part => new MasterPartDto
                    {
                        Id = part.Id,
                        PartCode = part.PartCode,
                        PartName = part.PartName,
                        Specification = part.Specification,
                        Uom = part.Uom,
                        MinStockQty = part.MinStockQty,
                        MaxStockQty = part.MaxStockQty,
                    })
                    .ToListAsync();

                return Ok(new MasterPartListResponseDto { Parts = parts });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to load parts.",
                    Data = ex.InnerException?.Message ?? ex.Message,
                });
            }
        }

        [HttpGet("GetPartRequestsByParent")]
        public async Task<IActionResult> GetPartRequestsByParent(
            [FromQuery] string requestFrom,
            [FromQuery] int parentId,
            [FromQuery] int? projectSubsystemId = null,
            [FromQuery] bool includeClosed = false)
        {
            try
            {
                var normalizedRequestFrom = requestFrom?.Trim().ToUpperInvariant();
                if (normalizedRequestFrom is not ("PM" or "BREAKDOWN"))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Request source must be PM or BREAKDOWN." });
                }

                if (parentId <= 0)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Parent reference is required." });
                }

                var openStatusId = await GetOpenStatusIdAsync();
                var query = _context.PartsRequests
                    .AsNoTracking()
                    .Include(r => r.Status)
                    .Include(r => r.ProjectSubsystem)
                    .Include(r => r.PartsRequestItems)
                        .ThenInclude(i => i.Part)
                    .Where(r => r.RequestFrom == normalizedRequestFrom && r.ParentId == parentId);

                if (!includeClosed)
                {
                    if (openStatusId is not null)
                    {
                        query = query.Where(r => r.StatusId == openStatusId.Value);
                    }
                    else
                    {
                        query = query.Where(r => EF.Functions.ILike(r.Status.Name, "open"));
                    }
                }

                if (projectSubsystemId is > 0)
                {
                    query = query.Where(r => r.ProjectSubsystemId == projectSubsystemId.Value);
                }

                var requests = await query
                    .OrderByDescending(r => r.Id)
                    .ToListAsync();

                var response = new PartRequestByParentListResponseDto
                {
                    Requests = requests.Select(r => new PartRequestByParentDto
                    {
                        Id = r.Id,
                        Code = r.Code,
                        RequestFrom = r.RequestFrom,
                        ParentId = r.ParentId,
                        ProjectSubsystemId = r.ProjectSubsystemId,
                        SubsystemName = r.ProjectSubsystem.Name,
                        StatusId = r.StatusId,
                        StatusName = r.Status.Name,
                        RequestedOn = r.RequestedOn.ToString("dd-MMM-yyyy", CultureInfo.InvariantCulture),
                        Remarks = r.Remarks,
                        Items = r.PartsRequestItems
                            .OrderBy(i => i.Id)
                            .Select(i => new PartRequestItemByParentDto
                            {
                                Id = i.Id,
                                PartId = i.PartId,
                                PartName = i.Part.PartName,
                                PartNumber = i.Part.PartCode,
                                PartDescription = i.Part.Specification,
                                Uom = i.Part.Uom,
                                RequestedQty = i.RequestedQty,
                                AllocatedQty = i.AllocatedQty,
                                ConsumedQty = i.ConsumedQty,
                                ReturnedQty = i.ReturnedQty,
                            })
                            .ToList(),
                    }).ToList(),
                };

                return Ok(response);
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to load part requests.",
                    Data = ex.InnerException?.Message ?? ex.Message,
                });
            }
        }

        [HttpDelete("DeletePartRequestItem/{itemId:int}")]
        public async Task<IActionResult> DeletePartRequestItem(int itemId)
        {
            try
            {
                var item = await _context.PartsRequestItems
                    .Include(i => i.PartsRequest)
                    .Include(i => i.Part)
                    .FirstOrDefaultAsync(i => i.Id == itemId);

                if (item is null)
                {
                    return NotFound(new MasterApiResponseDto { Message = "Part request item was not found." });
                }

                if (item.AllocatedQty > 0)
                {
                    return BadRequest(new MasterApiResponseDto
                    {
                        Message = "Allocated part items cannot be deleted.",
                    });
                }

                var requestId = item.PartsRequestId;
                var partName = item.Part.PartName;
                _context.PartsRequestItems.Remove(item);
                await _context.SaveChangesAsync();

                var remainingCount = await _context.PartsRequestItems
                    .CountAsync(i => i.PartsRequestId == requestId);

                if (remainingCount == 0)
                {
                    var request = await _context.PartsRequests.FindAsync(requestId);
                    if (request is not null)
                    {
                        _context.PartsRequests.Remove(request);
                        await _context.SaveChangesAsync();
                    }
                }

                return Ok(new MasterApiResponseDto
                {
                    Message = $"Part item \"{partName}\" deleted successfully.",
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to delete part request item.",
                    Data = ex.InnerException?.Message ?? ex.Message,
                });
            }
        }

        [HttpPost("SavePartRequest")]
        public async Task<IActionResult> SavePartRequest([FromBody] SavePartRequestDto request)
        {
            try
            {
                var requestFrom = request.RequestFrom?.Trim().ToUpperInvariant();
                if (requestFrom is not ("PM" or "BREAKDOWN"))
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Request source must be PM or BREAKDOWN." });
                }

                if (request.ParentId <= 0)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Parent reference is required." });
                }

                if (request.ProjectSubsystemId <= 0)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Subsystem is required." });
                }

                if (request.Items == null || request.Items.Count == 0)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "At least one part item is required." });
                }

                var duplicatePartId = request.Items
                    .GroupBy(item => item.PartId)
                    .FirstOrDefault(group => group.Count() > 1);
                if (duplicatePartId is not null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "The same part cannot be requested twice in one request." });
                }

                var partIds = request.Items.Select(item => item.PartId).Distinct().ToList();
                var parts = await _context.MmsMasterParts
                    .AsNoTracking()
                    .Where(part => partIds.Contains(part.Id) && part.IsActive)
                    .ToDictionaryAsync(part => part.Id);

                for (var index = 0; index < request.Items.Count; index++)
                {
                    var item = request.Items[index];
                    if (item.PartId <= 0 || !parts.TryGetValue(item.PartId, out var part))
                    {
                        return BadRequest(new MasterApiResponseDto { Message = $"Select a valid part for item {index + 1}." });
                    }

                    if (item.RequestedQty <= 0)
                    {
                        return BadRequest(new MasterApiResponseDto { Message = $"Requested quantity must be greater than zero for {part.PartName}." });
                    }

                    if (part.MinStockQty is decimal minQty && minQty > 0 && item.RequestedQty < minQty)
                    {
                        return BadRequest(new MasterApiResponseDto
                        {
                            Message = $"Requested quantity for {part.PartName} must be at least {minQty:0.##}.",
                        });
                    }

                    if (part.MaxStockQty is decimal maxQty && maxQty > 0 && item.RequestedQty > maxQty)
                    {
                        return BadRequest(new MasterApiResponseDto
                        {
                            Message = $"Requested quantity for {part.PartName} cannot exceed {maxQty:0.##}.",
                        });
                    }
                }

                var subsystem = await _context.ProjectSubsystems
                    .AsNoTracking()
                    .FirstOrDefaultAsync(s => s.Id == request.ProjectSubsystemId && s.IsActive);
                if (subsystem is null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Selected subsystem was not found." });
                }

                if (requestFrom == "PM")
                {
                    var belongsToSchedule = await _context.PmScheduleItems
                        .AsNoTracking()
                        .AnyAsync(item =>
                            item.PmScheduleId == request.ParentId
                            && item.ProjectSubsystemId == request.ProjectSubsystemId);
                    if (!belongsToSchedule)
                    {
                        return BadRequest(new MasterApiResponseDto
                        {
                            Message = "Selected subsystem is not assigned on this PM schedule.",
                        });
                    }
                }
                else
                {
                    var breakdown = await _context.BreakdownLogs
                        .AsNoTracking()
                        .Include(item => item.Status)
                        .Include(item => item.BreakdownLogItems)
                        .FirstOrDefaultAsync(item => item.Id == request.ParentId);

                    if (breakdown is null)
                    {
                        return BadRequest(new MasterApiResponseDto { Message = "Breakdown log was not found." });
                    }

                    var statusName = breakdown.Status.Name?.Trim().ToLowerInvariant() ?? string.Empty;
                    if (statusName.Contains("close") || statusName.Contains("complete") || statusName.Contains("cancel"))
                    {
                        return BadRequest(new MasterApiResponseDto
                        {
                            Message = "Parts cannot be requested for a closed breakdown.",
                        });
                    }

                    if (!breakdown.BreakdownLogItems.Any(item => item.ProjectSubsystemId == request.ProjectSubsystemId))
                    {
                        return BadRequest(new MasterApiResponseDto
                        {
                            Message = "Selected subsystem is not linked to this breakdown.",
                        });
                    }
                }

                var openStatusId = await GetOpenStatusIdAsync();
                if (openStatusId is null)
                {
                    return BadRequest(new MasterApiResponseDto { Message = "Open status is not configured in master data." });
                }

                var requestedOn = DateTime.SpecifyKind(DateTime.UtcNow, DateTimeKind.Utc);
                var existingOpenRequest = await _context.PartsRequests
                    .Include(r => r.PartsRequestItems)
                    .FirstOrDefaultAsync(r =>
                        r.RequestFrom == requestFrom
                        && r.ParentId == request.ParentId
                        && r.ProjectSubsystemId == request.ProjectSubsystemId
                        && r.StatusId == openStatusId.Value);

                if (existingOpenRequest is not null)
                {
                    var appendError = AppendItemsToRequest(existingOpenRequest, request.Items, parts, requestedOn);
                    if (appendError is not null)
                    {
                        return BadRequest(new MasterApiResponseDto { Message = appendError });
                    }

                    if (!string.IsNullOrWhiteSpace(request.Remarks))
                    {
                        existingOpenRequest.Remarks = request.Remarks.Trim();
                    }

                    existingOpenRequest.UpdatedOn = requestedOn;
                    existingOpenRequest.UpdatedBy = "admin";
                    await _context.SaveChangesAsync();

                    return Ok(new MasterApiResponseDto
                    {
                        Message = $"Parts added to existing request {existingOpenRequest.Code}.",
                        Data = new { existingOpenRequest.Id, existingOpenRequest.Code },
                    });
                }

                const int maxInsertAttempts = 5;
                PartsRequest? partRequest = null;

                for (var attempt = 0; attempt < maxInsertAttempts; attempt++)
                {
                    partRequest = new PartsRequest
                    {
                        Code = await GeneratePartRequestCodeAsync(),
                        RequestFrom = requestFrom,
                        ParentId = request.ParentId,
                        ProjectSubsystemId = request.ProjectSubsystemId,
                        StatusId = openStatusId.Value,
                        RequestedOn = requestedOn,
                        RequestedBy = "admin",
                        Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : request.Remarks.Trim(),
                    };

                    foreach (var item in request.Items)
                    {
                        partRequest.PartsRequestItems.Add(CreateRequestItem(item.PartId, item.RequestedQty, requestedOn));
                    }

                    _context.PartsRequests.Add(partRequest);

                    try
                    {
                        await _context.SaveChangesAsync();
                        break;
                    }
                    catch (DbUpdateException ex) when (IsOpenRequestUniqueViolation(ex))
                    {
                        _context.Entry(partRequest).State = EntityState.Detached;
                        foreach (var item in partRequest.PartsRequestItems)
                        {
                            _context.Entry(item).State = EntityState.Detached;
                        }

                        var racedRequest = await _context.PartsRequests
                            .Include(r => r.PartsRequestItems)
                            .FirstOrDefaultAsync(r =>
                                r.RequestFrom == requestFrom
                                && r.ParentId == request.ParentId
                                && r.ProjectSubsystemId == request.ProjectSubsystemId
                                && r.StatusId == openStatusId.Value);

                        if (racedRequest is null)
                        {
                            return BadRequest(new MasterApiResponseDto
                            {
                                Message = $"An open part request already exists for {subsystem.Name}.",
                            });
                        }

                        var raceAppendError = AppendItemsToRequest(racedRequest, request.Items, parts, requestedOn);
                        if (raceAppendError is not null)
                        {
                            return BadRequest(new MasterApiResponseDto { Message = raceAppendError });
                        }

                        racedRequest.UpdatedOn = requestedOn;
                        racedRequest.UpdatedBy = "admin";
                        await _context.SaveChangesAsync();
                        return Ok(new MasterApiResponseDto
                        {
                            Message = $"Parts added to existing request {racedRequest.Code}.",
                            Data = new { racedRequest.Id, racedRequest.Code },
                        });
                    }
                    catch (DbUpdateException ex) when (IsPartRequestCodeUniqueViolation(ex) && attempt < maxInsertAttempts - 1)
                    {
                        _context.Entry(partRequest).State = EntityState.Detached;
                        partRequest = null;
                    }
                }

                if (partRequest is null)
                {
                    return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                    {
                        Message = "Failed to generate a unique part request code.",
                    });
                }

                return Ok(new MasterApiResponseDto
                {
                    Message = "Part request submitted successfully.",
                    Data = new { partRequest.Id, partRequest.Code },
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new MasterApiResponseDto
                {
                    Message = "Failed to save part request.",
                    Data = ex.InnerException?.Message ?? ex.Message,
                });
            }
        }

        private static string? AppendItemsToRequest(
            PartsRequest partRequest,
            List<SavePartRequestItemDto> items,
            IReadOnlyDictionary<int, MmsMasterPart> parts,
            DateTime requestedOn)
        {
            var alreadyRequested = items
                .Where(item => partRequest.PartsRequestItems.Any(line => line.PartId == item.PartId))
                .Select(item =>
                {
                    parts.TryGetValue(item.PartId, out var part);
                    return part?.PartName ?? $"Part #{item.PartId}";
                })
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();

            if (alreadyRequested.Count > 0)
            {
                var names = string.Join(", ", alreadyRequested);
                return alreadyRequested.Count == 1
                    ? $"{names} is already requested for this subsystem on this schedule ({partRequest.Code})."
                    : $"{names} are already requested for this subsystem on this schedule ({partRequest.Code}).";
            }

            foreach (var item in items)
            {
                partRequest.PartsRequestItems.Add(CreateRequestItem(item.PartId, item.RequestedQty, requestedOn));
            }

            return null;
        }

        private static PartsRequestItem CreateRequestItem(int partId, decimal requestedQty, DateTime requestedOn) =>
            new()
            {
                PartId = partId,
                RequestedQty = requestedQty,
                AllocatedQty = 0,
                ConsumedQty = 0,
                ReturnedQty = 0,
                CreatedOn = requestedOn,
                CreatedBy = "admin",
            };

        private async Task<int?> GetOpenStatusIdAsync()
        {
            var statusId = await _context.GlobalMasterStatuses
                .AsNoTracking()
                .Where(s => s.IsActive && EF.Functions.ILike(s.Name, "open"))
                .Select(s => s.Id)
                .FirstOrDefaultAsync();

            return statusId == 0 ? null : statusId;
        }

        private async Task<string> GeneratePartRequestCodeAsync()
        {
            var existingCodes = await _context.PartsRequests
                .AsNoTracking()
                .Where(r => r.Code.StartsWith("PR-"))
                .Select(r => r.Code)
                .ToListAsync();

            var nextNumber = existingCodes
                .Select(ParsePartRequestCodeNumber)
                .DefaultIfEmpty(0)
                .Max() + 1;

            return FormatPartRequestCode(nextNumber);
        }

        private static string FormatPartRequestCode(int number) =>
            $"PR-{number.ToString(CultureInfo.InvariantCulture).PadLeft(4, '0')}";

        private static int ParsePartRequestCodeNumber(string code)
        {
            const string prefix = "PR-";
            if (!code.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            {
                return 0;
            }

            return int.TryParse(code[prefix.Length..], out var number) ? number : 0;
        }

        private static bool IsPartRequestCodeUniqueViolation(DbUpdateException exception) =>
            exception.InnerException is PostgresException postgresException
            && postgresException.SqlState == PostgresErrorCodes.UniqueViolation
            && postgresException.ConstraintName == "uq_parts_request_code";

        private static bool IsOpenRequestUniqueViolation(DbUpdateException exception) =>
            exception.InnerException is PostgresException postgresException
            && postgresException.SqlState == PostgresErrorCodes.UniqueViolation
            && postgresException.ConstraintName == "uq_parts_request_open_parent_subsystem";
    }
}

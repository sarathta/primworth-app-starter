using ClosedXML.Excel;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NewFramework_Api.Models.Context;
using NewFramework_Api.Models.Dto;
using NewFramework_Api.Models.Entities;
using System.Globalization;
using System.Text.RegularExpressions;

namespace NewFramework_Api.Controllers.CrewPlanner
{
    [Route("api/CrewPlanner/[controller]")]
    [ApiController]
    public class CrewPlannerController : ControllerBase
    {
        private readonly AppDbContext _context;

        public CrewPlannerController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet("GetCrewPlan")]
        public async Task<IActionResult> GetCrewPlan(int? year, int? month)
        {
            try
            {
                var selectedYear = year ?? DateTime.Now.Year;
                var selectedMonth = month ?? DateTime.Now.Month;
                var daysInMonth = DateTime.DaysInMonth(selectedYear, selectedMonth);
                var startDate = new DateOnly(selectedYear, selectedMonth, 1);
                var endDate = new DateOnly(selectedYear, selectedMonth, daysInMonth);

                var days = Enumerable.Range(1, daysInMonth)
                    .Select(day =>
                    {
                        var date = new DateOnly(selectedYear, selectedMonth, day);
                        var dayName = date.ToString("ddd");
                        var firstDayOfMonth = new DateOnly(selectedYear, selectedMonth, 1);
                        var today = DateOnly.FromDateTime(DateTime.Today);
                        var weekNo = ((day + (int)firstDayOfMonth.DayOfWeek - 1) / 7) + 1;


                        int currentWeekNo = 0;

                        // Calculate current week only if the selected month is the current month
                        if (today.Year == selectedYear && today.Month == selectedMonth)
                        {
                            currentWeekNo = ((today.Day + (int)firstDayOfMonth.DayOfWeek - 1) / 7) + 1;
                        }

                        return new CrewPlanDayDto
                        {
                            Date = date,
                            Day = day,
                            DayName = dayName,
                            Label = $"{day:00}-{dayName}", 
                            WeekNo = ((day + (int)firstDayOfMonth.DayOfWeek - 1) / 7) + 1,
                            IsCurrentWeek = weekNo == currentWeekNo
                        };
                    })
                    .ToList();

                  var crewPlans = await _context.CrewPlans
                    .Where(plan => plan.PlanDate >= startDate
                        && plan.PlanDate <= endDate
                        && plan.Isdeleted != true && plan.Employee.IsActive == true)
                    .Select(plan => new
                    {
                        plan.EmployeeId,
                        EmployeeName = plan.Employee.Name,
                        MobileNo = plan.Employee.MobileNo,
                        DepartmentId = plan.Employee.DepartmentId > 0 ? (int?)plan.Employee.DepartmentId : null,
                        Department = plan.Employee.DepartmentId > 0 ? plan.Employee.Department.Name : null,
                        AreaId = plan.Employee.AreaId > 0 ? (int?)plan.Employee.AreaId : null,
                        Area = plan.Employee.AreaId > 0 ? plan.Employee.Area.Name : null,
                        DesignationId = plan.Employee.DesignationId > 0 ? (int?)plan.Employee.DesignationId : null,
                        Designation = plan.Employee.DesignationId > 0 ? plan.Employee.Designation.Name : null,
                        plan.PlanDate,
                        plan.ShiftId,
                        ShiftName = plan.Shift == null ? null : plan.Shift.Name,
                        ShiftCode = plan.Shift == null ? null : plan.Shift.Code,
                        plan.StatusId,
                        StatusCode = plan.Status == null ? null : plan.Status.Code,
                        Status = plan.Status == null ? null : plan.Status.Name,
                        plan.Remarks
                    })
                    .ToListAsync();

                  var employees = crewPlans
                    .GroupBy(plan => plan.EmployeeId)
                    .Select(group => group.First())
                    .OrderBy(plan => plan.EmployeeId)
                    .ToList();

                    var crewPlanByEmployeeAndDate = crewPlans.ToDictionary(
                    plan => (plan.EmployeeId, plan.PlanDate),
                    plan => plan);

                    var response = new CrewPlanCalendarDto
                    {
                        Year = selectedYear,
                        Month = selectedMonth,
                        Days = days,
                        Employees = employees.Select(employee => new CrewPlanEmployeeDto
                        {
                            EmployeeId = employee.EmployeeId,
                            EmployeeName = employee.EmployeeName,
                            MobileNo = employee.MobileNo,
                            DepartmentId = employee.DepartmentId,
                            Department = employee.Department,
                            AreaId = employee.AreaId,
                            Area = employee.Area,
                            DesignationId = employee.DesignationId,
                            Designation = employee.Designation,
                            Plans = days.Select(day =>
                            {
                                crewPlanByEmployeeAndDate.TryGetValue((employee.EmployeeId, day.Date), out var plan);

                                return new CrewPlanCellDto
                                {
                                    Date = day.Date,
                                    Label = day.Label,
                                    ShiftId = plan?.ShiftId,
                                    ShiftName = plan?.ShiftName,
                                    Code = plan == null ? string.Empty : GetCrewPlanDisplayCode(plan.StatusCode, plan.ShiftCode, plan.ShiftName),
                                    StatusId = plan?.StatusId,
                                    StatusCode = plan?.StatusCode ?? "O",
                                    Status = plan?.Status,
                                    Remarks = plan?.Remarks                                   
                                };
                            }).ToList()
                        }).ToList()
                    };

                return Ok(response);
             }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Failed to load crew plan.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpPost("CrewPlanBulkUpload")]
        public async Task<IActionResult> CrewPlanBulkUpload([FromForm] CrewPlanBulkUploadRequestDto request)
        {
            try
            {
            var file = request.File;
            var year = request.Year;
            var month = request.Month;

            if (file == null || file.Length == 0)
            {
                return BadRequest("Excel file is required.");
            }

            if (month < 1 || month > 12)
            {
                return BadRequest("Invalid month.");
            }

            var warnings = new List<string>();
            var daysInMonth = DateTime.DaysInMonth(year, month);
            var today = DateOnly.FromDateTime(DateTime.Today);
            var monthStart = new DateOnly(year, month, 1);
            var monthEnd = new DateOnly(year, month, daysInMonth);

            if (today > monthEnd)
            {
                return BadRequest("Cannot upload for a past month.");
            }

            var processingStartDate = today > monthStart ? today : monthStart;
            var startDay = processingStartDate.Day;

            await using var stream = file.OpenReadStream();
            using var workbook = new XLWorkbook(stream);
            var worksheet = workbook.Worksheets.FirstOrDefault();
            if (worksheet == null)
            {
                return BadRequest("Excel worksheet not found.");
            }

            if (!string.Equals(worksheet.Cell(2, 1).GetString().Trim(), "Employee ID", StringComparison.OrdinalIgnoreCase)
                || !string.Equals(worksheet.Cell(2, 2).GetString().Trim(), "Employee Name", StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest("Invalid template. Employee ID and Employee Name headers are required in row 2.");
            }

            var templateValidationError = ValidateUploadTemplate(file, worksheet, year, month, daysInMonth);
            if (templateValidationError != null)
            {
                return BadRequest(new { message = templateValidationError });
            }

            var lastRow = worksheet.LastRowUsed()?.RowNumber() ?? 0;
            var duplicateEmployeeWarnings = ValidateDuplicateEmployeeRows(worksheet, lastRow);
            if (duplicateEmployeeWarnings.Count > 0)
            {
                return BadRequest(new
                {
                    message = "Bulk upload validation failed.",
                    warnings = duplicateEmployeeWarnings
                });
            }

            var employees = await _context.EmployeeMasters
                .AsNoTracking()
                .Where(employee => employee.IsActive == true)
                .ToDictionaryAsync(employee => employee.Id, StringComparer.OrdinalIgnoreCase);
            var statuses = await _context.PlanStatusMasters
                .AsNoTracking()
                .ToDictionaryAsync(status => status.Code, StringComparer.OrdinalIgnoreCase);
            var shifts = await _context.ShiftMasters
                .AsNoTracking()
                .ToListAsync();
            var shiftsByCode = shifts
                .Where(shift => !string.IsNullOrWhiteSpace(shift.Code))
                .GroupBy(shift => shift.Code, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(group => group.Key, group => group.First(), StringComparer.OrdinalIgnoreCase);

            if (!statuses.TryGetValue("P", out var plannedStatus))
            {
                return BadRequest("Plan status code P is missing in plan_status_master.");
            }

            var uploadRows = new List<CrewPlan>();
            var employeeIdsInFile = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var uploadedEmployeeDates = new HashSet<(string EmployeeId, DateOnly PlanDate)>();

            for (var row = 3; row <= lastRow; row++)
            {
                var employeeId = worksheet.Cell(row, 1).GetString().Trim();
                if (string.IsNullOrWhiteSpace(employeeId))
                {
                    continue;
                }

                if (!employees.ContainsKey(employeeId))
                {
                    warnings.Add($"Row {row}: Employee ID {employeeId} is not registered.");
                    continue;
                }

                employeeIdsInFile.Add(employeeId);

                for (var day = startDay; day <= daysInMonth; day++)
                {
                    var column = day + 2;
                    var code = worksheet.Cell(row, column).GetString().Trim().ToUpperInvariant();
                    var date = new DateOnly(year, month, day);

                    if (string.IsNullOrWhiteSpace(code))
                    {
                        continue;
                    }

                    var columnName = $"{date:ddd} {day:00}";

                    var shift = shiftsByCode.GetValueOrDefault(code);
                    var status = shift != null ? plannedStatus : statuses.GetValueOrDefault(code);
                    if (shift == null && status == null)
                    {
                        warnings.Add($"{code} is not allowed for employee {employeeId} on {columnName}.");
                        continue;
                    }

                    var employeeDateKey = (employeeId, date);
                    if (!uploadedEmployeeDates.Add(employeeDateKey))
                    {
                        warnings.Add($"Employee ID {employeeId} has a duplicate plan entry for {columnName}.");
                        continue;
                    }

                    uploadRows.Add(new CrewPlan
                    {
                        PlanDate = date,
                        EmployeeId = employeeId,
                        ShiftId = shift?.Id,
                        StatusId = status?.Id,
                        Remarks = "Bulk Upload",
                        CreatedBy = "BulkUpload",
                        Isdeleted = false
                    });
                }
            }

            if (warnings.Count > 0)
            {
                return BadRequest(new
                {
                    message = "Bulk upload validation failed.",
                    warnings
                });
            }

            if (employeeIdsInFile.Count == 0)
            {
                return BadRequest("No employee rows found in the uploaded file.");
            }

            var employeeIds = employeeIdsInFile.ToList();
            var existingRows = await _context.CrewPlans
                .Where(plan => employeeIds.Contains(plan.EmployeeId)
                    && plan.PlanDate >= processingStartDate
                    && plan.PlanDate <= monthEnd)
                .ToListAsync();

            _context.CrewPlans.RemoveRange(existingRows);
            _context.CrewPlans.AddRange(uploadRows);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = "Crew plan bulk upload completed successfully.",
                insertedCount = uploadRows.Count,
                deletedExistingCount = existingRows.Count,
                processedFromDate = processingStartDate
            });
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new
                {
                    message = "Crew plan bulk upload database save failed.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Crew plan bulk upload failed.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpPut("UpdateCrewPlan")]
        public async Task<IActionResult> UpdateCrewPlan(UpdateCrewPlanRequestDto request)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(request.EmployeeId))
                {
                    return BadRequest("Employee ID is required.");
                }

                if (request.Month < 1 || request.Month > 12)
                {
                    return BadRequest("Invalid month.");
                }

                var employeeExists = await _context.EmployeeMasters
                    .AsNoTracking()
                    .AnyAsync(employee => employee.Id == request.EmployeeId);
                if (!employeeExists)
                {
                    return BadRequest($"Employee ID {request.EmployeeId} is not registered.");
                }

                var daysInMonth = DateTime.DaysInMonth(request.Year, request.Month);
                var today = DateOnly.FromDateTime(DateTime.Today);
                var monthStart = new DateOnly(request.Year, request.Month, 1);
                var monthEnd = new DateOnly(request.Year, request.Month, daysInMonth);

                if (today > monthEnd)
                {
                    return BadRequest("Cannot update crew plan for a past month.");
                }

                var processingStartDate = today > monthStart ? today : monthStart;
                var statuses = await _context.PlanStatusMasters
                    .AsNoTracking()
                    .ToDictionaryAsync(status => status.Code, StringComparer.OrdinalIgnoreCase);
                var shifts = await _context.ShiftMasters
                    .AsNoTracking()
                    .Where(shift => !string.IsNullOrWhiteSpace(shift.Code))
                    .ToDictionaryAsync(shift => shift.Code, StringComparer.OrdinalIgnoreCase);

                if (!statuses.TryGetValue("P", out var plannedStatus))
                {
                    return BadRequest("Plan status code P is missing in plan_status_master.");
                }

                var warnings = new List<string>();
                var insertRows = new List<CrewPlan>();

                foreach (var plan in request.Plans)
                {
                    if (plan.Date < monthStart || plan.Date > monthEnd)
                    {
                        warnings.Add($"{plan.Date:yyyy-MM-dd} does not belong to {request.Month}/{request.Year}.");
                        continue;
                    }

                    if (plan.Date < processingStartDate)
                    {
                        continue;
                    }

                    var code = plan.Code?.Trim().ToUpperInvariant();
                    if (string.IsNullOrWhiteSpace(code))
                    {
                        continue;
                    }

                    var shift = shifts.GetValueOrDefault(code);
                    var status = shift != null ? plannedStatus : statuses.GetValueOrDefault(code);
                    if (shift == null && status == null)
                    {
                        warnings.Add($"{code} is not allowed for employee {request.EmployeeId} on {plan.Label}.");
                        continue;
                    }

                    insertRows.Add(new CrewPlan
                    {
                        PlanDate = plan.Date,
                        EmployeeId = request.EmployeeId,
                        ShiftId = shift?.Id,
                        StatusId = status?.Id,
                        Remarks = plan.Remarks,
                        CreatedBy = "BulkUpdate",
                        UpdatedOn = DateTime.UtcNow,
                        UpdatedBy = "UIUpdate",                        
                        //isdeleted = false
                    });
                }

                if (warnings.Count > 0)
                {
                    return BadRequest(new
                    {
                        message = "Crew plan validation failed.",
                        warnings
                    });
                }

                var existingRows = await _context.CrewPlans
                    .Where(plan => plan.EmployeeId == request.EmployeeId
                        && plan.PlanDate >= processingStartDate
                        && plan.PlanDate <= monthEnd)
                    .ToListAsync();

                _context.CrewPlans.RemoveRange(existingRows);
                _context.CrewPlans.AddRange(insertRows);
                await _context.SaveChangesAsync();

                return Ok(new
                {
                    message = "Crew plan updated successfully.",
                    insertedCount = insertRows.Count,
                    deletedExistingCount = existingRows.Count,
                    processedFromDate = processingStartDate
                });
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new
                {
                    message = "Crew plan update database save failed.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Crew plan update failed.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpDelete("DeleteCrewPlan")]
        public async Task<IActionResult> DeleteCrewPlan(CrewPlanRequestDto request)
        {
            try{
                var employeeId = request.employeeId;
                var year = request.Year;
                var month = request.Month;
                var daysInMonth = DateTime.DaysInMonth(year, month);
                var startDate = new DateOnly(year, month, 1);
                var endDate = new DateOnly(year, month, daysInMonth);
                var existingRows = await _context.CrewPlans
                    .Where(plan => plan.EmployeeId == employeeId
                        && plan.PlanDate >= startDate
                        && plan.PlanDate <= endDate)
                    .ToListAsync();

                _context.CrewPlans.RemoveRange(existingRows);
                await _context.SaveChangesAsync();

                return Ok(new
                {
                    message = "Crew plan deleted successfully.",
                    deletedCount = existingRows.Count
                });
            }   
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Crew plan delete failed.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }      
    
        private static List<string> ValidateDuplicateEmployeeRows(IXLWorksheet worksheet, int lastRow)
        {
            var warnings = new List<string>();
            var employeeRows = new Dictionary<string, List<int>>(StringComparer.OrdinalIgnoreCase);

            for (var row = 3; row <= lastRow; row++)
            {
                var employeeId = worksheet.Cell(row, 1).GetString().Trim();
                if (string.IsNullOrWhiteSpace(employeeId))
                {
                    continue;
                }

                if (!employeeRows.TryGetValue(employeeId, out var rows))
                {
                    rows = new List<int>();
                    employeeRows[employeeId] = rows;
                }

                rows.Add(row);
            }

            foreach (var entry in employeeRows.Where(item => item.Value.Count > 1))
            {
                warnings.Add($"Employee ID {entry.Key} has duplicate rows at row {string.Join(", ", entry.Value)}.");
            }

            return warnings;
        }

        private static string? ValidateUploadTemplate(IFormFile file, IXLWorksheet worksheet, int year, int month, int daysInMonth)
        {
            var monthYearLabel = new DateOnly(year, month, 1).ToString("MMMM yyyy", CultureInfo.InvariantCulture);
            var expectedFileName = $"CrewPlan_Template_{year}_{month:D2}";
            var uploadedFileName = Path.GetFileNameWithoutExtension(file.FileName);
            var isValidFileName = string.Equals(uploadedFileName, expectedFileName, StringComparison.OrdinalIgnoreCase) || Regex.IsMatch(uploadedFileName, $"^{Regex.Escape(expectedFileName)} \\(\\d+\\)$", RegexOptions.IgnoreCase);

            if (!isValidFileName)
            {
                return $"Uploaded file must be {expectedFileName}.xlsx. Please download the correct template for {monthYearLabel} and upload again.";
            }

            var instruction = worksheet.Cell(1, 1).GetString().Trim();
            if (!string.IsNullOrWhiteSpace(instruction)
                && !instruction.Contains(monthYearLabel, StringComparison.OrdinalIgnoreCase))
            {
                return $"Uploaded template does not match {monthYearLabel}. Please download the correct template and upload again.";
            }

            var expectedLastColumn = daysInMonth + 2;
            var lastHeaderColumn = worksheet.Row(2).LastCellUsed()?.Address.ColumnNumber ?? 2;
            if (lastHeaderColumn != expectedLastColumn)
            {
                return $"Uploaded template has {lastHeaderColumn - 2} day columns but {monthYearLabel} requires {daysInMonth}. Please download the correct template and upload again.";
            }

            for (var day = 1; day <= daysInMonth; day++)
            {
                var header = worksheet.Cell(2, day + 2).GetString().Trim();
                if (!TryGetDayFromHeader(header, out var headerDay) || headerDay != day)
                {
                    return $"Uploaded template does not match {monthYearLabel}. Please download the correct template and upload again.";
                }
            }

            var extraHeader = worksheet.Cell(2, expectedLastColumn + 1).GetString().Trim();
            if (!string.IsNullOrWhiteSpace(extraHeader))
            {
                return $"Uploaded template has more day columns than {monthYearLabel}. Please download the correct template and upload again.";
            }

            return null;
        }

        private static bool TryGetDayFromHeader(string header, out int day)
        {
            day = 0;

            if (string.IsNullOrWhiteSpace(header))
            {
                return false;
            }

            var lines = header.Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            for (var index = lines.Length - 1; index >= 0; index--)
            {
                if (int.TryParse(lines[index], out day) && day is >= 1 and <= 31)
                {
                    return true;
                }
            }

            return false;
        }

        private static string GetCrewPlanDisplayCode(string? statusCode, string? shiftCode, string? shiftName)
        {
            if (!string.IsNullOrWhiteSpace(statusCode)
                && !string.Equals(statusCode, "P", StringComparison.OrdinalIgnoreCase))
            {
                return statusCode.Trim().ToUpperInvariant();
            }

            if (!string.IsNullOrWhiteSpace(shiftCode))
            {
                return shiftCode.Trim().ToUpperInvariant();
            }

            return DeriveShiftCodeFromName(shiftName);
        }

        private static string DeriveShiftCodeFromName(string? shiftName)
        {
            if (string.IsNullOrWhiteSpace(shiftName))
            {
                return string.Empty;
            }

            var name = shiftName.Trim();
            if (name.StartsWith("Shift ", StringComparison.OrdinalIgnoreCase))
            {
                var remainder = name["Shift ".Length..].Trim();
                if (!string.IsNullOrWhiteSpace(remainder))
                {
                    return remainder.ToUpperInvariant();
                }
            }

            if (name.Equals("General", StringComparison.OrdinalIgnoreCase))
            {
                return "G";
            }

            if (!name.Contains(' '))
            {
                return name.ToUpperInvariant();
            }

            return char.ToUpperInvariant(name[0]).ToString();
        }
    }
}

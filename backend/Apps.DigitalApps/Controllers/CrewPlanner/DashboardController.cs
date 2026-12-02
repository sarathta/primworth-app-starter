using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NewFramework_Api.Models.Context;
using NewFramework_Api.Models.Dto;
using NewFramework_Api.Models.Entities;

namespace NewFramework_Api.Controllers.CrewPlanner
{
    [Route("api/CrewPlanner/[controller]")]
    [ApiController]
    public class DashboardController : ControllerBase
    {
        private readonly AppDbContext _context;

        public DashboardController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet("GetDashboardSummary")]
        public async Task<IActionResult> GetDashboardSummary(
            DateOnly? fromDate,
            DateOnly? toDate,
            int? departmentId,
            int? areaId,
            int? shiftId,
            int? statusId,
            string? employeeId)
        {
            try
            {
                var (startDate, endDate, dateError) = ResolveDateRange(fromDate, toDate);
                if (dateError != null)
                {
                    return BadRequest(dateError);
                }

                var plansQuery = BuildDashboardPlansQuery(
                    startDate,
                    endDate,
                    departmentId,
                    areaId,
                    shiftId,
                    statusId,
                    employeeId);

                var groupedCounts = await plansQuery
                    .GroupBy(plan => new { plan.Status!.Code, plan.Status.Name })
                    .Select(group => new
                    {
                        group.Key.Code,
                        group.Key.Name,
                        Count = group.Count()
                    })
                    .ToListAsync();

                var totalPlans = groupedCounts.Sum(item => item.Count);
                var totalEmployees = await plansQuery
                    .Select(plan => plan.EmployeeId)
                    .Distinct()
                    .CountAsync();

                var allStatuses = await _context.PlanStatusMasters
                    .AsNoTracking()
                    .OrderBy(status => status.Id)
                    .Select(status => new { status.Code, status.Name })
                    .ToListAsync();

                var countByCode = groupedCounts.ToDictionary(
                    item => item.Code,
                    item => item.Count,
                    StringComparer.OrdinalIgnoreCase);

                var statusCounts = allStatuses.Select(status =>
                {
                    var count = countByCode.GetValueOrDefault(status.Code);
                    var percentage = totalPlans == 0
                        ? 0
                        : Math.Round((decimal)count * 100 / totalPlans, 1);

                    return new DashboardStatusCountDto
                    {
                        Code = status.Code,
                        Name = status.Name,
                        Count = count,
                        Percentage = percentage
                    };
                }).ToList();

                var response = new DashboardSummaryDto
                {
                    FromDate = startDate,
                    ToDate = endDate,
                    TotalEmployees = totalEmployees,
                    TotalPlans = totalPlans,
                    StatusCounts = statusCounts,
                    OnDuty = await GetCurrentOnDutyDetailsAsync()
                };

                return Ok(response);
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Failed to load dashboard summary.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpGet("GetDashboardEmployeeDetails")]
        public async Task<IActionResult> GetDashboardEmployeeDetails(
            DateOnly? fromDate,
            DateOnly? toDate,
            int? departmentId,
            int? areaId,
            int? shiftId,
            int? statusId,
            string? employeeId,string? detailType)
        {
            try
            {
                var (startDate, endDate, dateError) = ResolveDateRange(fromDate, toDate);
                if (dateError != null)
                {
                    return BadRequest(dateError);
                }

                var plansQuery = BuildDashboardPlansQuery(
                    startDate,
                    endDate,
                    departmentId,
                    areaId,
                    shiftId,
                    statusId,
                    employeeId);

                List<DashboardEmployeeDetailDto> employees;

                if (detailType == "total")
                {
                    var employeeIds = await plansQuery
                        .Select(plan => plan.EmployeeId)
                        .Distinct()
                        .ToListAsync();

                    employees = await _context.EmployeeMasters
                        .AsNoTracking()
                        .Where(employee => employeeIds.Contains(employee.Id) && employee.IsActive == true)
                        .OrderBy(employee => employee.Id)
                        .Select(employee => new DashboardEmployeeDetailDto
                        {
                            EmployeeId = employee.Id,
                            EmployeeName = employee.Name,
                            Department = employee.Department.Name,
                            Area = employee.Area.Name,
                            Designation = employee.Designation.Name,
                            MobileNo = employee.MobileNo
                        })
                        .ToListAsync();
                }
                else
                {
                    employees = await plansQuery
                        .OrderBy(plan => plan.PlanDate)
                        .ThenBy(plan => plan.EmployeeId)
                        .Select(plan => new DashboardEmployeeDetailDto
                        {
                            EmployeeId = plan.EmployeeId,
                            EmployeeName = plan.Employee.Name,
                            Department = plan.Employee.Department.Name,
                            Area = plan.Employee.Area.Name,
                            Designation = plan.Employee.Designation.Name,
                            MobileNo = plan.Employee.MobileNo,
                            PlanDate = plan.PlanDate,
                            Status = plan.Status!.Name,
                            StatusCode = plan.Status.Code,
                            Shift = plan.Shift == null ? null : plan.Shift.Name
                        })
                        .ToListAsync();
                }

                var response = new DashboardEmployeeDetailsDto
                {
                    FromDate = startDate,
                    ToDate = endDate,
                    TotalRecords = employees.Count,
                    Employees = employees
                };

                return Ok(response);
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Failed to load dashboard employee details.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        private static (DateOnly StartDate, DateOnly EndDate, string? Error) ResolveDateRange(DateOnly? fromDate, DateOnly? toDate)
        {
            var today = DateOnly.FromDateTime(DateTime.Today);
            var startDate = fromDate ?? new DateOnly(today.Year, today.Month, 1);
            var endDate = toDate ?? new DateOnly(today.Year, today.Month, DateTime.DaysInMonth(today.Year, today.Month));

            if (endDate < startDate)
            {
                return (startDate, endDate, "toDate must be greater than or equal to fromDate.");
            }

            return (startDate, endDate, null);
        }

        private IQueryable<CrewPlan> BuildDashboardPlansQuery(
            DateOnly startDate,
            DateOnly endDate,
            int? departmentId,
            int? areaId,
            int? shiftId,
            int? statusId,
            string? employeeId)
        {
            var plansQuery = _context.CrewPlans
                .AsNoTracking()
                .Where(plan => plan.Isdeleted != true
                    && plan.Employee.IsActive == true
                    && plan.PlanDate >= startDate
                    && plan.PlanDate <= endDate
                    && plan.StatusId != null);

            if (departmentId.HasValue)
            {
                plansQuery = plansQuery.Where(plan => plan.Employee.DepartmentId == departmentId.Value);
            }

            if (areaId.HasValue)
            {
                plansQuery = plansQuery.Where(plan => plan.Employee.AreaId == areaId.Value);
            }

            if (shiftId.HasValue)
            {
                plansQuery = plansQuery.Where(plan => plan.ShiftId == shiftId.Value);
            }

            if (statusId.HasValue)
            {
                plansQuery = plansQuery.Where(plan => plan.StatusId == statusId.Value);
            }

            if (!string.IsNullOrWhiteSpace(employeeId))
            {
                plansQuery = plansQuery.Where(plan => plan.EmployeeId == employeeId);
            }

            return plansQuery;
        }

        private async Task<DashboardOnDutyDto> GetCurrentOnDutyDetailsAsync()
        {
            var currentDateTime = DateTime.Now;
            var currentDate = DateOnly.FromDateTime(currentDateTime);
            var currentTime = new TimeOnly(
                currentDateTime.Hour,
                currentDateTime.Minute,
                currentDateTime.Second);

            var shifts = await _context.ShiftMasters
                .AsNoTracking()
                .OrderBy(shift => shift.StartTime)
                .ThenBy(shift => shift.Id)
                .ToListAsync();

            var activeShifts = shifts
                .Where(shift => IsTimeWithinShift(currentTime, shift.StartTime, shift.EndTime))
                .ToList();

            var onDuty = new DashboardOnDutyDto
            {
                CurrentDate = currentDate,
                CurrentTime = currentTime,
                ActiveShifts = new List<DashboardActiveShiftDto>(),
                TotalOnDutyCount = 0
            };

            if (activeShifts.Count == 0)
            {
                return onDuty;
            }

            var activeShiftIds = activeShifts.Select(shift => shift.Id).ToList();

            var onDutyQuery = _context.CrewPlans
                .AsNoTracking()
                .Where(plan => plan.Isdeleted != true
                    && plan.Employee.IsActive == true
                    && plan.PlanDate == currentDate
                    && plan.ShiftId != null
                    && activeShiftIds.Contains(plan.ShiftId.Value)
                    && plan.Status != null
                    && plan.Status.Code == "P");

            var countsByShift = await onDutyQuery
                .GroupBy(plan => plan.ShiftId)
                .Select(group => new
                {
                    ShiftId = group.Key!.Value,
                    Count = group.Select(plan => plan.EmployeeId).Distinct().Count()
                })
                .ToDictionaryAsync(item => item.ShiftId, item => item.Count);

            onDuty.ActiveShifts = activeShifts.Select(shift => new DashboardActiveShiftDto
            {
                ShiftId = shift.Id,
                ShiftName = shift.Name,
                ShiftCode = shift.Code,
                ShiftStartTime = shift.StartTime,
                ShiftEndTime = shift.EndTime,
                OnDutyCount = countsByShift.GetValueOrDefault(shift.Id)
            }).ToList();

            onDuty.TotalOnDutyCount = await onDutyQuery
                .Select(plan => plan.EmployeeId)
                .Distinct()
                .CountAsync();

            return onDuty;
        }

        private static bool IsTimeWithinShift(TimeOnly time, TimeOnly startTime, TimeOnly endTime)
        {
            if (startTime < endTime)
            {
                return time >= startTime && time < endTime;
            }

            if (startTime > endTime)
            {
                return time >= startTime || time < endTime;
            }

            return time == startTime;
        }
    }
}

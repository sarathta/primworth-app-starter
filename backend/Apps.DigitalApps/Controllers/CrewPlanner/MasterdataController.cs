using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using NewFramework_Api.Models.Context;
using NewFramework_Api.Models.Dto;
using NewFramework_Api.Models.Entities;
using Npgsql;
using System.Data;
using System.Reflection;
using System.Text.Json;

namespace NewFramework_Api.Controllers.CrewPlanner
{
    [Route("api/CrewPlanner/[controller]")]
    [ApiController]
    public class MasterdataController : ControllerBase
    {
        private readonly AppDbContext _context;
        public MasterdataController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet("GetMasterData")]
        public async Task<IActionResult> GetMasterData()
        {
            var masterData = new List<MasterDataTreeDto>();
            var masterEntities = _context.Model.GetEntityTypes()
                .Where(entityType => entityType.GetTableName()?.EndsWith("_master", StringComparison.OrdinalIgnoreCase) == true)
                .Where(entityType => !string.Equals(entityType.GetTableName(), "employee_master", StringComparison.OrdinalIgnoreCase))
                .OrderBy(entityType => entityType.GetTableName())
                .ToList();

            foreach (var entityType in masterEntities)
            {
                var tableName = entityType.GetTableName()!;
                var schema = entityType.GetSchema() ?? string.Empty;
                var rows = await GetMasterRowsAsync(entityType);

                masterData.Add(new MasterDataTreeDto
                {
                    Key = tableName,
                    Label = ToTitleCase(tableName),
                    Schema = schema,
                    TableName = tableName,
                    Children = rows
                });
            }

            return Ok(masterData);
        }

        [HttpGet("GetEmployeeList")]
        public async Task<IActionResult> GetEmployeeList()
        {
            var employeeList = await _context.EmployeeMasters
                .OrderBy(x => x.CreatedOn)
                .Select(x => new EmployeeMasterDto
                {
                    EmpId = x.Id,
                    EmpName = x.Name,
                    EmpType = x.Type,
                    Department = x.Department.Name,
                    Designation = x.Designation.Name,
                    MobileNo = x.MobileNo,
                    Status = x.IsActive,
                    CreatedOn = x.CreatedOn,
                    Area = x.Area.Name
                })
                .ToListAsync();

            return Ok(employeeList);
        }

        [HttpPost("AddMasterData")]
        public async Task<IActionResult> AddMasterData(AddMasterDataRequestDto request)
        {
            var entityType = GetMasterEntityType(request);
            if (entityType == null)
            {
                return BadRequest("Invalid master table.");
            }

            var duplicateMessage = await CheckMasterDuplicateAsync(entityType, request.Data);
            if (duplicateMessage != null)
            {
                return Conflict(duplicateMessage);
            }

            var entity = Activator.CreateInstance(entityType.ClrType);
            if (entity == null)
            {
                return BadRequest("Unable to create master data entity.");
            }

            SetEntityValues(entityType, entity, request.Data);

            _context.Add(entity);
            //MarkGeneratedPrimaryKeyAsTemporary(entityType, entity);

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new
                {
                    message = "Master data add failed.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }

            return Ok(new { message = "Master data added successfully." });
        }

        [HttpPost("AddMasterDataBulk")]
        public async Task<IActionResult> AddMasterDataBulk(AddMasterBulkRequestDto request)
        {
            if (request.Rows.Count == 0)
            {
                return BadRequest(new { message = "No records to upload." });
            }

            var entityType = GetMasterEntityType(new AddMasterDataRequestDto
            {
                TableName = request.TableName,
                Schema = request.Schema
            });
            if (entityType == null)
            {
                return BadRequest(new { message = "Invalid master table." });
            }

            var drafts = new List<MasterBulkDraft>();
            var valuesByColumn = new Dictionary<string, Dictionary<string, List<int>>>(StringComparer.OrdinalIgnoreCase)
            {
                ["name"] = new Dictionary<string, List<int>>(StringComparer.OrdinalIgnoreCase),
                ["code"] = new Dictionary<string, List<int>>(StringComparer.OrdinalIgnoreCase)
            };

            for (var index = 0; index < request.Rows.Count; index++)
            {
                var row = request.Rows[index];
                var rowNumber = ReadJsonInt(row, "rowNumber") ?? index + 2;
                var data = CopyMasterRowData(row);
                var recordName = ReadJsonString(data, "name");
                var messages = new List<string>();
                var duplicateMessage = await CheckMasterDuplicateAsync(entityType, data);
                if (duplicateMessage != null)
                {
                    messages.Add(duplicateMessage);
                }

                foreach (var column in valuesByColumn.Keys)
                {
                    var value = ReadJsonString(data, column);
                    if (string.IsNullOrWhiteSpace(value))
                    {
                        continue;
                    }

                    if (!valuesByColumn[column].TryGetValue(value, out var rowNumbers))
                    {
                        rowNumbers = new List<int>();
                        valuesByColumn[column][value] = rowNumbers;
                    }

                    rowNumbers.Add(rowNumber);
                }

                drafts.Add(new MasterBulkDraft(rowNumber, recordName, data, messages));
            }

            var tableTitle = ToTitleCase(entityType.GetTableName()!);
            foreach (var draft in drafts)
            {
                foreach (var column in valuesByColumn.Keys)
                {
                    var value = ReadJsonString(draft.Data, column);
                    if (string.IsNullOrWhiteSpace(value))
                    {
                        continue;
                    }

                    var rowNumbers = valuesByColumn[column][value];
                    if (rowNumbers.Count > 1)
                    {
                        draft.Messages.Add(
                            $"{tableTitle} with same {column} already exists in this upload (rows {string.Join(", ", rowNumbers)}).");
                    }
                }
            }

            if (drafts.Any(draft => draft.Messages.Count > 0))
            {
                return BadRequest(new
                {
                    message = "No records were uploaded.",
                    errors = drafts
                        .Where(draft => draft.Messages.Count > 0)
                        .Select(draft => new
                        {
                            rowNumber = draft.RowNumber,
                            recordName = string.IsNullOrWhiteSpace(draft.RecordName) ? "(blank)" : draft.RecordName,
                            message = string.Join(' ', draft.Messages)
                        })
                });
            }

            var entities = new List<object>();
            foreach (var draft in drafts)
            {
                var entity = Activator.CreateInstance(entityType.ClrType);
                if (entity == null)
                {
                    return BadRequest(new { message = "Unable to create master data entity." });
                }

                try
                {
                    SetEntityValues(entityType, entity, draft.Data);
                }
                catch (Exception ex)
                {
                    return BadRequest(new
                    {
                        message = "No records were uploaded.",
                        errors = new[]
                        {
                            new
                            {
                                rowNumber = draft.RowNumber,
                                recordName = string.IsNullOrWhiteSpace(draft.RecordName) ? "(blank)" : draft.RecordName,
                                message = ex.Message
                            }
                        }
                    });
                }

                entities.Add(entity);
            }

            await using var transaction = await _context.Database.BeginTransactionAsync();
            try
            {
                foreach (var entity in entities)
                {
                    _context.Add(entity);
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
            }
            catch (DbUpdateException ex)
            {
                await transaction.RollbackAsync();
                var detail = ex.InnerException?.Message ?? ex.Message;
                return BadRequest(new
                {
                    message = string.IsNullOrWhiteSpace(detail)
                        ? "No records were uploaded."
                        : $"No records were uploaded. {detail}"
                });
            }

            return Ok(new
            {
                message = entities.Count == 1
                    ? "1 record added successfully."
                    : $"{entities.Count} records added successfully.",
                saved = entities.Count
            });
        }

        [HttpPut("UpdateMasterData")]
        public async Task<IActionResult> UpdateMasterData(AddMasterDataRequestDto request)
        {
            var entityType = GetMasterEntityType(request);
            if (entityType == null)
            {
                return BadRequest("Invalid master table.");
            }

            var entity = await FindMasterEntityAsync(entityType, request.Id);
            if (entity == null)
            {
                return NotFound("Master data not found.");
            }

            var duplicateMessage = await CheckMasterDuplicateAsync(entityType, request.Data, request.Id);
            if (duplicateMessage != null)
            {
                return Conflict(duplicateMessage);
            }

            SetEntityValues(entityType, entity, request.Data);

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new
                {
                    message = "Master data update failed.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }

            return Ok(new { message = "Master data updated successfully." });
        }

        [HttpDelete("DeleteMasterData")]
        public async Task<IActionResult> DeleteMasterData(AddMasterDataRequestDto request)
        {
            var entityType = GetMasterEntityType(request);
            if (entityType == null)
            {
                return BadRequest("Invalid master table.");
            }

            var entity = await FindMasterEntityAsync(entityType, request.Id);
            if (entity == null)
            {
                return NotFound("Master data not found.");
            }

            var tableName = entityType.GetTableName();
            var masterId = ConvertJsonValue(request.Id!.Value, typeof(int)) as int?;

            if (string.Equals(tableName, "department_master", StringComparison.OrdinalIgnoreCase)
                && masterId != null
                && await _context.EmployeeMasters.AnyAsync(x => x.DepartmentId == masterId))
            {
                return Conflict("This department is already assigned to an employee and cannot be deleted.");
            }

            if (string.Equals(tableName, "designation_master", StringComparison.OrdinalIgnoreCase)
                && masterId != null
                && await _context.EmployeeMasters.AnyAsync(x => x.DesignationId == masterId))
            {
                return Conflict("This designation is already assigned to an employee and cannot be deleted.");
            }

            if (string.Equals(tableName, "area_master", StringComparison.OrdinalIgnoreCase)
                && masterId != null
                && await _context.EmployeeMasters.AnyAsync(x => x.AreaId == masterId))
            {
                return Conflict("This area is already assigned to an employee and cannot be deleted.");
            }

            if (string.Equals(tableName, "plan_status_master", StringComparison.OrdinalIgnoreCase)
                && masterId != null
                && await _context.CrewPlans.AnyAsync(x => x.StatusId == masterId))
            {
                return Conflict("This status is already assigned to a crew plan and cannot be deleted.");
            }

            if (string.Equals(tableName, "shift_master", StringComparison.OrdinalIgnoreCase)
                && masterId != null
                && await _context.CrewPlans.AnyAsync(x => x.ShiftId == masterId))
            {
                return Conflict("This shift is already assigned to a crew plan and cannot be deleted.");
            }

            _context.Remove(entity);

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException ex)
            {
                if (ex.InnerException is PostgresException postgresException
                    && postgresException.SqlState == PostgresErrorCodes.ForeignKeyViolation)
                {
                    return Conflict(GetMasterInUseMessage(tableName));
                }

                return BadRequest(new
                {
                    message = "Master data delete failed.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }

            return Ok(new { message = "Master data deleted successfully." });
        }

        [HttpPost("AddEmployeeMaster")]
        public async Task<IActionResult> AddEmployeeMaster(AddMasterDataRequestDto request)
        {
            var empId = request.Data["empid"].GetString();
            var empName = request.Data["empname"].GetString();
            var departmentId = request.Data["department_id"].GetInt32();
            var designationId = request.Data["designation_id"].GetInt32();
            var areaId = request.Data["area_id"].GetInt32();

            if (string.IsNullOrWhiteSpace(empId) || string.IsNullOrWhiteSpace(empName))
            {
                return BadRequest("empid, empname, department_id, and designation_id are required.");
            }

            var employeeExists = await _context.EmployeeMasters.AnyAsync(x => x.Id == empId);
            if (employeeExists)
            {
                return Conflict("Employee id already exists.");
            }

            var departmentExists = await _context.DepartmentMasters.AnyAsync(x => x.Id == departmentId);
            if (!departmentExists)
            {
                return BadRequest("Invalid department_id.");
            }

            var designationExists = await _context.DesignationMasters.AnyAsync(x => x.Id == designationId);
            if (!designationExists)
            {
                return BadRequest("Invalid designation_id.");
            }

            var employee = new EmployeeMaster
            {
                Id = empId,
                Name = empName,
                DepartmentId = departmentId,
                DesignationId = designationId,
                MobileNo = request.Data.TryGetValue("mobile_no", out var mobileNo) ? mobileNo.GetString() : null,
                Type = request.Data.TryGetValue("emptype", out var empType)
                    ? empType.GetString()
                    : request.Data.TryGetValue("type", out var type) ? type.GetString() : null,
                IsActive = request.Data.TryGetValue("is_active", out var isActive)
                    ? isActive.GetBoolean()
                    : request.Data.TryGetValue("status", out var status) ? status.GetBoolean() : true,
                AreaId = areaId
                //CreatedOn = DateTime.Now,
                //Isdeleted = true
            };

            _context.EmployeeMasters.Add(employee);
            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new
                {
                    message = "Employee add failed.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }

            return Ok(new
            {
                message = "Employee added successfully.",
                empid = employee.Id
            });
        }

        [HttpPost("AddEmployeeMasterBulk")]
        public async Task<IActionResult> AddEmployeeMasterBulk(AddEmployeeBulkRequestDto request)
        {
            if (request.Rows.Count == 0)
            {
                return BadRequest(new { message = "No employees to upload." });
            }

            var departments = await _context.DepartmentMasters.AsNoTracking().ToListAsync();
            var designations = await _context.DesignationMasters.AsNoTracking().ToListAsync();
            var areas = await _context.AreaMasters.AsNoTracking().ToListAsync();
            var departmentByName = departments
                .Where(item => !string.IsNullOrWhiteSpace(item.Name))
                .GroupBy(item => item.Name.Trim().ToLower())
                .ToDictionary(group => group.Key, group => group.First());
            var designationByName = designations
                .Where(item => !string.IsNullOrWhiteSpace(item.Name))
                .GroupBy(item => item.Name.Trim().ToLower())
                .ToDictionary(group => group.Key, group => group.First());
            var areaByName = areas
                .Where(item => !string.IsNullOrWhiteSpace(item.Name))
                .GroupBy(item => item.Name.Trim().ToLower())
                .ToDictionary(group => group.Key, group => group.First());

            var existingIds = new HashSet<string>(
                await _context.EmployeeMasters.AsNoTracking().Select(employee => employee.Id.Trim()).ToListAsync(),
                StringComparer.OrdinalIgnoreCase);

            var batchIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var errors = new List<object>();
            var employees = new List<EmployeeMaster>();

            for (var index = 0; index < request.Rows.Count; index++)
            {
                var row = request.Rows[index];
                var rowNumber = ReadJsonInt(row, "rowNumber") ?? index + 2;
                var empId = ReadJsonString(row, "empid")?.Trim() ?? string.Empty;
                var empName = ReadJsonString(row, "empname")?.Trim() ?? string.Empty;
                var departmentName = ReadJsonString(row, "department")?.Trim() ?? string.Empty;
                var designationName = ReadJsonString(row, "designation")?.Trim() ?? string.Empty;
                var areaName = ReadJsonString(row, "area")?.Trim() ?? string.Empty;
                var messages = new List<string>();

                if (string.IsNullOrWhiteSpace(empId))
                {
                    messages.Add("Employee ID is blank.");
                }

                if (string.IsNullOrWhiteSpace(empName))
                {
                    messages.Add("Employee Name is blank.");
                }

                departmentByName.TryGetValue(departmentName.ToLower(), out var department);
                designationByName.TryGetValue(designationName.ToLower(), out var designation);
                areaByName.TryGetValue(areaName.ToLower(), out var area);

                if (string.IsNullOrWhiteSpace(departmentName))
                {
                    messages.Add("Department is blank.");
                }
                else if (department == null)
                {
                    messages.Add($"Department \"{departmentName}\" does not match department master.");
                }

                if (string.IsNullOrWhiteSpace(designationName))
                {
                    messages.Add("Designation is blank.");
                }
                else if (designation == null)
                {
                    messages.Add($"Designation \"{designationName}\" does not match designation master.");
                }

                if (string.IsNullOrWhiteSpace(areaName))
                {
                    messages.Add("Area is blank.");
                }
                else if (area == null)
                {
                    messages.Add($"Area \"{areaName}\" does not match area master.");
                }

                if (!string.IsNullOrWhiteSpace(empId))
                {
                    if (!batchIds.Add(empId))
                    {
                        messages.Add($"Employee ID \"{empId}\" is duplicated in this file.");
                    }
                    else if (existingIds.Contains(empId))
                    {
                        messages.Add($"Employee ID \"{empId}\" already exists.");
                    }
                }

                if (messages.Count > 0)
                {
                    errors.Add(new
                    {
                        rowNumber,
                        employeeId = string.IsNullOrWhiteSpace(empId) ? "(blank)" : empId,
                        employeeName = string.IsNullOrWhiteSpace(empName) ? "(blank)" : empName,
                        message = string.Join(' ', messages)
                    });
                    continue;
                }

                employees.Add(new EmployeeMaster
                {
                    Id = empId,
                    Name = empName,
                    DepartmentId = department!.Id,
                    DesignationId = designation!.Id,
                    AreaId = area!.Id,
                    MobileNo = ReadJsonString(row, "mobile_no"),
                    IsActive = true
                });
            }

            if (errors.Count > 0)
            {
                return BadRequest(new
                {
                    message = "No employees were uploaded.",
                    errors
                });
            }

            _context.EmployeeMasters.AddRange(employees);
            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new
                {
                    message = "Employee upload failed.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }

            return Ok(new
            {
                message = employees.Count == 1
                    ? "1 employee added successfully."
                    : $"{employees.Count} employees added successfully.",
                saved = employees.Count
            });
        }

        [HttpPut("UpdateEmployeeMaster")]
        public async Task<IActionResult> UpdateEmployeeMaster(AddMasterDataRequestDto request)
        {
            var empId = request.Data["empid"].GetString();
            var empName = request.Data["empname"].GetString();
            var departmentId = request.Data["department_id"].GetInt32();
            var designationId = request.Data["designation_id"].GetInt32();
            var areaId = request.Data["area_id"].GetInt32();

            if (string.IsNullOrWhiteSpace(empId) || string.IsNullOrWhiteSpace(empName))
            {
                return BadRequest("empid, empname, department_id, and designation_id are required.");
            }

            var employee = await _context.EmployeeMasters.FindAsync(empId);
            if (employee == null)
            {
                return NotFound("Employee not found.");
            }

            employee.Name = empName;
            employee.DepartmentId = departmentId;
            employee.DesignationId = designationId;
            employee.MobileNo = request.Data.TryGetValue("mobile_no", out var mobileNo) ? mobileNo.GetString() : null;
            employee.Type = request.Data.TryGetValue("emptype", out var empType)
                ? empType.GetString()
                : request.Data.TryGetValue("type", out var type) ? type.GetString() : null;
            employee.IsActive = request.Data.TryGetValue("is_active", out var isActive)
                ? isActive.GetBoolean()
                : request.Data.TryGetValue("status", out var status) ? status.GetBoolean() : true;
            employee.AreaId = areaId;

            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new
                {
                    message = "Employee update failed.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }

            return Ok(new { message = "Employee updated successfully." });
        }

        [HttpDelete("DeleteEmployeeMaster")]
        public async Task<IActionResult> DeleteEmployeeMaster(AddMasterDataRequestDto request)
        {
            var empId = request.Data.TryGetValue("empid", out var empIdValue)
                ? empIdValue.GetString()
                : request.Id?.GetString();
            if (string.IsNullOrWhiteSpace(empId))
            {
                return BadRequest("empid is required.");
            }

            var employee = await _context.EmployeeMasters.FindAsync(empId);
            var crewPlan = await _context.CrewPlans.Where(plan => plan.EmployeeId == empId).ToListAsync();
            _context.CrewPlans.RemoveRange(crewPlan);
            await _context.SaveChangesAsync();
            if (employee == null)
            {
                return NotFound("Employee not found.");
            }

            _context.EmployeeMasters.Remove(employee);
            try
            {
                await _context.SaveChangesAsync();
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new
                {
                    message = "Employee delete failed.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }

            return Ok(new { message = "Employee deleted successfully." });
        }

        [HttpDelete("DeleteEmployeeMasterBulk")]
        public async Task<IActionResult> DeleteEmployeeMasterBulk(DeleteEmployeeBulkRequestDto request)
        {
            var employeeIds = (request.EmployeeIds ?? new List<string>())
                .Where(id => !string.IsNullOrWhiteSpace(id))
                .Select(id => id.Trim())
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();
            if (employeeIds.Count == 0)
            {
                return BadRequest(new { message = "Select at least one employee to delete." });
            }

            var employees = await _context.EmployeeMasters
                .Where(employee => employeeIds.Contains(employee.Id))
                .ToListAsync();
            if (employees.Count == 0)
            {
                return NotFound(new { message = "No matching employees were found." });
            }

            var ids = employees.Select(employee => employee.Id).ToList();
            var blockedCount = await _context.PmScheduleItems
                .Where(item => ids.Contains(item.AssignedEmployeeId))
                .Select(item => item.AssignedEmployeeId)
                .Distinct()
                .CountAsync();
            if (blockedCount > 0)
            {
                return Conflict(new
                {
                    message = $"{blockedCount} selected employee(s) are assigned on maintenance schedules and cannot be deleted."
                });
            }

            var plans = await _context.CrewPlans
                .Where(plan => ids.Contains(plan.EmployeeId))
                .ToListAsync();

            await using var transaction = await _context.Database.BeginTransactionAsync();
            _context.CrewPlans.RemoveRange(plans);
            _context.EmployeeMasters.RemoveRange(employees);

            try
            {
                await _context.SaveChangesAsync();
                await transaction.CommitAsync();
            }
            catch (DbUpdateException ex)
            {
                await transaction.RollbackAsync();
                return BadRequest(new
                {
                    message = "Employee delete failed.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }

            return Ok(new
            {
                message = "Selected employees and related crew plans deleted.",
                deletedEmployees = employees.Count,
                deletedPlans = plans.Count
            });
        }

        private IEntityType? GetMasterEntityType(AddMasterDataRequestDto request)  //Finds all tables ending with _master
        {
            if (string.IsNullOrWhiteSpace(request.TableName) || string.IsNullOrWhiteSpace(request.Schema))
            {
                return null;
            }

            return _context.Model.GetEntityTypes()
                .FirstOrDefault(entityType =>
                    string.Equals(entityType.GetTableName(), request.TableName, StringComparison.OrdinalIgnoreCase)
                    && string.Equals(entityType.GetSchema(), request.Schema, StringComparison.OrdinalIgnoreCase)
                    && entityType.GetTableName()?.EndsWith("_master", StringComparison.OrdinalIgnoreCase) == true
                    && !string.Equals(entityType.GetTableName(), "employee_master", StringComparison.OrdinalIgnoreCase));
        }       
        private void SetEntityValues(IEntityType entityType,object entity,Dictionary<string, JsonElement> data)  //It maps request payload fields to entity properties.
        {
            var storeObject = StoreObjectIdentifier.Table(entityType.GetTableName()!, entityType.GetSchema());
            var inputData = new Dictionary<string, JsonElement>(data, StringComparer.OrdinalIgnoreCase);

            foreach (var property in entityType.GetProperties())
            {
                if (property.PropertyInfo == null || property.IsPrimaryKey())
                {
                    continue;
                }

                var columnName = property.GetColumnName(storeObject) ?? property.Name;
                if (inputData.TryGetValue(columnName, out var jsonValue) || inputData.TryGetValue(property.Name, out jsonValue))
                {
                    property.PropertyInfo.SetValue(entity, ConvertJsonValue(jsonValue, property.ClrType));
                    continue;
                }

                //if (setCreatedOn
                //    && string.Equals(columnName, "created_on", StringComparison.OrdinalIgnoreCase)
                //    && IsDateTimeProperty(property.ClrType))
                //{
                //    property.PropertyInfo.SetValue(entity, DateTime.Now);
                //}
            }
        }

        private async Task<object?> FindMasterEntityAsync(IEntityType entityType, JsonElement? id)  //It finds the row by primary key dynamically.
        {
            if (id == null)
            {
                return null;
            }

            var keyProperty = entityType.FindPrimaryKey()?.Properties.SingleOrDefault();
            if (keyProperty == null)
            {
                return null;
            }

            var keyValue = ConvertJsonValue(id.Value, keyProperty.ClrType);
            return await _context.FindAsync(entityType.ClrType, keyValue);
        }

        //private void MarkGeneratedPrimaryKeyAsTemporary(IEntityType entityType, object entity) // Handles auto-increment primary keys if Id is not from the UI.
        //{
        //    var keyProperty = entityType.FindPrimaryKey()?.Properties.SingleOrDefault();
        //    if (keyProperty == null || keyProperty.ValueGenerated != ValueGenerated.OnAdd)
        //    {
        //        return;
        //    }

        //    var currentValue = keyProperty.PropertyInfo?.GetValue(entity);
        //    var defaultValue = keyProperty.ClrType.IsValueType ? Activator.CreateInstance(keyProperty.ClrType) : null;
        //    if (!Equals(currentValue, defaultValue))
        //    {
        //        return;
        //    }

        //    _context.Entry(entity).Property(keyProperty.Name).IsTemporary = true;
        //}

        private async Task<string?> CheckMasterDuplicateAsync(
            IEntityType entityType,
            Dictionary<string, JsonElement> data,
            JsonElement? currentId = null) // Checks duplicate name/code directly against the requested master table.
        {
            var duplicateColumns = new[] { "name", "code" };
            var schema = entityType.GetSchema() ?? "public";
            var tableName = entityType.GetTableName()!;
            var storeObject = StoreObjectIdentifier.Table(tableName, schema);
            var validColumns = entityType.GetProperties()
                .Select(property => property.GetColumnName(storeObject) ?? property.Name)
                .ToHashSet(StringComparer.OrdinalIgnoreCase);

            foreach (var column in duplicateColumns)
            {
                if (!validColumns.Contains(column)
                    || !data.TryGetValue(column, out var jsonValue)
                    || jsonValue.ValueKind == JsonValueKind.Null
                    || string.IsNullOrWhiteSpace(jsonValue.GetString()))
                {
                    continue;
                }

                var connection = _context.Database.GetDbConnection();
                var shouldCloseConnection = connection.State != ConnectionState.Open;

                if (shouldCloseConnection)
                {
                    await connection.OpenAsync();
                }

                try
                {
                    await using var command = connection.CreateCommand();
                    command.CommandText = $@"
                        select exists (
                            select 1
                            from {QuoteIdentifier(schema)}.{QuoteIdentifier(tableName)}
                            where lower({QuoteIdentifier(column)}) = lower(@value)
                            {(currentId == null ? string.Empty : "and id <> @id")}
                        )";

                    var valueParameter = command.CreateParameter();
                    valueParameter.ParameterName = "value";
                    valueParameter.Value = jsonValue.GetString()!;
                    command.Parameters.Add(valueParameter);

                    if (currentId != null)
                    {
                        var idParameter = command.CreateParameter();
                        idParameter.ParameterName = "id";
                        idParameter.Value = ConvertJsonValue(currentId.Value, typeof(int))!;
                        command.Parameters.Add(idParameter);
                    }

                    var duplicateExists = (bool)(await command.ExecuteScalarAsync() ?? false);
                    if (duplicateExists)
                    {
                        return $"{ToTitleCase(tableName)} with same {column} already exists.";
                    }
                }
                finally
                {
                    if (shouldCloseConnection)
                    {
                        await connection.CloseAsync();
                    }
                }
            }

            return null;
        }

        private static string QuoteIdentifier(string identifier)
        {
            return $"\"{identifier.Replace("\"", "\"\"")}\"";
        }

        private static string GetMasterInUseMessage(string? tableName)
        {
            return tableName?.ToLowerInvariant() switch
            {
                "area_master" => "This area is already assigned to an employee and cannot be deleted.",
                "department_master" => "This department is already assigned to an employee and cannot be deleted.",
                "designation_master" => "This designation is already assigned to an employee and cannot be deleted.",
                "plan_status_master" => "This status is already assigned to a crew plan and cannot be deleted.",
                "shift_master" => "This shift is already assigned to a crew plan and cannot be deleted.",
                _ => "This master data is already used and cannot be deleted."
            };
        }

        private async Task<List<Dictionary<string, object?>>> GetMasterRowsAsync(IEntityType entityType)  //Gets all records from the matching EF entity.
        {
            var rows = new List<Dictionary<string, object?>>();
            var entities = await GetEntityRowsAsync(entityType.ClrType);
            var storeObject = StoreObjectIdentifier.Table(entityType.GetTableName()!, entityType.GetSchema());
            var columnOrder = await GetColumnOrderAsync(entityType.GetSchema(), entityType.GetTableName()!);
            var properties = entityType.GetProperties()
                .Select(property => new
                {
                    Property = property,
                    ColumnName = property.GetColumnName(storeObject) ?? property.Name
                })
                .OrderBy(property => columnOrder.TryGetValue(property.ColumnName, out var order) ? order : int.MaxValue)
                .ToList();
            // No records -> return one empty row with all columns
            if (!entities.Any())
            {
                var emptyRow = new Dictionary<string, object?>();

                foreach (var property in properties)
                {
                    emptyRow[property.ColumnName] = null;   // or string.Empty
                }

                rows.Add(emptyRow);
                return rows;
            }
            foreach (var entity in entities)
            {
                var row = new Dictionary<string, object?>();

                foreach (var property in properties)
                {
                    row[property.ColumnName] = property.Property.PropertyInfo?.GetValue(entity);
                }

                rows.Add(row);
            }

            return rows;
        }

        private async Task<Dictionary<string, int>> GetColumnOrderAsync(string? schema, string tableName)  //Ensures JSON fields come in the same order as the database table.
        {
            var columnOrder = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            var connection = _context.Database.GetDbConnection();
            var shouldCloseConnection = connection.State != ConnectionState.Open;

            if (shouldCloseConnection)
            {
                await connection.OpenAsync();
            }

            try
            {
                await using var command = connection.CreateCommand();
                command.CommandText = @"
                    select column_name, ordinal_position
                    from information_schema.columns
                    where table_schema = @schema and table_name = @tableName
                    order by ordinal_position";

                var schemaParameter = command.CreateParameter();
                schemaParameter.ParameterName = "schema";
                schemaParameter.Value = schema ?? "public";
                command.Parameters.Add(schemaParameter);

                var tableNameParameter = command.CreateParameter();
                tableNameParameter.ParameterName = "tableName";
                tableNameParameter.Value = tableName;
                command.Parameters.Add(tableNameParameter);

                await using var reader = await command.ExecuteReaderAsync();
                while (await reader.ReadAsync())
                {
                    columnOrder[reader.GetString(0)] = reader.GetInt32(1);
                }
            }
            finally
            {
                if (shouldCloseConnection)
                {
                    await connection.CloseAsync();
                }
            }

            return columnOrder;
        }

        private async Task<List<object>> GetEntityRowsAsync(Type entityClrType)  //for the correct entity type, If table is test_master, it uses TestMaster.
        {
            var method = typeof(MasterdataController)
                .GetMethod(nameof(GetEntityRowsGenericAsync), BindingFlags.NonPublic | BindingFlags.Instance)!
                .MakeGenericMethod(entityClrType);

            var task = (Task)method.Invoke(this, null)!;
            await task.ConfigureAwait(false);

            var resultProperty = task.GetType().GetProperty(nameof(Task<object>.Result))!;
            return ((IEnumerable<object>)resultProperty.GetValue(task)!).ToList();
        }

        private async Task<List<object>> GetEntityRowsGenericAsync<TEntity>()  //Get data from each master 
            where TEntity : class
        {
            return (await _context.Set<TEntity>().AsNoTracking().ToListAsync())
                .Cast<object>()
                .OrderBy(entity => GetPrimaryKeyValue(entity))
                .ToList();
        }

        private static object? GetPrimaryKeyValue(object entity)  //Find the PrimaryKey
        {
            return entity.GetType().GetProperty("Id")?.GetValue(entity);
        }

        private static object? ConvertJsonValue(JsonElement jsonValue, Type targetType)
        {
            if (jsonValue.ValueKind == JsonValueKind.Null || jsonValue.ValueKind == JsonValueKind.Undefined)
            {
                return null;
            }

            var nullableType = Nullable.GetUnderlyingType(targetType);
            var effectiveType = nullableType ?? targetType;

            if (effectiveType == typeof(string))
            {
                return jsonValue.GetString();
            }

            if (effectiveType == typeof(int))
            {
                return jsonValue.GetInt32();
            }

            if (effectiveType == typeof(bool))
            {
                return jsonValue.GetBoolean();
            }

            if (effectiveType == typeof(DateTime))
            {
                return jsonValue.GetDateTime();
            }

            if (effectiveType == typeof(TimeOnly))
            {
                return TimeOnly.Parse(jsonValue.GetString()!);
            }

            return JsonSerializer.Deserialize(jsonValue.GetRawText(), effectiveType);
        }

        //private static bool IsDateTimeProperty(Type propertyType)
        //{
        //    return propertyType == typeof(DateTime) || Nullable.GetUnderlyingType(propertyType) == typeof(DateTime);
        //}

        private sealed record MasterBulkDraft(
            int RowNumber,
            string? RecordName,
            Dictionary<string, JsonElement> Data,
            List<string> Messages);

        private static Dictionary<string, JsonElement> CopyMasterRowData(Dictionary<string, JsonElement> row)
        {
            var data = new Dictionary<string, JsonElement>(StringComparer.OrdinalIgnoreCase);
            foreach (var pair in row)
            {
                if (string.Equals(pair.Key, "rowNumber", StringComparison.OrdinalIgnoreCase))
                {
                    continue;
                }

                data[pair.Key] = pair.Value;
            }

            return data;
        }

        private static string? ReadJsonString(Dictionary<string, JsonElement> data, string key)
        {
            if (!data.TryGetValue(key, out var value) || value.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
            {
                return null;
            }

            return value.ValueKind == JsonValueKind.String ? value.GetString()?.Trim() : value.ToString().Trim();
        }

        private static int? ReadJsonInt(Dictionary<string, JsonElement> data, string key)
        {
            if (!data.TryGetValue(key, out var value) || value.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
            {
                return null;
            }

            if (value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number))
            {
                return number;
            }

            return int.TryParse(value.ToString(), out var parsed) ? parsed : null;
        }

        private static string ToTitleCase(string tableName)
        {
            return string.Join(" ", tableName
                .Split('_', StringSplitOptions.RemoveEmptyEntries)
                .Select(word => char.ToUpperInvariant(word[0]) + word[1..].ToLowerInvariant()));
        }


    }
}

using ClosedXML.Excel;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NewFramework_Api.Models.Dto;
using NewFramework_Api.Models.Entities;

namespace NewFramework_Api.Controllers.MMS
{
    public partial class MasterdataController
    {
        private const string ExcelMarkerSheet = "_MMS";
        private const string HierarchyToken = "MMS-HIERARCHY-TYPES-V1";
        private const string ConfigurationToken = "MMS-CONFIGURATION-V1";
        private const string TemplateOnlyMessage =
            "Only the Excel file downloaded from this screen can be uploaded. Download the template and use that file.";

        private static readonly string[] ChecklistInputTypeValues =
        [
            "°C", "°", "bar", "kg/cm²", "mm/s", "A", "V", "rpm", "m³/h", "%", "mm", "gap", "oil", "dB", "min", "rdg", "rmk"
        ];

        [HttpPost("ImportHierarchyTypes")]
        public async Task<IActionResult> ImportHierarchyTypes(IFormFile? file)
        {
            var workbook = OpenMarkedWorkbook(file, HierarchyToken, out var error);
            if (workbook is null) return error!;

            using (workbook)
            {
                var facilitySheet = RequireSheet(workbook, "Facility Types", ["Facility Type"], out error);
                var equipmentSheet = RequireSheet(workbook, "Equipment Types", ["Facility Type", "Equipment Type"], out var equipmentError);
                var subsystemSheet = RequireSheet(workbook, "Subsystems", ["Facility Type", "Equipment Type", "Discipline", "Subsystem"], out var subsystemError);
                var mappingSheet = RequireSheet(workbook, "Checklist Mapping", ["Facility Type", "Equipment Type", "Subsystem", "Checklist"], out var mappingError);
                error ??= equipmentError ?? subsystemError ?? mappingError;
                if (error is not null || facilitySheet is null || equipmentSheet is null || subsystemSheet is null || mappingSheet is null)
                    return error!;

                var result = new ExcelImportResult();
                await ImportFacilityTypeRows(facilitySheet, result);
                await ImportEquipmentTypeRows(equipmentSheet, result);
                await ImportSubsystemRows(subsystemSheet, result);
                await ImportChecklistMappingRows(mappingSheet, result);
                return Ok(MasterResponse(result.Summary(), "gm_facility_type", result.Payload()));
            }
        }

        [HttpPost("ImportGeneralMaster")]
        public async Task<IActionResult> ImportGeneralMaster(IFormFile? file, [FromForm] string? tableKey)
        {
            var key = NormalizeTableKey(tableKey ?? string.Empty);
            if (!IsValidGlobalTable(key))
                return BadRequest(MasterResponse($"Invalid tableKey '{tableKey}'.", key));

            var workbook = OpenMarkedWorkbook(file, $"MMS-GENERAL-{key}-V1", out var error);
            if (workbook is null) return error!;

            using (workbook)
            {
                var sheetName = key == "mms_master_checklist" ? "Checklist" : "Master";
                var required = key == "mms_master_checklist"
                    ? new[] { "Name" }
                    : new[] { "Name" };
                var sheet = RequireSheet(workbook, sheetName, required, out error);
                if (error is not null || sheet is null) return error!;

                var result = new ExcelImportResult();
                await ImportGeneralRows(sheet, key, result);
                return Ok(MasterResponse(result.Summary(), key, result.Payload()));
            }
        }

        [HttpPost("ImportConfigurationMasters")]
        public async Task<IActionResult> ImportConfigurationMasters(IFormFile? file)
        {
            var workbook = OpenMarkedWorkbook(file, ConfigurationToken, out var error);
            if (workbook is null) return error!;

            using (workbook)
            {
                var projectSheet = RequireSheet(workbook, "Projects", ["Project"], out error);
                var facilitySheet = RequireSheet(workbook, "Facility Instances", ["Project", "Facility Type", "Facility Instance"], out var facilityError);
                var equipmentSheet = RequireSheet(workbook, "Equipment Instances", ["Project", "Facility Instance", "Equipment Type", "Equipment Instance"], out var equipmentError);
                error ??= facilityError ?? equipmentError;
                if (error is not null || projectSheet is null || facilitySheet is null || equipmentSheet is null)
                    return error!;

                var result = new ExcelImportResult();
                await ImportProjectRows(projectSheet, result);
                await ImportFacilityInstanceRows(facilitySheet, result);
                await ImportEquipmentInstanceRows(equipmentSheet, result);
                return Ok(MasterResponse(result.Summary(), "projects", result.Payload()));
            }
        }

        private async Task ImportFacilityTypeRows(IXLWorksheet sheet, ExcelImportResult result)
        {
            var headers = HeaderMap(sheet);
            foreach (var row in DataRows(sheet, headers, "Facility Type"))
            {
                var name = Cell(sheet, row, headers, "Facility Type");
                if (string.IsNullOrWhiteSpace(name))
                {
                    result.Fail(sheet.Name, row, "Facility Type is required.");
                    continue;
                }

                try
                {
                    await SaveFacilityAsync(new SaveMmsHierarchyMasterRequestDto
                    {
                        TableKey = "gm_facility_type",
                        Name = name,
                        Description = BlankToNull(Cell(sheet, row, headers, "Description")),
                        IsActive = true
                    });
                    await _context.SaveChangesAsync();
                    result.Inserted++;
                }
                catch (InvalidOperationException ex) when (IsDuplicate(ex))
                {
                    result.Skipped++;
                }
                catch (Exception ex)
                {
                    DetachAdded();
                    result.Fail(sheet.Name, row, ex.Message);
                }
            }
        }

        private async Task ImportEquipmentTypeRows(IXLWorksheet sheet, ExcelImportResult result)
        {
            var headers = HeaderMap(sheet);
            foreach (var row in DataRows(sheet, headers, "Facility Type", "Equipment Type"))
            {
                var facilityName = Cell(sheet, row, headers, "Facility Type");
                var name = Cell(sheet, row, headers, "Equipment Type");
                if (string.IsNullOrWhiteSpace(facilityName) || string.IsNullOrWhiteSpace(name))
                {
                    result.Fail(sheet.Name, row, "Facility Type and Equipment Type are required.");
                    continue;
                }

                var facility = await FindFacilityType(facilityName);
                if (facility is null)
                {
                    result.Fail(sheet.Name, row, $"Facility type '{facilityName}' was not found. Add it on the Facility Types sheet first.");
                    continue;
                }

                try
                {
                    await SaveEquipmentAsync(new SaveMmsHierarchyMasterRequestDto
                    {
                        TableKey = "gm_equipment_type",
                        FacilityId = facility.Id,
                        Name = name,
                        Description = BlankToNull(Cell(sheet, row, headers, "Description")),
                        IsActive = true
                    });
                    await _context.SaveChangesAsync();
                    result.Inserted++;
                }
                catch (InvalidOperationException ex) when (IsDuplicate(ex))
                {
                    result.Skipped++;
                }
                catch (Exception ex)
                {
                    DetachAdded();
                    result.Fail(sheet.Name, row, ex.Message);
                }
            }
        }

        private async Task ImportSubsystemRows(IXLWorksheet sheet, ExcelImportResult result)
        {
            var headers = HeaderMap(sheet);
            foreach (var row in DataRows(sheet, headers, "Facility Type", "Equipment Type", "Discipline", "Subsystem"))
            {
                var facilityName = Cell(sheet, row, headers, "Facility Type");
                var equipmentName = Cell(sheet, row, headers, "Equipment Type");
                var disciplineName = Cell(sheet, row, headers, "Discipline");
                var name = Cell(sheet, row, headers, "Subsystem");
                if (new[] { facilityName, equipmentName, disciplineName, name }.Any(string.IsNullOrWhiteSpace))
                {
                    result.Fail(sheet.Name, row, "Facility Type, Equipment Type, Discipline, and Subsystem are required.");
                    continue;
                }

                var equipment = await FindEquipmentType(facilityName, equipmentName);
                if (equipment is null)
                {
                    result.Fail(sheet.Name, row, $"Equipment type '{equipmentName}' was not found under facility type '{facilityName}'.");
                    continue;
                }

                var discipline = await _context.GlobalMasterDisciplines
                    .FirstOrDefaultAsync(item => item.Name == disciplineName);
                if (discipline is null)
                {
                    result.Fail(sheet.Name, row, $"Discipline '{disciplineName}' was not found. Upload the Discipline master first.");
                    continue;
                }

                try
                {
                    var saved = (MmsMasterSubsystem)await SaveSubsystemAsync(new SaveMmsHierarchyMasterRequestDto
                    {
                        TableKey = "mms_master_subsystem",
                        EquipmentId = equipment.Id,
                        DisciplineId = discipline.Id,
                        Name = name,
                        Description = BlankToNull(Cell(sheet, row, headers, "Description")),
                        IsActive = true
                    });
                    await _context.SaveChangesAsync();
                    await PropagateMasterSubsystemToProjectEquipmentsAsync(saved);
                    await _context.SaveChangesAsync();
                    result.Inserted++;
                }
                catch (InvalidOperationException ex) when (IsDuplicate(ex))
                {
                    DetachAdded();
                    result.Skipped++;
                }
                catch (Exception ex)
                {
                    DetachAdded();
                    result.Fail(sheet.Name, row, ex.Message);
                }
            }
        }

        private async Task ImportChecklistMappingRows(IXLWorksheet sheet, ExcelImportResult result)
        {
            var headers = HeaderMap(sheet);
            foreach (var row in DataRows(sheet, headers, "Facility Type", "Equipment Type", "Subsystem", "Checklist"))
            {
                var facilityName = Cell(sheet, row, headers, "Facility Type");
                var equipmentName = Cell(sheet, row, headers, "Equipment Type");
                var subsystemName = Cell(sheet, row, headers, "Subsystem");
                var checklistName = Cell(sheet, row, headers, "Checklist");
                if (new[] { facilityName, equipmentName, subsystemName, checklistName }.Any(string.IsNullOrWhiteSpace))
                {
                    result.Fail(sheet.Name, row, "Facility Type, Equipment Type, Subsystem, and Checklist are required.");
                    continue;
                }

                var subsystem = await FindSubsystem(facilityName, equipmentName, subsystemName);
                if (subsystem is null)
                {
                    result.Fail(sheet.Name, row, $"Subsystem '{subsystemName}' was not found under '{facilityName} / {equipmentName}'.");
                    continue;
                }

                var checklist = await _context.MmsMasterChecklists
                    .FirstOrDefaultAsync(item => item.Name == checklistName);
                if (checklist is null)
                {
                    result.Fail(sheet.Name, row, $"Checklist '{checklistName}' was not found. Upload the Checklist master first.");
                    continue;
                }

                var alreadyMapped = await _context.SubsystemChecklists.AnyAsync(item =>
                    item.SubsystemId == subsystem.Id && item.ChecklistId == checklist.Id);
                if (alreadyMapped)
                {
                    result.Skipped++;
                    continue;
                }

                if (!TryReadOptionalInt(Cell(sheet, row, headers, "Sequence"), out var sequence))
                {
                    result.Fail(sheet.Name, row, "Sequence must be a whole number.");
                    continue;
                }

                if (!TryReadYesNo(Cell(sheet, row, headers, "Mandatory"), false, out var mandatory, out var mandatoryError))
                {
                    result.Fail(sheet.Name, row, mandatoryError!);
                    continue;
                }

                _context.SubsystemChecklists.Add(new SubsystemChecklist
                {
                    SubsystemId = subsystem.Id,
                    ChecklistId = checklist.Id,
                    SequenceNo = sequence ?? 1,
                    IsMandatory = mandatory,
                    IsActive = true,
                    CreatedOn = DateTime.UtcNow
                });

                try
                {
                    await _context.SaveChangesAsync();
                    result.Inserted++;
                }
                catch (Exception ex)
                {
                    DetachAdded();
                    result.Fail(sheet.Name, row, ex.InnerException?.Message ?? ex.Message);
                }
            }
        }

        private async Task ImportGeneralRows(IXLWorksheet sheet, string tableKey, ExcelImportResult result)
        {
            var headers = HeaderMap(sheet);
            foreach (var row in DataRows(sheet, headers, "Name"))
            {
                var name = Cell(sheet, row, headers, "Name");
                if (string.IsNullOrWhiteSpace(name))
                {
                    result.Fail(sheet.Name, row, "Name is required.");
                    continue;
                }

                if (await GeneralNameExists(tableKey, name))
                {
                    result.Skipped++;
                    continue;
                }

                var request = new SaveMmsGlobalMasterRequestDto
                {
                    TableKey = tableKey,
                    Name = name,
                    Description = BlankToNull(Cell(sheet, row, headers, "Description")),
                    IsActive = true
                };

                if (tableKey == "mms_master_checklist")
                {
                    request.WhatToCheck = BlankToNull(Cell(sheet, row, headers, "What To Check"));
                    request.HowToCheck = BlankToNull(Cell(sheet, row, headers, "How To Check"));
                    if (!TryReadYesNo(Cell(sheet, row, headers, "Input Required"), false, out var inputRequired, out var inputError))
                    {
                        result.Fail(sheet.Name, row, inputError!);
                        continue;
                    }

                    if (!TryReadYesNo(Cell(sheet, row, headers, "Mandatory"), false, out var mandatory, out var mandatoryError))
                    {
                        result.Fail(sheet.Name, row, mandatoryError!);
                        continue;
                    }

                    var inputType = BlankToNull(Cell(sheet, row, headers, "Input Type"));
                    if (inputRequired && string.IsNullOrWhiteSpace(inputType))
                    {
                        result.Fail(sheet.Name, row, "Input Type is required when Input Required is Yes.");
                        continue;
                    }

                    if (inputRequired && !IsKnownInputType(inputType!))
                    {
                        result.Fail(sheet.Name, row, $"Input Type '{inputType}' is not a checklist input type.");
                        continue;
                    }

                    request.InputRequired = inputRequired;
                    request.IsMandatory = mandatory;
                    request.InputType = inputRequired ? inputType : null;
                }

                try
                {
                    switch (tableKey)
                    {
                        case "global_master_disciplines": AddDiscipline(request); break;
                        case "global_master_frequency": AddFrequency(request); break;
                        case "global_master_severity": AddSeverity(request); break;
                        case "global_master_status": AddStatus(request); break;
                        case "mms_master_checklist": AddChecklist(request); break;
                    }

                    await _context.SaveChangesAsync();
                    result.Inserted++;
                }
                catch (Exception ex)
                {
                    DetachAdded();
                    result.Fail(sheet.Name, row, ex.InnerException?.Message ?? ex.Message);
                }
            }
        }

        private async Task ImportProjectRows(IXLWorksheet sheet, ExcelImportResult result)
        {
            var headers = HeaderMap(sheet);
            foreach (var row in DataRows(sheet, headers, "Project"))
            {
                var name = Cell(sheet, row, headers, "Project");
                if (string.IsNullOrWhiteSpace(name))
                {
                    result.Fail(sheet.Name, row, "Project is required.");
                    continue;
                }

                try
                {
                    await SaveProjectAsync(new SaveMmsProjectMasterRequestDto
                    {
                        TableKey = "projects",
                        Name = name,
                        Description = BlankToNull(Cell(sheet, row, headers, "Description")),
                        IsActive = true
                    });
                    await _context.SaveChangesAsync();
                    result.Inserted++;
                }
                catch (InvalidOperationException ex) when (IsDuplicate(ex))
                {
                    result.Skipped++;
                }
                catch (Exception ex)
                {
                    DetachAdded();
                    result.Fail(sheet.Name, row, ex.Message);
                }
            }
        }

        private async Task ImportFacilityInstanceRows(IXLWorksheet sheet, ExcelImportResult result)
        {
            var headers = HeaderMap(sheet);
            foreach (var row in DataRows(sheet, headers, "Project", "Facility Type", "Facility Instance"))
            {
                var projectName = Cell(sheet, row, headers, "Project");
                var facilityTypeName = Cell(sheet, row, headers, "Facility Type");
                var name = Cell(sheet, row, headers, "Facility Instance");
                if (new[] { projectName, facilityTypeName, name }.Any(string.IsNullOrWhiteSpace))
                {
                    result.Fail(sheet.Name, row, "Project, Facility Type, and Facility Instance are required.");
                    continue;
                }

                var project = await _context.Projects.FirstOrDefaultAsync(item => item.Name == projectName);
                if (project is null)
                {
                    result.Fail(sheet.Name, row, $"Project '{projectName}' was not found. Add it on the Projects sheet first.");
                    continue;
                }

                var facilityType = await FindFacilityType(facilityTypeName);
                if (facilityType is null)
                {
                    result.Fail(sheet.Name, row, $"Facility type '{facilityTypeName}' was not found. Upload the hierarchy types file first.");
                    continue;
                }

                try
                {
                    await SaveProjectFacilityAsync(new SaveMmsProjectMasterRequestDto
                    {
                        TableKey = "gm_facility_instance",
                        ProjectId = project.Id,
                        FacilityId = facilityType.Id,
                        Name = name,
                        Description = BlankToNull(Cell(sheet, row, headers, "Description")),
                        IsActive = true
                    });
                    await _context.SaveChangesAsync();
                    result.Inserted++;
                }
                catch (InvalidOperationException ex) when (IsDuplicate(ex))
                {
                    result.Skipped++;
                }
                catch (Exception ex)
                {
                    DetachAdded();
                    result.Fail(sheet.Name, row, ex.Message);
                }
            }
        }

        private async Task ImportEquipmentInstanceRows(IXLWorksheet sheet, ExcelImportResult result)
        {
            var headers = HeaderMap(sheet);
            foreach (var row in DataRows(sheet, headers, "Project", "Facility Instance", "Equipment Type", "Equipment Instance"))
            {
                var projectName = Cell(sheet, row, headers, "Project");
                var facilityInstanceName = Cell(sheet, row, headers, "Facility Instance");
                var equipmentTypeName = Cell(sheet, row, headers, "Equipment Type");
                var name = Cell(sheet, row, headers, "Equipment Instance");
                if (new[] { projectName, facilityInstanceName, equipmentTypeName, name }.Any(string.IsNullOrWhiteSpace))
                {
                    result.Fail(sheet.Name, row, "Project, Facility Instance, Equipment Type, and Equipment Instance are required.");
                    continue;
                }

                var facilityInstance = await _context.GmFacilityInstances
                    .Include(item => item.Facility)
                    .FirstOrDefaultAsync(item => item.Project.Name == projectName && item.Name == facilityInstanceName);
                if (facilityInstance is null)
                {
                    result.Fail(sheet.Name, row, $"Facility instance '{facilityInstanceName}' was not found in project '{projectName}'.");
                    continue;
                }

                var equipmentType = await _context.GmEquipmentTypes.FirstOrDefaultAsync(item =>
                    item.FacilityId == facilityInstance.FacilityId && item.Name == equipmentTypeName);
                if (equipmentType is null)
                {
                    result.Fail(sheet.Name, row,
                        $"Equipment type '{equipmentTypeName}' was not found under facility type '{facilityInstance.Facility.Name}'.");
                    continue;
                }

                try
                {
                    await EnsureUniqueNameAsync("gm_equipment_instance", name, projectFacilityId: facilityInstance.Id);
                    var equipment = new GmEquipmentInstance
                    {
                        ProjectFacilityId = facilityInstance.Id,
                        EquipmentId = equipmentType.Id,
                        Name = name.Trim(),
                        Model = BlankToNull(Cell(sheet, row, headers, "Model")),
                        Manufacturer = BlankToNull(Cell(sheet, row, headers, "Manufacturer")),
                        Description = BlankToNull(Cell(sheet, row, headers, "Description")),
                        IsActive = true
                    };
                    _context.GmEquipmentInstances.Add(equipment);
                    await _context.SaveChangesAsync();
                    await EnsureProjectEquipmentSubsystemsAsync(equipment.Id, equipment.EquipmentId);
                    await _context.SaveChangesAsync();
                    result.Inserted++;
                }
                catch (InvalidOperationException ex) when (IsDuplicate(ex))
                {
                    DetachAdded();
                    result.Skipped++;
                }
                catch (Exception ex)
                {
                    DetachAdded();
                    result.Fail(sheet.Name, row, ex.InnerException?.Message ?? ex.Message);
                }
            }
        }

        private async Task<bool> GeneralNameExists(string tableKey, string name)
        {
            var normalized = NormalizeName(name);
            return tableKey switch
            {
                "global_master_disciplines" => await _context.GlobalMasterDisciplines.AnyAsync(item => item.Name == normalized),
                "global_master_frequency" => await _context.GlobalMasterFrequencies.AnyAsync(item => item.Name == normalized),
                "global_master_severity" => await _context.GlobalMasterSeverities.AnyAsync(item => item.Name == normalized),
                "global_master_status" => await _context.GlobalMasterStatuses.AnyAsync(item => item.Name == normalized),
                "mms_master_checklist" => await _context.MmsMasterChecklists.AnyAsync(item => item.Name == normalized),
                _ => false
            };
        }

        private async Task<GmFacilityType?> FindFacilityType(string name) =>
            await _context.GmFacilityTypes.FirstOrDefaultAsync(item => item.Name == NormalizeName(name));

        private async Task<GmEquipmentType?> FindEquipmentType(string facilityName, string equipmentName)
        {
            var facility = await FindFacilityType(facilityName);
            if (facility is null) return null;
            return await _context.GmEquipmentTypes.FirstOrDefaultAsync(item =>
                item.FacilityId == facility.Id && item.Name == NormalizeName(equipmentName));
        }

        private async Task<MmsMasterSubsystem?> FindSubsystem(string facilityName, string equipmentName, string subsystemName)
        {
            var equipment = await FindEquipmentType(facilityName, equipmentName);
            if (equipment is null) return null;
            return await _context.MmsMasterSubsystems.FirstOrDefaultAsync(item =>
                item.EquipmentId == equipment.Id && item.Name == NormalizeName(subsystemName));
        }

        private XLWorkbook? OpenMarkedWorkbook(IFormFile? file, string token, out IActionResult? error)
        {
            error = null;
            if (file is null || file.Length == 0)
            {
                error = BadRequest(MasterResponse("Choose an Excel file."));
                return null;
            }

            var extension = Path.GetExtension(file.FileName);
            if (!extension.Equals(".xlsx", StringComparison.OrdinalIgnoreCase) &&
                !extension.Equals(".xlsm", StringComparison.OrdinalIgnoreCase))
            {
                error = BadRequest(MasterResponse("Upload the .xlsx template downloaded from this screen."));
                return null;
            }

            try
            {
                var workbook = new XLWorkbook(file.OpenReadStream());
                if (!string.Equals(ReadTemplateMarker(workbook), token, StringComparison.Ordinal))
                {
                    workbook.Dispose();
                    error = BadRequest(MasterResponse(TemplateOnlyMessage));
                    return null;
                }

                return workbook;
            }
            catch (Exception)
            {
                error = BadRequest(MasterResponse("The Excel file could not be read. Download a fresh template and try again."));
                return null;
            }
        }

        private IXLWorksheet? RequireSheet(XLWorkbook workbook, string name, string[] requiredColumns, out IActionResult? error)
        {
            error = null;
            var sheet = workbook.Worksheets.FirstOrDefault(item => item.Name.Equals(name, StringComparison.OrdinalIgnoreCase));
            if (sheet is null)
            {
                error = BadRequest(MasterResponse($"The '{name}' sheet is missing. Download the template and use that file."));
                return null;
            }

            var headers = HeaderMap(sheet);
            var missing = requiredColumns.Where(column => !headers.ContainsKey(column)).ToList();
            if (missing.Count > 0)
            {
                error = BadRequest(MasterResponse(
                    $"The '{name}' sheet is missing column(s): {string.Join(", ", missing)}. Download the template and use that file."));
                return null;
            }

            return sheet;
        }

        private static string? ReadTemplateMarker(XLWorkbook workbook)
        {
            var property = workbook.CustomProperties
                .FirstOrDefault(item => item.Name.Equals("MMS", StringComparison.OrdinalIgnoreCase))
                ?.Value?.ToString()?.Trim();
            if (!string.IsNullOrWhiteSpace(property))
                return property;

            var marker = workbook.Worksheets.FirstOrDefault(sheet =>
                sheet.Name.Equals(ExcelMarkerSheet, StringComparison.OrdinalIgnoreCase));
            var legacy = marker?.Cell(1, 1).GetString().Trim();
            return string.IsNullOrWhiteSpace(legacy) ? null : legacy;
        }

        private static Dictionary<string, int> HeaderMap(IXLWorksheet sheet)
        {
            var map = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            foreach (var cell in sheet.Row(1).CellsUsed())
            {
                var header = cell.GetString().Trim();
                if (header.Length > 0 && !map.ContainsKey(header))
                    map[header] = cell.Address.ColumnNumber;
            }

            return map;
        }

        private static IEnumerable<int> DataRows(IXLWorksheet sheet, Dictionary<string, int> headers, params string[] columns)
        {
            var lastRow = sheet.LastRowUsed()?.RowNumber() ?? 1;
            for (var row = 2; row <= lastRow; row++)
            {
                if (columns.All(column => string.IsNullOrWhiteSpace(Cell(sheet, row, headers, column))))
                    continue;
                yield return row;
            }
        }

        private static string Cell(IXLWorksheet sheet, int row, Dictionary<string, int> headers, string column)
        {
            if (!headers.TryGetValue(column, out var columnNumber)) return string.Empty;
            var cell = sheet.Cell(row, columnNumber);
            if (cell.IsEmpty()) return string.Empty;
            return cell.DataType == XLDataType.Number
                ? cell.GetDouble().ToString(System.Globalization.CultureInfo.InvariantCulture)
                : cell.GetString().Trim();
        }

        private static string? BlankToNull(string value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

        private static bool IsDuplicate(InvalidOperationException ex) =>
            ex.Message.Contains("already exists", StringComparison.OrdinalIgnoreCase);

        private static bool TryReadOptionalInt(string value, out int? number)
        {
            number = null;
            if (string.IsNullOrWhiteSpace(value)) return true;
            if (double.TryParse(value, System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out var parsed)
                && parsed == Math.Truncate(parsed))
            {
                number = (int)parsed;
                return true;
            }

            return false;
        }

        private static bool TryReadYesNo(string value, bool fallback, out bool result, out string? error)
        {
            result = fallback;
            error = null;
            if (string.IsNullOrWhiteSpace(value)) return true;
            var text = value.Trim();
            if (text.Equals("yes", StringComparison.OrdinalIgnoreCase) || text.Equals("true", StringComparison.OrdinalIgnoreCase) || text == "1")
            {
                result = true;
                return true;
            }

            if (text.Equals("no", StringComparison.OrdinalIgnoreCase) || text.Equals("false", StringComparison.OrdinalIgnoreCase) || text == "0")
            {
                result = false;
                return true;
            }

            error = $"'{value}' must be Yes or No.";
            return false;
        }

        private static bool IsKnownInputType(string value) =>
            ChecklistInputTypeValues.Contains(value.Trim(), StringComparer.OrdinalIgnoreCase);

        private void DetachAdded()
        {
            foreach (var entry in _context.ChangeTracker.Entries().Where(entry => entry.State == EntityState.Added).ToList())
                entry.State = EntityState.Detached;
        }

        private sealed class ExcelImportResult
        {
            public int Inserted { get; set; }
            public int Skipped { get; set; }
            public int Failed { get; set; }
            public List<string> Errors { get; } = new();

            public void Fail(string sheet, int row, string message)
            {
                Failed++;
                if (Errors.Count < 20)
                    Errors.Add($"{sheet} row {row}: {message}");
            }

            public string Summary() => $"Inserted {Inserted}, skipped {Skipped}, failed {Failed}.";

            public object Payload() => new { inserted = Inserted, skipped = Skipped, failed = Failed, errors = Errors };
        }
    }
}

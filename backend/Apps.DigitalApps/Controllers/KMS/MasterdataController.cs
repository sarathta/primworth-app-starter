using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NewFramework_Api.Models.Context;
using NewFramework_Api.Models.Dto;
using NewFramework_Api.Models.Entities;
using ClosedXML.Excel;

namespace NewFramework_Api.Controllers.KMS
{
    [Route("api/KMS/[controller]")]
    [ApiController]
    public class MasterdataController : ControllerBase
    {
        private readonly AppDbContext _context;

        // General masters only. Add or remove tables here.
        private static readonly List<(string MasterName, string TableKey)> GeneralMasterTables =
        [
            ("Manufacturers", "manufacturers"),
            ("Plants", "master_plant"),
            ("Areas", "master_area"),
            ("Equipment", "master_equipment"),
            ("Metadata Keys", "metadata_keys")
        ];

        // Hierarchy masters only. Add or remove levels here.
        private static readonly List<(string MasterName, string TableKey)> HierarchyMasterTables =
        [
            ("Disciplines", "master_disciplines"),
            ("Sub Categories", "master_sub_categories"),
            ("Component Types", "master_component_types"),
            ("Document Types", "master_document_types")
        ];

        private static MasterApiResponseDto MasterResponse(string message, string? tableKey = null, object? data = null)
        {
            return new MasterApiResponseDto
            {
                Message = message,
                TableKey = tableKey,
                Data = data
            };
        }

        public MasterdataController(AppDbContext context)
        {
            _context = context;
        }
                

        [HttpGet("GetHierarchyMasters")]
        public async Task<IActionResult> GetHierarchyMasters()
       {
            try
            {
                var disciplines = await _context.MasterDisciplines
                    .AsNoTracking()
                    .OrderBy(discipline => discipline.Id)
                    .Select(discipline => new KmsDisciplineHierarchyDto
                    {
                        Id = discipline.Id,
                        Name = discipline.Name,
                        SubCategories = discipline.MasterSubCategories
                            .OrderBy(subCategory => subCategory.Name)
                            .Select(subCategory => new KmsSubCategoryHierarchyDto
                            {
                                Id = subCategory.Id,
                                Name = subCategory.Name,
                                ComponentTypes = subCategory.MasterComponentTypes
                                    .OrderBy(componentType => componentType.Name)
                                    .Select(componentType => new KmsComponentTypeHierarchyDto
                                    {
                                        Id = componentType.Id,
                                        Name = componentType.Name,
                                        DocumentTypes = componentType.MasterDocumentTypes
                                            .OrderBy(documentType => documentType.Name)
                                            .Select(documentType => new KmsDocumentTypeHierarchyDto
                                            {
                                                Id = documentType.Id,
                                                Name = documentType.Name
                                            })
                                            .ToList()
                                    })
                                    .ToList()
                            })
                            .ToList()
                    })
                    .ToListAsync();

                return Ok(new KmsMasterHierarchyResponseDto
                {
                    Masters = HierarchyMasterTables
                        .Select((master, index) => new KmsMasterInfoDto
                        {
                            MasterName = master.MasterName,
                            TableKey = master.TableKey,
                            Level = index + 1
                        })
                        .ToList(),
                    Disciplines = disciplines
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Failed to load master hierarchy.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpGet("GetGeneralMasters")]
        public async Task<IActionResult> GetGeneralMasters()
        {
            try
            {
                var response = new KmsMastersResponseDto();

                foreach (var master in GeneralMasterTables)
                {
                    response.Masters.Add(new KmsMasterTableDto
                    {
                        MasterName = master.MasterName,
                        TableKey = master.TableKey,
                        Data = await GetGeneralMasterDataAsync(master.TableKey)
                    });
                }

                return Ok(response);
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Failed to load master data.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpPost("ImportGeneralMasterFile")]
        [RequestSizeLimit(10_485_760)] // 10 MB
        public async Task<IActionResult> ImportGeneralMasterFile(IFormFile file, [FromForm] string tableKey)
        {
            try
            {
                if (file is null || file.Length == 0)
                {
                    return BadRequest(MasterResponse("Excel file is required."));
                }

                var extension = Path.GetExtension(file.FileName)?.ToLowerInvariant();
                if (extension is not (".xlsx" or ".xlsm"))
                {
                    return BadRequest(MasterResponse("Invalid file type. Please upload an .xlsx Excel file."));
                }

                if (string.IsNullOrWhiteSpace(tableKey))
                {
                    return BadRequest(MasterResponse("tableKey is required."));
                }

                var normalizedKey = tableKey.Trim().ToLowerInvariant();
                var masterMeta = GeneralMasterTables.FirstOrDefault(master => master.TableKey == normalizedKey);
                if (masterMeta == default)
                {
                    return BadRequest(MasterResponse($"Invalid tableKey '{tableKey}'."));
                }

                using var stream = new MemoryStream();
                await file.CopyToAsync(stream);
                stream.Position = 0;

                using var workbook = new XLWorkbook(stream);

                // Expected sheet name for this table, e.g. "Plants" for master_plant
                var expectedSheetName = masterMeta.MasterName;

                var matchedSheet = workbook.Worksheets.FirstOrDefault(sheet =>
                    string.Equals(sheet.Name.Trim(), expectedSheetName, StringComparison.OrdinalIgnoreCase));

                if (matchedSheet is null)
                {
                    var foundSheets = string.Join(", ", workbook.Worksheets.Select(sheet => $"'{sheet.Name}'"));
                    //return BadRequest(MasterResponse(
                    //    $"Wrong file. Expected sheet '{expectedSheetName}' for {masterMeta.MasterName} master, " +
                    //    $"but found: {foundSheets}. Please upload the correct master file."));
                    return BadRequest(MasterResponse(
                       $"Invalid file. Please select a valid file and try again."));
                }

                var headerMap = BuildHeaderMap(matchedSheet);
                string requiredColumn = normalizedKey == "metadata_keys" ? "key name" : "name";
                var normalizedRequired = NormalizeHeader(requiredColumn);

                if (!headerMap.ContainsKey(normalizedRequired))
                {
                    return BadRequest(MasterResponse(
                        $"Sheet '{expectedSheetName}' is missing required column '{(normalizedKey == "metadata_keys" ? "Key Name" : "Name")}'."));
                }

                var inserted = 0;
                var skipped = 0;
                var failed = 0;
                var errors = new List<string>();

                var lastRow = matchedSheet.LastRowUsed()?.RowNumber() ?? 1;

                for (var rowNumber = 2; rowNumber <= lastRow; rowNumber++)
                {
                    var values = ReadRowValues(matchedSheet, headerMap, rowNumber);
                    if (values.Values.All(string.IsNullOrWhiteSpace))
                    {
                        continue;
                    }

                    try
                    {
                        var row = normalizedKey == "metadata_keys"
                            ? new ImportMasterRowDto
                            {
                                KeyName = GetValue(values, "Key Name"),
                                DisplayName = GetValue(values, "Display Name"),
                                ControlType = GetValue(values, "Control Type"),
                                IsActive = ParseBool(GetValue(values, "Is Active")),
                                IsMultiselect = ParseBool(GetValue(values, "Is Multiselect")),
                                IsRequired = ParseBool(GetValue(values, "Is Required")),
                                DisplayOrder = ParseInt(GetValue(values, "Display Order"))
                            }
                            : new ImportMasterRowDto { Name = GetValue(values, "Name") };

                        var created = await ImportSingleRowAsync(normalizedKey, row);
                        if (created) inserted++; else skipped++;
                    }
                    catch (Exception ex)
                    {
                        failed++;
                        errors.Add($"Row {rowNumber}: {ex.Message}");
                    }
                }

                var message = failed > 0
                    ? $"Import completed with errors. Inserted: {inserted}, Skipped: {skipped}, Failed: {failed}."
                    : $"Import completed. Inserted: {inserted}, Skipped: {skipped}.";

                return Ok(MasterResponse(message, normalizedKey, new
                {
                    inserted,
                    skipped,
                    failed,
                    errors = errors.Take(20).ToList()
                }));
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, MasterResponse(
                    "Failed to import master data.",
                    tableKey,
                    ex.InnerException?.Message ?? ex.Message));
            }
        }

        private static bool? ParseBool(string value)
        {
            if (string.IsNullOrWhiteSpace(value)) return null;
            return value.Trim().ToLowerInvariant() is "true" or "1" or "yes";
        }

        private static int? ParseInt(string value)
        {
            return int.TryParse(value?.Trim(), out var result) ? result : null;
        }

        [HttpPost("ImportHierarchyMasters")]
        [RequestSizeLimit(20_971_520)] // 20 MB
        public async Task<IActionResult> ImportHierarchyMasters(IFormFile file)
        {
            try
            {
                if (file is null || file.Length == 0)
                {
                    return BadRequest(MasterResponse("Excel file is required."));
                }

                var extension = Path.GetExtension(file.FileName)?.ToLowerInvariant();
                if (extension is not (".xlsx" or ".xlsm"))
                {
                    return BadRequest(MasterResponse("Invalid file type. Please upload an .xlsx Excel file."));
                }

                using var stream = new MemoryStream();
                await file.CopyToAsync(stream);
                stream.Position = 0;

                using var workbook = new XLWorkbook(stream);
                var requiredSheets = new[]
                {
                    ("Disciplines", new[] { "Name" }),
                    ("Sub Categories", new[] { "Discipline Name", "Name" }),
                    ("Component Types", new[] { "Discipline Name", "Sub Category Name", "Name" }),
                    ("Document Types", new[] { "Discipline Name", "Sub Category Name", "Component Type Name", "Name" })
                };

                foreach (var (sheetName, requiredHeaders) in requiredSheets)
                {
                    if (!workbook.Worksheets.Any(sheet =>
                        string.Equals(sheet.Name.Trim(), sheetName, StringComparison.OrdinalIgnoreCase)))
                    {
                        //return BadRequest(MasterResponse(
                        //    $"Missing required sheet '{sheetName}'. Expected sheets: Disciplines, Sub Categories, Component Types, Document Types."));
                        return BadRequest(MasterResponse(
                            $"Invalid file. Please select a valid file and try again."));
                    }

                    var worksheet = workbook.Worksheets.First(sheet =>
                        string.Equals(sheet.Name.Trim(), sheetName, StringComparison.OrdinalIgnoreCase));
                    var headerMap = BuildHeaderMap(worksheet);
                    var missing = requiredHeaders
                        .Where(header => !headerMap.ContainsKey(NormalizeHeader(header)))
                        .ToList();

                    if (missing.Count > 0)
                    {
                        return BadRequest(MasterResponse(
                            $"Sheet '{sheetName}' is missing required column(s): {string.Join(", ", missing)}."));
                    }
                }

                var inserted = 0;
                var skipped = 0;
                var failed = 0;
                var errors = new List<string>();

                async Task ProcessRows(string sheetName, string tableKey, Func<Dictionary<string, string>, ImportMasterRowDto?> mapRow)
                {
                    var worksheet = workbook.Worksheets.First(sheet =>
                        string.Equals(sheet.Name.Trim(), sheetName, StringComparison.OrdinalIgnoreCase));
                    var headerMap = BuildHeaderMap(worksheet);
                    var lastRow = worksheet.LastRowUsed()?.RowNumber() ?? 1;

                    for (var rowNumber = 2; rowNumber <= lastRow; rowNumber++)
                    {
                        var values = ReadRowValues(worksheet, headerMap, rowNumber);
                        if (values.Values.All(string.IsNullOrWhiteSpace))
                        {
                            continue;
                        }

                        try
                        {
                            var mapped = mapRow(values);
                            if (mapped is null)
                            {
                                failed++;
                                errors.Add($"{sheetName} row {rowNumber}: required values are missing.");
                                continue;
                            }

                            var created = await ImportSingleRowAsync(tableKey, mapped);
                            if (created)
                            {
                                inserted++;
                            }
                            else
                            {
                                skipped++;
                            }
                        }
                        catch (Exception ex)
                        {
                            failed++;
                            errors.Add($"{sheetName} row {rowNumber}: {ex.Message}");
                        }
                    }
                }

                await ProcessRows("Disciplines", "master_disciplines", values =>
                {
                    var name = GetValue(values, "Name");
                    return string.IsNullOrWhiteSpace(name) ? null : new ImportMasterRowDto { Name = name };
                });

                await ProcessRows("Sub Categories", "master_sub_categories", values =>
                {
                    var name = GetValue(values, "Name");
                    var disciplineName = GetValue(values, "Discipline Name");
                    return string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(disciplineName)
                        ? null
                        : new ImportMasterRowDto { Name = name, DisciplineName = disciplineName };
                });

                await ProcessRows("Component Types", "master_component_types", values =>
                {
                    var name = GetValue(values, "Name");
                    var disciplineName = GetValue(values, "Discipline Name");
                    var subCategoryName = GetValue(values, "Sub Category Name");
                    return string.IsNullOrWhiteSpace(name) ||
                           string.IsNullOrWhiteSpace(disciplineName) ||
                           string.IsNullOrWhiteSpace(subCategoryName)
                        ? null
                        : new ImportMasterRowDto
                        {
                            Name = name,
                            DisciplineName = disciplineName,
                            SubCategoryName = subCategoryName
                        };
                });

                await ProcessRows("Document Types", "master_document_types", values =>
                {
                    var name = GetValue(values, "Name");
                    var disciplineName = GetValue(values, "Discipline Name");
                    var subCategoryName = GetValue(values, "Sub Category Name");
                    var componentTypeName = GetValue(values, "Component Type Name");
                    return string.IsNullOrWhiteSpace(name) ||
                           string.IsNullOrWhiteSpace(disciplineName) ||
                           string.IsNullOrWhiteSpace(subCategoryName) ||
                           string.IsNullOrWhiteSpace(componentTypeName)
                        ? null
                        : new ImportMasterRowDto
                        {
                            Name = name,
                            DisciplineName = disciplineName,
                            SubCategoryName = subCategoryName,
                            ComponentTypeName = componentTypeName
                        };
                });

                var message = failed > 0
                    ? $"Hierarchy import completed with errors. Inserted: {inserted}, Skipped: {skipped}, Failed: {failed}."
                    : $"Hierarchy import completed. Inserted: {inserted}, Skipped: {skipped}.";

                return Ok(MasterResponse(message, "hierarchy_masters", new
                {
                    inserted,
                    skipped,
                    failed,
                    errors = errors.Take(30).ToList()
                }));
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, MasterResponse(
                    "Failed to import hierarchy masters.",
                    "hierarchy_masters",
                    ex.InnerException?.Message ?? ex.Message));
            }
        }

        private static Dictionary<string, int> BuildHeaderMap(IXLWorksheet worksheet)
        {
            var map = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            var lastColumn = worksheet.LastColumnUsed()?.ColumnNumber() ?? 0;

            for (var col = 1; col <= lastColumn; col++)
            {
                var header = worksheet.Cell(1, col).GetString()?.Trim() ?? string.Empty;
                if (string.IsNullOrWhiteSpace(header))
                {
                    continue;
                }

                map[NormalizeHeader(header)] = col;
            }

            return map;
        }

        private static Dictionary<string, string> ReadRowValues(
            IXLWorksheet worksheet,
            Dictionary<string, int> headerMap,
            int rowNumber)
        {
            var values = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            foreach (var item in headerMap)
            {
                values[item.Key] = worksheet.Cell(rowNumber, item.Value).GetString()?.Trim() ?? string.Empty;
            }

            return values;
        }

        private static string GetValue(Dictionary<string, string> values, string header)
        {
            return values.TryGetValue(NormalizeHeader(header), out var value) ? value.Trim() : string.Empty;
        }

        private static string NormalizeHeader(string header)
        {
            return header.Trim().ToLowerInvariant().Replace(" ", string.Empty);
        }

        [HttpPost("SaveGeneralMaster")]
        public async Task<IActionResult> SaveGeneralMaster([FromBody] SaveGeneralMasterRequestDto request)
        {
            string? tableKey = null;

            try
            {
                if (string.IsNullOrWhiteSpace(request.TableKey))
                {
                    return BadRequest(MasterResponse("tableKey is required."));
                }

                tableKey = request.TableKey.Trim().ToLowerInvariant();

                if (!GeneralMasterTables.Any(master => master.TableKey == tableKey))
                {
                    return BadRequest(MasterResponse($"Invalid tableKey '{request.TableKey}'.", tableKey));
                }

                object savedRecord;

                if (tableKey == "metadata_keys")
                {
                    var validationError = ValidateMetadataKeyRequest(request, tableKey);
                    if (validationError is not null)
                    {
                        return BadRequest(validationError);
                    }

                    var keyName = request.KeyName!.Trim();
                    var displayName = request.KeyName!.Trim();

                    if (await _context.MetadataKeys.AnyAsync(item => item.KeyName == keyName))
                    {
                        return Conflict(MasterResponse($"Metadata key '{keyName}' already exists.", tableKey));
                    }

                    //if (await _context.MetadataKeys.AnyAsync(item => item.DisplayOrder == request.DisplayOrder))
                    //{
                    //    return Conflict(MasterResponse($"Display order '{request.DisplayOrder}' is already used.", tableKey));
                    //}

                    var metadataKey = new MetadataKey
                    {
                        KeyName = keyName,
                        DisplayName = displayName,
                        //DisplayOrder = request.DisplayOrder,
                        IsActive = request.IsActive ?? true,
                        IsMultiselect = request.IsMultiselect ?? false,
                        ControlType = string.IsNullOrWhiteSpace(request.ControlType) ? "TEXT" : request.ControlType.Trim()
                    };

                    _context.MetadataKeys.Add(metadataKey);
                    await _context.SaveChangesAsync();
                    savedRecord = MapMetadataKeyRecord(metadataKey);
                }
                else
                {
                    if (string.IsNullOrWhiteSpace(request.Name))
                    {
                        return BadRequest(MasterResponse("name is required.", tableKey));
                    }

                    var name = request.Name.Trim();
                    savedRecord = await CreateNameBasedGeneralMasterAsync(tableKey, name);
                }

                return Ok(MasterResponse("General master saved successfully.", tableKey, savedRecord));
            }
            catch (InvalidOperationException ex)
            {
                return Conflict(MasterResponse(ex.Message, tableKey));
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(MasterResponse(
                    "Failed to save general master.",
                    tableKey,
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, MasterResponse(
                    "Failed to save general master.",
                    tableKey,
                    ex.InnerException?.Message ?? ex.Message));
            }
        }

        [HttpPut("UpdateGeneralMaster/{id:int}")]
        public async Task<IActionResult> UpdateGeneralMaster(int id, [FromBody] SaveGeneralMasterRequestDto request)
        {
            string? tableKey = null;

            try
            {
                if (request.Id.HasValue && request.Id.Value != id)
                {
                    return BadRequest(MasterResponse("Route id does not match request id."));
                }

                if (string.IsNullOrWhiteSpace(request.TableKey))
                {
                    return BadRequest(MasterResponse("tableKey is required."));
                }

                tableKey = request.TableKey.Trim().ToLowerInvariant();

                if (!GeneralMasterTables.Any(master => master.TableKey == tableKey))
                {
                    return BadRequest(MasterResponse($"Invalid tableKey '{request.TableKey}'.", tableKey));
                }

                object updatedRecord;

                if (tableKey == "metadata_keys")
                {
                    var validationError = ValidateMetadataKeyRequest(request, tableKey);
                    if (validationError is not null)
                    {
                        return BadRequest(validationError);
                    }

                    var metadataKey = await _context.MetadataKeys.FindAsync(id);
                    if (metadataKey is null)
                    {
                        return NotFound(MasterResponse($"Metadata key with id {id} not found.", tableKey));
                    }

                    var keyName = request.KeyName!.Trim();
                    var displayName = request.KeyName!.Trim();

                    if (await _context.MetadataKeys.AnyAsync(item => item.Id != id && item.KeyName == keyName))
                    {
                        return Conflict(MasterResponse($"Metadata key '{keyName}' already exists.", tableKey));
                    }

                    //if (await _context.MetadataKeys.AnyAsync(item => item.Id != id && item.DisplayOrder == request.DisplayOrder))
                    //{
                    //    return Conflict(MasterResponse($"Display order '{request.DisplayOrder}' is already used.", tableKey));
                    //}

                    metadataKey.KeyName = keyName;
                    metadataKey.DisplayName = displayName;
                    metadataKey.DisplayOrder = request.DisplayOrder;
                    metadataKey.IsActive = request.IsActive ?? true;
                    metadataKey.IsMultiselect = request.IsMultiselect ?? false;
                    metadataKey.ControlType = string.IsNullOrWhiteSpace(request.ControlType) ? null : request.ControlType.Trim();

                    await _context.SaveChangesAsync();
                    updatedRecord = MapMetadataKeyRecord(metadataKey);
                }
                else
                {
                    if (string.IsNullOrWhiteSpace(request.Name))
                    {
                        return BadRequest(MasterResponse("name is required.", tableKey));
                    }

                    var name = request.Name.Trim();
                    updatedRecord = await UpdateNameBasedGeneralMasterAsync(tableKey, id, name);
                }

                return Ok(MasterResponse("General master updated successfully.", tableKey, updatedRecord));
            }
            catch (InvalidOperationException ex)
            {
                return ex.Message.Contains("not found", StringComparison.OrdinalIgnoreCase)
                    ? NotFound(MasterResponse(ex.Message, tableKey))
                    : Conflict(MasterResponse(ex.Message, tableKey));
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(MasterResponse(
                    "Failed to update general master.",
                    tableKey,
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, MasterResponse(
                    "Failed to update general master.",
                    tableKey,
                    ex.InnerException?.Message ?? ex.Message));
            }
        }

        [HttpDelete("DeleteGeneralMaster/{id:int}")]
        public async Task<IActionResult> DeleteGeneralMaster(int id, [FromQuery] string tableKey)
        {
            string? normalizedTableKey = null;

            try
            {
                if (string.IsNullOrWhiteSpace(tableKey))
                {
                    return BadRequest(MasterResponse("tableKey is required."));
                }

                normalizedTableKey = tableKey.Trim().ToLowerInvariant();

                if (!GeneralMasterTables.Any(master => master.TableKey == normalizedTableKey))
                {
                    return BadRequest(MasterResponse($"Invalid tableKey '{tableKey}'.", normalizedTableKey));
                }

                object deletedRecord;

                if (normalizedTableKey == "metadata_keys")
                {
                    var metadataKey = await _context.MetadataKeys.FindAsync(id);
                    if (metadataKey is null)
                    {
                        return NotFound(MasterResponse($"Metadata key with id {id} not found.", normalizedTableKey));
                    }

                    var relatedMetadata = await _context.DocumentMetadata
                        .Where(item => item.MetadataKeyId == id)
                        .ToListAsync();

                    if (relatedMetadata.Count > 0)
                    {
                        _context.DocumentMetadata.RemoveRange(relatedMetadata);
                    }

                    _context.MetadataKeys.Remove(metadataKey);
                    await _context.SaveChangesAsync();
                    deletedRecord = new
                    {
                        metadataKey.Id,
                        metadataKey.KeyName,
                        // metadataKey.DisplayName,
                        // metadataKey.DisplayOrder,
                        // metadataKey.IsActive,
                        // metadataKey.ControlType,
                        // metadataKey.IsMultiselect,
                        deletedMetadataCount = relatedMetadata.Count
                    };
                }
                else
                {
                    deletedRecord = await DeleteNameBasedGeneralMasterAsync(normalizedTableKey, id);
                }

                return Ok(MasterResponse("General master deleted successfully.", normalizedTableKey, deletedRecord));
            }
            catch (InvalidOperationException ex)
            {
                return NotFound(MasterResponse(ex.Message, normalizedTableKey));
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(MasterResponse(
                    "Failed to delete general master.",
                    normalizedTableKey,
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, MasterResponse(
                    "Failed to delete general master.",
                    normalizedTableKey,
                    ex.InnerException?.Message ?? ex.Message));
            }
        }

        [HttpPost("SaveHierarchyMaster")]
        public async Task<IActionResult> SaveHierarchyMaster([FromBody] SaveHierarchyMasterRequestDto request)
        {
            string? tableKey = null;

            try
            {
                if (string.IsNullOrWhiteSpace(request.TableKey))
                {
                    return BadRequest(MasterResponse("tableKey is required."));
                }

                if (string.IsNullOrWhiteSpace(request.Name))
                {
                    return BadRequest(MasterResponse("name is required.", request.TableKey.Trim().ToLowerInvariant()));
                }

                var name = request.Name.Trim();
                tableKey = request.TableKey.Trim().ToLowerInvariant();

                if (!HierarchyMasterTables.Any(master => master.TableKey == tableKey))
                {
                    return BadRequest(MasterResponse($"Invalid tableKey '{request.TableKey}'.", tableKey));
                }

                object savedRecord;

                switch (tableKey)
                {
                    case "master_disciplines":
                        if (await _context.MasterDisciplines.AnyAsync(item => item.Name == name))
                        {
                            return Conflict(MasterResponse($"Discipline '{name}' already exists.", tableKey));
                        }

                        var discipline = new MasterDiscipline { Name = name };
                        _context.MasterDisciplines.Add(discipline);
                        await _context.SaveChangesAsync();
                        savedRecord = new { discipline.Id, discipline.Name };
                        break;

                    case "master_sub_categories":
                        if (!request.DisciplineId.HasValue)
                        {
                            return BadRequest(MasterResponse("disciplineId is required for master_sub_categories.", tableKey));
                        }

                        if (!await _context.MasterDisciplines.AnyAsync(item => item.Id == request.DisciplineId.Value))
                        {
                            return BadRequest(MasterResponse("Invalid disciplineId.", tableKey));
                        }

                        if (await _context.MasterSubCategories.AnyAsync(item =>
                            item.DisciplineId == request.DisciplineId.Value && item.Name == name))
                        {
                            return Conflict(MasterResponse($"Sub category '{name}' already exists for this discipline.", tableKey));
                        }

                        var subCategory = new MasterSubCategory
                        {
                            Name = name,
                            DisciplineId = request.DisciplineId.Value
                        };
                        _context.MasterSubCategories.Add(subCategory);
                        await _context.SaveChangesAsync();
                        savedRecord = new { subCategory.Id, subCategory.DisciplineId, subCategory.Name };
                        break;

                    case "master_component_types":
                        if (!request.SubCategoryId.HasValue)
                        {
                            return BadRequest(MasterResponse("subCategoryId is required for master_component_types.", tableKey));
                        }

                        if (!await _context.MasterSubCategories.AnyAsync(item => item.Id == request.SubCategoryId.Value))
                        {
                            return BadRequest(MasterResponse("Invalid subCategoryId.", tableKey));
                        }

                        if (await _context.MasterComponentTypes.AnyAsync(item =>
                            item.SubCategoryId == request.SubCategoryId.Value && item.Name == name))
                        {
                            return Conflict(MasterResponse($"Component type '{name}' already exists for this sub category.", tableKey));
                        }

                        var componentType = new MasterComponentType
                        {
                            Name = name,
                            SubCategoryId = request.SubCategoryId.Value
                        };
                        _context.MasterComponentTypes.Add(componentType);
                        await _context.SaveChangesAsync();
                        savedRecord = new { componentType.Id, componentType.SubCategoryId, componentType.Name };
                        break;

                    case "master_document_types":
                        if (!request.ComponentTypeId.HasValue)
                        {
                            return BadRequest(MasterResponse("componentTypeId is required for master_document_types.", tableKey));
                        }

                        if (!await _context.MasterComponentTypes.AnyAsync(item => item.Id == request.ComponentTypeId.Value))
                        {
                            return BadRequest(MasterResponse("Invalid componentTypeId.", tableKey));
                        }

                        if (await _context.MasterDocumentTypes.AnyAsync(item =>
                            item.ComponentTypeId == request.ComponentTypeId.Value && item.Name == name))
                        {
                            return Conflict(MasterResponse($"Document type '{name}' already exists for this component type.", tableKey));
                        }

                        var documentType = new MasterDocumentType
                        {
                            Name = name,
                            ComponentTypeId = request.ComponentTypeId.Value
                        };
                        _context.MasterDocumentTypes.Add(documentType);
                        await _context.SaveChangesAsync();
                        savedRecord = new { documentType.Id, documentType.ComponentTypeId, documentType.Name };
                        break;

                    default:
                        return BadRequest(MasterResponse($"Invalid tableKey '{request.TableKey}'.", tableKey));
                }

                return Ok(MasterResponse("Hierarchy master saved successfully.", tableKey, savedRecord));
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(MasterResponse(
                    "Failed to save hierarchy master.",
                    tableKey,
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, MasterResponse(
                    "Failed to save hierarchy master.",
                    tableKey,
                    ex.InnerException?.Message ?? ex.Message));
            }
        }

        [HttpPut("UpdateHierarchyMaster/{id:int}")]
        public async Task<IActionResult> UpdateHierarchyMaster(int id, [FromBody] SaveHierarchyMasterRequestDto request)
        {
            string? tableKey = null;

            try
            {
                if (request.Id.HasValue && request.Id.Value != id)
                {
                    return BadRequest(MasterResponse("Route id does not match request id."));
                }

                if (string.IsNullOrWhiteSpace(request.TableKey))
                {
                    return BadRequest(MasterResponse("tableKey is required."));
                }

                if (string.IsNullOrWhiteSpace(request.Name))
                {
                    return BadRequest(MasterResponse("name is required.", request.TableKey.Trim().ToLowerInvariant()));
                }

                var name = request.Name.Trim();
                tableKey = request.TableKey.Trim().ToLowerInvariant();

                if (!HierarchyMasterTables.Any(master => master.TableKey == tableKey))
                {
                    return BadRequest(MasterResponse($"Invalid tableKey '{request.TableKey}'.", tableKey));
                }

                object updatedRecord;

                switch (tableKey)
                {
                    case "master_disciplines":
                        var discipline = await _context.MasterDisciplines.FindAsync(id);
                        if (discipline is null)
                        {
                            return NotFound(MasterResponse($"Discipline with id {id} not found.", tableKey));
                        }

                        if (await _context.MasterDisciplines.AnyAsync(item => item.Id != id && item.Name == name))
                        {
                            return Conflict(MasterResponse($"Discipline '{name}' already exists.", tableKey));
                        }

                        discipline.Name = name;
                        await _context.SaveChangesAsync();
                        updatedRecord = new { discipline.Id, discipline.Name };
                        break;

                    case "master_sub_categories":
                        if (!request.DisciplineId.HasValue)
                        {
                            return BadRequest(MasterResponse("disciplineId is required for master_sub_categories.", tableKey));
                        }

                        if (!await _context.MasterDisciplines.AnyAsync(item => item.Id == request.DisciplineId.Value))
                        {
                            return BadRequest(MasterResponse("Invalid disciplineId.", tableKey));
                        }

                        var subCategory = await _context.MasterSubCategories.FindAsync(id);
                        if (subCategory is null)
                        {
                            return NotFound(MasterResponse($"Sub category with id {id} not found.", tableKey));
                        }

                        if (await _context.MasterSubCategories.AnyAsync(item =>
                            item.Id != id &&
                            item.DisciplineId == request.DisciplineId.Value &&
                            item.Name == name))
                        {
                            return Conflict(MasterResponse($"Sub category '{name}' already exists for this discipline.", tableKey));
                        }

                        subCategory.Name = name;
                        subCategory.DisciplineId = request.DisciplineId.Value;
                        await _context.SaveChangesAsync();
                        updatedRecord = new { subCategory.Id, subCategory.DisciplineId, subCategory.Name };
                        break;

                    case "master_component_types":
                        if (!request.SubCategoryId.HasValue)
                        {
                            return BadRequest(MasterResponse("subCategoryId is required for master_component_types.", tableKey));
                        }

                        if (!await _context.MasterSubCategories.AnyAsync(item => item.Id == request.SubCategoryId.Value))
                        {
                            return BadRequest(MasterResponse("Invalid subCategoryId.", tableKey));
                        }

                        var componentType = await _context.MasterComponentTypes.FindAsync(id);
                        if (componentType is null)
                        {
                            return NotFound(MasterResponse($"Component type with id {id} not found.", tableKey));
                        }

                        if (await _context.MasterComponentTypes.AnyAsync(item =>
                            item.Id != id &&
                            item.SubCategoryId == request.SubCategoryId.Value &&
                            item.Name == name))
                        {
                            return Conflict(MasterResponse($"Component type '{name}' already exists for this sub category.", tableKey));
                        }

                        componentType.Name = name;
                        componentType.SubCategoryId = request.SubCategoryId.Value;
                        await _context.SaveChangesAsync();
                        updatedRecord = new { componentType.Id, componentType.SubCategoryId, componentType.Name };
                        break;

                    case "master_document_types":
                        if (!request.ComponentTypeId.HasValue)
                        {
                            return BadRequest(MasterResponse("componentTypeId is required for master_document_types.", tableKey));
                        }

                        if (!await _context.MasterComponentTypes.AnyAsync(item => item.Id == request.ComponentTypeId.Value))
                        {
                            return BadRequest(MasterResponse("Invalid componentTypeId.", tableKey));
                        }

                        var documentType = await _context.MasterDocumentTypes.FindAsync(id);
                        if (documentType is null)
                        {
                            return NotFound(MasterResponse($"Document type with id {id} not found.", tableKey));
                        }

                        if (await _context.MasterDocumentTypes.AnyAsync(item =>
                            item.Id != id &&
                            item.ComponentTypeId == request.ComponentTypeId.Value &&
                            item.Name == name))
                        {
                            return Conflict(MasterResponse($"Document type '{name}' already exists for this component type.", tableKey));
                        }

                        documentType.Name = name;
                        documentType.ComponentTypeId = request.ComponentTypeId.Value;
                        await _context.SaveChangesAsync();
                        updatedRecord = new { documentType.Id, documentType.ComponentTypeId, documentType.Name };
                        break;

                    default:
                        return BadRequest(MasterResponse($"Invalid tableKey '{request.TableKey}'.", tableKey));
                }

                return Ok(MasterResponse("Hierarchy master updated successfully.", tableKey, updatedRecord));
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(MasterResponse(
                    "Failed to update hierarchy master.",
                    tableKey,
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, MasterResponse(
                    "Failed to update hierarchy master.",
                    tableKey,
                    ex.InnerException?.Message ?? ex.Message));
            }
        }

        [HttpDelete("DeleteHierarchyMaster/{id:int}")]
        public async Task<IActionResult> DeleteHierarchyMaster(int id, [FromQuery] string tableKey)
        {
            string? normalizedTableKey = null;

            try
            {
                if (string.IsNullOrWhiteSpace(tableKey))
                {
                    return BadRequest(MasterResponse("tableKey is required."));
                }

                normalizedTableKey = tableKey.Trim().ToLowerInvariant();

                if (!HierarchyMasterTables.Any(master => master.TableKey == normalizedTableKey))
                {
                    return BadRequest(MasterResponse($"Invalid tableKey '{tableKey}'.", normalizedTableKey));
                }

                await using var transaction = await _context.Database.BeginTransactionAsync();

                var deletedCounts = new HierarchyCascadeDeleteCounts();
                object deletedRecord;

                switch (normalizedTableKey)
                {
                    case "master_disciplines":
                        var discipline = await _context.MasterDisciplines.FindAsync(id);
                        if (discipline is null)
                        {
                            return NotFound(MasterResponse($"Discipline with id {id} not found.", normalizedTableKey));
                        }

                        await RemoveSubCategoriesForDisciplineIdsAsync([discipline.Id], deletedCounts);
                        _context.MasterDisciplines.Remove(discipline);
                        deletedCounts.Disciplines = 1;
                        deletedRecord = new { discipline.Id, discipline.Name, deletedCounts };
                        break;

                    case "master_sub_categories":
                        var subCategory = await _context.MasterSubCategories.FindAsync(id);
                        if (subCategory is null)
                        {
                            return NotFound(MasterResponse($"Sub category with id {id} not found.", normalizedTableKey));
                        }

                        await RemoveComponentTypesForSubCategoryIdsAsync([subCategory.Id], deletedCounts);
                        _context.MasterSubCategories.Remove(subCategory);
                        deletedCounts.SubCategories = 1;
                        deletedRecord = new { subCategory.Id, subCategory.DisciplineId, subCategory.Name, deletedCounts };
                        break;

                    case "master_component_types":
                        var componentType = await _context.MasterComponentTypes.FindAsync(id);
                        if (componentType is null)
                        {
                            return NotFound(MasterResponse($"Component type with id {id} not found.", normalizedTableKey));
                        }

                        await RemoveDocumentTypesForComponentTypeIdsAsync([componentType.Id], deletedCounts);
                        _context.MasterComponentTypes.Remove(componentType);
                        deletedCounts.ComponentTypes = 1;
                        deletedRecord = new { componentType.Id, componentType.SubCategoryId, componentType.Name, deletedCounts };
                        break;

                    case "master_document_types":
                        var documentType = await _context.MasterDocumentTypes.FindAsync(id);
                        if (documentType is null)
                        {
                            return NotFound(MasterResponse($"Document type with id {id} not found.", normalizedTableKey));
                        }

                        await RemoveDocumentsForDocumentTypeIdsAsync([documentType.Id], deletedCounts);
                        _context.MasterDocumentTypes.Remove(documentType);
                        deletedCounts.DocumentTypes = 1;
                        deletedRecord = new { documentType.Id, documentType.ComponentTypeId, documentType.Name, deletedCounts };
                        break;

                    default:
                        return BadRequest(MasterResponse($"Invalid tableKey '{tableKey}'.", normalizedTableKey));
                }

                await _context.SaveChangesAsync();
                await transaction.CommitAsync();

                return Ok(MasterResponse("Hierarchy master deleted successfully.", normalizedTableKey, deletedRecord));
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(MasterResponse(
                    "Failed to delete hierarchy master.",
                    normalizedTableKey,
                    ex.InnerException?.Message ?? ex.Message));
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, MasterResponse(
                    "Failed to delete hierarchy master.",
                    normalizedTableKey,
                    ex.InnerException?.Message ?? ex.Message));
            }
        }

        private sealed class HierarchyCascadeDeleteCounts
        {
            public int Disciplines { get; set; }

            public int SubCategories { get; set; }

            public int ComponentTypes { get; set; }

            public int DocumentTypes { get; set; }

            public int Documents { get; set; }

            public int DocumentMetadata { get; set; }
        }

        private async Task RemoveDocumentsForDocumentTypeIdsAsync(
            IReadOnlyList<int> documentTypeIds,
            HierarchyCascadeDeleteCounts counts)
        {
            if (documentTypeIds.Count == 0)
            {
                return;
            }

            var documentIds = await _context.Documents
                .Where(document => documentTypeIds.Contains(document.DocumentTypeId))
                .Select(document => document.Id)
                .ToListAsync();

            if (documentIds.Count == 0)
            {
                return;
            }

            var metadata = await _context.DocumentMetadata
                .Where(item => documentIds.Contains(item.DocumentId))
                .ToListAsync();
            counts.DocumentMetadata += metadata.Count;
            _context.DocumentMetadata.RemoveRange(metadata);

            var documents = await _context.Documents
                .Where(document => documentIds.Contains(document.Id))
                .ToListAsync();
            counts.Documents += documents.Count;
            _context.Documents.RemoveRange(documents);
        }

        private async Task RemoveDocumentTypesForComponentTypeIdsAsync(
            IReadOnlyList<int> componentTypeIds,
            HierarchyCascadeDeleteCounts counts)
        {
            if (componentTypeIds.Count == 0)
            {
                return;
            }

            var documentTypeIds = await _context.MasterDocumentTypes
                .Where(item => componentTypeIds.Contains(item.ComponentTypeId))
                .Select(item => item.Id)
                .ToListAsync();

            await RemoveDocumentsForDocumentTypeIdsAsync(documentTypeIds, counts);

            var documentTypes = await _context.MasterDocumentTypes
                .Where(item => documentTypeIds.Contains(item.Id))
                .ToListAsync();
            counts.DocumentTypes += documentTypes.Count;
            _context.MasterDocumentTypes.RemoveRange(documentTypes);
        }

        private async Task RemoveComponentTypesForSubCategoryIdsAsync(
            IReadOnlyList<int> subCategoryIds,
            HierarchyCascadeDeleteCounts counts)
        {
            if (subCategoryIds.Count == 0)
            {
                return;
            }

            var componentTypeIds = await _context.MasterComponentTypes
                .Where(item => subCategoryIds.Contains(item.SubCategoryId))
                .Select(item => item.Id)
                .ToListAsync();

            await RemoveDocumentTypesForComponentTypeIdsAsync(componentTypeIds, counts);

            var componentTypes = await _context.MasterComponentTypes
                .Where(item => componentTypeIds.Contains(item.Id))
                .ToListAsync();
            counts.ComponentTypes += componentTypes.Count;
            _context.MasterComponentTypes.RemoveRange(componentTypes);
        }

        private async Task RemoveSubCategoriesForDisciplineIdsAsync(
            IReadOnlyList<int> disciplineIds,
            HierarchyCascadeDeleteCounts counts)
        {
            if (disciplineIds.Count == 0)
            {
                return;
            }

            var subCategoryIds = await _context.MasterSubCategories
                .Where(item => disciplineIds.Contains(item.DisciplineId))
                .Select(item => item.Id)
                .ToListAsync();

            await RemoveComponentTypesForSubCategoryIdsAsync(subCategoryIds, counts);

            var subCategories = await _context.MasterSubCategories
                .Where(item => subCategoryIds.Contains(item.Id))
                .ToListAsync();
            counts.SubCategories += subCategories.Count;
            _context.MasterSubCategories.RemoveRange(subCategories);
        }

        private static MasterApiResponseDto? ValidateMetadataKeyRequest(SaveGeneralMasterRequestDto request, string tableKey)
        {
            if (string.IsNullOrWhiteSpace(request.KeyName))
            {
                return MasterResponse("keyName is required for metadata_keys.", tableKey);
            }

            //if (string.IsNullOrWhiteSpace(request.DisplayName))
            //{
            //    return MasterResponse("displayName is required for metadata_keys.", tableKey);
            //}

            //if (!request.DisplayOrder.HasValue)
            //{
            //    return MasterResponse("displayOrder is required for metadata_keys.", tableKey);
            //}

            return null;
        }

        private static object MapMetadataKeyRecord(MetadataKey metadataKey)
        {
            return new
            {
                metadataKey.Id,
                metadataKey.KeyName,
                metadataKey.DisplayName,
                metadataKey.DisplayOrder,
                metadataKey.IsActive,
                metadataKey.ControlType,
                metadataKey.IsMultiselect
            };
        }

        private async Task<object> CreateNameBasedGeneralMasterAsync(string tableKey, string name)
        {
            switch (tableKey)
            {
                case "manufacturers":
                    if (await _context.Manufacturers.AnyAsync(item => item.Name == name))
                    {
                        throw new InvalidOperationException($"Manufacturer '{name}' already exists.");
                    }

                    var manufacturer = new Manufacturer { Name = name };
                    _context.Manufacturers.Add(manufacturer);
                    await _context.SaveChangesAsync();
                    return new { manufacturer.Id, manufacturer.Name };

                case "master_plant":
                    if (await _context.MasterPlants.AnyAsync(item => item.Name == name))
                    {
                        throw new InvalidOperationException($"Plant '{name}' already exists.");
                    }

                    var plant = new MasterPlant { Name = name };
                    _context.MasterPlants.Add(plant);
                    await _context.SaveChangesAsync();
                    return new { plant.Id, plant.Name };

                case "master_area":
                    if (await _context.MasterAreas.AnyAsync(item => item.Name == name))
                    {
                        throw new InvalidOperationException($"Area '{name}' already exists.");
                    }

                    var area = new MasterArea { Name = name };
                    _context.MasterAreas.Add(area);
                    await _context.SaveChangesAsync();
                    return new { area.Id, area.Name };

                case "master_equipment":
                    if (await _context.MasterEquipments.AnyAsync(item => item.Name == name))
                    {
                        throw new InvalidOperationException($"Equipment '{name}' already exists.");
                    }

                    var equipment = new MasterEquipment { Name = name };
                    _context.MasterEquipments.Add(equipment);
                    await _context.SaveChangesAsync();
                    return new { equipment.Id, equipment.Name };

                default:
                    throw new InvalidOperationException($"Invalid tableKey '{tableKey}'.");
            }
        }

        private async Task<object> UpdateNameBasedGeneralMasterAsync(string tableKey, int id, string name)
        {
            switch (tableKey)
            {
                case "manufacturers":
                    var manufacturer = await _context.Manufacturers.FindAsync(id);
                    if (manufacturer is null)
                    {
                        throw new InvalidOperationException($"Manufacturer with id {id} not found.");
                    }

                    if (await _context.Manufacturers.AnyAsync(item => item.Id != id && item.Name == name))
                    {
                        throw new InvalidOperationException($"Manufacturer '{name}' already exists.");
                    }

                    manufacturer.Name = name;
                    await _context.SaveChangesAsync();
                    return new { manufacturer.Id, manufacturer.Name };

                case "master_plant":
                    var plant = await _context.MasterPlants.FindAsync(id);
                    if (plant is null)
                    {
                        throw new InvalidOperationException($"Plant with id {id} not found.");
                    }

                    if (await _context.MasterPlants.AnyAsync(item => item.Id != id && item.Name == name))
                    {
                        throw new InvalidOperationException($"Plant '{name}' already exists.");
                    }

                    plant.Name = name;
                    await _context.SaveChangesAsync();
                    return new { plant.Id, plant.Name };

                case "master_area":
                    var area = await _context.MasterAreas.FindAsync(id);
                    if (area is null)
                    {
                        throw new InvalidOperationException($"Area with id {id} not found.");
                    }

                    if (await _context.MasterAreas.AnyAsync(item => item.Id != id && item.Name == name))
                    {
                        throw new InvalidOperationException($"Area '{name}' already exists.");
                    }

                    area.Name = name;
                    await _context.SaveChangesAsync();
                    return new { area.Id, area.Name };

                case "master_equipment":
                    var equipment = await _context.MasterEquipments.FindAsync(id);
                    if (equipment is null)
                    {
                        throw new InvalidOperationException($"Equipment with id {id} not found.");
                    }

                    if (await _context.MasterEquipments.AnyAsync(item => item.Id != id && item.Name == name))
                    {
                        throw new InvalidOperationException($"Equipment '{name}' already exists.");
                    }

                    equipment.Name = name;
                    await _context.SaveChangesAsync();
                    return new { equipment.Id, equipment.Name };

                default:
                    throw new InvalidOperationException($"Invalid tableKey '{tableKey}'.");
            }
        }

        private async Task<object> DeleteNameBasedGeneralMasterAsync(string tableKey, int id)
        {
            switch (tableKey)
            {
                case "manufacturers":
                    var manufacturer = await _context.Manufacturers.FindAsync(id);
                    if (manufacturer is null)
                    {
                        throw new InvalidOperationException($"Manufacturer with id {id} not found.");
                    }

                    _context.Manufacturers.Remove(manufacturer);
                    await _context.SaveChangesAsync();
                    return new { manufacturer.Id, manufacturer.Name };

                case "master_plant":
                    var plant = await _context.MasterPlants.FindAsync(id);
                    if (plant is null)
                    {
                        throw new InvalidOperationException($"Plant with id {id} not found.");
                    }

                    _context.MasterPlants.Remove(plant);
                    await _context.SaveChangesAsync();
                    return new { plant.Id, plant.Name };

                case "master_area":
                    var area = await _context.MasterAreas.FindAsync(id);
                    if (area is null)
                    {
                        throw new InvalidOperationException($"Area with id {id} not found.");
                    }

                    _context.MasterAreas.Remove(area);
                    await _context.SaveChangesAsync();
                    return new { area.Id, area.Name };

                case "master_equipment":
                    var equipment = await _context.MasterEquipments.FindAsync(id);
                    if (equipment is null)
                    {
                        throw new InvalidOperationException($"Equipment with id {id} not found.");
                    }

                    _context.MasterEquipments.Remove(equipment);
                    await _context.SaveChangesAsync();
                    return new { equipment.Id, equipment.Name };

                default:
                    throw new InvalidOperationException($"Invalid tableKey '{tableKey}'.");
            }
        }

        private async Task<object> GetGeneralMasterDataAsync(string tableKey)
        {
            return tableKey switch
            {
                "manufacturers" => await _context.Manufacturers
                    .AsNoTracking()
                    .OrderBy(item => item.Id)
                    .Select(item => new { item.Id, item.Name })
                    .ToListAsync(),

                "master_plant" => await _context.MasterPlants
                    .AsNoTracking()
                    .OrderBy(item => item.Id)
                    .Select(item => new { item.Id, item.Name })
                    .ToListAsync(),

                "master_area" => await _context.MasterAreas
                    .AsNoTracking()
                    .OrderBy(item => item.Id)
                    .Select(item => new { item.Id, item.Name })
                    .ToListAsync(),

                "master_equipment" => await _context.MasterEquipments
                    .AsNoTracking()
                    .OrderBy(item => item.Id)
                    .Select(item => new { item.Id, item.Name })
                    .ToListAsync(),

                "metadata_keys" => await _context.MetadataKeys
                    .AsNoTracking()
                    .OrderBy(item => item.Id)
                    .Select(item => new
                    {
                        item.Id,
                        item.KeyName,
                        item.DisplayName,
                        item.DisplayOrder,
                        item.IsActive,
                        item.ControlType,
                        item.IsMultiselect,
                        item.IsRequired
                    })
                    .ToListAsync(),

                _ => throw new InvalidOperationException($"Master table '{tableKey}' is not configured.")
            };
        }

        private async Task<bool> ImportSingleRowAsync(string tableKey, ImportMasterRowDto row)
        {
            var name = row.Name?.Trim() ?? string.Empty;

            switch (tableKey)
            {
                case "master_disciplines":
                    if (string.IsNullOrWhiteSpace(name)) return false;
                    if (await _context.MasterDisciplines.AnyAsync(item => item.Name == name)) return false;
                    _context.MasterDisciplines.Add(new MasterDiscipline { Name = name });
                    await _context.SaveChangesAsync();
                    return true;

                case "master_sub_categories":
                    if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(row.DisciplineName)) return false;
                    var discipline = await _context.MasterDisciplines
                        .FirstOrDefaultAsync(item => item.Name == row.DisciplineName.Trim());
                    if (discipline is null) throw new InvalidOperationException($"Discipline '{row.DisciplineName}' not found.");
                    if (await _context.MasterSubCategories.AnyAsync(item =>
                        item.DisciplineId == discipline.Id && item.Name == name)) return false;
                    _context.MasterSubCategories.Add(new MasterSubCategory
                    {
                        Name = name,
                        DisciplineId = discipline.Id
                    });
                    await _context.SaveChangesAsync();
                    return true;

                case "master_component_types":
                    if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(row.DisciplineName) || string.IsNullOrWhiteSpace(row.SubCategoryName)) return false;
                    var parentDiscipline = await _context.MasterDisciplines
                        .FirstOrDefaultAsync(item => item.Name == row.DisciplineName.Trim());
                    if (parentDiscipline is null) throw new InvalidOperationException($"Discipline '{row.DisciplineName}' not found.");
                    var parentSubCategory = await _context.MasterSubCategories
                        .FirstOrDefaultAsync(item => item.DisciplineId == parentDiscipline.Id && item.Name == row.SubCategoryName!.Trim());
                    if (parentSubCategory is null) throw new InvalidOperationException($"Sub category '{row.SubCategoryName}' not found under discipline '{row.DisciplineName}'.");
                    if (await _context.MasterComponentTypes.AnyAsync(item =>
                        item.SubCategoryId == parentSubCategory.Id && item.Name == name)) return false;
                    _context.MasterComponentTypes.Add(new MasterComponentType
                    {
                        Name = name,
                        SubCategoryId = parentSubCategory.Id
                    });
                    await _context.SaveChangesAsync();
                    return true;

                case "master_document_types":
                    if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(row.DisciplineName) || string.IsNullOrWhiteSpace(row.SubCategoryName) || string.IsNullOrWhiteSpace(row.ComponentTypeName)) return false;
                    var docDiscipline = await _context.MasterDisciplines
                        .FirstOrDefaultAsync(item => item.Name == row.DisciplineName.Trim());
                    if (docDiscipline is null) throw new InvalidOperationException($"Discipline '{row.DisciplineName}' not found.");
                    var docSubCategory = await _context.MasterSubCategories
                        .FirstOrDefaultAsync(item => item.DisciplineId == docDiscipline.Id && item.Name == row.SubCategoryName!.Trim());
                    if (docSubCategory is null) throw new InvalidOperationException($"Sub category '{row.SubCategoryName}' not found under discipline '{row.DisciplineName}'.");
                    var docComponent = await _context.MasterComponentTypes
                        .FirstOrDefaultAsync(item => item.SubCategoryId == docSubCategory.Id && item.Name == row.ComponentTypeName!.Trim());
                    if (docComponent is null) throw new InvalidOperationException($"Component type '{row.ComponentTypeName}' not found under sub category '{row.SubCategoryName}'.");
                    if (await _context.MasterDocumentTypes.AnyAsync(item =>
                        item.ComponentTypeId == docComponent.Id && item.Name == name)) return false;
                    _context.MasterDocumentTypes.Add(new MasterDocumentType
                    {
                        Name = name,
                        ComponentTypeId = docComponent.Id
                    });
                    await _context.SaveChangesAsync();
                    return true;

                case "metadata_keys":
                    var keyName = row.KeyName?.Trim() ?? string.Empty;
                    if (string.IsNullOrWhiteSpace(keyName)) return false;
                    if (await _context.MetadataKeys.AnyAsync(item => item.KeyName == keyName)) return false;
                    _context.MetadataKeys.Add(new MetadataKey
                    {
                        KeyName = keyName,
                        DisplayName = string.IsNullOrWhiteSpace(row.DisplayName) ? keyName : row.DisplayName.Trim(),
                        DisplayOrder = row.DisplayOrder,
                        IsActive = row.IsActive ?? true,
                        IsMultiselect = row.IsMultiselect ?? false,
                        IsRequired = row.IsRequired ?? false,
                        ControlType = string.IsNullOrWhiteSpace(row.ControlType) ? "TEXT" : row.ControlType.Trim()
                    });
                    await _context.SaveChangesAsync();
                    return true;

                case "manufacturers":
                    if (string.IsNullOrWhiteSpace(name)) return false;
                    if (await _context.Manufacturers.AnyAsync(item => item.Name == name)) return false;
                    _context.Manufacturers.Add(new Manufacturer { Name = name });
                    await _context.SaveChangesAsync();
                    return true;
                case "master_plant":
                    if (string.IsNullOrWhiteSpace(name)) return false;
                    if (await _context.MasterPlants.AnyAsync(item => item.Name == name)) return false;
                    _context.MasterPlants.Add(new MasterPlant { Name = name });
                    await _context.SaveChangesAsync();
                    return true;
                case "master_area":
                    if (string.IsNullOrWhiteSpace(name)) return false;
                    if (await _context.MasterAreas.AnyAsync(item => item.Name == name)) return false;
                    _context.MasterAreas.Add(new MasterArea { Name = name });
                    await _context.SaveChangesAsync();
                    return true;
                case "master_equipment":
                    if (string.IsNullOrWhiteSpace(name)) return false;
                    if (await _context.MasterEquipments.AnyAsync(item => item.Name == name)) return false;
                    _context.MasterEquipments.Add(new MasterEquipment { Name = name });
                    await _context.SaveChangesAsync();
                    return true;
                default:
                    throw new InvalidOperationException($"Invalid tableKey '{tableKey}'.");
            }
        }
    }
}

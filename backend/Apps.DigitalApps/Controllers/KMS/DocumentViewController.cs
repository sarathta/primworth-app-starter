using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NewFramework_Api.Models.Context;
using NewFramework_Api.Models.Dto;
using NewFramework_Api.Models.Entities;
using NewFramework_Api.Services.Interfaces;
using System.Text.Json;

namespace NewFramework_Api.Controllers.KMS
{
    [Route("api/KMS/[controller]")]
    [ApiController]
    public class DocumentViewController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IDocumentStorageService _documentStorageService;

        public DocumentViewController(AppDbContext context, IDocumentStorageService documentStorageService)
        {
            _context = context;
            _documentStorageService = documentStorageService;
        }

        [HttpPut("UpdateDocument/{id:int}")]
        [RequestSizeLimit(52_428_800)]
        public async Task<IActionResult> UpdateDocument(int id, [FromForm] UpdateDocumentFullDto request)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(request.Title))
                {
                    return BadRequest(new { message = "Title is required." });
                }

                var document = await _context.Documents.FindAsync(id);
                if (document is null)
                {
                    return NotFound(new { message = $"Document with id {id} not found." });
                }

                // Update hierarchy if documentTypeId is provided
                if (request.DocumentTypeId > 0)
                {
                    var docTypeExists = await _context.MasterDocumentTypes
                        .AnyAsync(dt => dt.Id == request.DocumentTypeId);
                    if (!docTypeExists)
                    {
                        return BadRequest(new { message = $"Document type with id {request.DocumentTypeId} not found." });
                    }

                    document.DocumentTypeId = request.DocumentTypeId;
                }

                document.Title = request.Title.Trim();
                document.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
                document.VersionNo = string.IsNullOrWhiteSpace(request.Version) ? null : request.Version.Trim();
                document.Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : request.Remarks.Trim();

                // Replace file if uploaded
                if (request.File is { Length: > 0 })
                {
                    var fileName = Path.GetFileName(request.File.FileName).Trim();
                    if (await _context.Documents.AnyAsync(item =>
                        item.Id != id &&
                        item.OriginalFileName.ToLower() == fileName.ToLower()))
                    {
                        return Conflict(new
                        {
                            message = "This file is already uploaded. Please try to upload another file or rename it."
                        });
                    }

                    // Delete old file
                    if (!string.IsNullOrWhiteSpace(document.FileServerpath))
                    {
                        await _documentStorageService.DeleteAsync(document.FileServerpath);
                    }

                    var saved = await _documentStorageService.SaveAsync(request.File);
                    document.OriginalFileName = saved.OriginalName;
                    document.StoredFileName = saved.StoredName;
                    document.FileServerpath = saved.FullPath;
                    document.FileExtension = saved.Extension;
                    document.FileSize = saved.Size.ToString();
                }

                // Update metadata
                if (!string.IsNullOrWhiteSpace(request.Metadata))
                {
                    List<CreateDocumentMetadataDto>? metadataItems = null;
                    try
                    {
                        metadataItems = System.Text.Json.JsonSerializer.Deserialize<List<CreateDocumentMetadataDto>>(
                            request.Metadata,
                            new System.Text.Json.JsonSerializerOptions { PropertyNameCaseInsensitive = true });
                    }
                    catch { /* ignore malformed metadata */ }

                    if (metadataItems is { Count: > 0 })
                    {
                        foreach (var item in metadataItems.Where(m => m.MetadataKeyId > 0))
                        {
                            var values = ResolveMetadataValues(item);

                            var existing = await _context.DocumentMetadata
                                .Where(m => m.DocumentId == id && m.MetadataKeyId == item.MetadataKeyId)
                                .ToListAsync();

                            if (existing.Count > 0)
                            {
                                _context.DocumentMetadata.RemoveRange(existing);
                            }

                            foreach (var value in values)
                            {
                                _context.DocumentMetadata.Add(new DocumentMetadatum
                                {
                                    DocumentId = id,
                                    MetadataKeyId = item.MetadataKeyId,
                                    MetadataValue = value
                                });
                            }
                        }
                    }
                }

                await _context.SaveChangesAsync();

                return Ok(new
                {
                    message = "Document updated successfully.",
                    data = new
                    {
                        document.Id,
                        document.Title,
                        document.DocumentTypeId,
                        document.OriginalFileName,
                        document.FileServerpath
                    }
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Failed to update document.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpDelete("DeleteDocument/{id:int}")]
        public async Task<IActionResult> DeleteDocument(int id)
        {
            try
            {
                var document = await _context.Documents.FindAsync(id);
                if (document is null)
                {
                    return NotFound(new { message = $"Document with id {id} not found." });
                }

                var metadataRows = await _context.DocumentMetadata
                    .Where(item => item.DocumentId == id)
                    .ToListAsync();

                if (metadataRows.Count > 0)
                {
                    _context.DocumentMetadata.RemoveRange(metadataRows);
                }

                var deletedData = new
                {
                    document.Id,
                    document.Title,
                    document.OriginalFileName,
                    document.StoredFileName,
                    deletedMetadataCount = metadataRows.Count
                };

                _context.Documents.Remove(document);
                await _context.SaveChangesAsync();

                var storagePath = string.IsNullOrWhiteSpace(document.FileServerpath)
                    ? document.StoredFileName ?? string.Empty
                    : document.FileServerpath;
                await _documentStorageService.DeleteAsync(storagePath);

                return Ok(new
                {
                    message = "Document deleted successfully.",
                    data = deletedData
                });
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new
                {
                    message = "Failed to delete document.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Failed to delete document.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpGet("GetDocument/{id:int}")]
        public async Task<IActionResult> GetDocument(int id)
        {
            try
            {
                var document = await _context.Documents
                    .AsNoTracking()
                    .Where(item => item.Id == id)
                    .Select(item => new
                    {
                        item.OriginalFileName,
                        item.StoredFileName,
                        item.FileServerpath
                    })
                    .FirstOrDefaultAsync();

                if (document is null)
                {
                    return NotFound(new { message = $"Document with id {id} not found." });
                }

                var storagePath = string.IsNullOrWhiteSpace(document.FileServerpath)
                    ? document.StoredFileName ?? string.Empty
                    : document.FileServerpath;
                var storedFileName = Path.GetFileName(storagePath);
                var content = await _documentStorageService.ReadAsync(storagePath);

                if (content is null)
                {
                    return NotFound(new
                    {
                        message = $"File for document id {id} was not found in document storage."
                    });
                }

                var downloadFileName = string.IsNullOrWhiteSpace(document.OriginalFileName)
                    ? storedFileName
                    : Path.GetFileName(document.OriginalFileName);

                return File(
                    content.Content,
                    content.ContentType,
                    downloadFileName,
                    enableRangeProcessing: true);
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Failed to get document.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpGet("GetHierarchyDocumentsCount")]
        public async Task<IActionResult> GetHierarchyDocumentsCount()
        {
            try
            {
                var hierarchy = await _context.MasterDisciplines
                    .AsNoTracking()
                    .OrderBy(d => d.Name)
                    .Select(d => new HierarchyDocumentCountDto
                    {
                        Id = d.Id,
                        Name = d.Name,
                        Type = "Discipline",

                        DocumentCount = d.MasterSubCategories
                            .SelectMany(sc => sc.MasterComponentTypes)
                            .SelectMany(ct => ct.MasterDocumentTypes)
                            .SelectMany(dt => dt.Documents)
                            .Count(),

                        Children = d.MasterSubCategories
                            .OrderBy(sc => sc.Name)
                            .Select(sc => new HierarchyDocumentCountDto
                            {
                                Id = sc.Id,
                                Name = sc.Name,
                                Type = "SubCategory",

                                DocumentCount = sc.MasterComponentTypes
                                    .SelectMany(ct => ct.MasterDocumentTypes)
                                    .SelectMany(dt => dt.Documents)
                                    .Count(),

                                Children = sc.MasterComponentTypes
                                    .OrderBy(ct => ct.Name)
                                    .Select(ct => new HierarchyDocumentCountDto
                                    {
                                        Id = ct.Id,
                                        Name = ct.Name,
                                        Type = "ComponentType",

                                        DocumentCount = ct.MasterDocumentTypes
                                            .SelectMany(dt => dt.Documents)
                                            .Count(),

                                        Children = ct.MasterDocumentTypes
                                            .OrderBy(dt => dt.Name)
                                            .Select(dt => new HierarchyDocumentCountDto
                                            {
                                                Id = dt.Id,
                                                Name = dt.Name,
                                                Type = "DocumentType",

                                                DocumentCount = dt.Documents.Count(),

                                                Children = new List<HierarchyDocumentCountDto>()
                                            })
                                            .ToList()
                                    })
                                    .ToList()
                            })
                            .ToList()
                    })
                    .ToListAsync();

                return Ok(hierarchy);
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Failed to load hierarchy.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpGet("GetDocumentsByHierarchy")]
        public async Task<IActionResult> GetDocumentsByHierarchy([FromQuery] int id, [FromQuery] string type)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(type))
                {
                    return BadRequest(new { message = "type is required." });
                }

                var query =
                    from doc in _context.Documents.AsNoTracking()
                    join dt in _context.MasterDocumentTypes.AsNoTracking()
                        on doc.DocumentTypeId equals dt.Id
                    join ct in _context.MasterComponentTypes.AsNoTracking()
                        on dt.ComponentTypeId equals ct.Id
                    join sc in _context.MasterSubCategories.AsNoTracking()
                        on ct.SubCategoryId equals sc.Id
                    join dp in _context.MasterDisciplines.AsNoTracking()
                        on sc.DisciplineId equals dp.Id
                    select new
                    {
                        Document = doc,
                        DocumentType = dt,
                        ComponentType = ct,
                        SubCategory = sc,
                        Discipline = dp
                    };

                switch (type.Trim().ToLowerInvariant())
                {
                    case "all":
                        break;
                    case "discipline":
                        query = query.Where(x => x.Discipline.Id == id);
                        break;

                    case "subcategory":
                        query = query.Where(x => x.SubCategory.Id == id);
                        break;

                    case "componenttype":
                        query = query.Where(x => x.ComponentType.Id == id);
                        break;

                    case "documenttype":
                        query = query.Where(x => x.DocumentType.Id == id);
                        break;

                    default:
                        return BadRequest(new { message = "Invalid hierarchy type." });
                }

                var documents = await query
                    .OrderByDescending(x => x.Document.UploadedOn)
                    .Select(x => new
                    {
                        x.Document.Id,
                        //x.Document.DocumentNumber,
                        x.Document.Title,
                        Discipline = x.Discipline.Name,
                        SubCategory = x.SubCategory.Name,
                        ComponentType = x.ComponentType.Name,
                        DocumentType = x.DocumentType.Name,
                        Version = x.Document.VersionNo,
                        x.Document.UploadedOn,
                        x.Document.OriginalFileName,
                        x.Document.StoredFileName,
                        x.Document.FileExtension,
                        x.Document.FileSize,
                        x.Document.FileServerpath,
                        x.Document.Description,
                        x.Document.Remarks
                    })
                    .ToListAsync();

                var documentCount = await _context.Documents.CountAsync();

                if (documents.Count == 0)
                {
                    return Ok(new
                    {
                        result = Array.Empty<object>(),
                        documentCount
                    });
                }

                var documentIds = documents.Select(item => item.Id).ToList();

                var metadataRows = await (
                    from meta in _context.DocumentMetadata.AsNoTracking()
                    join key in _context.MetadataKeys.AsNoTracking()
                        on meta.MetadataKeyId equals key.Id
                    where documentIds.Contains(meta.DocumentId)
                    orderby key.DisplayOrder, key.KeyName, meta.Id
                    select new
                    {
                        meta.DocumentId,
                        key.KeyName,
                        key.DisplayName,
                        meta.MetadataValue
                    })
                    .ToListAsync();

                var metadataByDocument = metadataRows
                    .GroupBy(item => item.DocumentId)
                    .ToDictionary(
                        group => group.Key,
                        group => group
                            .GroupBy(item => item.KeyName)
                            .ToDictionary(
                                keyGroup => keyGroup.Key,
                                keyGroup => string.Join(", ",
                                    keyGroup
                                        .Select(item => item.MetadataValue)
                                        .Where(value => !string.IsNullOrWhiteSpace(value))
                                        .Distinct(StringComparer.OrdinalIgnoreCase)),
                                StringComparer.OrdinalIgnoreCase));

                var result = documents.Select(document =>
                {
                    var row = new Dictionary<string, object?>(StringComparer.OrdinalIgnoreCase)
                    {
                        ["documentId"] = document.Id,
                      //["documentNumber"] = document.DocumentNumber,
                        ["title"] = document.Title,
                        ["discipline"] = document.Discipline,
                        ["subCategory"] = document.SubCategory,
                        ["componentType"] = document.ComponentType,
                        ["documentType"] = document.DocumentType,
                        ["version"] = document.Version,
                        ["uploadedOn"] = document.UploadedOn?.ToString("dd-MMM-yyyy", System.Globalization.CultureInfo.InvariantCulture),
                        ["originalFileName"] = document.OriginalFileName,
                        ["storedFileName"] = document.StoredFileName,
                        ["fileExtension"] = document.FileExtension,
                        ["fileSize"] = document.FileSize,
                        ["fileServerpath"] = document.FileServerpath,
                        ["description"] = document.Description,
                        ["remarks"] = document.Remarks
                    };

                    if (metadataByDocument.TryGetValue(document.Id, out var metadata))
                    {
                        foreach (var item in metadata)
                        {
                            var propertyName = ToCamelCase(item.Key);
                            row[propertyName] = string.IsNullOrWhiteSpace(item.Value) ? null : item.Value;
                        }
                    }

                    return row;
                }).ToList();

                return Ok(new
                {
                    result,
                    documentCount
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Failed to load documents.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        [HttpPost("ImportDocuments")]
        public async Task<IActionResult> ImportDocuments([FromBody] ImportDocumentsRequestDto request)
        {
            try
            {
                var rows = request?.Rows ?? [];
                if (rows.Count == 0)
                {
                    return BadRequest(new { message = "rows are required." });
                }

                var metadataKeys = await _context.MetadataKeys
                    .AsNoTracking()
                    .ToListAsync();
                var metadataKeyByName = metadataKeys
                    .GroupBy(item => item.KeyName, StringComparer.OrdinalIgnoreCase)
                    .ToDictionary(group => group.Key, group => group.First(), StringComparer.OrdinalIgnoreCase);

                var inserted = 0;
                var skipped = 0;
                var failed = 0;
                var errors = new List<string>();

                foreach (var row in rows)
                {
                    try
                    {
                        var created = await ImportDocumentRowAsync(row, metadataKeyByName);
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
                        errors.Add(ex.Message);
                    }
                }

                var message = failed > 0
                    ? $"Import completed with errors. Inserted: {inserted}, Skipped: {skipped}, Failed: {failed}."
                    : $"Import completed. Inserted: {inserted}, Skipped: {skipped}.";

                return Ok(new
                {
                    message,
                    data = new
                    {
                        inserted,
                        skipped,
                        failed,
                        errors = errors.Take(20).ToList()
                    }
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Failed to import documents.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        private async Task<bool> ImportDocumentRowAsync(
            ImportDocumentRowDto row,
            Dictionary<string, MetadataKey> metadataKeyByName)
        {
            var title = row.Title?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(title))
            {
                throw new InvalidOperationException("Title is required.");
            }

            if (string.IsNullOrWhiteSpace(row.Discipline) ||
                string.IsNullOrWhiteSpace(row.SubCategory) ||
                string.IsNullOrWhiteSpace(row.ComponentType) ||
                string.IsNullOrWhiteSpace(row.DocumentType))
            {
                throw new InvalidOperationException($"Hierarchy names are required for '{title}'.");
            }

            var documentTypeId = await ResolveDocumentTypeIdAsync(
                row.Discipline.Trim(),
                row.SubCategory.Trim(),
                row.ComponentType.Trim(),
                row.DocumentType.Trim());

            var originalFileName = string.IsNullOrWhiteSpace(row.OriginalFileName)
                ? $"{title.Replace(' ', '_')}_{Guid.NewGuid():N}.bin"
                : row.OriginalFileName.Trim();

            if (await _context.Documents.AnyAsync(item =>
                item.OriginalFileName.ToLower() == originalFileName.ToLower()))
            {
                return false;
            }

            var (storedName, filePath, extension, size) = ResolveImportFileInfo(row, originalFileName);

            await using var transaction = await _context.Database.BeginTransactionAsync();

            var document = new Document
            {
                Title = title,
                Description = string.IsNullOrWhiteSpace(row.Description) ? null : row.Description.Trim(),
                DocumentTypeId = documentTypeId,
                OriginalFileName = originalFileName,
                StoredFileName = storedName,
                FileExtension = extension,
                FileSize = size,
                FileServerpath = filePath,
                VersionNo = string.IsNullOrWhiteSpace(row.Version) ? null : row.Version.Trim(),
                Status = "ACTIVE",
                UploadedOn = DateTime.Now,
                Remarks = string.IsNullOrWhiteSpace(row.Remarks) ? null : row.Remarks.Trim()
            };

            _context.Documents.Add(document);
            await _context.SaveChangesAsync();

            var metadataRows = BuildImportMetadataRows(document.Id, row.Metadata, metadataKeyByName);
            if (metadataRows.Count > 0)
            {
                _context.DocumentMetadata.AddRange(metadataRows);
                await _context.SaveChangesAsync();
            }

            await transaction.CommitAsync();
            return true;
        }

        private async Task<int> ResolveDocumentTypeIdAsync(
            string disciplineName,
            string subCategoryName,
            string componentTypeName,
            string documentTypeName)
        {
            var discipline = await _context.MasterDisciplines
                .AsNoTracking()
                .FirstOrDefaultAsync(item => item.Name == disciplineName);
            if (discipline is null)
            {
                throw new InvalidOperationException($"Discipline '{disciplineName}' not found.");
            }

            var subCategory = await _context.MasterSubCategories
                .AsNoTracking()
                .FirstOrDefaultAsync(item => item.DisciplineId == discipline.Id && item.Name == subCategoryName);
            if (subCategory is null)
            {
                throw new InvalidOperationException($"Sub category '{subCategoryName}' not found under '{disciplineName}'.");
            }

            var componentType = await _context.MasterComponentTypes
                .AsNoTracking()
                .FirstOrDefaultAsync(item => item.SubCategoryId == subCategory.Id && item.Name == componentTypeName);
            if (componentType is null)
            {
                throw new InvalidOperationException($"Component type '{componentTypeName}' not found under '{subCategoryName}'.");
            }

            var documentType = await _context.MasterDocumentTypes
                .AsNoTracking()
                .FirstOrDefaultAsync(item => item.ComponentTypeId == componentType.Id && item.Name == documentTypeName);
            if (documentType is null)
            {
                throw new InvalidOperationException($"Document type '{documentTypeName}' not found under '{componentTypeName}'.");
            }

            return documentType.Id;
        }

        private (string StoredName, string FilePath, string? Extension, string? Size) ResolveImportFileInfo(
            ImportDocumentRowDto row,
            string originalFileName)
        {
            var extension = string.IsNullOrWhiteSpace(row.FileExtension)
                ? Path.GetExtension(originalFileName)?.TrimStart('.')
                : row.FileExtension.Trim().TrimStart('.');
            var size = string.IsNullOrWhiteSpace(row.FileSize) ? null : row.FileSize.Trim();

            if (!string.IsNullOrWhiteSpace(row.FileServerpath))
            {
                var storagePath = row.FileServerpath.Trim();
                return (
                    Path.GetFileName(storagePath),
                    storagePath,
                    extension,
                    size
                );
            }

            // Metadata restore without physical file: keep placeholders so row can be inserted.
            return (originalFileName, "PENDING", extension, size);
        }

        private static List<DocumentMetadatum> BuildImportMetadataRows(
            int documentId,
            Dictionary<string, string?>? metadata,
            Dictionary<string, MetadataKey> metadataKeyByName)
        {
            var rows = new List<DocumentMetadatum>();
            if (metadata is null || metadata.Count == 0)
            {
                return rows;
            }

            foreach (var item in metadata)
            {
                if (string.IsNullOrWhiteSpace(item.Key) || string.IsNullOrWhiteSpace(item.Value))
                {
                    continue;
                }

                if (!metadataKeyByName.TryGetValue(item.Key.Trim(), out var metadataKey))
                {
                    continue;
                }

                var controlType = (metadataKey.ControlType ?? "TEXT").Trim().ToUpperInvariant();
                var isMulti =
                    (controlType is "DROPDOWN" or "TAGS" or "TAG") ||
                    metadataKey.IsMultiselect == true;

                var values = isMulti
                    ? item.Value.Split(new[] { ',', ';' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                    : new[] { item.Value.Trim() };

                foreach (var value in values.Where(v => !string.IsNullOrWhiteSpace(v)).Distinct(StringComparer.OrdinalIgnoreCase))
                {
                    rows.Add(new DocumentMetadatum
                    {
                        DocumentId = documentId,
                        MetadataKeyId = metadataKey.Id,
                        MetadataValue = value
                    });
                }
            }

            return rows;
        }

        private static string ToCamelCase(string value)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                return value;
            }

            var cleaned = value.Replace(" ", string.Empty);
            if (cleaned.Length == 1)
            {
                return cleaned.ToLowerInvariant();
            }

            return char.ToLowerInvariant(cleaned[0]) + cleaned[1..];
        }

        private static List<string> ResolveMetadataValues(CreateDocumentMetadataDto item)
        {
            var isDropdown = string.Equals(item.ControlType, "DROPDOWN", StringComparison.OrdinalIgnoreCase);
            var isTags = string.Equals(item.ControlType, "TAGS", StringComparison.OrdinalIgnoreCase);
            var isMultiValue = isDropdown || isTags || item.IsMultiselect;

            if (isMultiValue && item.DisplayValues.Count > 0)
            {
                return item.DisplayValues
                    .Where(v => !string.IsNullOrWhiteSpace(v))
                    .Select(v => v.Trim())
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();
            }

            if (isMultiValue && item.Values.Count > 0)
            {
                return item.Values
                    .Select(ConvertJsonElementToString)
                    .Where(v => !string.IsNullOrWhiteSpace(v))
                    .Select(v => v!.Trim())
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();
            }

            if (isTags && item.Value.HasValue)
            {
                var raw = ConvertJsonElementToString(item.Value.Value);
                if (!string.IsNullOrWhiteSpace(raw))
                {
                    return raw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                        .Where(v => !string.IsNullOrWhiteSpace(v))
                        .Distinct(StringComparer.OrdinalIgnoreCase)
                        .ToList();
                }
            }

            if (item.Value.HasValue)
            {
                var single = ConvertJsonElementToString(item.Value.Value);
                if (!string.IsNullOrWhiteSpace(single))
                {
                    return [single.Trim()];
                }
            }

            return item.DisplayValues
                .Where(v => !string.IsNullOrWhiteSpace(v))
                .Select(v => v.Trim())
                .ToList();
        }

        private static string? ConvertJsonElementToString(JsonElement element)
        {
            return element.ValueKind switch
            {
                JsonValueKind.String => element.GetString(),
                JsonValueKind.Number => element.GetRawText(),
                JsonValueKind.True => "true",
                JsonValueKind.False => "false",
                JsonValueKind.Null => null,
                JsonValueKind.Undefined => null,
                _ => element.GetRawText()
            };
        }
    }
}


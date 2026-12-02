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
    public class DocumentUploadController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IDocumentStorageService _documentStorageService;
        private static readonly JsonSerializerOptions JsonOptions = new()
        {
            PropertyNameCaseInsensitive = true
        };

        public DocumentUploadController(AppDbContext context, IDocumentStorageService documentStorageService)
        {
            _context = context;
            _documentStorageService = documentStorageService;
        }

        [HttpPost("CreateDocument")]
        [RequestSizeLimit(104_857_600)] // 100 MB
        public async Task<IActionResult> CreateDocument()
        {
            try
            {
                var (request, uploadedFile) = await ParseCreateDocumentRequestAsync();
                if (request is null)
                {
                    return BadRequest(new { message = "Invalid request payload." });
                }

                if (string.IsNullOrWhiteSpace(request.Title))
                {
                    return BadRequest(new { message = "title is required." });
                }

                if (request.DocumentTypeId <= 0)
                {
                    return BadRequest(new { message = "documentTypeId is required." });
                }

                if (string.IsNullOrWhiteSpace(request.FileName))
                {
                    return BadRequest(new { message = "fileName is required." });
                }

                var fileName = request.FileName.Trim();
                if (await _context.Documents.AnyAsync(item =>
                    item.OriginalFileName.ToLower() == fileName.ToLower()))
                {
                    return Conflict(new
                    {
                        message = "This file is already uploaded. Please try to upload another file or rename it."
                    });
                }

                var documentTypeExists = await _context.MasterDocumentTypes
                    .AnyAsync(item => item.Id == request.DocumentTypeId);

                if (!documentTypeExists)
                {
                    return BadRequest(new { message = $"Invalid documentTypeId '{request.DocumentTypeId}'." });
                }

                if (request.Metadata.Count > 0)
                {
                    var metadataKeyIds = request.Metadata
                        .Select(item => item.MetadataKeyId)
                        .Distinct()
                        .ToList();

                    var validKeyCount = await _context.MetadataKeys
                        .CountAsync(item => metadataKeyIds.Contains(item.Id));

                    if (validKeyCount != metadataKeyIds.Count)
                    {
                        return BadRequest(new { message = "One or more metadataKeyId values are invalid." });
                    }
                }

                var fileResult = await SaveUploadedFileAsync(request, uploadedFile);
                if (fileResult is null)
                {
                    return BadRequest(new
                    {
                        message = "file is required. Send multipart/form-data with 'file' and 'documentData', or include fileContentBase64 in JSON."
                    });
                }

                await using var transaction = await _context.Database.BeginTransactionAsync();

                var document = new Document
                {
                    Title = request.Title.Trim(),
                    Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
                    DocumentTypeId = request.DocumentTypeId,
                    OriginalFileName = fileResult.OriginalName,
                    StoredFileName = fileResult.StoredName,
                    FileExtension = string.IsNullOrWhiteSpace(fileResult.Extension)
                        ? request.FileExtension?.Trim().TrimStart('.')
                        : fileResult.Extension,
                    FileSize = fileResult.Size.ToString(),
                    FileServerpath = fileResult.FullPath,
                    VersionNo = string.IsNullOrWhiteSpace(request.Version) ? null : request.Version.Trim(),
                    Status = "ACTIVE",
                    UploadedOn = DateTime.Now,
                    Remarks = string.IsNullOrWhiteSpace(request.Remarks) ? null : request.Remarks.Trim()
                };

                _context.Documents.Add(document);
                await _context.SaveChangesAsync();

                var metadataRows = BuildMetadataRows(document.Id, request.Metadata);
                if (metadataRows.Count > 0)
                {
                    _context.DocumentMetadata.AddRange(metadataRows);
                    await _context.SaveChangesAsync();
                }

                await transaction.CommitAsync();

                return Ok(new
                {
                    message = "Document created successfully.",
                    data = new
                    {
                        document.Id,
                        document.Title,
                        //document.Description,
                        //document.DocumentTypeId,
                        //document.OriginalFileName,
                        //document.StoredFileName,
                        //document.FileExtension,
                        //document.FileSize,
                        //document.FileServerpath,
                        //document.VersionNo,
                        //document.Status,
                        //document.UploadedOn,
                        //document.Remarks,
                        metadataCount = metadataRows.Count
                    }
                });
            }
            catch (FormatException)
            {
                return BadRequest(new { message = "fileContentBase64 is not valid base64 content." });
            }
            catch (DbUpdateException ex)
            {
                return BadRequest(new
                {
                    message = "Failed to create document.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
            catch (Exception ex)
            {
                return StatusCode(StatusCodes.Status500InternalServerError, new
                {
                    message = "Failed to create document.",
                    error = ex.InnerException?.Message ?? ex.Message
                });
            }
        }

        private async Task<(CreateDocumentRequestDto? Request, IFormFile? File)> ParseCreateDocumentRequestAsync()
        {
            if (Request.HasFormContentType)
            {
                var uploadedFile = Request.Form.Files.GetFile("file");
                var documentData = Request.Form["documentData"].ToString();

                if (string.IsNullOrWhiteSpace(documentData))
                {
                    return (null, uploadedFile);
                }

                var request = JsonSerializer.Deserialize<CreateDocumentRequestDto>(documentData, JsonOptions);
                return (request, uploadedFile);
            }

            var bodyRequest = await JsonSerializer.DeserializeAsync<CreateDocumentRequestDto>(Request.Body, JsonOptions);
            return (bodyRequest, null);
        }

        private async Task<DocumentFileResultDto?> SaveUploadedFileAsync(
            CreateDocumentRequestDto request,
            IFormFile? uploadedFile)
        {
            if (uploadedFile is { Length: > 0 })
            {
                return await _documentStorageService.SaveAsync(uploadedFile);
            }

            if (!string.IsNullOrWhiteSpace(request.FileContentBase64))
            {
                var content = Convert.FromBase64String(request.FileContentBase64);
                return await _documentStorageService.SaveAsync(
                    content,
                    request.FileName.Trim(),
                    request.FileType);
            }

            return null;
        }

        private static List<DocumentMetadatum> BuildMetadataRows(int documentId, List<CreateDocumentMetadataDto> metadataItems)
        {
            var rows = new List<DocumentMetadatum>();

            foreach (var item in metadataItems)
            {
                if (item.MetadataKeyId <= 0)
                {
                    continue;
                }

                var valuesToSave = ResolveMetadataValues(item);

                foreach (var value in valuesToSave)
                {
                    if (string.IsNullOrWhiteSpace(value))
                    {
                        continue;
                    }

                    rows.Add(new DocumentMetadatum
                    {
                        DocumentId = documentId,
                        MetadataKeyId = item.MetadataKeyId,
                        MetadataValue = value.Trim()
                    });
                }
            }

            return rows;
        }

        private static List<string> ResolveMetadataValues(CreateDocumentMetadataDto item)
        {
            var isDropdown = string.Equals(item.ControlType, "DROPDOWN", StringComparison.OrdinalIgnoreCase);
            var isTags = string.Equals(item.ControlType, "TAGS", StringComparison.OrdinalIgnoreCase);
            var isMultiValue = isDropdown || isTags || item.IsMultiselect;

            // DROPDOWN / TAGS / multiselect: one DB row per display value.
            if (isMultiValue && item.DisplayValues.Count > 0)
            {
                return item.DisplayValues
                    .Where(value => !string.IsNullOrWhiteSpace(value))
                    .Select(value => value.Trim())
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();
            }

            if (isMultiValue && item.Values.Count > 0)
            {
                return item.Values
                    .Select(ConvertJsonElementToString)
                    .Where(value => !string.IsNullOrWhiteSpace(value))
                    .Select(value => value!.Trim())
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToList();
            }

            // TAGS fallback: value may come as "name, kumar, plant"
            if (isTags && item.Value.HasValue)
            {
                var raw = ConvertJsonElementToString(item.Value.Value);
                if (!string.IsNullOrWhiteSpace(raw))
                {
                    return raw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                        .Where(value => !string.IsNullOrWhiteSpace(value))
                        .Distinct(StringComparer.OrdinalIgnoreCase)
                        .ToList();
                }
            }

            if (item.Value.HasValue)
            {
                var singleValue = ConvertJsonElementToString(item.Value.Value);
                if (!string.IsNullOrWhiteSpace(singleValue))
                {
                    return [singleValue.Trim()];
                }
            }

            return item.DisplayValues
                .Where(value => !string.IsNullOrWhiteSpace(value))
                .Select(value => value.Trim())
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

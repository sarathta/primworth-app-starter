using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Extensions.Options;
using NewFramework_Api.Models.Dto;
using NewFramework_Api.Models.Options;
using NewFramework_Api.Services.Interfaces;
using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace NewFramework_Api.Services
{
    public class DocumentStorageService : IDocumentStorageService
    {
        private static readonly JsonSerializerOptions JsonOptions = new()
        {
            PropertyNameCaseInsensitive = true
        };

        private readonly DocumentStorageOptions _options;
        private readonly string _rootPath;
        private readonly HttpClient _httpClient;
        private readonly FileExtensionContentTypeProvider _contentTypeProvider = new();

        public DocumentStorageService(IOptions<DocumentStorageOptions> options, IHttpClientFactory httpClientFactory)
        {
            _options = options.Value;
            _rootPath = _options.RootPath;
            _httpClient = httpClientFactory.CreateClient();
        }

        public async Task<DocumentFileResultDto> SaveAsync(IFormFile file)
        {
            if (file == null || file.Length == 0)
            {
                throw new Exception("File is empty.");
            }

            await using var memory = new MemoryStream();
            await file.CopyToAsync(memory);
            return await SaveAsync(memory.ToArray(), file.FileName, file.ContentType);
        }

        public Task<DocumentFileResultDto> SaveAsync(byte[] content, string originalFileName, string? contentType)
        {
            if (content == null || content.Length == 0)
            {
                throw new Exception("File is empty.");
            }

            if (string.IsNullOrWhiteSpace(originalFileName))
            {
                throw new Exception("File name is required.");
            }

            if (UseOneDrive())
            {
                return SaveOneDriveAsync(content, originalFileName, contentType);
            }

            return SaveLocalAsync(content, originalFileName, contentType);
        }

        public async Task<StoredDocumentContentDto?> ReadAsync(string storagePath)
        {
            if (UseOneDrive())
            {
                return await ReadOneDriveAsync(storagePath);
            }

            return await ReadLocalAsync(storagePath);
        }

        public async Task DeleteAsync(string storagePath)
        {
            if (UseOneDrive())
            {
                await DeleteOneDriveAsync(storagePath);
                return;
            }

            DeleteLocal(storagePath);
        }

        private async Task<DocumentFileResultDto> SaveLocalAsync(
            byte[] content,
            string originalFileName,
            string? contentType)
        {
            if (string.IsNullOrWhiteSpace(_rootPath))
            {
                throw new Exception("Document storage path is not configured.");
            }

            var root = Path.GetPathRoot(_rootPath);
            if (string.IsNullOrEmpty(root) || !Directory.Exists(root))
            {
                throw new DirectoryNotFoundException($"Drive '{root}' does not exist.");
            }

            Directory.CreateDirectory(_rootPath);

            var extension = Path.GetExtension(originalFileName);
            var storedName = Path.GetFileName(originalFileName);
            var fullPath = Path.Combine(_rootPath, storedName);

            await System.IO.File.WriteAllBytesAsync(fullPath, content);

            return new DocumentFileResultDto
            {
                OriginalName = storedName,
                StoredName = storedName,
                RelativePath = storedName,
                FullPath = fullPath,
                Extension = extension.TrimStart('.'),
                MimeType = contentType ?? string.Empty,
                Size = content.LongLength
            };
        }

        private async Task<StoredDocumentContentDto?> ReadLocalAsync(string storagePath)
        {
            if (string.IsNullOrWhiteSpace(storagePath))
            {
                return null;
            }

            string? filePath = null;

            // If FileServerpath contains an absolute path,
            // use that exact path from the database.
            if (Path.IsPathRooted(storagePath))
            {
                var absolutePath = Path.GetFullPath(storagePath);

                if (System.IO.File.Exists(absolutePath))
                {
                    filePath = absolutePath;
                }
            }
            else
            {
                // If only a relative path is stored,
                // use the current RootPath from appsettings.json.
                if (string.IsNullOrWhiteSpace(_rootPath))
                {
                    return null;
                }

                var fullRoot = Path.GetFullPath(_rootPath);

                var candidatePaths = new[]
                {
                    Path.Combine(_rootPath, storagePath),
                    Path.Combine(_rootPath, Path.GetFileName(storagePath))
                };

                filePath = candidatePaths
                    .Where(path => !string.IsNullOrWhiteSpace(path))
                    .Select(Path.GetFullPath)
                    .FirstOrDefault(path =>
                        path.StartsWith(fullRoot, StringComparison.OrdinalIgnoreCase) &&
                        System.IO.File.Exists(path));
            }

            if (string.IsNullOrWhiteSpace(filePath))
            {
                return null;
            }

            var bytes = await System.IO.File.ReadAllBytesAsync(filePath);
            var fileName = Path.GetFileName(filePath);

            if (!_contentTypeProvider.TryGetContentType(fileName, out var contentType))
            {
                contentType = "application/octet-stream";
            }

            return new StoredDocumentContentDto
            {
                Content = bytes,
                ContentType = contentType
            };
        }

        private void DeleteLocal(string storagePath)
        {
            var candidatePaths = new List<string>();
            if (!string.IsNullOrWhiteSpace(storagePath))
            {
                candidatePaths.Add(Path.Combine(_rootPath, storagePath));
                candidatePaths.Add(Path.Combine(_rootPath, Path.GetFileName(storagePath)));
            }

            var fullRoot = Path.GetFullPath(_rootPath);
            var filePath = candidatePaths
                .Where(path => !string.IsNullOrWhiteSpace(path))
                .Select(path => Path.GetFullPath(path!))
                .FirstOrDefault(path =>
                    path.StartsWith(fullRoot, StringComparison.OrdinalIgnoreCase) &&
                    System.IO.File.Exists(path));

            if (!string.IsNullOrWhiteSpace(filePath))
            {
                System.IO.File.Delete(filePath);
            }
        }

        private async Task<DocumentFileResultDto> SaveOneDriveAsync(
            byte[] content,
            string originalFileName,
            string? contentType)
        {
            var fileName = Path.GetFileName(originalFileName);
            var relativePath = NormalizeOneDrivePath(
                string.IsNullOrWhiteSpace(_options.OneDrive.FolderPath)
                    ? fileName
                    : $"{_options.OneDrive.FolderPath.Trim('/')}/{fileName}");

            var token = await AcquireOneDriveTokenAsync();
            using var request = new HttpRequestMessage(HttpMethod.Put, BuildGraphContentUrl(relativePath))
            {
                Content = new ByteArrayContent(content)
            };
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            request.Content.Headers.ContentType = new MediaTypeHeaderValue(contentType ?? "application/octet-stream");

            using var response = await _httpClient.SendAsync(request);
            if (!response.IsSuccessStatusCode)
            {
                var body = await response.Content.ReadAsStringAsync();
                throw new InvalidOperationException($"OneDrive upload failed: {(int)response.StatusCode} {body}");
            }

            return new DocumentFileResultDto
            {
                OriginalName = fileName,
                StoredName = fileName,
                RelativePath = relativePath,
                FullPath = relativePath,
                Extension = Path.GetExtension(fileName).TrimStart('.'),
                MimeType = contentType ?? string.Empty,
                Size = content.LongLength
            };
        }

        private async Task<StoredDocumentContentDto?> ReadOneDriveAsync(string storagePath)
        {
            var targetPath = ResolveOneDrivePath(storagePath);
            if (string.IsNullOrWhiteSpace(targetPath))
            {
                return null;
            }

            var token = await AcquireOneDriveTokenAsync();
            using var request = new HttpRequestMessage(HttpMethod.Get, BuildGraphContentUrl(targetPath));
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

            using var response = await _httpClient.SendAsync(request);
            if (response.StatusCode == HttpStatusCode.NotFound)
            {
                return null;
            }

            if (!response.IsSuccessStatusCode)
            {
                var body = await response.Content.ReadAsStringAsync();
                throw new InvalidOperationException($"OneDrive download failed: {(int)response.StatusCode} {body}");
            }

            return new StoredDocumentContentDto
            {
                Content = await response.Content.ReadAsByteArrayAsync(),
                ContentType = response.Content.Headers.ContentType?.MediaType ?? "application/octet-stream"
            };
        }

        private async Task DeleteOneDriveAsync(string storagePath)
        {
            var targetPath = ResolveOneDrivePath(storagePath);
            if (string.IsNullOrWhiteSpace(targetPath))
            {
                return;
            }

            var token = await AcquireOneDriveTokenAsync();
            using var request = new HttpRequestMessage(HttpMethod.Delete, BuildGraphItemUrl(targetPath));
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

            using var response = await _httpClient.SendAsync(request);
            if (response.StatusCode == HttpStatusCode.NotFound)
            {
                return;
            }

            if (!response.IsSuccessStatusCode)
            {
                var body = await response.Content.ReadAsStringAsync();
                throw new InvalidOperationException($"OneDrive delete failed: {(int)response.StatusCode} {body}");
            }
        }

        private async Task<string> AcquireOneDriveTokenAsync()
        {
            var oneDrive = _options.OneDrive;
            if (string.IsNullOrWhiteSpace(oneDrive.TenantId) ||
                string.IsNullOrWhiteSpace(oneDrive.ClientId) ||
                string.IsNullOrWhiteSpace(oneDrive.Username) ||
                string.IsNullOrWhiteSpace(oneDrive.Password))
            {
                throw new InvalidOperationException("OneDrive settings are incomplete in DocumentStorage:OneDrive.");
            }

            var formData = new Dictionary<string, string>
            {
                ["client_id"] = oneDrive.ClientId,
                ["scope"] = string.IsNullOrWhiteSpace(oneDrive.Scope)
                    ? "Files.ReadWrite User.Read offline_access openid profile"
                    : oneDrive.Scope,
                ["username"] = oneDrive.Username,
                ["password"] = oneDrive.Password,
                ["grant_type"] = "password"
            };

            using var request = new HttpRequestMessage(
                HttpMethod.Post,
                $"https://login.microsoftonline.com/{oneDrive.TenantId}/oauth2/v2.0/token")
            {
                Content = new FormUrlEncodedContent(formData)
            };

            using var response = await _httpClient.SendAsync(request);
            var body = await response.Content.ReadAsStringAsync();

            if (!response.IsSuccessStatusCode)
            {
                throw new InvalidOperationException($"Failed to get OneDrive token: {(int)response.StatusCode} {body}");
            }

            using var json = JsonDocument.Parse(body);
            if (!json.RootElement.TryGetProperty("access_token", out var accessToken))
            {
                throw new InvalidOperationException("OneDrive token response does not contain access_token.");
            }

            return accessToken.GetString() ?? throw new InvalidOperationException("OneDrive access token is empty.");
        }

        private string BuildGraphContentUrl(string relativePath)
        {
            var encodedPath = EncodeDrivePath(relativePath);
            return $"https://graph.microsoft.com/v1.0/me/drive/root:/{encodedPath}:/content";
        }

        private string BuildGraphItemUrl(string relativePath)
        {
            var encodedPath = EncodeDrivePath(relativePath);
            return $"https://graph.microsoft.com/v1.0/me/drive/root:/{encodedPath}";
        }

        private static string EncodeDrivePath(string path)
        {
            return string.Join('/',
                path.Split('/', StringSplitOptions.RemoveEmptyEntries)
                    .Select(Uri.EscapeDataString));
        }

        private static string NormalizeOneDrivePath(string path)
        {
            return path.Replace('\\', '/').Trim().Trim('/');
        }

        private string ResolveOneDrivePath(string storagePath)
        {
            if (!string.IsNullOrWhiteSpace(storagePath))
            {
                var normalized = NormalizeOneDrivePath(storagePath);
                if (string.IsNullOrWhiteSpace(normalized))
                {
                    return string.Empty;
                }

                if (normalized.Contains('/'))
                {
                    return normalized;
                }

                var oneDriveFolder = NormalizeOneDrivePath(_options.OneDrive.FolderPath);
                return string.IsNullOrWhiteSpace(oneDriveFolder)
                    ? normalized
                    : $"{oneDriveFolder}/{normalized}";
            }
            
            return string.Empty;
        }

        private bool UseOneDrive()
        {
            return string.Equals(_options.Provider, "OneDrive", StringComparison.OrdinalIgnoreCase);
        }
    }
}

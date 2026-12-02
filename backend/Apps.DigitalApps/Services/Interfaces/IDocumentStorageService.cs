using NewFramework_Api.Models.Dto;

namespace NewFramework_Api.Services.Interfaces
{
    public interface IDocumentStorageService
    {
        Task<DocumentFileResultDto> SaveAsync(IFormFile file);

        Task<DocumentFileResultDto> SaveAsync(byte[] content, string originalFileName, string? contentType);

        Task<StoredDocumentContentDto?> ReadAsync(string storagePath);

        Task DeleteAsync(string storagePath);
    }
}

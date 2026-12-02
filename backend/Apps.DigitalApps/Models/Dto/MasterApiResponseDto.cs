namespace NewFramework_Api.Models.Dto
{
    public class MasterApiResponseDto
    {
        public string Message { get; set; } = null!;

        public string? TableKey { get; set; }

        public object? Data { get; set; }
    }
}

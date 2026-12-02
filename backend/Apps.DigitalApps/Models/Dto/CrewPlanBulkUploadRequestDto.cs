namespace NewFramework_Api.Models.Dto
{
    public class CrewPlanBulkUploadRequestDto
    {
        public IFormFile File { get; set; } = null!;

        public int Year { get; set; }

        public int Month { get; set; }
    }
}

using System.Text.Json.Serialization;

namespace NewFramework_Api.Models.Dto
{
    public class EmployeeMasterDto
    {
        [JsonPropertyName("empid")]
        public string EmpId { get; set; } = null!;

        [JsonPropertyName("empname")]
        public string EmpName { get; set; } = null!;

        [JsonPropertyName("emptype")]
        public string? EmpType { get; set; }

        [JsonPropertyName("Department")]
        public string Department { get; set; } = null!;

        [JsonPropertyName("Designation")]
        public string Designation { get; set; } = null!;

        [JsonPropertyName("mobile_no")]
        public string? MobileNo { get; set; }

        [JsonPropertyName("status")]
        public bool? Status { get; set; }

        [JsonPropertyName("created_on")]
        public DateTime? CreatedOn { get; set; }

        [JsonPropertyName("Area")]
        public string Area { get; set; } = null!;
    }
}
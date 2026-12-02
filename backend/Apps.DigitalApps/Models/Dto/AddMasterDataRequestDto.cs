using System.Text.Json;

namespace NewFramework_Api.Models.Dto
{
    public class AddMasterDataRequestDto
    {
        public JsonElement? Id { get; set; }

        public string TableName { get; set; } = null!;

        public string Schema { get; set; } = null!;

        public Dictionary<string, JsonElement> Data { get; set; } = new();
    }

    public class AddEmployeeBulkRequestDto
    {
        public string TableName { get; set; } = null!;

        public string Schema { get; set; } = null!;

        public List<Dictionary<string, JsonElement>> Rows { get; set; } = new();
    }

    public class DeleteEmployeeBulkRequestDto
    {
        public List<string> EmployeeIds { get; set; } = new();
    }

    public class AddMasterBulkRequestDto
    {
        public string TableName { get; set; } = null!;

        public string Schema { get; set; } = null!;

        public List<Dictionary<string, JsonElement>> Rows { get; set; } = new();
    }
}

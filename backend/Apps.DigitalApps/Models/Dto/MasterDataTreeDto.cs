namespace NewFramework_Api.Models.Dto
{
    public class MasterDataTreeDto
    {
        public string Key { get; set; } = null!;

        public string Label { get; set; } = null!;

        public string Schema { get; set; } = null!;

        public string TableName { get; set; } = null!;

        public List<Dictionary<string, object?>> Children { get; set; } = new();
    }
}

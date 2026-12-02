namespace Primworth_API.Models.__Pascal__
{
    public class __Short__Item
    {
        public long item_id { get; set; }
        public string code { get; set; } = "";
        public string name { get; set; } = "";
        public string? description { get; set; }
        public bool is_active { get; set; }
        public long? created_by { get; set; }
        public DateTime created_on { get; set; }
        public long? updated_by { get; set; }
        public DateTime updated_on { get; set; }
    }

    public class __Short__ItemInput
    {
        public string code { get; set; } = "";
        public string name { get; set; } = "";
        public string? description { get; set; }
        public bool is_active { get; set; } = true;

        public string? Validate()
        {
            if (string.IsNullOrWhiteSpace(code) || code.Length > 50) return "code is required (max 50 characters).";
            if (string.IsNullOrWhiteSpace(name) || name.Length > 150) return "name is required (max 150 characters).";
            return null;
        }
    }

    /// <summary>Thrown by repositories on a unique-key collision; controllers answer 409.</summary>
    public class __Short__DuplicateException : Exception
    {
        public __Short__DuplicateException(string message) : base(message) { }
    }
}

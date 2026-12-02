namespace Primworth_API.Models.RawMaterialPlanner
{
    /// <summary>A raw material as read back from the project schema (joined names included).</summary>
    public class RmpRawMaterial
    {
        public long raw_material_id { get; set; }
        public string code { get; set; } = "";
        public string name { get; set; } = "";
        public long category_id { get; set; }
        public string category_name { get; set; } = "";
        public long unit_id { get; set; }
        public string unit_symbol { get; set; } = "";
        public string? description { get; set; }
        public bool is_active { get; set; }
        public long? created_by { get; set; }
        public DateTime created_on { get; set; }
        public long? updated_by { get; set; }
        public DateTime updated_on { get; set; }
    }

    /// <summary>What the client sends to create or update a raw material.</summary>
    public class RmpRawMaterialInput
    {
        public string code { get; set; } = "";
        public string name { get; set; } = "";
        public long category_id { get; set; }
        public long unit_id { get; set; }
        public string? description { get; set; }
        public bool is_active { get; set; } = true;

        /// <summary>Returns the first validation problem, or null when the input is usable.</summary>
        public string? Validate()
        {
            if (string.IsNullOrWhiteSpace(code) || code.Length > 50) return "code is required (max 50 characters).";
            if (string.IsNullOrWhiteSpace(name) || name.Length > 150) return "name is required (max 150 characters).";
            if (category_id <= 0) return "category_id is required.";
            if (unit_id <= 0) return "unit_id is required.";
            return null;
        }
    }

    /// <summary>Thrown by repositories on a unique-key collision; controllers answer 409.</summary>
    public class RmpDuplicateException : Exception
    {
        public RmpDuplicateException(string message) : base(message) { }
    }
}

namespace NewFramework_Api.Models.Options
{
    public class DocumentStorageOptions
    {
        public string Provider { get; set; } = "Local";

        public string RootPath { get; set; } = string.Empty;

        public OneDriveStorageOptions OneDrive { get; set; } = new();
    }

    public class OneDriveStorageOptions
    {
        public string TenantId { get; set; } = string.Empty;

        public string ClientId { get; set; } = string.Empty;

        public string Username { get; set; } = string.Empty;

        public string Password { get; set; } = string.Empty;

        public string FolderPath { get; set; } = "KMS";

        public string Scope { get; set; } = "Files.ReadWrite User.Read offline_access openid profile";
    }
}

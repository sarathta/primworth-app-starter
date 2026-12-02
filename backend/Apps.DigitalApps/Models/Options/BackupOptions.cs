namespace NewFramework_Api.Models.Options
{
    public class BackupOptions
    {
        public string PgDumpPath { get; set; } = string.Empty;

        public string PsqlPath { get; set; } = string.Empty;

        public string TempFolder { get; set; } = string.Empty;
    }
}

using Npgsql;

namespace NewFramework_Api.Models.Dto
{
    public class DatabaseConnectionSettingsDto
    {
        public string Host { get; set; } = "localhost";

        public int Port { get; set; } = 5432;

        public string Database { get; set; } = "KMS";

        public string Username { get; set; } = "postgres";

        public string Password { get; set; } = string.Empty;

        public static DatabaseConnectionSettingsDto? FromConfiguration(IConfiguration configuration)
        {
            var defaults = new DatabaseConnectionSettingsDto();
            var connectionString = configuration.GetConnectionString("DigitalAppsConnection");

            if (string.IsNullOrWhiteSpace(connectionString))
            {
                return null;
            }

            var connection = new NpgsqlConnectionStringBuilder(connectionString);

            return new DatabaseConnectionSettingsDto
            {
                Host = string.IsNullOrWhiteSpace(connection.Host) ? defaults.Host : connection.Host,
                Port = connection.Port > 0 ? connection.Port : defaults.Port,
                Database = string.IsNullOrWhiteSpace(connection.Database) ? defaults.Database : connection.Database,
                Username = string.IsNullOrWhiteSpace(connection.Username) ? defaults.Username : connection.Username,
                Password = connection.Password ?? defaults.Password
            };
        }
    }
}

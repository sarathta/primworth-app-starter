using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using Microsoft.Extensions.Configuration;

namespace Primworth_API.OrderManagement.Data;

public sealed class OrderManagementDbContextFactory : IDesignTimeDbContextFactory<OrderManagementDbContext>
{
    public OrderManagementDbContext CreateDbContext(string[] args)
    {
        var projectDir = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", ".."));
        var settings = Path.GetFullPath(Path.Combine(projectDir, "..", "Platform.DevHost", "appsettings.json"));
        var configuration = new ConfigurationBuilder().AddJsonFile(settings).Build();
        var connection = configuration.GetConnectionString("DBConnection")
            ?? throw new InvalidOperationException("ConnectionStrings:DBConnection is not configured.");

        var options = new DbContextOptionsBuilder<OrderManagementDbContext>()
            .UseNpgsql(connection, npgsql => npgsql.MigrationsHistoryTable("__EFMigrationsHistory", OrderManagementDbContext.Schema))
            .UseSnakeCaseNamingConvention()
            .Options;
        return new OrderManagementDbContext(options);
    }
}

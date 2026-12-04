using Microsoft.EntityFrameworkCore;
using Primworth_API.OrderManagement.Data;

namespace Primworth_API.OrderManagement;

public static class OrderManagementServiceRegistration
{
    public static IServiceCollection AddOrderManagement(this IServiceCollection services, IConfiguration configuration)
    {
        var connection = configuration.GetConnectionString("DBConnection")
            ?? throw new InvalidOperationException("ConnectionStrings:DBConnection is not configured.");
        services.AddDbContext<OrderManagementDbContext>(options =>
            options.UseNpgsql(connection, npgsql => npgsql.MigrationsHistoryTable("__EFMigrationsHistory", OrderManagementDbContext.Schema))
                .UseSnakeCaseNamingConvention());
        services.AddScoped<SalesOrderIntakeService>();
        services.AddScoped<ProductionOrderService>();
        services.AddScoped<OrderMasterService>();
        return services;
    }

    public static async Task MigrateOrderManagementAsync(this IServiceProvider services)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<OrderManagementDbContext>();
        await db.Database.MigrateAsync();
    }
}

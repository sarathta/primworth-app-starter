using Microsoft.EntityFrameworkCore;
using NewFramework_Api.Models.Context;
using NewFramework_Api.Models.Options;
using NewFramework_Api.Services;
using NewFramework_Api.Services.Interfaces;

namespace NewFramework_Api;

/// <summary>
/// Registers Digital Apps (MMS, KMS, Crew Planner). Tables are not created or dropped here;
/// the context only maps the existing DigitalApps database.
/// </summary>
public static class DigitalAppsServiceRegistration
{
    public static IServiceCollection AddDigitalApps(this IServiceCollection services, IConfiguration configuration)
    {
        var connection = configuration.GetConnectionString("DigitalAppsConnection");
        services.AddDbContext<AppDbContext>(options => options.UseNpgsql(connection));
        services.Configure<DocumentStorageOptions>(configuration.GetSection("DocumentStorage"));
        services.Configure<BackupOptions>(configuration.GetSection("Backup"));
        services.AddScoped<IDocumentStorageService, DocumentStorageService>();
        return services;
    }
}

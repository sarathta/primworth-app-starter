using System.Text.Json;
using GoRules.ZenEngine;
using Microsoft.EntityFrameworkCore;
using Primworth_API.OrderManagement.Data;
using Primworth_API.OrderManagement.Rolling;

namespace Primworth_API.OrderManagement;

public sealed class RollingScheduleRuleService
{
    private readonly OrderManagementDbContext _db;
    private readonly ZenRuleRunner _rules;

    public RollingScheduleRuleService(OrderManagementDbContext db, ZenRuleRunner rules)
    {
        _db = db;
        _rules = rules;
    }

    public async Task<(string Name, string Content)> GetAsync(CancellationToken cancellationToken)
    {
        var row = await _db.RollingScheduleRules.AsNoTracking()
            .FirstOrDefaultAsync(rule => rule.Key == RollingScheduleDecision.Key, cancellationToken);
        if (row == null || string.IsNullOrWhiteSpace(row.Content))
            return ("Rolling schedule", RollingScheduleDecision.DefaultGraph());
        return (row.Name, row.Content);
    }

    public async Task SaveAsync(string content, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(content))
            throw new InvalidOperationException("Rule content is required.");
        try
        {
            using var _ = JsonDocument.Parse(content);
            _rules.Validate(content);
        }
        catch (JsonException ex)
        {
            throw new InvalidOperationException(ex.Message);
        }
        catch (ZenException ex)
        {
            throw new InvalidOperationException(ex.Message);
        }

        var row = await _db.RollingScheduleRules.FirstOrDefaultAsync(rule => rule.Key == RollingScheduleDecision.Key, cancellationToken);
        if (row == null)
        {
            row = new RollingScheduleRule { Key = RollingScheduleDecision.Key, Name = "Rolling schedule" };
            _db.RollingScheduleRules.Add(row);
        }
        row.Content = content;
        row.UpdatedAt = DateTimeOffset.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
    }
}

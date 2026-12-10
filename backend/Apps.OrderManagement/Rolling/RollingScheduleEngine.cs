using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Primworth_API.OrderManagement.Data;

namespace Primworth_API.OrderManagement.Rolling;

public sealed class RollingScheduleEngine : IRollingScheduleEngine
{
    private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    private readonly OrderManagementDbContext _db;
    private readonly ZenRuleRunner _rules;
    private readonly IRecipeAttacher _recipes;

    public RollingScheduleEngine(OrderManagementDbContext db, ZenRuleRunner rules, IRecipeAttacher recipes)
    {
        _db = db;
        _rules = rules;
        _recipes = recipes;
    }

    public async Task<RollingAssignment> Assign(long productionOrderId, decimal previousPlannedTonnage, int previousPlannedBilletCount, bool allowCreate, CancellationToken cancellationToken)
    {
        var order = await _db.ProductionOrders.FirstOrDefaultAsync(row => row.Id == productionOrderId, cancellationToken)
            ?? throw new InvalidOperationException($"Production order {productionOrderId} was not found.");
        var open = await _db.RollingSchedules
            .Include(schedule => schedule.Orders)
            .Where(schedule => schedule.Status <= (int)ProductionOrderStatus.InProgress)
            .ToListAsync(cancellationToken);

        var graph = await GraphAsync(cancellationToken);
        var input = JsonSerializer.Serialize(new
        {
            productionOrderId = order.Id,
            rollingScheduleId = order.RollingScheduleId,
            family = order.Family,
            billetTypeId = order.BilletTypeId,
            billetGrade = order.BilletGrade ?? "",
            plannedTonnage = order.PlannedTonnage,
            plannedBilletCount = order.PlannedBilletCount ?? 0,
            scheduleBilletCount = order.ScheduleBilletCount ?? 0,
            status = order.Status,
            allowCreate,
            openSchedules = open.Select(schedule => new
            {
                id = schedule.Id,
                sequenceNumber = schedule.SequenceNumber,
                family = schedule.Family,
                billetTypeId = schedule.BilletTypeId,
                billetGrade = schedule.BilletGrade ?? "",
                status = schedule.Status,
            }),
        }, Json);
        var resultJson = await _rules.EvaluateAsync(graph, input, cancellationToken);
        var decision = ReadDecision(resultJson);

        if (decision.Action == "join")
        {
            var schedule = open.FirstOrDefault(row => row.Id == decision.ScheduleId)
                ?? await _db.RollingSchedules.Include(row => row.Orders).FirstOrDefaultAsync(row => row.Id == decision.ScheduleId, cancellationToken)
                ?? throw new InvalidOperationException($"Rolling schedule rule joined production order {productionOrderId} to missing schedule {decision.ScheduleId}.");
            await JoinAsync(order, schedule, open, previousPlannedTonnage, previousPlannedBilletCount, cancellationToken);
            await _db.SaveChangesAsync(cancellationToken);
            if (schedule.RecipeId is null)
                await _recipes.Attach(schedule.Id, cancellationToken);
            return RollingAssignment.Joined;
        }

        if (decision.Action == "create")
        {
            if (!allowCreate)
                throw new InvalidOperationException($"Rolling schedule rule created a schedule for production order {productionOrderId} when create is not allowed.");
            Create(order, open);
            await _db.SaveChangesAsync(cancellationToken);
            await _recipes.Attach(order.RollingScheduleId!.Value, cancellationToken);
            return RollingAssignment.Created;
        }

        if (allowCreate)
            throw new InvalidOperationException($"No rolling schedule rule handled production order {productionOrderId}.");
        return RollingAssignment.None;
    }

    public async Task Unassign(long productionOrderId, CancellationToken cancellationToken)
    {
        var order = await _db.ProductionOrders.FirstOrDefaultAsync(row => row.Id == productionOrderId, cancellationToken)
            ?? throw new InvalidOperationException($"Production order {productionOrderId} was not found.");
        if (order.Status > (int)ProductionOrderStatus.Planning)
            throw new InvalidOperationException("status is past Planning");

        if (order.RollingScheduleId is long scheduleId)
        {
            var schedule = await _db.RollingSchedules.Include(row => row.Orders)
                .FirstOrDefaultAsync(row => row.Id == scheduleId, cancellationToken);
            if (schedule != null)
            {
                schedule.Tonnage -= order.PlannedTonnage;
                schedule.PlannedBilletCount -= order.PlannedBilletCount ?? 0;
                schedule.NoOfPo -= 1;
                var link = schedule.Orders.FirstOrDefault(row => row.ProductionOrderId == order.Id);
                if (link != null) _db.RollingOrders.Remove(link);
                order.RollingScheduleId = null;
                await _db.SaveChangesAsync(cancellationToken);
                if (schedule.NoOfPo <= 0)
                {
                    var stillLinked = await _db.ProductionOrders.Where(row => row.RollingScheduleId == schedule.Id).ToListAsync(cancellationToken);
                    foreach (var linked in stillLinked) linked.RollingScheduleId = null;
                    await _db.SaveChangesAsync(cancellationToken);
                    _db.RollingSchedules.Remove(schedule);
                    await _db.SaveChangesAsync(cancellationToken);
                }
                return;
            }
        }

        order.RollingScheduleId = null;
        var stray = await _db.RollingOrders.Where(row => row.ProductionOrderId == order.Id).ToListAsync(cancellationToken);
        _db.RollingOrders.RemoveRange(stray);
        await _db.SaveChangesAsync(cancellationToken);
    }

    private async Task<string> GraphAsync(CancellationToken cancellationToken)
    {
        var saved = await _db.RollingScheduleRules.AsNoTracking()
            .Where(rule => rule.Key == RollingScheduleDecision.Key)
            .Select(rule => rule.Content)
            .FirstOrDefaultAsync(cancellationToken);
        return string.IsNullOrWhiteSpace(saved) ? RollingScheduleDecision.DefaultGraph() : saved;
    }

    private static Decision ReadDecision(string json)
    {
        using var document = JsonDocument.Parse(string.IsNullOrWhiteSpace(json) ? "{}" : json);
        var root = document.RootElement;
        if (root.ValueKind == JsonValueKind.Object && root.TryGetProperty("result", out var wrapped) && wrapped.ValueKind == JsonValueKind.Object)
            root = wrapped;
        var action = root.TryGetProperty("action", out var actionValue) ? actionValue.GetString() : null;
        long? scheduleId = null;
        if (root.TryGetProperty("scheduleId", out var idValue) && idValue.ValueKind == JsonValueKind.Number && idValue.TryGetInt64(out var id))
            scheduleId = id;
        return new Decision((action ?? "").Trim().ToLowerInvariant(), scheduleId);
    }

    private async Task JoinAsync(ProductionOrder order, RollingSchedule schedule, IReadOnlyList<RollingSchedule> open, decimal previousTonnage, int previousBillets, CancellationToken cancellationToken)
    {
        if (order.StartTime is DateTimeOffset start && (schedule.StartTime is null || start < schedule.StartTime))
            schedule.StartTime = start;
        if (order.EndTime is DateTimeOffset end && (schedule.EndTime is null || end > schedule.EndTime))
            schedule.EndTime = end;

        var linked = schedule.Orders.Any(row => row.ProductionOrderId == order.Id);
        var already = order.RollingScheduleId == schedule.Id || linked;
        if (!already)
        {
            await ReleaseOtherAsync(order, schedule.Id, open, previousTonnage, previousBillets, cancellationToken);
            schedule.Tonnage += order.PlannedTonnage;
            schedule.PlannedBilletCount += order.PlannedBilletCount ?? 0;
            schedule.NoOfPo += 1;
        }
        else
        {
            schedule.Tonnage += order.PlannedTonnage - previousTonnage;
            schedule.PlannedBilletCount += (order.PlannedBilletCount ?? 0) - previousBillets;
        }

        order.RollingSchedule = schedule;
        order.RollingScheduleId = schedule.Id;
        if (!schedule.Orders.Any(row => row.ProductionOrderId == order.Id))
        {
            var link = new RollingOrder
            {
                RollingSchedule = schedule,
                ProductionOrder = order,
                Status = schedule.Status,
            };
            schedule.Orders.Add(link);
            _db.RollingOrders.Add(link);
        }
    }

    private async Task ReleaseOtherAsync(ProductionOrder order, long chosenId, IReadOnlyList<RollingSchedule> open, decimal previousTonnage, int previousBillets, CancellationToken cancellationToken)
    {
        if (order.RollingScheduleId is not long previousId || previousId == chosenId) return;
        var previous = open.FirstOrDefault(schedule => schedule.Id == previousId)
            ?? await _db.RollingSchedules.Include(schedule => schedule.Orders).FirstOrDefaultAsync(schedule => schedule.Id == previousId, cancellationToken);
        order.RollingSchedule = null;
        order.RollingScheduleId = null;
        if (previous == null) return;

        previous.Tonnage -= previousTonnage;
        previous.PlannedBilletCount -= previousBillets;
        previous.NoOfPo -= 1;
        var link = previous.Orders.FirstOrDefault(row => row.ProductionOrderId == order.Id);
        if (link != null) _db.RollingOrders.Remove(link);
        if (previous.NoOfPo <= 0)
        {
            foreach (var linked in await _db.ProductionOrders.Where(row => row.RollingScheduleId == previous.Id).ToListAsync(cancellationToken))
                linked.RollingScheduleId = null;
            _db.RollingSchedules.Remove(previous);
        }
    }

    private void Create(ProductionOrder order, IReadOnlyList<RollingSchedule> open)
    {
        var schedule = new RollingSchedule
        {
            SequenceNumber = open.Count + 1,
            Family = order.Family,
            BilletTypeId = order.BilletTypeId,
            BilletGrade = order.BilletGrade,
            Status = order.Status,
            StartTime = order.StartTime,
            EndTime = order.EndTime,
            Tonnage = order.PlannedTonnage,
            PlannedBilletCount = order.PlannedBilletCount ?? 0,
            ScheduleBilletCount = order.ScheduleBilletCount ?? 0,
            NoOfPo = 1,
        };
        var link = new RollingOrder
        {
            RollingSchedule = schedule,
            ProductionOrder = order,
            Status = schedule.Status,
        };
        schedule.Orders.Add(link);
        order.RollingSchedule = schedule;
        _db.RollingSchedules.Add(schedule);
    }

    private sealed record Decision(string Action, long? ScheduleId);
}

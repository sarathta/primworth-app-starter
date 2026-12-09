namespace Primworth_API.OrderManagement.Rolling;

public enum RollingAssignment
{
    None,
    Joined,
    Created,
}

public interface IRollingScheduleEngine
{
    Task<RollingAssignment> Assign(long productionOrderId, decimal previousPlannedTonnage, int previousPlannedBilletCount, bool allowCreate, CancellationToken cancellationToken);
    Task Unassign(long productionOrderId, CancellationToken cancellationToken);
}

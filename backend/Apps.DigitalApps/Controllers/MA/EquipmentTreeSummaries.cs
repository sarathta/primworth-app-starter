using Microsoft.EntityFrameworkCore;
using NewFramework_Api.Models.Context;

namespace NewFramework_Api.Controllers.MA
{
    internal static class EquipmentTreeSummaries
    {
        internal sealed class Row
        {
            public string EquipmentId { get; set; } = string.Empty;

            public string EquipmentName { get; set; } = string.Empty;

            public int Revision { get; set; }

            public DateTime UpdatedAt { get; set; }

            public int NodeCount { get; set; }
        }

        internal static Task<List<Row>> LoadAsync(AppDbContext context, CancellationToken cancellationToken = default)
        {
            return context.Database
                .SqlQueryRaw<Row>("""
                    SELECT equipment_id AS "EquipmentId",
                           equipment_name AS "EquipmentName",
                           revision AS "Revision",
                           updated_at AS "UpdatedAt",
                           CASE
                             WHEN jsonb_typeof(definition -> 'nodes') = 'array'
                             THEN jsonb_array_length(definition -> 'nodes')
                             ELSE 0
                           END AS "NodeCount"
                    FROM ima.equipment_tree
                    ORDER BY id
                    """)
                .ToListAsync(cancellationToken);
        }
    }
}

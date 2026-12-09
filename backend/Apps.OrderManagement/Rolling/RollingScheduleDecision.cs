using System.Text.Json;

namespace Primworth_API.OrderManagement.Rolling;

public static class RollingScheduleDecision
{
    public const string Key = "rolling-schedule";

    public const string Handler = """
        export const handler = async (input) => {
          const grade = input.billetGrade == null ? '' : String(input.billetGrade);
          const schedules = Array.isArray(input.openSchedules) ? input.openSchedules : [];
          const matches = schedules.filter((schedule) => {
            const sameId = input.rollingScheduleId != null && schedule.id === input.rollingScheduleId;
            const scheduleGrade = schedule.billetGrade == null ? '' : String(schedule.billetGrade);
            const sameGroup = schedule.family === input.family
              && schedule.billetTypeId === input.billetTypeId
              && scheduleGrade === grade;
            return sameId || sameGroup;
          });
          matches.sort((left, right) => {
            const sequence = (right.sequenceNumber || 0) - (left.sequenceNumber || 0);
            return sequence !== 0 ? sequence : (right.id || 0) - (left.id || 0);
          });
          if (matches.length > 0) return { action: 'join', scheduleId: matches[0].id };
          if (input.allowCreate) return { action: 'create', scheduleId: null };
          return { action: 'none', scheduleId: null };
        };
        """;

    public static string DefaultGraph()
    {
        var graph = new
        {
            nodes = new object[]
            {
                new
                {
                    id = "input",
                    type = "inputNode",
                    name = "Production order",
                    position = new { x = 80, y = 200 },
                    content = new { schema = "" },
                },
                new
                {
                    id = "rule",
                    type = "functionNode",
                    name = "Rolling schedule rule",
                    position = new { x = 420, y = 160 },
                    content = new { source = Handler },
                },
                new
                {
                    id = "output",
                    type = "outputNode",
                    name = "Decision",
                    position = new { x = 820, y = 200 },
                    content = new { schema = "" },
                },
            },
            edges = new object[]
            {
                new { id = "to-rule", sourceId = "input", targetId = "rule", type = "edge" },
                new { id = "to-output", sourceId = "rule", targetId = "output", type = "edge" },
            },
        };
        return JsonSerializer.Serialize(graph);
    }
}

using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NewFramework_Api.Models.Context;
using NewFramework_Api.Models.Entities;

namespace NewFramework_Api.Controllers.MA
{
    [Route("api/MA/[controller]")]
    [ApiController]
    public class RepositoryBuilderController : ControllerBase
    {
        private static readonly Regex NodeIdPattern = new(
            @"^(EQP|SUB|ISS|RC|CHK|REC|ACT)-(\d+)$",
            RegexOptions.IgnoreCase | RegexOptions.Compiled);

        // Root Cause is the only type that may nest under itself; it can also continue to Check.
        private static readonly Dictionary<string, string[]> AllowedChildren = new(StringComparer.Ordinal)
        {
            ["Equipment"] = ["Subsystem"],
            ["Subsystem"] = ["Issue"],
            ["Issue"] = ["Root Cause"],
            ["Root Cause"] = ["Root Cause", "Check"],
            ["Check"] = ["Recommendation"],
            ["Recommendation"] = ["Step"],
        };

        private static readonly Dictionary<string, string> TypePrefix = new(StringComparer.Ordinal)
        {
            ["Equipment"] = "EQP",
            ["Subsystem"] = "SUB",
            ["Issue"] = "ISS",
            ["Root Cause"] = "RC",
            ["Check"] = "CHK",
            ["Recommendation"] = "REC",
            ["Step"] = "ACT",
        };

        private readonly AppDbContext _context;

        public RepositoryBuilderController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet("GetEquipmentList")]
        public async Task<IActionResult> GetEquipmentList()
        {
            var rows = await EquipmentTreeSummaries.LoadAsync(_context);
            var sequences = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            var items = rows.Select(row =>
            {
                AbsorbEquipmentSequences(sequences, [new TreeNode(row.EquipmentId, null, "Equipment", row.EquipmentName, "", 0)]);
                return new
                {
                    equipmentId = row.EquipmentId,
                    equipmentName = row.EquipmentName,
                    revision = row.Revision,
                    updatedAt = row.UpdatedAt,
                    nodeCount = row.NodeCount
                };
            }).ToList();

            return Ok(new { items, sequences });
        }

        [HttpGet("GetEquipment")]
        public async Task<IActionResult> GetEquipment([FromQuery] string equipmentId)
        {
            if (string.IsNullOrWhiteSpace(equipmentId))
            {
                return BadRequest("equipmentId is required.");
            }

            var id = equipmentId.Trim();
            var row = await _context.EquipmentTrees
                .AsNoTracking()
                .FirstOrDefaultAsync(item => item.EquipmentId == id);
            if (row == null)
            {
                return NotFound("Equipment was not found.");
            }

            return Ok(ToDetail(row));
        }

        [HttpPost("SaveEquipment")]
        public async Task<IActionResult> SaveEquipment([FromBody] SaveEquipmentRequest request)
        {
            var equipmentId = request.EquipmentId?.Trim() ?? string.Empty;
            var equipmentName = request.EquipmentName?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(equipmentId) || string.IsNullOrWhiteSpace(equipmentName))
            {
                return BadRequest("equipmentId and equipmentName are required.");
            }

            equipmentId = equipmentId.Trim();
            if (!NodeIdPattern.IsMatch(equipmentId) || !equipmentId.StartsWith("EQP-", StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest("equipmentId must use the EQP-01 format.");
            }

            var nodes = ReadNodes(request.Definition)
                .Select(node => node with
                {
                    Id = node.Id.Trim(),
                    ParentId = string.IsNullOrWhiteSpace(node.ParentId) ? null : node.ParentId.Trim()
                })
                .ToList();
            var errors = ValidateNodes(equipmentId, equipmentName, nodes);
            if (errors.Count > 0)
            {
                return BadRequest(new { message = "The equipment tree is not valid.", errors });
            }

            var otherRows = await _context.EquipmentTrees
                .AsNoTracking()
                .Where(row => row.EquipmentId != equipmentId)
                .Select(row => new { row.EquipmentId, row.Definition })
                .ToListAsync();
            var takenEquipmentIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var other in otherRows)
            {
                takenEquipmentIds.Add(other.EquipmentId);
                foreach (var node in ReadNodes(other.Definition))
                {
                    if (node.Id.StartsWith("EQP-", StringComparison.OrdinalIgnoreCase))
                    {
                        takenEquipmentIds.Add(node.Id);
                    }
                }
            }

            foreach (var node in nodes)
            {
                if (node.Id.StartsWith("EQP-", StringComparison.OrdinalIgnoreCase) && !takenEquipmentIds.Add(node.Id))
                {
                    errors.Add($"ID {node.Id} is already used by another equipment.");
                }
            }

            if (errors.Count > 0)
            {
                return BadRequest(new { message = "The equipment tree is not valid.", errors });
            }

            var json = JsonSerializer.Serialize(new { nodes = nodes.Select(ToStoredNode) });
            var existing = await _context.EquipmentTrees
                .FirstOrDefaultAsync(row => row.EquipmentId == equipmentId);
            if (existing == null)
            {
                existing = new EquipmentTree
                {
                    EquipmentId = equipmentId,
                    EquipmentName = equipmentName,
                    Definition = json,
                    Revision = 1,
                    CreatedAt = DateTime.UtcNow,
                    UpdatedAt = DateTime.UtcNow
                };
                _context.EquipmentTrees.Add(existing);
            }
            else
            {
                existing.EquipmentId = equipmentId;
                existing.EquipmentName = equipmentName;
                existing.Definition = json;
                existing.Revision += 1;
                existing.UpdatedAt = DateTime.UtcNow;
            }

            await _context.SaveChangesAsync();
            return Ok(ToDetail(existing));
        }

        [HttpDelete("DeleteEquipment")]
        public async Task<IActionResult> DeleteEquipment([FromQuery] string equipmentId)
        {
            if (string.IsNullOrWhiteSpace(equipmentId))
            {
                return BadRequest("equipmentId is required.");
            }

            var id = equipmentId.Trim();
            var existing = await _context.EquipmentTrees
                .FirstOrDefaultAsync(row => row.EquipmentId == id);
            if (existing == null)
            {
                return NotFound("Equipment was not found.");
            }

            _context.EquipmentTrees.Remove(existing);
            await _context.SaveChangesAsync();
            return Ok(new { message = "Equipment deleted successfully." });
        }

        private static object ToDetail(EquipmentTree row)
        {
            return new
            {
                id = row.Id,
                equipmentId = row.EquipmentId,
                equipmentName = row.EquipmentName,
                revision = row.Revision,
                updatedAt = row.UpdatedAt,
                definition = ReadDefinition(row.Definition)
            };
        }

        private static JsonElement ReadDefinition(string? definition)
        {
            using var document = JsonDocument.Parse(string.IsNullOrWhiteSpace(definition) ? """{"nodes":[]}""" : definition);
            return document.RootElement.Clone();
        }

        private static List<TreeNode> ReadNodes(JsonElement definition)
        {
            if (definition.ValueKind == JsonValueKind.String)
            {
                var text = definition.GetString();
                if (string.IsNullOrWhiteSpace(text))
                {
                    return [];
                }

                using var document = JsonDocument.Parse(text);
                return ReadNodes(document.RootElement.Clone());
            }

            if (definition.ValueKind != JsonValueKind.Object || !definition.TryGetProperty("nodes", out var nodes) || nodes.ValueKind != JsonValueKind.Array)
            {
                return [];
            }

            var result = new List<TreeNode>();
            foreach (var item in nodes.EnumerateArray())
            {
                if (item.ValueKind != JsonValueKind.Object)
                {
                    continue;
                }

                result.Add(new TreeNode(
                    ReadString(item, "id"),
                    ReadNullableString(item, "parentId"),
                    ReadString(item, "nodeType"),
                    ReadString(item, "name"),
                    ReadString(item, "description"),
                    ReadInt(item, "sortOrder"),
                    ReadAttributes(item)));
            }

            return result;
        }

        private static List<TreeNode> ReadNodes(string definition)
        {
            if (string.IsNullOrWhiteSpace(definition))
            {
                return [];
            }

            using var document = JsonDocument.Parse(definition);
            return ReadNodes(document.RootElement.Clone());
        }

        private static List<string> ValidateNodes(string equipmentId, string equipmentName, List<TreeNode> nodes)
        {
            var errors = new List<string>();
            if (nodes.Count == 0)
            {
                errors.Add("The equipment definition needs at least the equipment node.");
                return errors;
            }

            var byId = new Dictionary<string, TreeNode>(StringComparer.OrdinalIgnoreCase);
            foreach (var node in nodes)
            {
                if (string.IsNullOrWhiteSpace(node.Id) || !NodeIdPattern.IsMatch(node.Id))
                {
                    errors.Add($"Node \"{node.Name}\" needs an id like {ExpectedPrefix(node.NodeType)}-01.");
                    continue;
                }

                if (!byId.TryAdd(node.Id, node))
                {
                    errors.Add($"ID {node.Id} is duplicated in this equipment.");
                }

                var idPrefix = NodeIdPattern.Match(node.Id).Groups[1].Value;
                if (!TypePrefix.TryGetValue(node.NodeType, out var prefix) ||
                    !idPrefix.Equals(prefix, StringComparison.OrdinalIgnoreCase))
                {
                    errors.Add($"ID {node.Id} does not match node type {node.NodeType}.");
                }

                if (string.IsNullOrWhiteSpace(node.Name))
                {
                    errors.Add($"Node {node.Id} needs a name.");
                }
            }

            var roots = nodes.Where(node => string.IsNullOrWhiteSpace(node.ParentId) && node.NodeType == "Equipment").ToList();
            if (roots.Count != 1)
            {
                errors.Add("Each equipment definition must have one Equipment root.");
            }
            else if (!string.Equals(roots[0].Id, equipmentId, StringComparison.OrdinalIgnoreCase))
            {
                errors.Add("The equipment id must match the Equipment root id.");
            }
            else if (!string.Equals(roots[0].Name.Trim(), equipmentName, StringComparison.Ordinal))
            {
                errors.Add("The equipment name must match the Equipment root name.");
            }

            foreach (var node in nodes)
            {
                if (string.IsNullOrWhiteSpace(node.ParentId))
                {
                    if (node.NodeType != "Equipment")
                    {
                        errors.Add($"{node.NodeType} \"{node.Name}\" must be placed under its parent.");
                    }
                    continue;
                }

                if (!byId.TryGetValue(node.ParentId, out var parent))
                {
                    errors.Add($"Parent {node.ParentId} for \"{node.Name}\" is missing.");
                    continue;
                }

                if (!AllowedChildren.TryGetValue(parent.NodeType, out var allowed) || !allowed.Contains(node.NodeType))
                {
                    var allowedLabel = AllowedChildren.TryGetValue(parent.NodeType, out var next) && next.Length > 0
                        ? string.Join(" or ", next)
                        : "nothing";
                    errors.Add($"{parent.NodeType} \"{parent.Name}\" can only contain {allowedLabel}.");
                }
            }

            return errors;
        }

        private static void AbsorbEquipmentSequences(Dictionary<string, int> sequences, IEnumerable<TreeNode> nodes)
        {
            foreach (var node in nodes)
            {
                var match = NodeIdPattern.Match(node.Id ?? string.Empty);
                if (!match.Success)
                {
                    continue;
                }

                var prefix = match.Groups[1].Value.ToUpperInvariant();
                if (prefix != "EQP")
                {
                    continue;
                }

                var value = int.Parse(match.Groups[2].Value);
                sequences[prefix] = Math.Max(sequences.TryGetValue(prefix, out var current) ? current : 0, value);
            }
        }

        private static string ExpectedPrefix(string nodeType)
        {
            return TypePrefix.TryGetValue(nodeType, out var prefix) ? prefix : "NOD";
        }

        private static object ToStoredNode(TreeNode node)
        {
            var parentId = string.IsNullOrWhiteSpace(node.ParentId) ? null : node.ParentId;
            var name = node.Name.Trim();
            var description = node.Description ?? string.Empty;
            var attributes = (node.Attributes ?? [])
                .Where(item => !string.IsNullOrWhiteSpace(item.Name) || !string.IsNullOrWhiteSpace(item.Value))
                .Select(item => new
                {
                    id = string.IsNullOrWhiteSpace(item.Id) ? Guid.NewGuid().ToString("N") : item.Id,
                    name = item.Name.Trim(),
                    value = item.Value ?? string.Empty
                })
                .ToList();

            if (attributes.Count == 0)
            {
                return new
                {
                    id = node.Id,
                    parentId,
                    nodeType = node.NodeType,
                    name,
                    description,
                    sortOrder = node.SortOrder
                };
            }

            return new
            {
                id = node.Id,
                parentId,
                nodeType = node.NodeType,
                name,
                description,
                sortOrder = node.SortOrder,
                attributes
            };
        }

        private static List<NodeAttribute> ReadAttributes(JsonElement item)
        {
            if (!item.TryGetProperty("attributes", out var value) || value.ValueKind != JsonValueKind.Array)
            {
                return [];
            }

            var attributes = new List<NodeAttribute>();
            foreach (var entry in value.EnumerateArray())
            {
                if (entry.ValueKind != JsonValueKind.Object)
                {
                    continue;
                }

                var name = ReadString(entry, "name");
                var attributeValue = ReadString(entry, "value");
                if (string.IsNullOrWhiteSpace(name) && string.IsNullOrWhiteSpace(attributeValue))
                {
                    continue;
                }

                var id = ReadString(entry, "id");
                attributes.Add(new NodeAttribute(
                    string.IsNullOrWhiteSpace(id) ? Guid.NewGuid().ToString("N") : id,
                    name,
                    attributeValue));
            }

            return attributes;
        }

        private static string ReadString(JsonElement item, string name)
        {
            return item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
                ? value.GetString()?.Trim() ?? string.Empty
                : string.Empty;
        }

        private static string? ReadNullableString(JsonElement item, string name)
        {
            if (!item.TryGetProperty(name, out var value) || value.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
            {
                return null;
            }

            var text = value.ValueKind == JsonValueKind.String ? value.GetString() : value.ToString();
            return string.IsNullOrWhiteSpace(text) ? null : text.Trim();
        }

        private static int ReadInt(JsonElement item, string name)
        {
            if (!item.TryGetProperty(name, out var value))
            {
                return 0;
            }

            if (value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number))
            {
                return number;
            }

            return int.TryParse(value.ToString(), out var parsed) ? parsed : 0;
        }

        public class SaveEquipmentRequest
        {
            public string? EquipmentId { get; set; }

            public string? EquipmentName { get; set; }

            public JsonElement Definition { get; set; }
        }

        private sealed record NodeAttribute(string Id, string Name, string Value);

        private sealed record TreeNode(
            string Id,
            string? ParentId,
            string NodeType,
            string Name,
            string Description,
            int SortOrder,
            List<NodeAttribute>? Attributes = null);
    }
}

using Dapper;
using Primworth_API.IRepository;
using Primworth_API.Queries.__Pascal__;

namespace Primworth_API.Repository.__Pascal__
{
    /// <summary>
    /// Creates __Name__'s tables inside a tenant schema when the application is mapped, and again
    /// — harmlessly — on every later edit. Every statement must be idempotent.
    /// </summary>
    public class __Short__Provisioner : IApplicationProvisioner
    {
        /// <summary>Must equal public.application.provisioner_key for "__Name__".</summary>
        public const string Key = "__key__";

        public string ProvisionerKey => Key;
        public ApplicationScopeTarget Scope => ApplicationScopeTarget.__Scope__;

        private static string To => "__Scope__" == "SubProject" ? "sub_project" : "project";

        private static readonly (string Table, string DisplayName, string Description)[] TableComments =
        {
            ("__prefix__item", "__Name__ - Items", "Sample table. Replace with the application's own."),
        };

        public async Task ProvisionAsync(ApplicationProvisionContext ctx)
        {
            var schema = ctx.SchemaName;
            await ExecuteAsync(ctx, __Short__Ddl.CreateItem, schema);
            await ApplyTableCommentsAsync(ctx, schema);
        }

        /// <summary>How the tables behave in the Masters UI: reference data editable, the rest view-only.</summary>
        public IReadOnlyList<SchemaTableConfig> DescribeMastersUiRules() => new[]
        {
            new SchemaTableConfig { to = To, type = "tablename", to_copy = "__prefix__item", editable = true, open_table = true, hide = false, droppable = false },
            new SchemaTableConfig { to = To, type = "prefix", to_copy = "__prefix__", editable = false, open_table = true, hide = false, droppable = true },
        };

        private static Task<int> ExecuteAsync(ApplicationProvisionContext ctx, string sql, string schema, object? param = null)
            => ctx.Connection.ExecuteAsync(new CommandDefinition(sql.Replace("{schema}", schema), param, ctx.Transaction));

        private static async Task ApplyTableCommentsAsync(ApplicationProvisionContext ctx, string schema)
        {
            foreach (var (table, name, description) in TableComments)
            {
                var json = System.Text.Json.JsonSerializer.Serialize(new { n = name, d = description });
                var sql = $"COMMENT ON TABLE \"{schema}\".{table} IS '{json.Replace("'", "''")}';";
                await ctx.Connection.ExecuteAsync(new CommandDefinition(sql, transaction: ctx.Transaction));
            }
        }
    }
}

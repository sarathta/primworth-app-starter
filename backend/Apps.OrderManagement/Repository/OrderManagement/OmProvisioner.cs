using Dapper;
using Primworth_API.IRepository;
using Primworth_API.Queries.OrderManagement;

namespace Primworth_API.Repository.OrderManagement
{
    /// <summary>
    /// Ensures the order_management schema exists. Idempotent; runs again on later startups.
    /// </summary>
    public class OmProvisioner : IApplicationProvisioner
    {
        /// <summary>Must equal public.application.provisioner_key for "Order Management".</summary>
        public const string Key = "order_management";

        public string ProvisionerKey => Key;
        public ApplicationScopeTarget Scope => ApplicationScopeTarget.Project;

        public Task ProvisionAsync(ApplicationProvisionContext ctx)
            => ctx.Connection.ExecuteAsync(new CommandDefinition(
                OmDdl.CreateSchema.Replace("{schema}", OmDdl.SchemaName),
                transaction: ctx.Transaction));

        public IReadOnlyList<SchemaTableConfig> DescribeMastersUiRules() => Array.Empty<SchemaTableConfig>();
    }
}

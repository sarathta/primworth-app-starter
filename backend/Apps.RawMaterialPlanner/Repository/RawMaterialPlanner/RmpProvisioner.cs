using Dapper;
using Primworth_API.IRepository;
using Primworth_API.Queries.RawMaterialPlanner;

namespace Primworth_API.Repository.RawMaterialPlanner
{
    /// <summary>
    /// Creates the Raw Material Planner's tables inside a project schema when the application is
    /// mapped to that project, and again — harmlessly — on every later edit. Mirrors
    /// SlabYardProvisioner; the only structural difference is Scope = Project.
    ///
    /// Idempotency is the contract: every statement is CREATE … IF NOT EXISTS or
    /// INSERT … WHERE NOT EXISTS. There is deliberately no drop path; the platform never removes
    /// tenant tables on de-selection, and neither does this.
    /// </summary>
    public class RmpProvisioner : IApplicationProvisioner
    {
        /// <summary>Must equal public.application.provisioner_key for "Raw Material Planner".</summary>
        public const string Key = "raw_material_planner";

        public string ProvisionerKey => Key;

        /// <summary>Project-scoped: raw materials, prices and grade chemistry belong to the plant.</summary>
        public ApplicationScopeTarget Scope => ApplicationScopeTarget.Project;

        private static readonly (string Table, string DisplayName, string Description)[] TableComments =
        {
            ("rmp_measurement_unit",          "Raw Material Planner - Units",             "Units of measure used by materials and elements."),
            ("rmp_chemical_element",          "Raw Material Planner - Chemical Elements", "Elements tracked in material and grade chemistry."),
            ("rmp_raw_material_category",     "Raw Material Planner - Categories",        "Scrap, DRI, ferro alloys, fluxes and similar groupings."),
            ("rmp_raw_material",              "Raw Material Planner - Raw Materials",     "Charge materials available to the plant."),
            ("rmp_raw_material_composition",  "Raw Material Planner - Material Chemistry","Min / typical / max element content and yield per material."),
            ("rmp_raw_material_price",        "Raw Material Planner - Material Prices",   "Effective-dated cost per tonne."),
            ("rmp_grade_composition",         "Raw Material Planner - Grade Chemistry",   "Target chemistry per steel grade (grades come from gm_grade)."),
            ("rmp_grade_facility",            "Raw Material Planner - Grade Facilities",  "Which grades are produced at which facility (sub-project)."),
            ("rmp_grade_facility_allocation", "Raw Material Planner - Charge Allocation", "Target charge mix per grade per facility."),
            ("rmp_process_route",             "Raw Material Planner - Process Routes",    "Ordered production route per facility."),
            ("rmp_process_route_step",        "Raw Material Planner - Route Steps",       "Steps of a route, each on one equipment instance."),
            ("rmp_equipment_attr",            "Raw Material Planner - Equipment Data",    "Capacity and power figures for platform equipment."),
        };

        public async Task ProvisionAsync(ApplicationProvisionContext ctx)
        {
            var schema = ctx.SchemaName;

            // Parents before children — every statement below carries FKs to the ones above it.
            await ExecuteAsync(ctx, RmpDdl.CreateMeasurementUnit, schema);
            await ExecuteAsync(ctx, RmpDdl.CreateChemicalElement, schema);
            await ExecuteAsync(ctx, RmpDdl.CreateRawMaterialCategory, schema);
            await ExecuteAsync(ctx, RmpDdl.CreateRawMaterial, schema);
            await ExecuteAsync(ctx, RmpDdl.CreateRawMaterialComposition, schema);
            await ExecuteAsync(ctx, RmpDdl.CreateRawMaterialPrice, schema);
            await ExecuteAsync(ctx, RmpDdl.CreateGradeComposition, schema);
            await ExecuteAsync(ctx, RmpDdl.CreateGradeFacility, schema);
            await ExecuteAsync(ctx, RmpDdl.CreateGradeFacilityAllocation, schema);
            await ExecuteAsync(ctx, RmpDdl.CreateProcessRoute, schema);
            await ExecuteAsync(ctx, RmpDdl.CreateProcessRouteStep, schema);
            await ExecuteAsync(ctx, RmpDdl.CreateEquipmentAttr, schema);

            var seedParam = new { user_id = ctx.UserId == 0 ? (long?)null : ctx.UserId };
            await ExecuteAsync(ctx, RmpDdl.SeedMeasurementUnits, schema, seedParam);
            await ExecuteAsync(ctx, RmpDdl.SeedChemicalElements, schema, seedParam);
            await ExecuteAsync(ctx, RmpDdl.SeedRawMaterialCategories, schema, seedParam);

            await ApplyTableCommentsAsync(ctx, schema);
        }

        /// <summary>
        /// How the module's tables behave in the project Masters UI. Order matters: the first
        /// matching rule wins, so specific tables precede the rmp_ prefix catch-all.
        ///
        /// Reference data (units, elements, categories, raw materials) is plain customer-maintained
        /// data: editable, so the existing dynamic CRUD screens manage it and the module ships no
        /// screen of its own for it. Everything else is planning state owned by the module's own
        /// screens: viewable for support, not hand-edited.
        /// </summary>
        public IReadOnlyList<SchemaTableConfig> DescribeMastersUiRules() => new[]
        {
            Editable("rmp_measurement_unit"),
            Editable("rmp_chemical_element"),
            Editable("rmp_raw_material_category"),
            Editable("rmp_raw_material"),
            new SchemaTableConfig
            {
                to = "project", type = "prefix", to_copy = "rmp_",
                editable = false, open_table = true, hide = false, droppable = true,
            },
        };

        private static SchemaTableConfig Editable(string table) => new()
        {
            to = "project", type = "tablename", to_copy = table,
            editable = true, open_table = true, hide = false, droppable = false,
        };

        private static Task<int> ExecuteAsync(ApplicationProvisionContext ctx, string sql, string schema, object? param = null)
            => ctx.Connection.ExecuteAsync(new CommandDefinition(
                sql.Replace("{schema}", schema), param, ctx.Transaction));

        /// <summary>
        /// The platform's table-comment metadata format — SchemaReaderService reads keys "n"
        /// and "d" — so the tables show readable names in Masters instead of rmp_xxx.
        /// </summary>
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

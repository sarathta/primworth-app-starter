namespace Primworth_API.Queries.RawMaterialPlanner
{
    /// <summary>
    /// SQL for raw materials. "{schema}" is the only thing ever interpolated; every value is a
    /// Dapper parameter. Soft delete throughout: rows are flagged, never removed, so allocations
    /// and prices that reference a retired material keep their history.
    /// </summary>
    public static class RmpRawMaterialQueries
    {
        private const string Columns = @"
            m.raw_material_id, m.code, m.name, m.category_id, c.name AS category_name,
            m.unit_id, u.symbol AS unit_symbol, m.description, m.is_active,
            m.created_by, m.created_on, m.updated_by, m.updated_on";

        private const string From = @"
            FROM ""{schema}"".rmp_raw_material m
            JOIN ""{schema}"".rmp_raw_material_category c ON c.category_id = m.category_id
            JOIN ""{schema}"".rmp_measurement_unit u ON u.unit_id = m.unit_id";

        public const string GetAll = "SELECT " + Columns + From + @"
            WHERE m.is_deleted = FALSE
              AND (@category_id IS NULL OR m.category_id = @category_id)
              AND (@include_inactive OR m.is_active)
            ORDER BY m.code;";

        public const string GetById = "SELECT " + Columns + From + @"
            WHERE m.raw_material_id = @id AND m.is_deleted = FALSE;";

        public const string Insert = @"
            INSERT INTO ""{schema}"".rmp_raw_material
                (code, name, category_id, unit_id, description, is_active, created_by, updated_by)
            VALUES (@code, @name, @category_id, @unit_id, @description, @is_active, @user_id, @user_id)
            RETURNING raw_material_id;";

        public const string Update = @"
            UPDATE ""{schema}"".rmp_raw_material
               SET code = @code, name = @name, category_id = @category_id, unit_id = @unit_id,
                   description = @description, is_active = @is_active,
                   updated_by = @user_id, updated_on = NOW()
             WHERE raw_material_id = @id AND is_deleted = FALSE;";

        public const string SoftDelete = @"
            UPDATE ""{schema}"".rmp_raw_material
               SET is_deleted = TRUE, is_active = FALSE, updated_by = @user_id, updated_on = NOW()
             WHERE raw_material_id = @id AND is_deleted = FALSE;";
    }
}

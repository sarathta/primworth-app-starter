namespace Primworth_API.Queries.__Pascal__
{
    /// <summary>SQL for items. "{schema}" is the only interpolation; every value is a parameter.</summary>
    public static class __Short__ItemQueries
    {
        private const string Columns = @"
            item_id, code, name, description, is_active, created_by, created_on, updated_by, updated_on";

        public const string GetAll = "SELECT " + Columns + @"
            FROM ""{schema}"".__prefix__item
            WHERE is_deleted = FALSE AND (@include_inactive OR is_active)
            ORDER BY code;";

        public const string GetById = "SELECT " + Columns + @"
            FROM ""{schema}"".__prefix__item
            WHERE item_id = @id AND is_deleted = FALSE;";

        public const string Insert = @"
            INSERT INTO ""{schema}"".__prefix__item (code, name, description, is_active, created_by, updated_by)
            VALUES (@code, @name, @description, @is_active, @user_id, @user_id)
            RETURNING item_id;";

        public const string Update = @"
            UPDATE ""{schema}"".__prefix__item
               SET code = @code, name = @name, description = @description, is_active = @is_active,
                   updated_by = @user_id, updated_on = NOW()
             WHERE item_id = @id AND is_deleted = FALSE;";

        public const string SoftDelete = @"
            UPDATE ""{schema}"".__prefix__item
               SET is_deleted = TRUE, is_active = FALSE, updated_by = @user_id, updated_on = NOW()
             WHERE item_id = @id AND is_deleted = FALSE;";
    }
}

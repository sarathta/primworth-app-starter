namespace Primworth_API.Queries.__Pascal__
{
    /// <summary>
    /// Every table __Name__ owns, as idempotent DDL. "{schema}" is replaced by the provisioner.
    /// Start from the sample table and add yours below it — one constant per table, parents first.
    /// </summary>
    public static class __Short__Ddl
    {
        public const string CreateItem = @"
            CREATE TABLE IF NOT EXISTS ""{schema}"".__prefix__item (
                item_id     bigint GENERATED ALWAYS AS IDENTITY,
                code        varchar(50)  NOT NULL,
                name        varchar(150) NOT NULL,
                description text,
                is_active   boolean   NOT NULL DEFAULT TRUE,
                is_deleted  boolean   NOT NULL DEFAULT FALSE,
                created_by  bigint,
                created_on  timestamp NOT NULL DEFAULT NOW(),
                updated_by  bigint,
                updated_on  timestamp NOT NULL DEFAULT NOW(),
                CONSTRAINT pk___prefix__item PRIMARY KEY (item_id)
            );
            CREATE UNIQUE INDEX IF NOT EXISTS uq___prefix__item_code
                ON ""{schema}"".__prefix__item (LOWER(code)) WHERE is_deleted = FALSE;";

        /// <summary>Used by the schema context to tell "provisioned here" from "not enabled here".</summary>
        public const string ModuleTableExists = @"
            SELECT COUNT(*) FROM information_schema.tables
            WHERE table_schema = @schemaName AND table_name = '__prefix__item';";
    }
}

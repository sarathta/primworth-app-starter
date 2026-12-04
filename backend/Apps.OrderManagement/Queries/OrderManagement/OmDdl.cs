namespace Primworth_API.Queries.OrderManagement
{
    /// <summary>Order Management owns the PostgreSQL schema order_management.</summary>
    public static class OmDdl
    {
        public const string SchemaName = "order_management";

        public const string CreateSchema = @"CREATE SCHEMA IF NOT EXISTS ""{schema}"";";
    }
}

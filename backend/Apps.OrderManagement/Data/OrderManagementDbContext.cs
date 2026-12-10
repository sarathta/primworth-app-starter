using Microsoft.EntityFrameworkCore;

namespace Primworth_API.OrderManagement.Data;

public sealed class OrderManagementDbContext : DbContext
{
    public const string Schema = "order_management";

    public OrderManagementDbContext(DbContextOptions<OrderManagementDbContext> options) : base(options) { }

    public DbSet<SalesOrder> SalesOrders => Set<SalesOrder>();
    public DbSet<SalesOrderLine> SalesOrderLines => Set<SalesOrderLine>();
    public DbSet<ProductionOrder> ProductionOrders => Set<ProductionOrder>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<BilletType> BilletTypes => Set<BilletType>();
    public DbSet<BilletCode> BilletCodes => Set<BilletCode>();
    public DbSet<Customer> Customers => Set<Customer>();
    public DbSet<Grade> Grades => Set<Grade>();
    public DbSet<Size> Sizes => Set<Size>();
    public DbSet<RollMode> RollModes => Set<RollMode>();
    public DbSet<ProductFamilyMaster> ProductFamilyMasters => Set<ProductFamilyMaster>();
    public DbSet<RollingSchedule> RollingSchedules => Set<RollingSchedule>();
    public DbSet<RollingOrder> RollingOrders => Set<RollingOrder>();
    public DbSet<RollingScheduleRule> RollingScheduleRules => Set<RollingScheduleRule>();
    public DbSet<Recipe> Recipes => Set<Recipe>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema(Schema);
        modelBuilder.HasSequence<long>("production_order_seq", Schema);

        modelBuilder.Entity<SalesOrder>(entity =>
        {
            entity.ToTable("sales_orders");
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("now()");
            entity.HasIndex(e => e.SalesOrderNo).IsUnique().HasDatabaseName("ix_sales_orders_sales_order_no");
        });

        modelBuilder.Entity<SalesOrderLine>(entity =>
        {
            entity.ToTable("sales_order_lines");
            entity.Property(e => e.Status).HasDefaultValue("Open");
            entity.HasIndex(e => new { e.SalesOrderId, e.LineItemNo }).IsUnique();
            entity.HasOne(e => e.SalesOrder).WithMany(e => e.Lines).HasForeignKey(e => e.SalesOrderId);
        });

        modelBuilder.Entity<ProductionOrder>(entity =>
        {
            entity.ToTable("production_orders");
            entity.HasIndex(e => e.ProductionOrderNo).IsUnique().HasDatabaseName("ix_production_orders_po");
            entity.HasIndex(e => e.SalesOrderLineId).IsUnique();
            entity.HasOne(e => e.SalesOrderLine).WithOne(e => e.ProductionOrder).HasForeignKey<ProductionOrder>(e => e.SalesOrderLineId);
            entity.HasOne(e => e.OutputProduct).WithMany().HasForeignKey(e => e.OutputProductId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(e => e.ProductFamily).WithMany().HasForeignKey(e => e.ProductFamilyId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(e => e.ResolvedBillet).WithMany().HasForeignKey(e => e.BilletCodeId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(e => e.BilletType).WithMany().HasForeignKey(e => e.BilletTypeId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(e => e.RollingSchedule).WithMany(e => e.ProductionOrders).HasForeignKey(e => e.RollingScheduleId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<RollingSchedule>(entity =>
        {
            entity.ToTable("rolling_schedules");
            entity.Property(e => e.BdmSetupSpeed).HasDefaultValue(0m);
            entity.Property(e => e.TmSetupSpeed).HasDefaultValue(0m);
            entity.HasOne(e => e.Product).WithMany().HasForeignKey(e => e.ProductId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(e => e.BilletType).WithMany().HasForeignKey(e => e.BilletTypeId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(e => e.Recipe).WithMany(e => e.RollingSchedules).HasForeignKey(e => e.RecipeId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<Recipe>(entity =>
        {
            entity.ToTable("recipes");
            entity.Property(e => e.Name).IsRequired();
            entity.Property(e => e.BdmSetupSpeed).HasDefaultValue(0m);
            entity.Property(e => e.TmSetupSpeed).HasDefaultValue(0m);
            entity.Property(e => e.IsActive).HasDefaultValue(true);
            entity.Property(e => e.CreatedAt).HasDefaultValueSql("now()");
            entity.Property(e => e.UpdatedAt).HasDefaultValueSql("now()");
            entity.HasOne(e => e.ProductFamily).WithMany().HasForeignKey(e => e.ProductFamilyId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(e => e.BilletType).WithMany().HasForeignKey(e => e.BilletTypeId).OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(e => new { e.ProductFamilyId, e.BilletGrade })
                .IsUnique()
                .HasFilter("product_family_id IS NOT NULL AND billet_grade IS NOT NULL")
                .HasDatabaseName("ix_recipes_product_family_id_billet_grade");
        });

        modelBuilder.Entity<RollingScheduleRule>(entity =>
        {
            entity.ToTable("rolling_schedule_rules");
            entity.Property(e => e.Content).HasColumnType("jsonb");
            entity.HasIndex(e => e.Key).IsUnique();
            entity.Property(e => e.UpdatedAt).HasDefaultValueSql("now()");
        });

        modelBuilder.Entity<RollingOrder>(entity =>
        {
            entity.ToTable("rolling_orders");
            entity.HasIndex(e => new { e.RollingScheduleId, e.ProductionOrderId }).IsUnique();
            entity.HasOne(e => e.RollingSchedule).WithMany(e => e.Orders).HasForeignKey(e => e.RollingScheduleId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(e => e.ProductionOrder).WithMany().HasForeignKey(e => e.ProductionOrderId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Product>(entity =>
        {
            entity.ToTable("products");
            entity.Property(e => e.Name).HasColumnName("product");
            entity.Property(e => e.PiecesPerBundle).HasDefaultValue(30);
            entity.HasOne(e => e.ProductFamily).WithMany(e => e.Products).HasForeignKey(e => e.ProductFamilyId);
            entity.HasIndex(e => e.MaterialCode);
        });

        modelBuilder.Entity<BilletType>(entity =>
        {
            entity.ToTable("billet_types");
            entity.HasIndex(e => e.Name).IsUnique();
        });

        modelBuilder.Entity<BilletCode>(entity =>
        {
            entity.ToTable("billet_codes");
            entity.HasIndex(e => e.MaterialCode).IsUnique();
            entity.HasOne(e => e.BilletType).WithMany().HasForeignKey(e => e.BilletTypeId);
        });

        modelBuilder.Entity<Customer>(entity =>
        {
            entity.ToTable("customers_master");
            entity.HasIndex(e => e.Name).IsUnique();
        });

        modelBuilder.Entity<ProductFamilyMaster>(entity =>
        {
            entity.ToTable("product_families_master");
            entity.HasIndex(e => e.Name).IsUnique();
        });

        modelBuilder.Entity<Grade>(entity =>
        {
            entity.ToTable("grade_master");
            entity.HasIndex(e => e.Name).IsUnique();
        });

        modelBuilder.Entity<Size>(entity =>
        {
            entity.ToTable("sizes_master");
            entity.HasIndex(e => e.Name).IsUnique();
        });

        modelBuilder.Entity<RollMode>(entity =>
        {
            entity.ToTable("Roll_mode_masters");
            entity.HasIndex(e => e.Code).IsUnique();
        });

        foreach (var property in modelBuilder.Model.GetEntityTypes().SelectMany(t => t.GetProperties()))
        {
            if (property.ClrType == typeof(decimal) || property.ClrType == typeof(decimal?))
            {
                property.SetPrecision(18);
                property.SetScale(6);
            }
        }
    }
}

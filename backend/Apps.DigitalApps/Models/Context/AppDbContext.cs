using System;
using System.Collections.Generic;
using Microsoft.EntityFrameworkCore;
using NewFramework_Api.Models.Entities;

namespace NewFramework_Api.Models.Context;

public partial class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options)
        : base(options)
    {
    }

    public virtual DbSet<AppLogin> AppLogins { get; set; }

    public virtual DbSet<AreaMaster> AreaMasters { get; set; }

    public virtual DbSet<BreakdownLog> BreakdownLogs { get; set; }

    public virtual DbSet<BreakdownLogItem> BreakdownLogItems { get; set; }

    public virtual DbSet<BreakdownResolution> BreakdownResolutions { get; set; }

    public virtual DbSet<CrewPlan> CrewPlans { get; set; }

    public virtual DbSet<DepartmentMaster> DepartmentMasters { get; set; }

    public virtual DbSet<DesignationMaster> DesignationMasters { get; set; }

    public virtual DbSet<Document> Documents { get; set; }

    public virtual DbSet<DocumentMetadatum> DocumentMetadata { get; set; }

    public virtual DbSet<EmployeeMaster> EmployeeMasters { get; set; }

    public virtual DbSet<EquipmentTree> EquipmentTrees { get; set; }

    public virtual DbSet<GlobalMasterDiscipline> GlobalMasterDisciplines { get; set; }

    public virtual DbSet<GlobalMasterFrequency> GlobalMasterFrequencies { get; set; }

    public virtual DbSet<GlobalMasterSeverity> GlobalMasterSeverities { get; set; }

    public virtual DbSet<GlobalMasterStatus> GlobalMasterStatuses { get; set; }

    public virtual DbSet<GmEquipmentInstance> GmEquipmentInstances { get; set; }

    public virtual DbSet<GmEquipmentType> GmEquipmentTypes { get; set; }

    public virtual DbSet<GmFacilityInstance> GmFacilityInstances { get; set; }

    public virtual DbSet<GmFacilityType> GmFacilityTypes { get; set; }

    public virtual DbSet<Manufacturer> Manufacturers { get; set; }

    public virtual DbSet<MasterArea> MasterAreas { get; set; }

    public virtual DbSet<MasterComponentType> MasterComponentTypes { get; set; }

    public virtual DbSet<MasterDiscipline> MasterDisciplines { get; set; }

    public virtual DbSet<MasterDocumentType> MasterDocumentTypes { get; set; }

    public virtual DbSet<MasterEquipment> MasterEquipments { get; set; }

    public virtual DbSet<MasterPlant> MasterPlants { get; set; }

    public virtual DbSet<MasterSubCategory> MasterSubCategories { get; set; }

    public virtual DbSet<MetadataKey> MetadataKeys { get; set; }

    public virtual DbSet<MmsMasterChecklist> MmsMasterChecklists { get; set; }

    public virtual DbSet<MmsMasterPart> MmsMasterParts { get; set; }

    public virtual DbSet<MmsMasterSubsystem> MmsMasterSubsystems { get; set; }

    public virtual DbSet<PartsRequest> PartsRequests { get; set; }

    public virtual DbSet<PartsRequestItem> PartsRequestItems { get; set; }

    public virtual DbSet<PlanStatusMaster> PlanStatusMasters { get; set; }

    public virtual DbSet<PmChecklistHistory> PmChecklistHistories { get; set; }

    public virtual DbSet<PmSchedule> PmSchedules { get; set; }

    public virtual DbSet<PmScheduleItem> PmScheduleItems { get; set; }

    public virtual DbSet<Project> Projects { get; set; }

    public virtual DbSet<ProjectSubsystem> ProjectSubsystems { get; set; }

    public virtual DbSet<ShiftMaster> ShiftMasters { get; set; }

    public virtual DbSet<SubsystemChecklist> SubsystemChecklists { get; set; }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<AppLogin>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("pk_app_login");

            entity.ToTable("app_login", "mms");

            entity.HasIndex(e => e.Email, "uq_app_login_email").IsUnique();

            entity.HasIndex(e => e.EmpCode, "uq_app_login_emp_code").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Email)
                .HasMaxLength(200)
                .HasColumnName("email");
            entity.Property(e => e.EmpCode)
                .HasMaxLength(50)
                .HasColumnName("emp_code");
            entity.Property(e => e.FirstName)
                .HasMaxLength(100)
                .HasColumnName("first_name");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.LastName)
                .HasMaxLength(100)
                .HasColumnName("last_name");
            entity.Property(e => e.Password)
                .HasMaxLength(200)
                .HasColumnName("password");
        });

        modelBuilder.Entity<AreaMaster>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("area_master_pkey");

            entity.ToTable("area_master", "crew_planner");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Name)
                .HasMaxLength(100)
                .HasColumnName("name");
        });

        modelBuilder.Entity<BreakdownLog>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("breakdown_log_pkey");

            entity.ToTable("breakdown_log", "mms");

            entity.HasIndex(e => e.ProjectEquipmentId, "ix_breakdown_log_equipment");

            entity.HasIndex(e => e.StatusId, "ix_breakdown_log_status");

            entity.HasIndex(e => e.BreakdownCode, "uq_breakdown_log_code").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.ActualEndTime)
                .HasColumnType("timestamp without time zone")
                .HasColumnName("actual_end_time");
            entity.Property(e => e.ActualStartTime)
                .HasColumnType("timestamp without time zone")
                .HasColumnName("actual_start_time");
            entity.Property(e => e.AssignedTo)
                .HasMaxLength(50)
                .HasColumnName("assigned_to");
            entity.Property(e => e.BreakdownCode)
                .HasMaxLength(50)
                .HasColumnName("breakdown_code");
            entity.Property(e => e.CreatedBy)
                .HasMaxLength(50)
                .HasColumnName("created_by");
            entity.Property(e => e.CreatedOn)
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_on");
            entity.Property(e => e.EndTime)
                .HasColumnType("timestamp without time zone")
                .HasColumnName("end_time");
            entity.Property(e => e.FailureDescription).HasColumnName("failure_description");
            entity.Property(e => e.OccurredOn)
                .HasColumnType("timestamp without time zone")
                .HasColumnName("occurred_on");
            entity.Property(e => e.ProjectEquipmentId).HasColumnName("project_equipment_id");
            entity.Property(e => e.Remarks).HasColumnName("remarks");
            entity.Property(e => e.ReportedOn)
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("reported_on");
            entity.Property(e => e.SeverityId).HasColumnName("severity_id");
            entity.Property(e => e.StartTime)
                .HasColumnType("timestamp without time zone")
                .HasColumnName("start_time");
            entity.Property(e => e.StatusId).HasColumnName("status_id");
            entity.Property(e => e.UpdatedBy)
                .HasMaxLength(50)
                .HasColumnName("updated_by");
            entity.Property(e => e.UpdatedOn).HasColumnName("updated_on");

            entity.HasOne(d => d.ProjectEquipment).WithMany(p => p.BreakdownLogs)
                .HasForeignKey(d => d.ProjectEquipmentId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_breakdown_log_equipment");

            entity.HasOne(d => d.Severity).WithMany(p => p.BreakdownLogs)
                .HasForeignKey(d => d.SeverityId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_breakdown_log_severity");

            entity.HasOne(d => d.Status).WithMany(p => p.BreakdownLogs)
                .HasForeignKey(d => d.StatusId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_breakdown_log_status");
        });

        modelBuilder.Entity<BreakdownLogItem>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("breakdown_log_item_pkey");

            entity.ToTable("breakdown_log_item", "mms");

            entity.HasIndex(e => e.BreakdownLogId, "ix_breakdown_log_item_log");

            entity.HasIndex(e => new { e.BreakdownLogId, e.ProjectSubsystemId }, "uq_breakdown_log_item_subsystem").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.BreakdownLogId).HasColumnName("breakdown_log_id");
            entity.Property(e => e.ProjectSubsystemId).HasColumnName("project_subsystem_id");

            entity.HasOne(d => d.BreakdownLog).WithMany(p => p.BreakdownLogItems)
                .HasForeignKey(d => d.BreakdownLogId)
                .HasConstraintName("fk_breakdown_log_item_log");

            entity.HasOne(d => d.ProjectSubsystem).WithMany(p => p.BreakdownLogItems)
                .HasForeignKey(d => d.ProjectSubsystemId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_breakdown_log_item_subsystem");
        });

        modelBuilder.Entity<BreakdownResolution>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("breakdown_resolution_pkey");

            entity.ToTable("breakdown_resolution", "mms");

            entity.HasIndex(e => e.BreakdownLogId, "uq_breakdown_resolution").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.BreakdownLogId).HasColumnName("breakdown_log_id");
            entity.Property(e => e.ClosedBy)
                .HasMaxLength(50)
                .HasColumnName("closed_by");
            entity.Property(e => e.ClosedOn).HasColumnName("closed_on");
            entity.Property(e => e.CorrectiveAction).HasColumnName("corrective_action");
            entity.Property(e => e.CreatedBy)
                .HasMaxLength(50)
                .HasColumnName("created_by");
            entity.Property(e => e.CreatedOn)
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_on");
            entity.Property(e => e.LabourCost)
                .HasPrecision(12, 2)
                .HasColumnName("labour_cost");
            entity.Property(e => e.LabourHours)
                .HasPrecision(8, 2)
                .HasColumnName("labour_hours");
            entity.Property(e => e.PreventiveSuggestion).HasColumnName("preventive_suggestion");
            entity.Property(e => e.Remarks).HasColumnName("remarks");
            entity.Property(e => e.ResolutionDetails).HasColumnName("resolution_details");
            entity.Property(e => e.RootCause).HasColumnName("root_cause");
            entity.Property(e => e.UpdatedBy)
                .HasMaxLength(50)
                .HasColumnName("updated_by");
            entity.Property(e => e.UpdatedOn).HasColumnName("updated_on");

            entity.HasOne(d => d.BreakdownLog).WithOne(p => p.BreakdownResolution)
                .HasForeignKey<BreakdownResolution>(d => d.BreakdownLogId)
                .HasConstraintName("fk_breakdown_resolution_log");
        });

        modelBuilder.Entity<CrewPlan>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("crew_plan_pkey");

            entity.ToTable("crew_plan", "crew_planner");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.CreatedBy)
                .HasMaxLength(50)
                .HasColumnName("created_by");
            entity.Property(e => e.CreatedOn)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_on");
            entity.Property(e => e.EmployeeId)
                .HasMaxLength(20)
                .HasColumnName("employee_id");
            entity.Property(e => e.Isdeleted)
                .HasDefaultValue(false)
                .HasColumnName("isdeleted");
            entity.Property(e => e.PlanDate).HasColumnName("plan_date");
            entity.Property(e => e.Remarks)
                .HasMaxLength(200)
                .HasColumnName("remarks");
            entity.Property(e => e.ShiftId).HasColumnName("shift_id");
            entity.Property(e => e.StatusId).HasColumnName("status_id");
            entity.Property(e => e.UpdatedBy)
                .HasMaxLength(50)
                .HasColumnName("updated_by");
            entity.Property(e => e.UpdatedOn).HasColumnName("updated_on");

            entity.HasOne(d => d.Employee).WithMany(p => p.CrewPlans)
                .HasForeignKey(d => d.EmployeeId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("crew_plan_employee_id_fkey");

            entity.HasOne(d => d.Shift).WithMany(p => p.CrewPlans)
                .HasForeignKey(d => d.ShiftId)
                .HasConstraintName("crew_plan_shift_id_fkey");

            entity.HasOne(d => d.Status).WithMany(p => p.CrewPlans)
                .HasForeignKey(d => d.StatusId)
                .HasConstraintName("crew_plan_status_id_fkey");
        });

        modelBuilder.Entity<DepartmentMaster>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("department_master_pkey");

            entity.ToTable("department_master", "crew_planner");

            entity.HasIndex(e => e.Name, "department_master_department_name_key").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Name)
                .HasMaxLength(100)
                .HasColumnName("name");
        });

        modelBuilder.Entity<DesignationMaster>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("designation_master_pkey");

            entity.ToTable("designation_master", "crew_planner");

            entity.HasIndex(e => e.Name, "designation_master_designation_name_key").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Name)
                .HasMaxLength(100)
                .HasColumnName("name");
        });

        modelBuilder.Entity<Document>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("documents_pkey");

            entity.ToTable("documents", "kms");

            entity.HasIndex(e => e.DocumentNumber, "documents_document_number_key").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.DocumentNumber)
                .HasMaxLength(100)
                .HasColumnName("document_number");
            entity.Property(e => e.DocumentTypeId).HasColumnName("document_type_id");
            entity.Property(e => e.FileExtension)
                .HasMaxLength(20)
                .HasColumnName("file_extension");
            entity.Property(e => e.FileServerpath)
                .HasMaxLength(500)
                .HasColumnName("file_serverpath");
            entity.Property(e => e.FileSize).HasColumnName("file_size");
            entity.Property(e => e.OriginalFileName)
                .HasMaxLength(300)
                .HasColumnName("original_file_name");
            entity.Property(e => e.Remarks).HasColumnName("remarks");
            entity.Property(e => e.Status)
                .HasMaxLength(20)
                .HasDefaultValueSql("'ACTIVE'::character varying")
                .HasColumnName("status");
            entity.Property(e => e.StoredFileName)
                .HasMaxLength(300)
                .HasColumnName("stored_file_name");
            entity.Property(e => e.Title)
                .HasMaxLength(300)
                .HasColumnName("title");
            entity.Property(e => e.UploadedBy)
                .HasMaxLength(100)
                .HasColumnName("uploaded_by");
            entity.Property(e => e.UploadedOn)
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnType("timestamp without time zone")
                .HasColumnName("uploaded_on");
            entity.Property(e => e.VersionNo)
                .HasMaxLength(50)
                .HasColumnName("version_no");

            entity.HasOne(d => d.DocumentType).WithMany(p => p.Documents)
                .HasForeignKey(d => d.DocumentTypeId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("documents_document_type_id_fkey");
        });

        modelBuilder.Entity<DocumentMetadatum>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("document_metadata_pkey");

            entity.ToTable("document_metadata", "kms");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.DocumentId).HasColumnName("document_id");
            entity.Property(e => e.MetadataKeyId).HasColumnName("metadata_key_id");
            entity.Property(e => e.MetadataValue).HasColumnName("metadata_value");

            entity.HasOne(d => d.Document).WithMany(p => p.DocumentMetadata)
                .HasForeignKey(d => d.DocumentId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("document_metadata_document_id_fkey");

            entity.HasOne(d => d.MetadataKey).WithMany(p => p.DocumentMetadata)
                .HasForeignKey(d => d.MetadataKeyId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("document_metadata_metadata_key_id_fkey");
        });

        modelBuilder.Entity<EmployeeMaster>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("employee_master_pkey");

            entity.ToTable("employee_master", "crew_planner");

            entity.Property(e => e.Id)
                .HasMaxLength(150)
                .HasColumnName("id");
            entity.Property(e => e.AreaId).HasColumnName("area_id");
            entity.Property(e => e.CreatedBy)
                .HasMaxLength(150)
                .HasColumnName("created_by");
            entity.Property(e => e.CreatedOn)
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_on");
            entity.Property(e => e.DepartmentId).HasColumnName("department_id");
            entity.Property(e => e.DesignationId).HasColumnName("designation_id");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.Isdeleted)
                .HasDefaultValue(false)
                .HasColumnName("isdeleted");
            entity.Property(e => e.MobileNo)
                .HasMaxLength(15)
                .HasColumnName("mobile_no");
            entity.Property(e => e.Name)
                .HasMaxLength(150)
                .HasColumnName("name");
            entity.Property(e => e.Seqno)
                .ValueGeneratedOnAdd()
                .HasColumnName("seqno");
            entity.Property(e => e.Type)
                .HasMaxLength(50)
                .HasColumnName("type");

            entity.HasOne(d => d.Area).WithMany(p => p.EmployeeMasters)
                .HasForeignKey(d => d.AreaId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_employee_area");

            entity.HasOne(d => d.Department).WithMany(p => p.EmployeeMasters)
                .HasForeignKey(d => d.DepartmentId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_emp_department");

            entity.HasOne(d => d.Designation).WithMany(p => p.EmployeeMasters)
                .HasForeignKey(d => d.DesignationId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_emp_designation");
        });

        modelBuilder.Entity<EquipmentTree>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("equipment_tree_pkey");

            entity.ToTable("equipment_tree", "ima");

            entity.HasIndex(e => e.EquipmentId, "equipment_tree_equipment_id_key").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.CreatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("created_at");
            entity.Property(e => e.Definition)
                .HasColumnType("jsonb")
                .HasColumnName("definition");
            entity.Property(e => e.EquipmentId).HasColumnName("equipment_id");
            entity.Property(e => e.EquipmentName).HasColumnName("equipment_name");
            entity.Property(e => e.Revision)
                .HasDefaultValue(1)
                .HasColumnName("revision");
            entity.Property(e => e.UpdatedAt)
                .HasDefaultValueSql("now()")
                .HasColumnName("updated_at");
        });

        modelBuilder.Entity<GlobalMasterDiscipline>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("master_disciplines_pkey");

            entity.ToTable("global_master_disciplines", "mms");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.Name)
                .HasMaxLength(50)
                .HasColumnName("name");
        });

        modelBuilder.Entity<GlobalMasterFrequency>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("master_frequency_pkey");

            entity.ToTable("global_master_frequency", "mms");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.Name)
                .HasMaxLength(50)
                .HasColumnName("name");
        });

        modelBuilder.Entity<GlobalMasterSeverity>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("master_criticality_pkey");

            entity.ToTable("global_master_severity", "mms");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.Name)
                .HasMaxLength(50)
                .HasColumnName("name");
        });

        modelBuilder.Entity<GlobalMasterStatus>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("master_status_pkey");

            entity.ToTable("global_master_status", "mms");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.Name)
                .HasMaxLength(50)
                .HasColumnName("name");
        });

        modelBuilder.Entity<GmEquipmentInstance>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("project_equipment_pkey");

            entity.ToTable("gm_equipment_instance", "mms");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.EquipmentId).HasColumnName("equipment_id");
            entity.Property(e => e.InstallationDate).HasColumnName("installation_date");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.Manufacturer)
                .HasMaxLength(150)
                .HasColumnName("manufacturer");
            entity.Property(e => e.Model)
                .HasMaxLength(100)
                .HasColumnName("model");
            entity.Property(e => e.Name)
                .HasMaxLength(200)
                .HasColumnName("name");
            entity.Property(e => e.ProjectFacilityId).HasColumnName("project_facility_id");
            entity.Property(e => e.SerialNumber)
                .HasMaxLength(100)
                .HasColumnName("serial_number");
            entity.Property(e => e.SeverityId).HasColumnName("severity_id");

            entity.HasOne(d => d.Equipment).WithMany(p => p.GmEquipmentInstances)
                .HasForeignKey(d => d.EquipmentId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_project_equipment_type");

            entity.HasOne(d => d.ProjectFacility).WithMany(p => p.GmEquipmentInstances)
                .HasForeignKey(d => d.ProjectFacilityId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_project_equipment_facility");

            entity.HasOne(d => d.Severity).WithMany(p => p.GmEquipmentInstances)
                .HasForeignKey(d => d.SeverityId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_project_equipment_severity");
        });

        modelBuilder.Entity<GmEquipmentType>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("mms_master_equipment_pkey");

            entity.ToTable("gm_equipment_type", "mms");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.FacilityId).HasColumnName("facility_id");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.Name)
                .HasMaxLength(100)
                .HasColumnName("name");

            entity.HasOne(d => d.Facility).WithMany(p => p.GmEquipmentTypes)
                .HasForeignKey(d => d.FacilityId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_mms_master_equipment_facility");
        });

        modelBuilder.Entity<GmFacilityInstance>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("project_facility_pkey");

            entity.ToTable("gm_facility_instance", "mms");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.FacilityId).HasColumnName("facility_id");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.Name)
                .HasMaxLength(200)
                .HasColumnName("name");
            entity.Property(e => e.ProjectId).HasColumnName("project_id");

            entity.HasOne(d => d.Facility).WithMany(p => p.GmFacilityInstances)
                .HasForeignKey(d => d.FacilityId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_project_facility_type");

            entity.HasOne(d => d.Project).WithMany(p => p.GmFacilityInstances)
                .HasForeignKey(d => d.ProjectId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_project_facility_project");
        });

        modelBuilder.Entity<GmFacilityType>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("mms_master_facility_pkey");

            entity.ToTable("gm_facility_type", "mms");

            entity.HasIndex(e => e.Name, "uq_mms_master_facility_name").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.Name)
                .HasMaxLength(100)
                .HasColumnName("name");
        });

        modelBuilder.Entity<Manufacturer>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("manufacturers_pkey");

            entity.ToTable("manufacturers", "kms");

            entity.HasIndex(e => e.Name, "manufacturers_name_key").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Name)
                .HasMaxLength(100)
                .HasColumnName("name");
        });

        modelBuilder.Entity<MasterArea>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("master_area_pkey");

            entity.ToTable("master_area", "kms");

            entity.HasIndex(e => e.Name, "master_area_name_key").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Name)
                .HasMaxLength(100)
                .HasColumnName("name");
        });

        modelBuilder.Entity<MasterComponentType>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("master_component_types_pkey");

            entity.ToTable("master_component_types", "kms");

            entity.HasIndex(e => new { e.SubCategoryId, e.Name }, "unique_component").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Name)
                .HasMaxLength(100)
                .HasColumnName("name");
            entity.Property(e => e.SubCategoryId).HasColumnName("sub_category_id");

            entity.HasOne(d => d.SubCategory).WithMany(p => p.MasterComponentTypes)
                .HasForeignKey(d => d.SubCategoryId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("master_component_types_sub_category_id_fkey");
        });

        modelBuilder.Entity<MasterDiscipline>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("master_disciplines_pkey");

            entity.ToTable("master_disciplines", "kms");

            entity.HasIndex(e => e.Name, "master_disciplines_name_key").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Name)
                .HasMaxLength(50)
                .HasColumnName("name");
        });

        modelBuilder.Entity<MasterDocumentType>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("master_document_types_pkey");

            entity.ToTable("master_document_types", "kms");

            entity.HasIndex(e => new { e.ComponentTypeId, e.Name }, "unique_doc_type").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.ComponentTypeId).HasColumnName("component_type_id");
            entity.Property(e => e.Name)
                .HasMaxLength(100)
                .HasColumnName("name");

            entity.HasOne(d => d.ComponentType).WithMany(p => p.MasterDocumentTypes)
                .HasForeignKey(d => d.ComponentTypeId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("master_document_types_component_type_id_fkey");
        });

        modelBuilder.Entity<MasterEquipment>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("master_equipment_pkey");

            entity.ToTable("master_equipment", "kms");

            entity.HasIndex(e => e.Name, "master_equipment_name_key").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Name)
                .HasMaxLength(100)
                .HasColumnName("name");
        });

        modelBuilder.Entity<MasterPlant>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("master_plant_pkey");

            entity.ToTable("master_plant", "kms");

            entity.HasIndex(e => e.Name, "master_plant_name_key").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Name)
                .HasMaxLength(100)
                .HasColumnName("name");
        });

        modelBuilder.Entity<MasterSubCategory>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("master_sub_categories_pkey");

            entity.ToTable("master_sub_categories", "kms");

            entity.HasIndex(e => new { e.DisciplineId, e.Name }, "unique_sub_cat").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.DisciplineId).HasColumnName("discipline_id");
            entity.Property(e => e.Name)
                .HasMaxLength(100)
                .HasColumnName("name");

            entity.HasOne(d => d.Discipline).WithMany(p => p.MasterSubCategories)
                .HasForeignKey(d => d.DisciplineId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("master_sub_categories_discipline_id_fkey");
        });

        modelBuilder.Entity<MetadataKey>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("metadata_keys_pkey");

            entity.ToTable("metadata_keys", "kms");

            entity.HasIndex(e => e.DisplayOrder, "metadata_keys_display_order_key").IsUnique();

            entity.HasIndex(e => e.KeyName, "metadata_keys_key_name_key").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.ControlType)
                .HasMaxLength(20)
                .HasColumnName("control_type");
            entity.Property(e => e.DisplayName)
                .HasMaxLength(150)
                .HasColumnName("display_name");
            entity.Property(e => e.DisplayOrder).HasColumnName("display_order");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.IsMultiselect)
                .HasDefaultValue(false)
                .HasColumnName("is_multiselect");
            entity.Property(e => e.IsRequired)
                .HasDefaultValue(true)
                .HasColumnName("is_required");
            entity.Property(e => e.KeyName)
                .HasMaxLength(100)
                .HasColumnName("key_name");
        });

        modelBuilder.Entity<MmsMasterChecklist>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("mms_master_checklist_pkey");

            entity.ToTable("mms_master_checklist", "mms");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.CreatedBy)
                .HasMaxLength(50)
                .HasColumnName("created_by");
            entity.Property(e => e.CreatedOn)
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_on");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.HowToCheck).HasColumnName("how_to_check");
            entity.Property(e => e.InputRequired)
                .HasDefaultValue(true)
                .HasColumnName("input_required");
            entity.Property(e => e.InputType)
                .HasColumnType("character varying")
                .HasColumnName("input_type");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.IsMandatory)
                .HasDefaultValue(true)
                .HasColumnName("is_mandatory");
            entity.Property(e => e.Name)
                .HasMaxLength(200)
                .HasColumnName("name");
            entity.Property(e => e.WhatToCheck).HasColumnName("what_to_check");
        });

        modelBuilder.Entity<MmsMasterPart>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("mms_master_part_pkey");

            entity.ToTable("mms_master_part", "mms");

            entity.HasIndex(e => e.PartCode, "uq_mms_master_part_code").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Category)
                .HasMaxLength(100)
                .HasColumnName("category");
            entity.Property(e => e.CreatedBy)
                .HasMaxLength(50)
                .HasColumnName("created_by");
            entity.Property(e => e.CreatedOn)
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_on");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.IsStockItem)
                .HasDefaultValue(true)
                .HasColumnName("is_stock_item");
            entity.Property(e => e.Manufacturer)
                .HasMaxLength(150)
                .HasColumnName("manufacturer");
            entity.Property(e => e.MaxStockQty)
                .HasPrecision(12, 2)
                .HasColumnName("max_stock_qty");
            entity.Property(e => e.MinStockQty)
                .HasPrecision(12, 2)
                .HasDefaultValueSql("0")
                .HasColumnName("min_stock_qty");
            entity.Property(e => e.PartCode)
                .HasMaxLength(50)
                .HasColumnName("part_code");
            entity.Property(e => e.PartName)
                .HasMaxLength(200)
                .HasColumnName("part_name");
            entity.Property(e => e.PartType)
                .HasMaxLength(100)
                .HasColumnName("part_type");
            entity.Property(e => e.Remarks).HasColumnName("remarks");
            entity.Property(e => e.Specification).HasColumnName("specification");
            entity.Property(e => e.SubCategory)
                .HasMaxLength(100)
                .HasColumnName("sub_category");
            entity.Property(e => e.Uom)
                .HasMaxLength(30)
                .HasColumnName("uom");
        });

        modelBuilder.Entity<MmsMasterSubsystem>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("mms_master_subsystem_pkey");

            entity.ToTable("mms_master_subsystem", "mms");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.DisciplineId).HasColumnName("discipline_id");
            entity.Property(e => e.EquipmentId).HasColumnName("equipment_id");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.Name)
                .HasMaxLength(100)
                .HasColumnName("name");

            entity.HasOne(d => d.Discipline).WithMany(p => p.MmsMasterSubsystems)
                .HasForeignKey(d => d.DisciplineId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_mms_master_subsystem_discipline");

            entity.HasOne(d => d.Equipment).WithMany(p => p.MmsMasterSubsystems)
                .HasForeignKey(d => d.EquipmentId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_mms_master_subsystem_equipment");
        });

        modelBuilder.Entity<PartsRequest>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("parts_request_pkey");

            entity.ToTable("parts_request", "mms");

            entity.HasIndex(e => new { e.RequestFrom, e.ParentId, e.ProjectSubsystemId }, "ix_parts_request_parent_subsystem");

            entity.HasIndex(e => e.Code, "uq_parts_request_code").IsUnique();

            entity.HasIndex(e => new { e.RequestFrom, e.ParentId, e.ProjectSubsystemId }, "uq_parts_request_open_parent_subsystem")
                .IsUnique()
                .HasFilter("(status_id = 1)");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Code)
                .HasMaxLength(50)
                .HasColumnName("code");
            entity.Property(e => e.ParentId).HasColumnName("parent_id");
            entity.Property(e => e.ProjectSubsystemId).HasColumnName("project_subsystem_id");
            entity.Property(e => e.Remarks).HasColumnName("remarks");
            entity.Property(e => e.RequestFrom)
                .HasMaxLength(30)
                .HasColumnName("request_from");
            entity.Property(e => e.RequestedBy)
                .HasMaxLength(50)
                .HasColumnName("requested_by");
            entity.Property(e => e.RequestedOn)
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("requested_on");
            entity.Property(e => e.StatusId).HasColumnName("status_id");
            entity.Property(e => e.UpdatedBy)
                .HasMaxLength(50)
                .HasColumnName("updated_by");
            entity.Property(e => e.UpdatedOn).HasColumnName("updated_on");

            entity.HasOne(d => d.ProjectSubsystem).WithMany(p => p.PartsRequests)
                .HasForeignKey(d => d.ProjectSubsystemId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_parts_request_project_subsystem");

            entity.HasOne(d => d.Status).WithMany(p => p.PartsRequests)
                .HasForeignKey(d => d.StatusId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_parts_request_status");
        });

        modelBuilder.Entity<PartsRequestItem>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("parts_request_item_pkey");

            entity.ToTable("parts_request_item", "mms");

            entity.HasIndex(e => e.PartId, "ix_parts_request_item_part");

            entity.HasIndex(e => e.PartsRequestId, "ix_parts_request_item_request");

            entity.HasIndex(e => new { e.PartsRequestId, e.PartId }, "uq_parts_request_item_request_part").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.AllocatedBy)
                .HasMaxLength(50)
                .HasColumnName("allocated_by");
            entity.Property(e => e.AllocatedOn).HasColumnName("allocated_on");
            entity.Property(e => e.AllocatedQty)
                .HasPrecision(12, 2)
                .HasColumnName("allocated_qty");
            entity.Property(e => e.ConsumedBy)
                .HasMaxLength(50)
                .HasColumnName("consumed_by");
            entity.Property(e => e.ConsumedOn).HasColumnName("consumed_on");
            entity.Property(e => e.ConsumedQty)
                .HasPrecision(12, 2)
                .HasColumnName("consumed_qty");
            entity.Property(e => e.CreatedBy)
                .HasMaxLength(50)
                .HasColumnName("created_by");
            entity.Property(e => e.CreatedOn)
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_on");
            entity.Property(e => e.PartId).HasColumnName("part_id");
            entity.Property(e => e.PartsRequestId).HasColumnName("parts_request_id");
            entity.Property(e => e.Remarks).HasColumnName("remarks");
            entity.Property(e => e.RequestedQty)
                .HasPrecision(12, 2)
                .HasColumnName("requested_qty");
            entity.Property(e => e.ReturnedQty)
                .HasPrecision(12, 2)
                .HasColumnName("returned_qty");

            entity.HasOne(d => d.Part).WithMany(p => p.PartsRequestItems)
                .HasForeignKey(d => d.PartId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_parts_request_item_part");

            entity.HasOne(d => d.PartsRequest).WithMany(p => p.PartsRequestItems)
                .HasForeignKey(d => d.PartsRequestId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_parts_request_item_request");
        });

        modelBuilder.Entity<PlanStatusMaster>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("plan_status_master_pkey");

            entity.ToTable("plan_status_master", "crew_planner");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Code)
                .HasMaxLength(10)
                .HasColumnName("code");
            entity.Property(e => e.Name)
                .HasMaxLength(50)
                .HasColumnName("name");
        });

        modelBuilder.Entity<PmChecklistHistory>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("checklist_history_pkey");

            entity.ToTable("pm_checklist_history", "mms");

            entity.HasIndex(e => e.PmScheduleItemId, "ix_pm_checklist_history_schedule_item");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.ChecklistId).HasColumnName("checklist_id");
            entity.Property(e => e.CreatedBy)
                .HasMaxLength(50)
                .HasColumnName("created_by");
            entity.Property(e => e.CreatedOn)
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_on");
            entity.Property(e => e.EndTime)
                .HasComment("Close time (insert-only snapshot).")
                .HasColumnType("timestamp without time zone")
                .HasColumnName("end_time");
            entity.Property(e => e.IsChecked)
                .HasDefaultValue(false)
                .HasColumnName("is_checked");
            entity.Property(e => e.PmScheduleItemId).HasColumnName("pm_schedule_item_id");
            entity.Property(e => e.ProjectSubsystemId).HasColumnName("project_subsystem_id");
            entity.Property(e => e.Remarks).HasColumnName("remarks");
            entity.Property(e => e.StartTime)
                .HasComment("Copied from pm_schedule_item.start_time at close.")
                .HasColumnType("timestamp without time zone")
                .HasColumnName("start_time");
            entity.Property(e => e.Value)
                .HasMaxLength(500)
                .HasColumnName("value");

            entity.HasOne(d => d.Checklist).WithMany(p => p.PmChecklistHistories)
                .HasForeignKey(d => d.ChecklistId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_checklist_history_checklist");

            entity.HasOne(d => d.PmScheduleItem).WithMany(p => p.PmChecklistHistories)
                .HasForeignKey(d => d.PmScheduleItemId)
                .HasConstraintName("fk_checklist_history_schedule_item");

            entity.HasOne(d => d.ProjectSubsystem).WithMany(p => p.PmChecklistHistories)
                .HasForeignKey(d => d.ProjectSubsystemId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_checklist_history_subsystem");
        });

        modelBuilder.Entity<PmSchedule>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("pm_schedule_pkey");

            entity.ToTable("pm_schedule", "mms");

            entity.HasIndex(e => e.ScheduleCode, "uq_pm_schedule_code").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.CreatedBy)
                .HasMaxLength(50)
                .HasColumnName("created_by");
            entity.Property(e => e.CreatedOn)
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_on");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.EstimatedHours)
                .HasPrecision(8, 2)
                .HasColumnName("estimated_hours");
            entity.Property(e => e.FrequencyId).HasColumnName("frequency_id");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.NextDueDate).HasColumnName("next_due_date");
            entity.Property(e => e.ProjectEquipmentId).HasColumnName("project_equipment_id");
            entity.Property(e => e.ScheduleCode)
                .HasMaxLength(50)
                .HasColumnName("schedule_code");
            entity.Property(e => e.StatusId).HasColumnName("status_id");
            entity.Property(e => e.Title)
                .HasMaxLength(200)
                .HasColumnName("title");

            entity.HasOne(d => d.Frequency).WithMany(p => p.PmSchedules)
                .HasForeignKey(d => d.FrequencyId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_pm_schedule_frequency");

            entity.HasOne(d => d.ProjectEquipment).WithMany(p => p.PmSchedules)
                .HasForeignKey(d => d.ProjectEquipmentId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_pm_schedule_project_equipment");

            entity.HasOne(d => d.Status).WithMany(p => p.PmSchedules)
                .HasForeignKey(d => d.StatusId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_pm_schedule_status");
        });

        modelBuilder.Entity<PmScheduleItem>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("pm_schedule_item_pkey");

            entity.ToTable("pm_schedule_item", "mms");

            entity.HasIndex(e => e.AssignedEmployeeId, "ix_pm_schedule_item_assignee");

            entity.HasIndex(e => new { e.AssignedEmployeeId, e.NextDueDate }, "ix_pm_schedule_item_assignee_due");

            entity.HasIndex(e => new { e.PmScheduleId, e.DisciplineId }, "ix_pm_schedule_item_schedule_discipline");

            entity.HasIndex(e => new { e.PmScheduleId, e.ProjectSubsystemId }, "uq_pm_schedule_item_schedule_subsystem").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.AssignedEmployeeId)
                .HasMaxLength(150)
                .HasColumnName("assigned_employee_id");
            entity.Property(e => e.CreatedBy)
                .HasMaxLength(50)
                .HasColumnName("created_by");
            entity.Property(e => e.CreatedOn)
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_on");
            entity.Property(e => e.DisciplineId).HasColumnName("discipline_id");
            entity.Property(e => e.EndTime)
                .HasComment("Set on Close. Cleared on the next Start.")
                .HasColumnType("timestamp without time zone")
                .HasColumnName("end_time");
            entity.Property(e => e.NextDueDate).HasColumnName("next_due_date");
            entity.Property(e => e.PmScheduleId).HasColumnName("pm_schedule_id");
            entity.Property(e => e.ProjectSubsystemId).HasColumnName("project_subsystem_id");
            entity.Property(e => e.Remarks).HasColumnName("remarks");
            entity.Property(e => e.StartTime)
                .HasComment("Set on Start; cleared end_time at the same time. Overwritten next cycle.")
                .HasColumnType("timestamp without time zone")
                .HasColumnName("start_time");
            entity.Property(e => e.StatusId).HasColumnName("status_id");

            entity.HasOne(d => d.AssignedEmployee).WithMany(p => p.PmScheduleItems)
                .HasForeignKey(d => d.AssignedEmployeeId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_pm_schedule_item_employee");

            entity.HasOne(d => d.Discipline).WithMany(p => p.PmScheduleItems)
                .HasForeignKey(d => d.DisciplineId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_pm_schedule_item_discipline");

            entity.HasOne(d => d.PmSchedule).WithMany(p => p.PmScheduleItems)
                .HasForeignKey(d => d.PmScheduleId)
                .HasConstraintName("fk_pm_schedule_item_schedule");

            entity.HasOne(d => d.ProjectSubsystem).WithMany(p => p.PmScheduleItems)
                .HasForeignKey(d => d.ProjectSubsystemId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_pm_schedule_item_subsystem");

            entity.HasOne(d => d.Status).WithMany(p => p.PmScheduleItems)
                .HasForeignKey(d => d.StatusId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_pm_schedule_item_status");
        });

        modelBuilder.Entity<Project>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("projects_pkey");

            entity.ToTable("projects", "mms");

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.Name)
                .HasMaxLength(200)
                .HasColumnName("name");
        });

        modelBuilder.Entity<ProjectSubsystem>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("project_subsystem_pkey");

            entity.ToTable("project_subsystem", "mms");

            entity.HasIndex(e => new { e.ProjectEquipmentId, e.SubsystemId }, "uq_project_subsystem_type").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Description).HasColumnName("description");
            entity.Property(e => e.DisciplineId).HasColumnName("discipline_id");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.Name)
                .HasMaxLength(200)
                .HasColumnName("name");
            entity.Property(e => e.ProjectEquipmentId).HasColumnName("project_equipment_id");
            entity.Property(e => e.SubsystemId).HasColumnName("subsystem_id");

            entity.HasOne(d => d.Discipline).WithMany(p => p.ProjectSubsystems)
                .HasForeignKey(d => d.DisciplineId)
                .OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("fk_project_subsystem_discipline");

            entity.HasOne(d => d.ProjectEquipment).WithMany(p => p.ProjectSubsystems)
                .HasForeignKey(d => d.ProjectEquipmentId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_project_subsystem_equipment");

            entity.HasOne(d => d.Subsystem).WithMany(p => p.ProjectSubsystems)
                .HasForeignKey(d => d.SubsystemId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_project_subsystem_type");
        });

        modelBuilder.Entity<ShiftMaster>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("shift_master_pkey");

            entity.ToTable("shift_master", "crew_planner");

            entity.HasIndex(e => e.Name, "shift_master_shift_name_key").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.Code)
                .HasMaxLength(10)
                .HasColumnName("code");
            entity.Property(e => e.EndTime).HasColumnName("end_time");
            entity.Property(e => e.Name)
                .HasMaxLength(50)
                .HasColumnName("name");
            entity.Property(e => e.StartTime).HasColumnName("start_time");
        });

        modelBuilder.Entity<SubsystemChecklist>(entity =>
        {
            entity.HasKey(e => e.Id).HasName("subsystem_checklist_pkey");

            entity.ToTable("subsystem_checklist", "mms");

            entity.HasIndex(e => new { e.SubsystemId, e.ChecklistId }, "uq_subsystem_checklist").IsUnique();

            entity.Property(e => e.Id)
                .UseIdentityAlwaysColumn()
                .HasColumnName("id");
            entity.Property(e => e.ChecklistId).HasColumnName("checklist_id");
            entity.Property(e => e.CreatedBy)
                .HasMaxLength(50)
                .HasColumnName("created_by");
            entity.Property(e => e.CreatedOn)
                .HasDefaultValueSql("CURRENT_TIMESTAMP")
                .HasColumnName("created_on");
            entity.Property(e => e.IsActive)
                .HasDefaultValue(true)
                .HasColumnName("is_active");
            entity.Property(e => e.IsMandatory)
                .HasDefaultValue(true)
                .HasColumnName("is_mandatory");
            entity.Property(e => e.SequenceNo)
                .HasDefaultValue(1)
                .HasColumnName("sequence_no");
            entity.Property(e => e.SubsystemId).HasColumnName("subsystem_id");

            entity.HasOne(d => d.Checklist).WithMany(p => p.SubsystemChecklists)
                .HasForeignKey(d => d.ChecklistId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_subsystem_checklist_checklist");

            entity.HasOne(d => d.Subsystem).WithMany(p => p.SubsystemChecklists)
                .HasForeignKey(d => d.SubsystemId)
                .OnDelete(DeleteBehavior.ClientSetNull)
                .HasConstraintName("fk_subsystem_checklist_subsystem");
        });

        OnModelCreatingPartial(modelBuilder);
    }

    partial void OnModelCreatingPartial(ModelBuilder modelBuilder);
}

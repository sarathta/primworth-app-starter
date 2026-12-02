namespace Primworth_API.Queries.RawMaterialPlanner
{
    /// <summary>
    /// Every table the Raw Material Planner owns, as idempotent DDL against a project schema.
    /// "{schema}" is replaced by the provisioner with the already-sanitised schema name.
    ///
    /// Source of truth for the module's shape. sql/rmp_schema.sql in the template is a copy for
    /// working outside the platform; keep the two in step.
    /// </summary>
    public static class RmpDdl
    {
        // ── Reference data ──────────────────────────────────────────────────────────────────

        public const string CreateMeasurementUnit = @"
            CREATE TABLE IF NOT EXISTS ""{schema}"".rmp_measurement_unit (
                unit_id     bigint GENERATED ALWAYS AS IDENTITY,
                code        varchar(50)  NOT NULL,
                name        varchar(100) NOT NULL,
                symbol      varchar(30)  NOT NULL,
                is_active   boolean   NOT NULL DEFAULT TRUE,
                is_deleted  boolean   NOT NULL DEFAULT FALSE,
                created_by  bigint,
                created_on  timestamp NOT NULL DEFAULT NOW(),
                updated_by  bigint,
                updated_on  timestamp NOT NULL DEFAULT NOW(),
                CONSTRAINT pk_rmp_measurement_unit PRIMARY KEY (unit_id)
            );
            CREATE UNIQUE INDEX IF NOT EXISTS uq_rmp_measurement_unit_code
                ON ""{schema}"".rmp_measurement_unit (LOWER(code)) WHERE is_deleted = FALSE;";

        public const string CreateChemicalElement = @"
            CREATE TABLE IF NOT EXISTS ""{schema}"".rmp_chemical_element (
                element_id  bigint GENERATED ALWAYS AS IDENTITY,
                symbol      varchar(5)   NOT NULL,
                name        varchar(100) NOT NULL,
                unit_id     bigint,
                is_active   boolean   NOT NULL DEFAULT TRUE,
                is_deleted  boolean   NOT NULL DEFAULT FALSE,
                created_by  bigint,
                created_on  timestamp NOT NULL DEFAULT NOW(),
                updated_by  bigint,
                updated_on  timestamp NOT NULL DEFAULT NOW(),
                CONSTRAINT pk_rmp_chemical_element PRIMARY KEY (element_id),
                CONSTRAINT fk_rmp_chemical_element_unit_id FOREIGN KEY (unit_id)
                    REFERENCES ""{schema}"".rmp_measurement_unit (unit_id)
            );
            CREATE UNIQUE INDEX IF NOT EXISTS uq_rmp_chemical_element_symbol
                ON ""{schema}"".rmp_chemical_element (UPPER(symbol)) WHERE is_deleted = FALSE;";

        public const string CreateRawMaterialCategory = @"
            CREATE TABLE IF NOT EXISTS ""{schema}"".rmp_raw_material_category (
                category_id bigint GENERATED ALWAYS AS IDENTITY,
                code        varchar(50)  NOT NULL,
                name        varchar(150) NOT NULL,
                description text,
                is_active   boolean   NOT NULL DEFAULT TRUE,
                is_deleted  boolean   NOT NULL DEFAULT FALSE,
                created_by  bigint,
                created_on  timestamp NOT NULL DEFAULT NOW(),
                updated_by  bigint,
                updated_on  timestamp NOT NULL DEFAULT NOW(),
                CONSTRAINT pk_rmp_raw_material_category PRIMARY KEY (category_id)
            );
            CREATE UNIQUE INDEX IF NOT EXISTS uq_rmp_raw_material_category_code
                ON ""{schema}"".rmp_raw_material_category (LOWER(code)) WHERE is_deleted = FALSE;";

        // ── Raw materials ───────────────────────────────────────────────────────────────────

        public const string CreateRawMaterial = @"
            CREATE TABLE IF NOT EXISTS ""{schema}"".rmp_raw_material (
                raw_material_id bigint GENERATED ALWAYS AS IDENTITY,
                code            varchar(50)  NOT NULL,
                name            varchar(150) NOT NULL,
                category_id     bigint NOT NULL,
                unit_id         bigint NOT NULL,
                description     text,
                is_active       boolean   NOT NULL DEFAULT TRUE,
                is_deleted      boolean   NOT NULL DEFAULT FALSE,
                created_by      bigint,
                created_on      timestamp NOT NULL DEFAULT NOW(),
                updated_by      bigint,
                updated_on      timestamp NOT NULL DEFAULT NOW(),
                CONSTRAINT pk_rmp_raw_material PRIMARY KEY (raw_material_id),
                CONSTRAINT fk_rmp_raw_material_category_id FOREIGN KEY (category_id)
                    REFERENCES ""{schema}"".rmp_raw_material_category (category_id),
                CONSTRAINT fk_rmp_raw_material_unit_id FOREIGN KEY (unit_id)
                    REFERENCES ""{schema}"".rmp_measurement_unit (unit_id)
            );
            CREATE UNIQUE INDEX IF NOT EXISTS uq_rmp_raw_material_code
                ON ""{schema}"".rmp_raw_material (LOWER(code)) WHERE is_deleted = FALSE;
            CREATE INDEX IF NOT EXISTS ix_rmp_raw_material_category_id
                ON ""{schema}"".rmp_raw_material (category_id);";

        public const string CreateRawMaterialComposition = @"
            CREATE TABLE IF NOT EXISTS ""{schema}"".rmp_raw_material_composition (
                composition_id  bigint GENERATED ALWAYS AS IDENTITY,
                raw_material_id bigint NOT NULL,
                element_id      bigint NOT NULL,
                min_percent     numeric(10,4),
                typical_percent numeric(10,4),
                max_percent     numeric(10,4),
                yield_percent   numeric(10,4),
                created_by      bigint,
                created_on      timestamp NOT NULL DEFAULT NOW(),
                updated_by      bigint,
                updated_on      timestamp NOT NULL DEFAULT NOW(),
                CONSTRAINT pk_rmp_raw_material_composition PRIMARY KEY (composition_id),
                CONSTRAINT fk_rmp_raw_material_composition_raw_material_id FOREIGN KEY (raw_material_id)
                    REFERENCES ""{schema}"".rmp_raw_material (raw_material_id) ON DELETE CASCADE,
                CONSTRAINT fk_rmp_raw_material_composition_element_id FOREIGN KEY (element_id)
                    REFERENCES ""{schema}"".rmp_chemical_element (element_id),
                CONSTRAINT uq_rmp_raw_material_composition UNIQUE (raw_material_id, element_id),
                CONSTRAINT ck_rmp_raw_material_composition_range
                    CHECK (min_percent IS NULL OR max_percent IS NULL OR min_percent <= max_percent)
            );";

        public const string CreateRawMaterialPrice = @"
            CREATE TABLE IF NOT EXISTS ""{schema}"".rmp_raw_material_price (
                price_id        bigint GENERATED ALWAYS AS IDENTITY,
                raw_material_id bigint NOT NULL,
                cost_per_ton    numeric(14,2) NOT NULL,
                currency        char(3)  NOT NULL DEFAULT 'INR',
                valid_from      date     NOT NULL,
                valid_to        date,
                created_by      bigint,
                created_on      timestamp NOT NULL DEFAULT NOW(),
                updated_by      bigint,
                updated_on      timestamp NOT NULL DEFAULT NOW(),
                CONSTRAINT pk_rmp_raw_material_price PRIMARY KEY (price_id),
                CONSTRAINT fk_rmp_raw_material_price_raw_material_id FOREIGN KEY (raw_material_id)
                    REFERENCES ""{schema}"".rmp_raw_material (raw_material_id) ON DELETE CASCADE,
                CONSTRAINT ck_rmp_raw_material_price_dates CHECK (valid_to IS NULL OR valid_to >= valid_from)
            );
            CREATE INDEX IF NOT EXISTS ix_rmp_raw_material_price_lookup
                ON ""{schema}"".rmp_raw_material_price (raw_material_id, valid_from DESC);";

        // ── Grade chemistry — grades are the platform's gm_grade ────────────────────────────

        public const string CreateGradeComposition = @"
            CREATE TABLE IF NOT EXISTS ""{schema}"".rmp_grade_composition (
                grade_composition_id bigint GENERATED ALWAYS AS IDENTITY,
                grade_id        bigint NOT NULL,
                element_id      bigint NOT NULL,
                min_percent     numeric(10,4),
                typical_percent numeric(10,4),
                max_percent     numeric(10,4),
                created_by      bigint,
                created_on      timestamp NOT NULL DEFAULT NOW(),
                updated_by      bigint,
                updated_on      timestamp NOT NULL DEFAULT NOW(),
                CONSTRAINT pk_rmp_grade_composition PRIMARY KEY (grade_composition_id),
                CONSTRAINT fk_rmp_grade_composition_grade_id FOREIGN KEY (grade_id)
                    REFERENCES ""{schema}"".gm_grade (id),
                CONSTRAINT fk_rmp_grade_composition_element_id FOREIGN KEY (element_id)
                    REFERENCES ""{schema}"".rmp_chemical_element (element_id),
                CONSTRAINT uq_rmp_grade_composition UNIQUE (grade_id, element_id),
                CONSTRAINT ck_rmp_grade_composition_range
                    CHECK (min_percent IS NULL OR max_percent IS NULL OR min_percent <= max_percent)
            );";

        // ── Grade ↔ facility (a facility is a sub-project) and its charge allocation ────────

        public const string CreateGradeFacility = @"
            CREATE TABLE IF NOT EXISTS ""{schema}"".rmp_grade_facility (
                grade_facility_id bigint GENERATED ALWAYS AS IDENTITY,
                grade_id        bigint NOT NULL,
                sub_project_id  bigint NOT NULL,
                description     text,
                is_active       boolean   NOT NULL DEFAULT TRUE,
                is_deleted      boolean   NOT NULL DEFAULT FALSE,
                created_by      bigint,
                created_on      timestamp NOT NULL DEFAULT NOW(),
                updated_by      bigint,
                updated_on      timestamp NOT NULL DEFAULT NOW(),
                CONSTRAINT pk_rmp_grade_facility PRIMARY KEY (grade_facility_id),
                CONSTRAINT fk_rmp_grade_facility_grade_id FOREIGN KEY (grade_id)
                    REFERENCES ""{schema}"".gm_grade (id),
                CONSTRAINT fk_rmp_grade_facility_sub_project_id FOREIGN KEY (sub_project_id)
                    REFERENCES ""{schema}"".sys_sp_sub_project (sub_project_id),
                CONSTRAINT uq_rmp_grade_facility UNIQUE (grade_id, sub_project_id)
            );";

        public const string CreateGradeFacilityAllocation = @"
            CREATE TABLE IF NOT EXISTS ""{schema}"".rmp_grade_facility_allocation (
                allocation_id     bigint GENERATED ALWAYS AS IDENTITY,
                grade_facility_id bigint NOT NULL,
                raw_material_id   bigint NOT NULL,
                target_percent    numeric(10,4),
                min_percent       numeric(10,4),
                max_percent       numeric(10,4),
                is_active         boolean   NOT NULL DEFAULT TRUE,
                created_by        bigint,
                created_on        timestamp NOT NULL DEFAULT NOW(),
                updated_by        bigint,
                updated_on        timestamp NOT NULL DEFAULT NOW(),
                CONSTRAINT pk_rmp_grade_facility_allocation PRIMARY KEY (allocation_id),
                CONSTRAINT fk_rmp_grade_facility_allocation_grade_facility_id FOREIGN KEY (grade_facility_id)
                    REFERENCES ""{schema}"".rmp_grade_facility (grade_facility_id) ON DELETE CASCADE,
                CONSTRAINT fk_rmp_grade_facility_allocation_raw_material_id FOREIGN KEY (raw_material_id)
                    REFERENCES ""{schema}"".rmp_raw_material (raw_material_id),
                CONSTRAINT uq_rmp_grade_facility_allocation UNIQUE (grade_facility_id, raw_material_id),
                CONSTRAINT ck_rmp_grade_facility_allocation_range
                    CHECK (min_percent IS NULL OR max_percent IS NULL OR min_percent <= max_percent)
            );";

        // ── Process routes. equipment_instance_id lives in the SUB-PROJECT schema: no FK is
        //    possible across schemas, so the repository validates it on write. ───────────────

        public const string CreateProcessRoute = @"
            CREATE TABLE IF NOT EXISTS ""{schema}"".rmp_process_route (
                process_route_id bigint GENERATED ALWAYS AS IDENTITY,
                sub_project_id  bigint NOT NULL,
                name            varchar(150) NOT NULL,
                description     text,
                is_active       boolean   NOT NULL DEFAULT TRUE,
                is_deleted      boolean   NOT NULL DEFAULT FALSE,
                created_by      bigint,
                created_on      timestamp NOT NULL DEFAULT NOW(),
                updated_by      bigint,
                updated_on      timestamp NOT NULL DEFAULT NOW(),
                CONSTRAINT pk_rmp_process_route PRIMARY KEY (process_route_id),
                CONSTRAINT fk_rmp_process_route_sub_project_id FOREIGN KEY (sub_project_id)
                    REFERENCES ""{schema}"".sys_sp_sub_project (sub_project_id)
            );
            CREATE UNIQUE INDEX IF NOT EXISTS uq_rmp_process_route_name
                ON ""{schema}"".rmp_process_route (sub_project_id, LOWER(name)) WHERE is_deleted = FALSE;";

        public const string CreateProcessRouteStep = @"
            CREATE TABLE IF NOT EXISTS ""{schema}"".rmp_process_route_step (
                step_id               bigint GENERATED ALWAYS AS IDENTITY,
                process_route_id      bigint NOT NULL,
                step_order            integer NOT NULL,
                code                  varchar(50),
                name                  varchar(150) NOT NULL,
                equipment_instance_id bigint NOT NULL,
                duration_minutes      numeric(10,2),
                created_by            bigint,
                created_on            timestamp NOT NULL DEFAULT NOW(),
                updated_by            bigint,
                updated_on            timestamp NOT NULL DEFAULT NOW(),
                CONSTRAINT pk_rmp_process_route_step PRIMARY KEY (step_id),
                CONSTRAINT fk_rmp_process_route_step_process_route_id FOREIGN KEY (process_route_id)
                    REFERENCES ""{schema}"".rmp_process_route (process_route_id) ON DELETE CASCADE,
                CONSTRAINT uq_rmp_process_route_step_order UNIQUE (process_route_id, step_order),
                CONSTRAINT ck_rmp_process_route_step_order CHECK (step_order > 0)
            );";

        public const string CreateEquipmentAttr = @"
            CREATE TABLE IF NOT EXISTS ""{schema}"".rmp_equipment_attr (
                equipment_attr_id     bigint GENERATED ALWAYS AS IDENTITY,
                sub_project_id        bigint NOT NULL,
                equipment_instance_id bigint NOT NULL,
                nom_capacity          numeric(14,3),
                max_capacity          numeric(14,3),
                power_rating          numeric(14,3),
                scrap_bulk_vol        numeric(14,3),
                created_by            bigint,
                created_on            timestamp NOT NULL DEFAULT NOW(),
                updated_by            bigint,
                updated_on            timestamp NOT NULL DEFAULT NOW(),
                CONSTRAINT pk_rmp_equipment_attr PRIMARY KEY (equipment_attr_id),
                CONSTRAINT fk_rmp_equipment_attr_sub_project_id FOREIGN KEY (sub_project_id)
                    REFERENCES ""{schema}"".sys_sp_sub_project (sub_project_id),
                CONSTRAINT uq_rmp_equipment_attr UNIQUE (sub_project_id, equipment_instance_id)
            );";

        // ── Seeds (idempotent) ──────────────────────────────────────────────────────────────

        public const string SeedMeasurementUnits = @"
            INSERT INTO ""{schema}"".rmp_measurement_unit (code, name, symbol, created_by)
            SELECT v.code, v.name, v.symbol, @user_id FROM (VALUES
                ('PCT', 'Percent', '%'), ('T', 'Tonne', 't'), ('KG', 'Kilogram', 'kg'),
                ('MWH', 'Megawatt hour', 'MWh'), ('M3', 'Cubic metre', 'm³')
            ) AS v(code, name, symbol)
            WHERE NOT EXISTS (SELECT 1 FROM ""{schema}"".rmp_measurement_unit u WHERE LOWER(u.code) = LOWER(v.code));";

        public const string SeedChemicalElements = @"
            INSERT INTO ""{schema}"".rmp_chemical_element (symbol, name, unit_id, created_by)
            SELECT v.symbol, v.name,
                   (SELECT unit_id FROM ""{schema}"".rmp_measurement_unit WHERE code = 'PCT'),
                   @user_id
            FROM (VALUES
                ('C','Carbon'), ('Mn','Manganese'), ('Si','Silicon'), ('S','Sulphur'), ('P','Phosphorus'),
                ('Cr','Chromium'), ('Ni','Nickel'), ('Mo','Molybdenum'), ('Cu','Copper'), ('Al','Aluminium'),
                ('V','Vanadium'), ('Nb','Niobium'), ('Ti','Titanium'), ('B','Boron'), ('N','Nitrogen'), ('Fe','Iron')
            ) AS v(symbol, name)
            WHERE NOT EXISTS (SELECT 1 FROM ""{schema}"".rmp_chemical_element e WHERE UPPER(e.symbol) = UPPER(v.symbol));";

        public const string SeedRawMaterialCategories = @"
            INSERT INTO ""{schema}"".rmp_raw_material_category (code, name, created_by)
            SELECT v.code, v.name, @user_id FROM (VALUES
                ('SCRAP','Scrap'), ('DRI','Direct reduced iron'), ('HBI','Hot briquetted iron'),
                ('PIG_IRON','Pig iron'), ('HOT_METAL','Hot metal'), ('FERRO_ALLOY','Ferro alloy'),
                ('FLUX','Flux'), ('CARBON','Carbon / coke'), ('DEOXIDISER','Deoxidiser')
            ) AS v(code, name)
            WHERE NOT EXISTS (SELECT 1 FROM ""{schema}"".rmp_raw_material_category c WHERE LOWER(c.code) = LOWER(v.code));";

        /// <summary>Used by RmpSchemaContext to tell "mapped and provisioned" from "not enabled here".</summary>
        public const string ModuleTableExists = @"
            SELECT COUNT(*) FROM information_schema.tables
            WHERE table_schema = @schemaName AND table_name = 'rmp_raw_material';";
    }
}

import { type MigrateUpArgs, type MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_live_data_integrations_parameters_type" AS ENUM('text', 'integer', 'date', 'boolean');
  CREATE TYPE "public"."enum_live_data_integrations_parameters_origin" AS ENUM('record', 'block', 'override');
  CREATE TYPE "public"."enum_live_data_integrations_parameters_collection" AS ENUM('events', 'locations');
  CREATE TYPE "public"."enum_live_data_integrations_authentication" AS ENUM('none', 'bearer', 'header');
  CREATE TYPE "public"."enum_live_data_sources_parameters_placement" AS ENUM('path', 'query');
  CREATE TABLE "live_data_integrations_parameters" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "key" varchar NOT NULL,
    "label" varchar NOT NULL,
    "type" "enum_live_data_integrations_parameters_type" NOT NULL,
    "origin" "enum_live_data_integrations_parameters_origin" NOT NULL,
    "collection" "enum_live_data_integrations_parameters_collection",
    "default_value" jsonb,
    "options" jsonb
  );

  CREATE TABLE "live_data_integrations" (
    "id" serial PRIMARY KEY NOT NULL,
    "name" varchar NOT NULL,
    "key" varchar NOT NULL,
    "active" boolean DEFAULT true,
    "origin" varchar NOT NULL,
    "authentication" "enum_live_data_integrations_authentication" DEFAULT 'none' NOT NULL,
    "key_header" varchar,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "live_data_sources_parameters" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "key" varchar NOT NULL,
    "name" varchar NOT NULL,
    "placement" "enum_live_data_sources_parameters_placement" NOT NULL,
    "required" boolean DEFAULT true
  );

  CREATE TABLE "live_data_sources" (
    "id" serial PRIMARY KEY NOT NULL,
    "name" varchar NOT NULL,
    "active" boolean DEFAULT true,
    "integration_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "response_field" varchar,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "integration_secrets" (
    "id" serial PRIMARY KEY NOT NULL,
    "integration_id" integer NOT NULL,
    "ciphertext" varchar NOT NULL,
    "updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
    "created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  ALTER TABLE "events" ADD COLUMN "integration_data" jsonb;
  ALTER TABLE "_events_v" ADD COLUMN "version_integration_data" jsonb;
  ALTER TABLE "locations" ADD COLUMN "integration_data" jsonb;
  ALTER TABLE "_locations_v" ADD COLUMN "version_integration_data" jsonb;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "live_data_integrations_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "live_data_sources_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "integration_secrets_id" integer;
  ALTER TABLE "live_data_integrations_parameters" ADD CONSTRAINT "live_data_integrations_parameters_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."live_data_integrations"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "live_data_sources_parameters" ADD CONSTRAINT "live_data_sources_parameters_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."live_data_sources"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "live_data_sources" ADD CONSTRAINT "live_data_sources_integration_id_live_data_integrations_id_fk" FOREIGN KEY ("integration_id") REFERENCES "public"."live_data_integrations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "integration_secrets" ADD CONSTRAINT "integration_secrets_integration_id_live_data_integrations_id_fk" FOREIGN KEY ("integration_id") REFERENCES "public"."live_data_integrations"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "live_data_integrations_parameters_order_idx" ON "live_data_integrations_parameters" USING btree ("_order");
  CREATE INDEX "live_data_integrations_parameters_parent_id_idx" ON "live_data_integrations_parameters" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "live_data_integrations_key_idx" ON "live_data_integrations" USING btree ("key");
  CREATE INDEX "live_data_integrations_updated_at_idx" ON "live_data_integrations" USING btree ("updated_at");
  CREATE INDEX "live_data_integrations_created_at_idx" ON "live_data_integrations" USING btree ("created_at");
  CREATE INDEX "live_data_sources_parameters_order_idx" ON "live_data_sources_parameters" USING btree ("_order");
  CREATE INDEX "live_data_sources_parameters_parent_id_idx" ON "live_data_sources_parameters" USING btree ("_parent_id");
  CREATE INDEX "live_data_sources_integration_idx" ON "live_data_sources" USING btree ("integration_id");
  CREATE INDEX "live_data_sources_updated_at_idx" ON "live_data_sources" USING btree ("updated_at");
  CREATE INDEX "live_data_sources_created_at_idx" ON "live_data_sources" USING btree ("created_at");
  CREATE UNIQUE INDEX "integration_secrets_integration_idx" ON "integration_secrets" USING btree ("integration_id");
  CREATE INDEX "integration_secrets_updated_at_idx" ON "integration_secrets" USING btree ("updated_at");
  CREATE INDEX "integration_secrets_created_at_idx" ON "integration_secrets" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_live_data_integrations_fk" FOREIGN KEY ("live_data_integrations_id") REFERENCES "public"."live_data_integrations"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_live_data_sources_fk" FOREIGN KEY ("live_data_sources_id") REFERENCES "public"."live_data_sources"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_integration_secrets_fk" FOREIGN KEY ("integration_secrets_id") REFERENCES "public"."integration_secrets"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_live_data_integrations_id_idx" ON "payload_locked_documents_rels" USING btree ("live_data_integrations_id");
  CREATE INDEX "payload_locked_documents_rels_live_data_sources_id_idx" ON "payload_locked_documents_rels" USING btree ("live_data_sources_id");
  CREATE INDEX "payload_locked_documents_rels_integration_secrets_id_idx" ON "payload_locked_documents_rels" USING btree ("integration_secrets_id");`)

  await db.execute(sql`
    CREATE FUNCTION public.wkf_live_data_record_references(layout jsonb)
    RETURNS TABLE (path text[], kind text, target text, target_id integer)
    LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
    SET search_path = pg_catalog, public SET jit = off AS $wkf$
      WITH RECURSIVE blocks(value, path) AS (
        SELECT root.value, ARRAY[(root.position - 1)::text]
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(layout) = 'array' THEN layout END)
          WITH ORDINALITY AS root(value, position)
        UNION ALL
        SELECT child.value, block.path || ARRAY[container.name, (section.position - 1)::text, 'blocks', (child.position - 1)::text]
        FROM blocks block
        CROSS JOIN LATERAL (VALUES (CASE block.value->>'blockType'
          WHEN 'columnLayout' THEN 'columns' WHEN 'infoColumns' THEN 'columns'
          WHEN 'sectionGroup' THEN 'sections' WHEN 'infoGroup' THEN 'sections' WHEN 'tabs' THEN 'tabs'
        END)) AS container(name)
        CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(block.value->container.name) = 'array' THEN block.value->container.name END)
          WITH ORDINALITY AS section(value, position)
        CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(section.value->'blocks') = 'array' THEN section.value->'blocks' END)
          WITH ORDINALITY AS child(value, position)
      )
      SELECT block.path || ARRAY['bindings', (binding.position - 1)::text, 'record'],
        'polymorphic', binding.value#>>'{record,relationTo}',
        CASE WHEN binding.value#>>'{record,value}' ~ '^[0-9]{1,10}$'
          THEN (binding.value#>>'{record,value}')::integer END
      FROM blocks block
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(block.value->'bindings') = 'array' THEN block.value->'bindings' END)
        WITH ORDINALITY AS binding(value, position)
      WHERE block.value->>'blockType' = 'liveData' AND binding.value->>'mode' = 'record'
        AND binding.value#>>'{record,relationTo}' IN ('events', 'locations')
        AND CASE WHEN binding.value#>>'{record,value}' ~ '^[0-9]{1,10}$'
          THEN (binding.value#>>'{record,value}')::bigint BETWEEN 1 AND 2147483647 ELSE false END
    $wkf$;

    DO $wkf$
    DECLARE
      definition text := pg_get_functiondef('public.wkf_block_json_references(jsonb)'::regprocedure);
    BEGIN
      IF split_part(definition, '$function$', 2) = '' THEN
        RAISE EXCEPTION 'Cannot extend the JSONB block reference function';
      END IF;
      EXECUTE split_part(definition, '$function$', 1) || '$function$'
        || split_part(definition, '$function$', 2)
        || ' UNION ALL SELECT * FROM public.wkf_live_data_record_references(layout)'
        || '$function$';
    END
    $wkf$;
  `)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DO $wkf$
    DECLARE
      definition text := pg_get_functiondef('public.wkf_block_json_references(jsonb)'::regprocedure);
    BEGIN
      IF EXISTS (SELECT 1 FROM live_data_integrations) OR EXISTS (SELECT 1 FROM live_data_sources)
        OR EXISTS (SELECT 1 FROM integration_secrets)
        OR EXISTS (SELECT 1 FROM events WHERE integration_data IS NOT NULL)
        OR EXISTS (SELECT 1 FROM locations WHERE integration_data IS NOT NULL)
        OR EXISTS (SELECT 1 FROM _events_v WHERE version_integration_data IS NOT NULL)
        OR EXISTS (SELECT 1 FROM _locations_v WHERE version_integration_data IS NOT NULL) THEN
        RAISE EXCEPTION 'Restore a pre-migration backup to remove the live-data schema with saved data';
      END IF;
      EXECUTE replace(definition, ' UNION ALL SELECT * FROM public.wkf_live_data_record_references(layout)', '');
    END
    $wkf$;
    DROP FUNCTION public.wkf_live_data_record_references(jsonb);
    ALTER TABLE "payload_locked_documents_rels"
      DROP COLUMN "integration_secrets_id", DROP COLUMN "live_data_sources_id", DROP COLUMN "live_data_integrations_id";
    DROP TABLE "integration_secrets", "live_data_sources_parameters", "live_data_sources",
      "live_data_integrations_parameters", "live_data_integrations";
    ALTER TABLE "events" DROP COLUMN "integration_data";
    ALTER TABLE "_events_v" DROP COLUMN "version_integration_data";
    ALTER TABLE "locations" DROP COLUMN "integration_data";
    ALTER TABLE "_locations_v" DROP COLUMN "version_integration_data";
    DROP TYPE "public"."enum_live_data_integrations_parameters_type",
      "public"."enum_live_data_integrations_parameters_origin",
      "public"."enum_live_data_integrations_parameters_collection",
      "public"."enum_live_data_integrations_authentication",
      "public"."enum_live_data_sources_parameters_placement";
  `)
}

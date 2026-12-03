import { sql, type MigrateDownArgs, type MigrateUpArgs } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "member_profiles_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "tags_id" integer
  );

  CREATE TABLE "_member_profiles_v_rels" (
    "id" serial PRIMARY KEY NOT NULL,
    "order" integer,
    "parent_id" integer NOT NULL,
    "path" varchar NOT NULL,
    "tags_id" integer
  );

  DROP TABLE "member_profiles_games" CASCADE;
  DROP TABLE "_member_profiles_v_version_games" CASCADE;
  ALTER TABLE "member_profiles_rels" ADD CONSTRAINT "member_profiles_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."member_profiles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "member_profiles_rels" ADD CONSTRAINT "member_profiles_rels_tags_fk" FOREIGN KEY ("tags_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_member_profiles_v_rels" ADD CONSTRAINT "_member_profiles_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_member_profiles_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_member_profiles_v_rels" ADD CONSTRAINT "_member_profiles_v_rels_tags_fk" FOREIGN KEY ("tags_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "member_profiles_rels_order_idx" ON "member_profiles_rels" USING btree ("order");
  CREATE INDEX "member_profiles_rels_parent_idx" ON "member_profiles_rels" USING btree ("parent_id");
  CREATE INDEX "member_profiles_rels_path_idx" ON "member_profiles_rels" USING btree ("path");
  CREATE INDEX "member_profiles_rels_tags_id_idx" ON "member_profiles_rels" USING btree ("tags_id");
  CREATE INDEX "_member_profiles_v_rels_order_idx" ON "_member_profiles_v_rels" USING btree ("order");
  CREATE INDEX "_member_profiles_v_rels_parent_idx" ON "_member_profiles_v_rels" USING btree ("parent_id");
  CREATE INDEX "_member_profiles_v_rels_path_idx" ON "_member_profiles_v_rels" USING btree ("path");
  CREATE INDEX "_member_profiles_v_rels_tags_id_idx" ON "_member_profiles_v_rels" USING btree ("tags_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "member_profiles_games" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" varchar PRIMARY KEY NOT NULL,
    "title" varchar,
    "plays" boolean,
    "runs" boolean
  );

  CREATE TABLE "_member_profiles_v_version_games" (
    "_order" integer NOT NULL,
    "_parent_id" integer NOT NULL,
    "id" serial PRIMARY KEY NOT NULL,
    "title" varchar,
    "plays" boolean,
    "runs" boolean,
    "_uuid" varchar
  );

  DROP TABLE "member_profiles_rels" CASCADE;
  DROP TABLE "_member_profiles_v_rels" CASCADE;
  ALTER TABLE "member_profiles_games" ADD CONSTRAINT "member_profiles_games_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."member_profiles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_member_profiles_v_version_games" ADD CONSTRAINT "_member_profiles_v_version_games_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_member_profiles_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "member_profiles_games_order_idx" ON "member_profiles_games" USING btree ("_order");
  CREATE INDEX "member_profiles_games_parent_id_idx" ON "member_profiles_games" USING btree ("_parent_id");
  CREATE INDEX "_member_profiles_v_version_games_order_idx" ON "_member_profiles_v_version_games" USING btree ("_order");
  CREATE INDEX "_member_profiles_v_version_games_parent_id_idx" ON "_member_profiles_v_version_games" USING btree ("_parent_id");`)
}

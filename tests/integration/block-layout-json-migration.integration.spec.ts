import { postgresAdapter, sql, type MigrateUpArgs } from '@payloadcms/db-postgres'
import { createLocalReq, getPayload, initTransaction, killTransaction } from 'payload'
import { expect, it } from 'vitest'

import {
  findListingViewUses,
  preventDeletingUsedListingView,
  reassignListingViewUses,
} from '@/modules/content/listing-view-usage'
import config from '@/payload.config'
import { installBlockJSONForeignKeys } from '../../migrations/lib/block-json-foreign-keys'
import { convertBlockLayoutStorage } from '../../migrations/lib/block-layout-json'

async function withMigrationTransaction(run: (args: MigrateUpArgs) => Promise<void>) {
  const payload = await getPayload({ config })
  const req = await createLocalReq({}, payload)
  await initTransaction(req)
  try {
    const transactionID = await req.transactionID
    const transaction = transactionID == null ? undefined : payload.db.sessions?.[transactionID]?.db
    if (!transaction) throw new Error('Missing migration transaction')
    await run({ db: transaction, payload, req } as MigrateUpArgs)
  } finally {
    await killTransaction(req)
  }
}

it('preserves native delete behavior on the live layout, drafts and historical versions', async () => {
  await withMigrationTransaction(async (args) => {
    const { db, payload, req } = args
    const {
      rows: [page, targetPage],
    } = await db.execute<{ id: number }>(sql`
      INSERT INTO pages(title) VALUES ('Foreign key owner'), ('Foreign key target') RETURNING id
    `)
    const {
      rows: [media],
    } = await db.execute<{ id: number }>(sql`
      INSERT INTO media(alt) VALUES ('Image used in both versions') RETURNING id
    `)
    const {
      rows: [removedGroup, retainedGroup],
    } = await db.execute<{ id: number }>(sql`
      INSERT INTO tag_groups(name,slug)
      VALUES ('Removed','removed-fk-group'), ('Retained','retained-fk-group') RETURNING id
    `)
    await db.execute(
      sql`
      INSERT INTO pages_blocks_card (_parent_id,_path,_order,id,image_id,destination_page_id)
        VALUES (${page.id},'layout',1,'fk-card',${media.id},${targetPage.id});
      INSERT INTO pages_blocks_listing (_parent_id,_path,_order,id)
        VALUES (${page.id},'layout',2,'fk-listing');
      INSERT INTO pages_blocks_listing_items (_parent_id,_order,id)
        VALUES ('fk-listing',1,'fk-item');
      INSERT INTO pages_rels (parent_id,path,"order",pages_id,tag_groups_id)
        VALUES (${page.id},'layout.1.items.0.item',NULL,${targetPage.id},NULL),
               (${page.id},'layout.1.filterTagGroups',1,NULL,${removedGroup.id}),
               (${page.id},'layout.1.filterTagGroups',2,NULL,${retainedGroup.id});
      INSERT INTO _pages_v (parent_id,version__status,latest,autosave)
        VALUES (${page.id},'published',false,false), (${page.id},'draft',true,true);
      INSERT INTO _pages_v_blocks_card (_parent_id,_path,_order,_uuid,image_id,destination_page_id)
        SELECT id,'version.layout',1,'fk-card',${media.id},${targetPage.id}
        FROM _pages_v WHERE parent_id=${page.id};
    `.inlineParams(),
    )
    const removeTargets = () =>
      db.execute(
        sql`
      DELETE FROM media WHERE id=${media.id};
      DELETE FROM pages WHERE id=${targetPage.id};
      DELETE FROM tag_groups WHERE id=${removedGroup.id};
    `.inlineParams(),
      )
    await db.execute(sql`SAVEPOINT before_relational_delete`)
    await removeTargets()
    const relational = await payload.db.findOne<{ id: number; layout: unknown }>({
      collection: 'pages',
      req,
      where: { id: { equals: page.id } },
    })
    const historical = await payload.db.findVersions({
      collection: 'pages',
      req,
      sort: 'id',
      pagination: false,
      where: { parent: { equals: page.id } },
    })
    await db.execute(sql`ROLLBACK TO SAVEPOINT before_relational_delete`)

    await convertBlockLayoutStorage(args)
    await installBlockJSONForeignKeys(db)
    await removeTargets()
    const {
      rows: [current],
    } = await db.execute(sql`SELECT layout FROM pages WHERE id=${page.id}`)
    const { rows: versions } = await db.execute(sql`
      SELECT version_layout,latest,autosave FROM _pages_v WHERE parent_id=${page.id} ORDER BY id
    `)
    expect(current.layout).toEqual(JSON.parse(JSON.stringify(relational?.layout)))
    expect(versions.map((row) => row.version_layout)).toEqual(
      historical.docs.map((version) => JSON.parse(JSON.stringify(version.version.layout))),
    )
    expect(versions).toMatchObject([
      { latest: false, autosave: false },
      { latest: true, autosave: true },
    ])
    expect(current.layout).toMatchObject([
      { image: null, destinationPage: null },
      { items: [{ id: 'fk-item' }], filterTagGroups: [retainedGroup.id] },
    ])

    await db.execute(sql`SAVEPOINT before_invalid_reference`)
    await expect(
      db.execute(
        sql`UPDATE pages SET layout = jsonb_set(layout,'{0,image}',to_jsonb(${media.id}::integer)) WHERE id=${page.id}`,
      ),
    ).rejects.toThrow()
    await db.execute(sql`ROLLBACK TO SAVEPOINT before_invalid_reference`)
    await db.execute(sql`DELETE FROM pages WHERE id=${page.id}`)
    expect(
      (
        await db.execute(sql`
      SELECT 1 FROM _block_layout_references WHERE owner_table='pages' AND owner_id=${page.id}
    `)
      ).rows,
    ).toEqual([])
  })
}, 60_000)

it('copies the published layout and each historical snapshot independently, including empty layouts', async () => {
  await withMigrationTransaction(async (args) => {
    const { db } = args
    const {
      rows: [page],
    } = await db.execute<{ id: number }>(
      sql`INSERT INTO pages(title,_status) VALUES ('Migration fixture','published') RETURNING id`,
    )
    await db.execute(
      sql`
      INSERT INTO pages_blocks_heading (_parent_id, _path, _order, id, heading)
      VALUES (${page.id}, 'layout', 3, 'heading-id', 'Published heading');
      INSERT INTO pages_blocks_spacer (_parent_id, _path, _order, id)
      VALUES (${page.id}, 'layout', 1, 'spacer-id');
    `.inlineParams(),
    )
    const { rows: versions } = await db.execute<{ id: number }>(sql`
      INSERT INTO _pages_v (parent_id, version__status, latest, autosave)
      VALUES (${page.id},'published',false,false), (${page.id},'draft',true,true) RETURNING id
    `)
    await db.execute(sql`INSERT INTO _pages_v_blocks_heading (_parent_id,_path,_order,_uuid,heading)
      VALUES (${versions[0].id},'version.layout',1,'heading-id','Historical heading')`)
    const {
      rows: [tagGroup],
    } = await db.execute<{ id: number }>(
      sql`INSERT INTO tag_groups(name,slug) VALUES ('Migration test','migration-tag-group') RETURNING id`,
    )
    await db.execute(
      sql`INSERT INTO pages_blocks_listing (_parent_id,_path,_order,id) VALUES (${page.id},'layout',4,'listing-id')`,
    )
    await db.execute(
      sql`INSERT INTO pages_rels(parent_id,path,"order",tag_groups_id) VALUES (${page.id},'layout.2.filterTagGroups',1,${tagGroup.id})`,
    )
    const {
      rows: [tag],
    } = await db.execute<{ id: number }>(
      sql`INSERT INTO tags(name,slug) VALUES ('Migration tag','migration-tag') RETURNING id`,
    )
    await db.execute(
      sql`INSERT INTO pages_rels(parent_id,path,"order",tags_id) VALUES (${page.id},'tags',1,${tag.id})`,
    )
    const {
      rows: [image],
    } = await db.execute<{ id: number }>(
      sql`INSERT INTO media(alt) VALUES ('Layout fixture image') RETURNING id`,
    )
    await db.execute(
      sql`
      INSERT INTO pages_blocks_section_group (_parent_id,_path,_order,id) VALUES (${page.id},'layout',5,'section');
      INSERT INTO pages_blocks_section_group_sections (_parent_id,_order,id) VALUES ('section',1,'section-row');
      INSERT INTO pages_blocks_tabs (_parent_id,_path,_order,id) VALUES (${page.id},'layout.3.sections.0.blocks',1,'tabs');
      INSERT INTO pages_blocks_tabs_tabs (_parent_id,_order,id,label) VALUES ('tabs',1,'tab-row','Tab');
      INSERT INTO pages_blocks_column_layout (_parent_id,_path,_order,id) VALUES (${page.id},'layout.3.sections.0.blocks.0.tabs.0.blocks',1,'columns');
      INSERT INTO pages_blocks_column_layout_columns (_parent_id,_order,id) VALUES ('columns',1,'column-row');
      INSERT INTO pages_blocks_card (_parent_id,_path,_order,id,image_id) VALUES (${page.id},'layout.3.sections.0.blocks.0.tabs.0.blocks.0.columns.0.blocks',1,'card',${image.id});
    `.inlineParams(),
    )
    const counts = await convertBlockLayoutStorage(args)
    expect(counts.removedTables).toBe(396)
    expect(
      (await db.execute(sql`SELECT to_regclass('public.pages_blocks_listing') AS obsolete`)).rows,
    ).toEqual([{ obsolete: null }])
    expect(
      (await db.execute(sql`SELECT path,tags_id FROM pages_rels WHERE parent_id=${page.id}`)).rows,
    ).toEqual([{ path: 'tags', tags_id: tag.id }])
    expect(counts.versions).toBeGreaterThanOrEqual(2)
    const current = await db.execute(sql`SELECT layout FROM pages WHERE id=${page.id}`)
    expect(current.rows[0].layout).toMatchObject([
      { id: 'spacer-id', blockType: 'spacer' },
      { id: 'heading-id', heading: 'Published heading' },
      { id: 'listing-id', filterTagGroups: [tagGroup.id] },
      {
        id: 'section',
        sections: [
          {
            id: 'section-row',
            blocks: [
              {
                id: 'tabs',
                tabs: [
                  {
                    id: 'tab-row',
                    blocks: [
                      {
                        id: 'columns',
                        columns: [{ id: 'column-row', blocks: [{ id: 'card', image: image.id }] }],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ])
    const history = await db.execute(
      sql`SELECT version_layout, latest, autosave FROM _pages_v WHERE parent_id=${page.id} ORDER BY id`,
    )
    expect(history.rows).toMatchObject([
      {
        version_layout: [{ id: 'heading-id', heading: 'Historical heading' }],
        latest: false,
        autosave: false,
      },
      { version_layout: [], latest: true, autosave: true },
    ])
  })
}, 60_000)

it('guards tag groups and locations still referenced by current blocks or the latest draft', async () => {
  await withMigrationTransaction(async (args) => {
    const { db, payload, req } = args
    const {
      rows: [page],
    } = await db.execute<{ id: number }>(sql`
      INSERT INTO pages(title,_status) VALUES ('Referenced configuration','published') RETURNING id
    `)
    const {
      rows: [group],
    } = await db.execute<{ id: number }>(sql`
      INSERT INTO tag_groups(name,slug) VALUES ('Referenced group','referenced-group') RETURNING id
    `)
    const {
      rows: [location],
    } = await db.execute<{ id: number }>(sql`
      INSERT INTO locations(venue_name) VALUES ('Referenced location') RETURNING id
    `)
    await db.execute(
      sql`
      INSERT INTO pages_blocks_listing (_parent_id,_path,_order,id)
        VALUES (${page.id},'layout',1,'guard-listing');
      INSERT INTO pages_rels (parent_id,path,"order",tag_groups_id)
        VALUES (${page.id},'layout.0.filterTagGroups',1,${group.id});
      INSERT INTO _pages_v (parent_id,version__status,latest,autosave)
        VALUES (${page.id},'draft',true,true), (${page.id},'draft',false,true);
      INSERT INTO _pages_v_blocks_listing (_parent_id,_path,_order,_uuid)
        SELECT id,'version.layout',1,'location-listing' FROM _pages_v WHERE parent_id=${page.id};
      INSERT INTO _pages_v_blocks_listing_items (_parent_id,_order,_uuid)
        SELECT l.id,1,'location-item' FROM _pages_v_blocks_listing l
          JOIN _pages_v v ON v.id=l._parent_id WHERE v.parent_id=${page.id};
      INSERT INTO _pages_v_rels (parent_id,path,locations_id)
        SELECT id,'version.layout.0.items.0.item',${location.id} FROM _pages_v WHERE parent_id=${page.id};
    `.inlineParams(),
    )
    const tagGroups = payload.collections['tag-groups'].config
    const locations = payload.collections.locations.config
    const checkGroup = () =>
      tagGroups.hooks.beforeDelete![0]({
        collection: tagGroups,
        context: req.context,
        id: group.id,
        req,
      })
    const checkLocation = () =>
      locations.hooks.beforeDelete![0]({
        collection: locations,
        context: req.context,
        id: location.id,
        req,
      })
    await expect(checkGroup()).rejects.toMatchObject({ status: 400 })
    await expect(checkLocation()).rejects.toMatchObject({ status: 400 })
    await convertBlockLayoutStorage(args)

    const adapter = payload.db
    const json = postgresAdapter({ blocksAsJSON: true, push: false, pool: {} }).init({ payload })
    await json.init?.()
    payload.db = Object.assign(Object.create(adapter) as typeof adapter, {
      blocksAsJSON: true,
      rawTables: json.rawTables,
    })
    try {
      await expect(checkGroup()).rejects.toMatchObject({ status: 400 })
      await expect(checkLocation()).rejects.toMatchObject({ status: 400 })
      await db.execute(
        sql`UPDATE _pages_v SET version_layout='[]' WHERE parent_id=${page.id} AND latest`,
      )
      await checkLocation()
    } finally {
      payload.db = adapter
    }
  })
}, 60_000)

it('finds and changes JSONB listing uses while keeping publication and drafts independent', async () => {
  await withMigrationTransaction(async (args) => {
    const { db, req, payload } = args
    const {
      rows: [page],
    } = await db.execute<{ id: number }>(sql`
      INSERT INTO pages(title,_status) VALUES ('Listing conversion','published') RETURNING id
    `)
    const {
      rows: [view],
    } = await db.execute<{ id: number }>(sql`
      INSERT INTO listing_views(name,_status) VALUES ('Migration view','published') RETURNING id
    `)
    const appearance = JSON.stringify({ preset: `shared:${view.id}` })
    await db.execute(
      sql`
      INSERT INTO pages_blocks_tabs (_parent_id,_path,_order,id)
        VALUES (${page.id},'layout',1,'usage-tabs');
      INSERT INTO pages_blocks_tabs_tabs (_parent_id,_order,id,label)
        VALUES ('usage-tabs',1,'usage-tab','Programme');
      INSERT INTO pages_blocks_listing (_parent_id,_path,_order,id,appearance)
        VALUES (${page.id},'layout.0.tabs.0.blocks',1,'usage-listing',${appearance}::jsonb);
      INSERT INTO _pages_v (parent_id,version_title,version__status,latest,autosave)
        VALUES (${page.id},'Listing conversion draft','draft',true,true), (${page.id},'Older draft','draft',false,true);
    `.inlineParams(),
    )
    await db.execute(sql`
      INSERT INTO _pages_v_blocks_attachments (_parent_id,_path,_order,_uuid,appearance)
        SELECT id,'version.layout',1,'draft-attachments',${appearance}::jsonb FROM _pages_v
        WHERE parent_id=${page.id}
    `)
    const template = { id: view.id, _status: 'published' as const, settings: {} }
    const getPageUses = async () =>
      (await findListingViewUses(req, template)).filter(
        (use) => use.collection === 'pages' && use.id === page.id,
      )
    const before = await getPageUses()
    expect(before).toMatchObject([
      {
        status: 'published',
        blockType: 'listing',
        path: 'layout.0.tabs.0.blocks.0',
        pathNames: { 3: 'Programme' },
      },
      { status: 'draft', blockType: 'attachments', path: 'layout.0' },
    ])
    await convertBlockLayoutStorage(args)
    const previousStorage = payload.db.blocksAsJSON
    payload.db.blocksAsJSON = true
    try {
      expect(await getPageUses()).toEqual(before)
      await expect(preventDeletingUsedListingView({ id: view.id, req })).rejects.toMatchObject({
        status: 409,
      })
      await reassignListingViewUses(req, template, [before[0].key], null)
      expect(await getPageUses()).toEqual([before[1]])
      await reassignListingViewUses(req, template, [before[1].key], view.id + 50)
      expect(await getPageUses()).toEqual([])
      const { rows } = await db.execute(sql`
        SELECT latest, autosave, version_layout #>> '{0,appearance,preset}' AS preset FROM _pages_v
        WHERE parent_id=${page.id} ORDER BY latest DESC
      `)
      expect(rows).toEqual([
        { latest: true, autosave: true, preset: `shared:${view.id + 50}` },
        { latest: false, autosave: true, preset: `shared:${view.id}` },
      ])
    } finally {
      payload.db.blocksAsJSON = previousStorage
    }
  })
}, 60_000)

it('rejects a copied layout that differs from the relational source', async () => {
  await withMigrationTransaction(async (args) => {
    const { db } = args
    const {
      rows: [page],
    } = await db.execute<{ id: number }>(
      sql`INSERT INTO pages(title) VALUES ('Verification fixture') RETURNING id`,
    )
    await db.execute(
      sql`INSERT INTO pages_blocks_spacer (_parent_id,_path,_order,id) VALUES (${page.id},'layout',1,'expected-id')`,
    )
    await db.execute(sql`
      CREATE FUNCTION pg_temp.discard_copied_layout() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN NEW.layout = '[]'::jsonb; RETURN NEW; END $$;
      CREATE TRIGGER discard_copied_layout BEFORE UPDATE ON pages FOR EACH ROW EXECUTE FUNCTION pg_temp.discard_copied_layout();
    `)
    await expect(convertBlockLayoutStorage(args)).rejects.toThrow(
      `pages id=${page.id}, field=layout`,
    )
  })
}, 60_000)

it('reports a stored block that the relational adapter cannot attach to a document', async () => {
  await withMigrationTransaction(async (args) => {
    const { db } = args
    const {
      rows: [page],
    } = await db.execute<{ id: number }>(
      sql`INSERT INTO pages(title) VALUES ('Invalid parent path') RETURNING id`,
    )
    await db.execute(
      sql`INSERT INTO pages_blocks_spacer (_parent_id,_path,_order,id) VALUES (${page.id},'layout.4.columns.0.blocks',1,'unreachable')`,
    )
    await expect(convertBlockLayoutStorage(args)).rejects.toThrow(
      `pages_blocks_spacer parent=${page.id}, path=layout.4.columns.0.blocks.0`,
    )
  })
}, 60_000)

it('discards only relationships whose owning row or field no longer exists', async () => {
  await withMigrationTransaction(async (args) => {
    const { db } = args
    const {
      rows: [page],
    } = await db.execute<{ id: number }>(
      sql`INSERT INTO pages(title) VALUES ('Orphaned reference') RETURNING id`,
    )
    const {
      rows: [tag],
    } = await db.execute<{ id: number }>(
      sql`INSERT INTO tags(name,slug) VALUES ('Migration tag','orphan-migration-tag') RETURNING id`,
    )
    await db.execute(sql`INSERT INTO pages_blocks_heading (_parent_id,_path,_order,id,heading)
      VALUES (${page.id},'layout',1,'heading-with-stale-rel','Heading')`)
    await db.execute(sql`INSERT INTO pages_blocks_listing (_parent_id,_path,_order,id)
      VALUES (${page.id},'layout',2,'listing-with-stale-rel')`)
    await db.execute(sql`INSERT INTO pages_rels(parent_id,path,tags_id) VALUES
      (${page.id},'layout.0.conditions.0.relationshipValue',${tag.id}),
      (${page.id},'layout.1.conditions.2.relationshipValue',${tag.id}),
      (${page.id},'layout.5.conditions.0.relationshipValue',${tag.id})`)
    const result = await convertBlockLayoutStorage(args)
    expect(result.orphanedRelationships).toEqual({ pages_rels: 3 })
    expect(
      (await db.execute(sql`SELECT path FROM pages_rels WHERE parent_id=${page.id}`)).rows,
    ).toEqual([])
    expect(
      (await db.execute(sql`SELECT layout FROM pages WHERE id=${page.id}`)).rows[0].layout,
    ).toMatchObject([{ blockType: 'heading', heading: 'Heading' }, { blockType: 'listing' }])
  })
}, 60_000)

it('stops when multiple targets are stored for an existing singular relationship field', async () => {
  await withMigrationTransaction(async (args) => {
    const { db } = args
    const {
      rows: [page],
    } = await db.execute<{ id: number }>(
      sql`INSERT INTO pages(title) VALUES ('Ambiguous relationship') RETURNING id`,
    )
    const { rows: tags } = await db.execute<{ id: number }>(
      sql`INSERT INTO tags(name,slug) VALUES ('First','first-migration-tag'), ('Second','second-migration-tag') RETURNING id`,
    )
    await db.execute(sql`INSERT INTO pages_blocks_listing (_parent_id,_path,_order,id)
      VALUES (${page.id},'layout',1,'listing-with-ambiguous-rel')`)
    await db.execute(sql`INSERT INTO pages_blocks_listing_conditions (_parent_id,_order,id,"field","operator")
      VALUES ('listing-with-ambiguous-rel',1,'condition-with-ambiguous-rel','tag','equals')`)
    await db.execute(sql`INSERT INTO pages_rels(parent_id,path,"order",tags_id) VALUES
      (${page.id},'layout.0.conditions.0.relationshipValue',1,${tags[0].id}),
      (${page.id},'layout.0.conditions.0.relationshipValue',2,${tags[1].id})`)
    await expect(convertBlockLayoutStorage(args)).rejects.toThrow(
      `parent=${page.id}, path=layout.0.conditions.0.relationshipValue`,
    )
    expect(
      (await db.execute(sql`SELECT tags_id FROM pages_rels WHERE parent_id=${page.id}`)).rows,
    ).toHaveLength(2)
  })
}, 60_000)

// The relational test schema represents the historical database before the JSONB cutover.
export const liveDataSchemaEnabled = process.env.WKF_TEST_LEGACY_BLOCKS !== 'true'

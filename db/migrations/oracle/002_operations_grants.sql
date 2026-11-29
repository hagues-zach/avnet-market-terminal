-- Step 1 permissions. Run as MI_OWNER, after 002_operations_api.sql.
-- These grant READ, never SELECT. In Oracle, SELECT also allows SELECT ... FOR
-- UPDATE and LOCK TABLE, so it would let a login block the jobs. READ doesn't.
-- pnpm check:history fails if either login has any more or any less than this.

-- MI_JOBS: two views and the package. No tables.
GRANT READ ON schema_version_v TO mi_jobs;
GRANT READ ON data_source_v TO mi_jobs;
GRANT EXECUTE ON mi_api TO mi_jobs;

-- MI_READ: the views, and the tables a private export needs. No packages.
GRANT READ ON schema_version_v TO mi_read;
GRANT READ ON data_source_v TO mi_read;
GRANT READ ON schema_version TO mi_read;
GRANT READ ON data_source TO mi_read;
GRANT READ ON job_lease TO mi_read;
GRANT READ ON ingest_run TO mi_read;
GRANT READ ON source_check TO mi_read;

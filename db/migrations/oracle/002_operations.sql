-- History operations tables: which scripts ran, which sources may be used, what
-- each run did, and who holds each job. Run as MI_OWNER with pnpm history:apply,
-- after an administrator has run 010_access.sql. See db/migrations/README.md.
-- Works on Oracle 12.2 and later. Times are UTC. The app supplies every ID.

-- Each script MI_OWNER has run. pnpm history:apply adds the row after the whole
-- script succeeds. checksum is the SHA-256 of the file with LF line endings.
CREATE TABLE schema_version (
  script_name   VARCHAR2(100 BYTE) NOT NULL,
  script_number NUMBER(3)          NOT NULL,
  checksum      VARCHAR2(64 BYTE)  NOT NULL,
  applied_at    TIMESTAMP(6) WITH TIME ZONE NOT NULL,
  CONSTRAINT schema_version_pk PRIMARY KEY (script_name),
  CONSTRAINT schema_version_checksum_ck CHECK (REGEXP_LIKE(checksum, '^[0-9a-f]{64}$', 'c'))
);

-- Sources and what their terms allow. Only MI_OWNER changes these. Anything but a
-- blocked source needs its terms link and the date someone checked them.
-- details_only means the link and dates, but no headline.
CREATE TABLE data_source (
  source_code      VARCHAR2(60 BYTE) NOT NULL,
  terms_url        VARCHAR2(1000 BYTE),
  terms_checked_on DATE,
  storage_rule     VARCHAR2(12 BYTE) DEFAULT 'blocked' NOT NULL,
  ai_use           VARCHAR2(3 BYTE)  DEFAULT 'off' NOT NULL,
  CONSTRAINT data_source_pk PRIMARY KEY (source_code),
  CONSTRAINT data_source_code_ck CHECK (REGEXP_LIKE(source_code, '^[a-z][a-z0-9_]{0,59}$', 'c')),
  CONSTRAINT data_source_url_ck CHECK (terms_url IS NULL OR REGEXP_LIKE(terms_url, '^https://[^[:space:]]+$', 'c')),
  CONSTRAINT data_source_day_ck CHECK (terms_checked_on IS NULL OR terms_checked_on = TRUNC(terms_checked_on)),
  CONSTRAINT data_source_rule_ck CHECK (storage_rule IN ('store', 'details_only', 'blocked')),
  CONSTRAINT data_source_ai_ck CHECK (ai_use IN ('on', 'off')),
  CONSTRAINT data_source_checked_ck CHECK (
    storage_rule = 'blocked' OR (terms_url IS NOT NULL AND terms_checked_on IS NOT NULL)
  ),
  CONSTRAINT data_source_ai_rule_ck CHECK (ai_use = 'off' OR storage_rule <> 'blocked')
);

-- One row per job. A claim sets a new owner and a higher claim number. The number
-- never goes down, even after a release, so an old claim can't become valid again.
-- Later scripts add a row for each real job. MI_JOBS can't add job names.
CREATE TABLE job_lease (
  job_name     VARCHAR2(60 BYTE) NOT NULL,
  owner_id     VARCHAR2(36 BYTE),
  claim_number NUMBER(12) DEFAULT 0 NOT NULL,
  claimed_at   TIMESTAMP(6) WITH TIME ZONE,
  renewed_at   TIMESTAMP(6) WITH TIME ZONE,
  expires_at   TIMESTAMP(6) WITH TIME ZONE,
  CONSTRAINT job_lease_pk PRIMARY KEY (job_name),
  CONSTRAINT job_lease_name_ck CHECK (REGEXP_LIKE(job_name, '^[a-z][a-z0-9_]{0,59}$', 'c')),
  CONSTRAINT job_lease_number_ck CHECK (claim_number >= 0),
  CONSTRAINT job_lease_owner_ck CHECK (
    (owner_id IS NULL AND claimed_at IS NULL AND renewed_at IS NULL AND expires_at IS NULL)
    OR (owner_id IS NOT NULL AND claimed_at IS NOT NULL AND renewed_at IS NOT NULL
        AND expires_at IS NOT NULL AND claim_number > 0)
  )
);

-- One row per run. lease_owner_id and claim_number are the claim it ran under.
-- The counts are added up from source_check when the run finishes.
CREATE TABLE ingest_run (
  run_id         VARCHAR2(36 BYTE)  NOT NULL,
  job_name       VARCHAR2(60 BYTE)  NOT NULL,
  lease_owner_id VARCHAR2(36 BYTE)  NOT NULL,
  claim_number   NUMBER(12)         NOT NULL,
  repository     VARCHAR2(200 BYTE) NOT NULL,
  commit_sha     VARCHAR2(40 BYTE)  NOT NULL,
  result         VARCHAR2(9 BYTE)   DEFAULT 'running' NOT NULL,
  error_type     VARCHAR2(40 BYTE),
  items_returned NUMBER(12),
  items_accepted NUMBER(12),
  items_dropped  NUMBER(12),
  started_at     TIMESTAMP(6) WITH TIME ZONE NOT NULL,
  finished_at    TIMESTAMP(6) WITH TIME ZONE,
  CONSTRAINT ingest_run_pk PRIMARY KEY (run_id),
  CONSTRAINT ingest_run_job_fk FOREIGN KEY (job_name) REFERENCES job_lease (job_name),
  CONSTRAINT ingest_run_repo_ck CHECK (REGEXP_LIKE(repository, '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$', 'c')),
  CONSTRAINT ingest_run_commit_ck CHECK (REGEXP_LIKE(commit_sha, '^[0-9a-f]{40}$', 'c')),
  CONSTRAINT ingest_run_result_ck CHECK (result IN ('running', 'succeeded', 'failed')),
  CONSTRAINT ingest_run_error_ck CHECK (
    (result = 'failed' AND error_type IS NOT NULL AND REGEXP_LIKE(error_type, '^[a-z][a-z0-9_]{0,39}$', 'c'))
    OR (result <> 'failed' AND error_type IS NULL)
  ),
  CONSTRAINT ingest_run_finish_ck CHECK (
    (result = 'running' AND finished_at IS NULL AND items_returned IS NULL
      AND items_accepted IS NULL AND items_dropped IS NULL)
    OR (result <> 'running' AND finished_at IS NOT NULL AND items_returned IS NOT NULL
      AND items_accepted IS NOT NULL AND items_dropped IS NOT NULL
      AND items_returned = items_accepted + items_dropped)
  )
);

CREATE INDEX ingest_run_job_ix ON ingest_run (job_name, started_at);

-- What each source returned in each run. drop_reasons is a flat JSON object of
-- reason codes and counts, such as {"off_topic":12}. It never holds story text.
CREATE TABLE source_check (
  run_id         VARCHAR2(36 BYTE) NOT NULL,
  source_code    VARCHAR2(60 BYTE) NOT NULL,
  responded      VARCHAR2(1 BYTE)  NOT NULL,
  items_returned NUMBER(12)        NOT NULL,
  items_accepted NUMBER(12)        NOT NULL,
  items_dropped  NUMBER(12)        NOT NULL,
  drop_reasons   VARCHAR2(4000 BYTE),
  newest_item_at TIMESTAMP(6) WITH TIME ZONE,
  oldest_item_at TIMESTAMP(6) WITH TIME ZONE,
  checked_at     TIMESTAMP(6) WITH TIME ZONE NOT NULL,
  CONSTRAINT source_check_pk PRIMARY KEY (run_id, source_code),
  CONSTRAINT source_check_run_fk FOREIGN KEY (run_id) REFERENCES ingest_run (run_id),
  CONSTRAINT source_check_source_fk FOREIGN KEY (source_code) REFERENCES data_source (source_code),
  CONSTRAINT source_check_responded_ck CHECK (responded IN ('Y', 'N')),
  CONSTRAINT source_check_counts_ck CHECK (
    items_accepted >= 0 AND items_dropped >= 0 AND items_returned = items_accepted + items_dropped
    AND (responded = 'Y' OR items_returned = 0)
  ),
  CONSTRAINT source_check_json_ck CHECK (drop_reasons IS JSON STRICT WITH UNIQUE KEYS),
  CONSTRAINT source_check_why_ck CHECK (
    (items_dropped = 0 AND drop_reasons IS NULL) OR (items_dropped > 0 AND drop_reasons IS NOT NULL)
  ),
  CONSTRAINT source_check_times_ck CHECK (
    (newest_item_at IS NULL AND oldest_item_at IS NULL)
    OR (newest_item_at IS NOT NULL AND oldest_item_at IS NOT NULL
        AND newest_item_at >= oldest_item_at AND items_returned > 0)
  )
);

CREATE INDEX source_check_source_ix ON source_check (source_code);

-- The only things MI_JOBS can read.
CREATE VIEW schema_version_v AS
  SELECT script_name, script_number, checksum, applied_at FROM schema_version
  WITH READ ONLY;

CREATE VIEW data_source_v AS
  SELECT source_code, terms_url, terms_checked_on, storage_rule, ai_use FROM data_source
  WITH READ ONLY;

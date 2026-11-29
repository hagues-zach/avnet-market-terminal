-- MI_API, first part: leases, runs and sources. Run as MI_OWNER, after
-- 002_operations.sql. MI_JOBS changes data only through this package, which runs
-- with MI_OWNER's rights. Rules for every later version too:
--   * static SQL only, and no table names, SQL or costs as inputs;
--   * no COMMIT, ROLLBACK or autonomous transactions. The caller commits a claim,
--     renewal or release on its own, before using it. Everything else joins the
--     caller's transaction;
--   * a save locks the job's lease row first and checks its owner and claim
--     number. The lock lasts until the caller's transaction ends, so nobody can
--     take over between the check and the commit.
-- Errors: -20001 lease_held, -20002 lease_lost, -20003 lease_busy,
-- -20004 job_unknown, -20005 invalid_input, -20006 source_missing,
-- -20007 source_blocked, -20008 run_not_open. Messages never include values.

CREATE OR REPLACE PACKAGE mi_api AUTHID DEFINER AS
  FUNCTION api_version RETURN VARCHAR2;

  PROCEDURE claim_lease(
    p_job_name IN VARCHAR2, p_owner_id IN VARCHAR2, p_seconds IN NUMBER, p_claim_number OUT NUMBER);
  PROCEDURE renew_lease(
    p_job_name IN VARCHAR2, p_owner_id IN VARCHAR2, p_claim_number IN NUMBER, p_seconds IN NUMBER);
  PROCEDURE release_lease(
    p_job_name IN VARCHAR2, p_owner_id IN VARCHAR2, p_claim_number IN NUMBER);
  PROCEDURE assert_lease(
    p_job_name IN VARCHAR2, p_owner_id IN VARCHAR2, p_claim_number IN NUMBER);

  PROCEDURE start_run(
    p_run_id IN VARCHAR2, p_job_name IN VARCHAR2, p_owner_id IN VARCHAR2,
    p_claim_number IN NUMBER, p_repository IN VARCHAR2, p_commit_sha IN VARCHAR2);
  PROCEDURE finish_run(
    p_run_id IN VARCHAR2, p_owner_id IN VARCHAR2, p_claim_number IN NUMBER,
    p_result IN VARCHAR2, p_error_type IN VARCHAR2);

  PROCEDURE require_source(
    p_source_code IN VARCHAR2, p_storage_rule OUT VARCHAR2, p_ai_use OUT VARCHAR2);
  -- Times look like 2026-11-29T14:05:59.123Z, with 3 to 6 decimal places.
  PROCEDURE record_source_check(
    p_run_id IN VARCHAR2, p_owner_id IN VARCHAR2, p_claim_number IN NUMBER,
    p_source_code IN VARCHAR2, p_responded IN VARCHAR2, p_returned IN NUMBER,
    p_accepted IN NUMBER, p_dropped IN NUMBER, p_drop_reasons IN VARCHAR2,
    p_newest IN VARCHAR2, p_oldest IN VARCHAR2);
END mi_api;
/

CREATE OR REPLACE PACKAGE BODY mi_api AS
  e_lock_timeout EXCEPTION;
  PRAGMA EXCEPTION_INIT(e_lock_timeout, -30006);
  e_lock_nowait EXCEPTION;
  PRAGMA EXCEPTION_INIT(e_lock_nowait, -54);

  FUNCTION api_version RETURN VARCHAR2 IS
  BEGIN
    RETURN '1';
  END api_version;

  -- Oracle doesn't allow private functions inside SQL, so save the result in a
  -- variable first. Do that after taking any lock, so the time isn't out of date.
  FUNCTION utc_now RETURN TIMESTAMP WITH TIME ZONE IS
  BEGIN
    RETURN SYSTIMESTAMP AT TIME ZONE '+00:00';
  END utc_now;

  PROCEDURE invalid_input IS
  BEGIN
    RAISE_APPLICATION_ERROR(-20005, 'invalid_input');
  END invalid_input;

  -- A condition that is null counts as false, so a missing value is refused.
  PROCEDURE need(p_ok IN BOOLEAN) IS
  BEGIN
    IF p_ok THEN
      RETURN;
    END IF;
    invalid_input;
  END need;

  FUNCTION is_uuid(p_value IN VARCHAR2) RETURN BOOLEAN IS
  BEGIN
    RETURN REGEXP_LIKE(p_value, '^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$', 'c');
  END is_uuid;

  FUNCTION is_count(p_value IN NUMBER) RETURN BOOLEAN IS
  BEGIN
    RETURN p_value = TRUNC(p_value) AND p_value BETWEEN 0 AND 1000000;
  END is_count;

  FUNCTION parse_utc(p_value IN VARCHAR2) RETURN TIMESTAMP WITH TIME ZONE IS
  BEGIN
    IF p_value IS NULL THEN
      RETURN NULL;
    END IF;
    need(REGEXP_LIKE(p_value,
      '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3,6}Z$', 'c'));
    BEGIN
      RETURN FROM_TZ(
        TO_TIMESTAMP(RTRIM(p_value, 'Z'), 'YYYY-MM-DD"T"HH24:MI:SS.FF6'), '+00:00');
    EXCEPTION
      WHEN OTHERS THEN
        invalid_input; -- a date that doesn't exist, such as 30 February
    END;
    RETURN NULL;
  END parse_utc;

  -- Locks the job's row until the caller's transaction ends. It waits up to five
  -- seconds, so a stuck save can't block every other run forever.
  PROCEDURE lock_job(p_job_name IN VARCHAR2, p_row OUT job_lease%ROWTYPE) IS
  BEGIN
    SELECT * INTO p_row FROM job_lease WHERE job_name = p_job_name FOR UPDATE WAIT 5;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RAISE_APPLICATION_ERROR(-20004, 'job_unknown');
    WHEN e_lock_timeout OR e_lock_nowait THEN
      RAISE_APPLICATION_ERROR(-20003, 'lease_busy');
  END lock_job;

  PROCEDURE claim_lease(
    p_job_name IN VARCHAR2, p_owner_id IN VARCHAR2, p_seconds IN NUMBER, p_claim_number OUT NUMBER
  ) IS
    l_row job_lease%ROWTYPE;
    l_now TIMESTAMP(6) WITH TIME ZONE;
  BEGIN
    need(is_uuid(p_owner_id));
    need(p_seconds = TRUNC(p_seconds) AND p_seconds BETWEEN 1 AND 3600);
    lock_job(p_job_name, l_row);
    l_now := utc_now; -- read after the lock, so a wait can't make an old time look current
    IF l_row.owner_id IS NOT NULL AND l_row.expires_at > l_now THEN
      RAISE_APPLICATION_ERROR(-20001, 'lease_held');
    END IF;
    UPDATE job_lease
       SET owner_id = p_owner_id,
           claim_number = l_row.claim_number + 1,
           claimed_at = l_now,
           renewed_at = l_now,
           expires_at = l_now + NUMTODSINTERVAL(p_seconds, 'SECOND')
     WHERE job_name = p_job_name;
    p_claim_number := l_row.claim_number + 1;
  END claim_lease;

  -- This checks the owner and claim number, not the expiry time. Expiry only lets
  -- someone else claim the job. Until they do, the holder can still save, and the
  -- row lock makes them wait. Once they do, the claim number no longer matches.
  PROCEDURE assert_lease(
    p_job_name IN VARCHAR2, p_owner_id IN VARCHAR2, p_claim_number IN NUMBER
  ) IS
    l_row job_lease%ROWTYPE;
  BEGIN
    lock_job(p_job_name, l_row);
    IF l_row.owner_id = p_owner_id AND l_row.claim_number = p_claim_number THEN
      RETURN;
    END IF;
    RAISE_APPLICATION_ERROR(-20002, 'lease_lost'); -- also when any value is null
  END assert_lease;

  PROCEDURE renew_lease(
    p_job_name IN VARCHAR2, p_owner_id IN VARCHAR2, p_claim_number IN NUMBER, p_seconds IN NUMBER
  ) IS
    l_now TIMESTAMP(6) WITH TIME ZONE;
  BEGIN
    need(p_seconds = TRUNC(p_seconds) AND p_seconds BETWEEN 1 AND 3600);
    assert_lease(p_job_name, p_owner_id, p_claim_number);
    l_now := utc_now;
    UPDATE job_lease
       SET renewed_at = l_now,
           expires_at = l_now + NUMTODSINTERVAL(p_seconds, 'SECOND')
     WHERE job_name = p_job_name;
  END renew_lease;

  PROCEDURE release_lease(
    p_job_name IN VARCHAR2, p_owner_id IN VARCHAR2, p_claim_number IN NUMBER
  ) IS
  BEGIN
    assert_lease(p_job_name, p_owner_id, p_claim_number);
    UPDATE job_lease
       SET owner_id = NULL, claimed_at = NULL, renewed_at = NULL, expires_at = NULL
     WHERE job_name = p_job_name;
  END release_lease;

  PROCEDURE start_run(
    p_run_id IN VARCHAR2, p_job_name IN VARCHAR2, p_owner_id IN VARCHAR2,
    p_claim_number IN NUMBER, p_repository IN VARCHAR2, p_commit_sha IN VARCHAR2
  ) IS
    l_now TIMESTAMP(6) WITH TIME ZONE;
  BEGIN
    need(is_uuid(p_run_id));
    need(LENGTHB(p_repository) <= 200
      AND REGEXP_LIKE(p_repository, '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$', 'c'));
    need(REGEXP_LIKE(p_commit_sha, '^[0-9a-f]{40}$', 'c'));
    assert_lease(p_job_name, p_owner_id, p_claim_number);
    l_now := utc_now;
    INSERT INTO ingest_run (
      run_id, job_name, lease_owner_id, claim_number, repository, commit_sha, result, started_at
    ) VALUES (
      p_run_id, p_job_name, p_owner_id, p_claim_number, p_repository, p_commit_sha, 'running', l_now
    );
  EXCEPTION
    WHEN DUP_VAL_ON_INDEX THEN
      invalid_input;
  END start_run;

  -- Locks the lease for this run's job, then checks that the run is still open and
  -- was started under this same claim. It locks the run row too. Without that, a
  -- SERIALIZABLE session could see a finished run as still open, because finish_run
  -- changes the run row but not the lease row. With it, Oracle raises ORA-08177.
  PROCEDURE lock_open_run(
    p_run_id IN VARCHAR2, p_owner_id IN VARCHAR2, p_claim_number IN NUMBER
  ) IS
    l_job ingest_run.job_name%TYPE;
    l_run ingest_run%ROWTYPE;
  BEGIN
    BEGIN
      SELECT job_name INTO l_job FROM ingest_run WHERE run_id = p_run_id;
    EXCEPTION
      WHEN NO_DATA_FOUND THEN
        RAISE_APPLICATION_ERROR(-20008, 'run_not_open');
    END;
    assert_lease(l_job, p_owner_id, p_claim_number);
    SELECT * INTO l_run FROM ingest_run WHERE run_id = p_run_id FOR UPDATE WAIT 5;
    IF l_run.result = 'running' AND l_run.lease_owner_id = p_owner_id
      AND l_run.claim_number = p_claim_number
    THEN
      RETURN;
    END IF;
    RAISE_APPLICATION_ERROR(-20008, 'run_not_open');
  EXCEPTION
    WHEN e_lock_timeout OR e_lock_nowait THEN
      RAISE_APPLICATION_ERROR(-20003, 'lease_busy');
  END lock_open_run;

  PROCEDURE finish_run(
    p_run_id IN VARCHAR2, p_owner_id IN VARCHAR2, p_claim_number IN NUMBER,
    p_result IN VARCHAR2, p_error_type IN VARCHAR2
  ) IS
    l_returned NUMBER;
    l_accepted NUMBER;
    l_dropped  NUMBER;
    l_now      TIMESTAMP(6) WITH TIME ZONE;
  BEGIN
    need((p_result = 'succeeded' AND p_error_type IS NULL)
      OR (p_result = 'failed' AND REGEXP_LIKE(p_error_type, '^[a-z][a-z0-9_]{0,39}$', 'c')));
    lock_open_run(p_run_id, p_owner_id, p_claim_number);
    SELECT NVL(SUM(items_returned), 0), NVL(SUM(items_accepted), 0), NVL(SUM(items_dropped), 0)
      INTO l_returned, l_accepted, l_dropped
      FROM source_check
     WHERE run_id = p_run_id;
    l_now := utc_now;
    UPDATE ingest_run
       SET result = p_result,
           error_type = p_error_type,
           items_returned = l_returned,
           items_accepted = l_accepted,
           items_dropped = l_dropped,
           finished_at = l_now
     WHERE run_id = p_run_id;
  END finish_run;

  PROCEDURE require_source(
    p_source_code IN VARCHAR2, p_storage_rule OUT VARCHAR2, p_ai_use OUT VARCHAR2
  ) IS
    l_rule data_source.storage_rule%TYPE;
    l_ai   data_source.ai_use%TYPE;
  BEGIN
    SELECT storage_rule, ai_use INTO l_rule, l_ai
      FROM data_source
     WHERE source_code = p_source_code;
    IF l_rule = 'blocked' THEN
      RAISE_APPLICATION_ERROR(-20007, 'source_blocked');
    END IF;
    p_storage_rule := l_rule;
    p_ai_use := l_ai;
  EXCEPTION
    WHEN NO_DATA_FOUND THEN
      RAISE_APPLICATION_ERROR(-20006, 'source_missing');
  END require_source;

  -- A flat object of reason codes and whole numbers above zero that add up to p_dropped.
  PROCEDURE check_drop_reasons(p_json IN VARCHAR2, p_dropped IN NUMBER) IS
    l_object JSON_OBJECT_T;
    l_keys   JSON_KEY_LIST;
    l_item   JSON_ELEMENT_T;
    l_count  NUMBER;
    l_total  NUMBER := 0;
  BEGIN
    IF p_dropped = 0 THEN
      need(p_json IS NULL);
      RETURN;
    END IF;
    need(LENGTHB(p_json) <= 4000);
    BEGIN
      l_object := JSON_OBJECT_T.parse(p_json);
    EXCEPTION
      WHEN OTHERS THEN
        invalid_input; -- not a JSON object
    END;
    need(l_object.get_size BETWEEN 1 AND 50);
    l_keys := l_object.get_keys;
    FOR i IN 1 .. l_keys.COUNT LOOP
      need(REGEXP_LIKE(l_keys(i), '^[a-z][a-z0-9_]{0,39}$', 'c'));
      l_item := l_object.get(l_keys(i));
      need(l_item.is_number);
      l_count := l_object.get_number(l_keys(i));
      need(is_count(l_count) AND l_count > 0);
      l_total := l_total + l_count;
    END LOOP;
    need(l_total = p_dropped);
  END check_drop_reasons;

  PROCEDURE record_source_check(
    p_run_id IN VARCHAR2, p_owner_id IN VARCHAR2, p_claim_number IN NUMBER,
    p_source_code IN VARCHAR2, p_responded IN VARCHAR2, p_returned IN NUMBER,
    p_accepted IN NUMBER, p_dropped IN NUMBER, p_drop_reasons IN VARCHAR2,
    p_newest IN VARCHAR2, p_oldest IN VARCHAR2
  ) IS
    l_rule   data_source.storage_rule%TYPE;
    l_ai     data_source.ai_use%TYPE;
    l_newest TIMESTAMP(6) WITH TIME ZONE;
    l_oldest TIMESTAMP(6) WITH TIME ZONE;
    l_now    TIMESTAMP(6) WITH TIME ZONE;
  BEGIN
    need(p_responded IN ('Y', 'N'));
    need(is_count(p_returned) AND is_count(p_accepted) AND is_count(p_dropped));
    need(p_returned = p_accepted + p_dropped);
    need(p_responded = 'Y' OR p_returned = 0);
    l_newest := parse_utc(p_newest);
    l_oldest := parse_utc(p_oldest);
    need((l_newest IS NULL AND l_oldest IS NULL) OR (l_newest >= l_oldest AND p_returned > 0));
    check_drop_reasons(p_drop_reasons, p_dropped);
    lock_open_run(p_run_id, p_owner_id, p_claim_number);
    require_source(p_source_code, l_rule, l_ai);
    l_now := utc_now;
    INSERT INTO source_check (
      run_id, source_code, responded, items_returned, items_accepted, items_dropped,
      drop_reasons, newest_item_at, oldest_item_at, checked_at
    ) VALUES (
      p_run_id, p_source_code, p_responded, p_returned, p_accepted, p_dropped,
      p_drop_reasons, l_newest, l_oldest, l_now
    );
  EXCEPTION
    WHEN DUP_VAL_ON_INDEX THEN
      invalid_input;
  END record_source_check;
END mi_api;
/

-- Only MI_OWNER can run this package: it's never granted to another login. It adds
-- and removes the test rows pnpm check:history commits. It accepts only zz_check_
-- names, so it can't touch a real job or source.
CREATE OR REPLACE PACKAGE mi_admin AUTHID DEFINER AS
  PROCEDURE create_check(p_name IN VARCHAR2);
  PROCEDURE clean_check(p_name IN VARCHAR2, p_left OUT NUMBER);
END mi_admin;
/

CREATE OR REPLACE PACKAGE BODY mi_admin AS
  PROCEDURE check_name(p_name IN VARCHAR2) IS
  BEGIN
    IF REGEXP_LIKE(p_name, '^zz_check_[a-z0-9]{8,32}$', 'c') THEN
      RETURN;
    END IF;
    RAISE_APPLICATION_ERROR(-20005, 'invalid_input');
  END check_name;

  -- Adds a test job, a source that's allowed, and a blocked source (same name plus _b).
  PROCEDURE create_check(p_name IN VARCHAR2) IS
  BEGIN
    check_name(p_name);
    INSERT INTO job_lease (job_name) VALUES (p_name);
    INSERT INTO data_source (source_code, terms_url, terms_checked_on, storage_rule, ai_use)
    VALUES (p_name, 'https://example.com/check-only', DATE '2026-01-01', 'details_only', 'off');
    INSERT INTO data_source (source_code) VALUES (p_name || '_b');
  END create_check;

  PROCEDURE clean_check(p_name IN VARCHAR2, p_left OUT NUMBER) IS
    l_jobs    NUMBER;
    l_sources NUMBER;
    l_runs    NUMBER;
  BEGIN
    check_name(p_name);
    DELETE FROM source_check
     WHERE run_id IN (SELECT run_id FROM ingest_run WHERE job_name = p_name);
    DELETE FROM ingest_run WHERE job_name = p_name;
    DELETE FROM data_source WHERE source_code IN (p_name, p_name || '_b');
    DELETE FROM job_lease WHERE job_name = p_name;
    SELECT COUNT(*) INTO l_jobs FROM job_lease WHERE job_name = p_name;
    SELECT COUNT(*) INTO l_sources FROM data_source WHERE source_code IN (p_name, p_name || '_b');
    SELECT COUNT(*) INTO l_runs FROM ingest_run WHERE job_name = p_name;
    p_left := l_jobs + l_sources + l_runs;
  END clean_check;
END mi_admin;
/

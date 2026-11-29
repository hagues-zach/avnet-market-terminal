-- Creates the three history logins, LOCKED. Run it once, as the database
-- administrator (ADMIN on Autonomous Database), BEFORE the 002 scripts. It contains
-- and asks for no passwords, because SQL*Plus can show a failed line, including any
-- password in it. Each login starts with a random password nobody sees. Next, set
-- your own with the client's hidden PASSWORD prompt, then unlock the logins. See
-- db/migrations/README.md. Each step has its own grants file, such as
-- 002_operations_grants.sql, which MI_OWNER runs afterwards.

WHENEVER SQLERROR EXIT FAILURE ROLLBACK

-- DBMS_RANDOM isn't strong enough for a real password. These are placeholders, and
-- the logins stay locked until you replace them.
BEGIN
  FOR login IN (
    SELECT 'mi_owner' AS name FROM dual
    UNION ALL SELECT 'mi_jobs' FROM dual
    UNION ALL SELECT 'mi_read' FROM dual
  ) LOOP
    EXECUTE IMMEDIATE 'CREATE USER ' || login.name || ' IDENTIFIED BY "Aa1_'
      || DBMS_RANDOM.STRING('X', 24) || '" ACCOUNT LOCK';
  END LOOP;
END;
/

-- MI_OWNER owns the tables and packages. Use it only for setup and the move.
-- Never save its password in GitHub or Vercel.
GRANT CREATE SESSION, CREATE TABLE, CREATE VIEW, CREATE PROCEDURE TO mi_owner;

-- MI_JOBS and MI_READ can only connect until MI_OWNER's grants scripts run.
GRANT CREATE SESSION TO mi_jobs;
GRANT CREATE SESSION TO mi_read;

-- Only MI_OWNER gets storage. The default tablespace's name differs by database.
DECLARE
  l_tablespace VARCHAR2(128);
BEGIN
  SELECT default_tablespace INTO l_tablespace FROM dba_users WHERE username = 'MI_OWNER';
  EXECUTE IMMEDIATE 'ALTER USER mi_owner QUOTA UNLIMITED ON '
    || DBMS_ASSERT.ENQUOTE_NAME(l_tablespace, FALSE);
END;
/

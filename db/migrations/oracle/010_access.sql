-- Creates the three history logins. Run it once, as the database administrator
-- (ADMIN on Autonomous Database), BEFORE the 002 scripts, with SQLcl or SQL*Plus.
-- It asks for three passwords you choose and doesn't show them. Use a different
-- strong password for each, without double quotes or & signs. Never save them in
-- the repo. Each step has its own grants file, such as 002_operations_grants.sql,
-- which MI_OWNER runs afterwards. See db/migrations/README.md.

SET ECHO OFF
SET VERIFY OFF
WHENEVER SQLERROR EXIT FAILURE ROLLBACK
ACCEPT owner_password CHAR PROMPT 'New MI_OWNER password: ' HIDE
ACCEPT jobs_password CHAR PROMPT 'New MI_JOBS password: ' HIDE
ACCEPT read_password CHAR PROMPT 'New MI_READ password: ' HIDE

-- MI_OWNER owns the tables and packages. Use it only for setup and the move.
-- Never save its password in GitHub or Vercel.
CREATE USER mi_owner IDENTIFIED BY "&owner_password";
GRANT CREATE SESSION, CREATE TABLE, CREATE VIEW, CREATE PROCEDURE TO mi_owner;

-- MI_JOBS and MI_READ can only connect until MI_OWNER's grants scripts run.
CREATE USER mi_jobs IDENTIFIED BY "&jobs_password";
GRANT CREATE SESSION TO mi_jobs;

CREATE USER mi_read IDENTIFIED BY "&read_password";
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

UNDEFINE owner_password
UNDEFINE jobs_password
UNDEFINE read_password

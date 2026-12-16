-- Run by the official PostgreSQL image once, on a new data volume.
\getenv app_password HARBOUR_DB_PASSWORD
CREATE ROLE harbour LOGIN PASSWORD :'app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE;
GRANT CONNECT ON DATABASE harbour TO harbour;
GRANT USAGE, CREATE ON SCHEMA public TO harbour;

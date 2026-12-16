-- Initial PostgreSQL schema. The row lock serializes versioned workspace updates.
CREATE TABLE IF NOT EXISTS harbour_v1 (
 id smallint PRIMARY KEY CHECK (id = 1),
 body jsonb NOT NULL CHECK(jsonb_typeof(body) = 'object')
);


CREATE TABLE IF NOT EXISTS student_trash (
 student_id TEXT PRIMARY KEY REFERENCES students(id),
 operation_id TEXT NOT NULL UNIQUE,
 deleted_at TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 reason TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS student_trash_date ON student_trash(deleted_at);

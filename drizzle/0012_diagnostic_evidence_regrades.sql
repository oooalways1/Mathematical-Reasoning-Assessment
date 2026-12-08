ALTER TABLE assessments ADD COLUMN graded_key_version TEXT REFERENCES evaluation_revisions(version);
--> statement-breakpoint
ALTER TABLE grading_reviews ADD COLUMN response_state TEXT NOT NULL DEFAULT 'answered' CHECK(response_state IN ('answered','unanswered'));
--> statement-breakpoint
UPDATE grading_reviews SET response_state='unanswered' WHERE trim(raw_answer)='';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS response_evidence(assessment_id TEXT PRIMARY KEY REFERENCES assessments(id),initial_answers TEXT,final_answers TEXT NOT NULL,edits TEXT NOT NULL DEFAULT '[]',ocr_text TEXT,source_files TEXT NOT NULL DEFAULT '[]',reviewed TEXT NOT NULL DEFAULT '{}',audit_complete INTEGER NOT NULL DEFAULT 0,submitted_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS regrade_jobs(id TEXT PRIMARY KEY,form_id TEXT NOT NULL REFERENCES evaluation_forms(id),target_version TEXT NOT NULL REFERENCES evaluation_revisions(version),actor_id TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'pending',cursor TEXT NOT NULL DEFAULT '',processed INTEGER NOT NULL DEFAULT 0,changed INTEGER NOT NULL DEFAULT 0,skipped INTEGER NOT NULL DEFAULT 0,lock_token TEXT,locked_until INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS regrade_history(id TEXT PRIMARY KEY,job_id TEXT NOT NULL REFERENCES regrade_jobs(id),assessment_id TEXT NOT NULL REFERENCES assessments(id),before_version TEXT NOT NULL,after_version TEXT NOT NULL,before_score INTEGER NOT NULL,after_score INTEGER NOT NULL,before_feedback TEXT,before_reviews TEXT NOT NULL,actor_id TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(job_id,assessment_id));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS regrade_history_assessment ON regrade_history(assessment_id,created_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS original_upload_batches(id TEXT PRIMARY KEY,assessment_id TEXT NOT NULL REFERENCES assessments(id),bytes INTEGER NOT NULL,created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS original_uploads(id TEXT PRIMARY KEY,assessment_id TEXT NOT NULL REFERENCES assessments(id),batch_id TEXT NOT NULL REFERENCES original_upload_batches(id),name TEXT NOT NULL,content_type TEXT NOT NULL,size INTEGER NOT NULL,sha256 TEXT NOT NULL,uploader_id TEXT NOT NULL,created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS original_upload_chunks(file_id TEXT NOT NULL REFERENCES original_uploads(id),part INTEGER NOT NULL,bytes BLOB NOT NULL,PRIMARY KEY(file_id,part));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS original_storage_usage(id INTEGER PRIMARY KEY CHECK(id=1),used_bytes INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
INSERT OR IGNORE INTO original_storage_usage(id,used_bytes) VALUES(1,0);

--> statement-breakpoint
INSERT OR IGNORE INTO app_settings(key,value) SELECT 'runtime_initialized_v12','1' WHERE (SELECT COUNT(*) FROM evaluation_forms WHERE id IN ('legacy-g1','legacy-g2','legacy-g3'))=3;

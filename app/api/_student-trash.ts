import {db} from './_lib';
export const studentTrashSchema=[
 `CREATE TABLE IF NOT EXISTS student_trash(student_id TEXT PRIMARY KEY REFERENCES students(id),operation_id TEXT NOT NULL UNIQUE,deleted_at TEXT NOT NULL,actor_id TEXT NOT NULL,reason TEXT NOT NULL DEFAULT '')`,
 `CREATE INDEX IF NOT EXISTS student_trash_date ON student_trash(deleted_at)`,
];
let ready:Promise<unknown>|undefined;
export async function ensureStudentTrash(){if(!ready)ready=db().batch(studentTrashSchema.map(sql=>db().prepare(sql))).catch(error=>{ready=undefined;throw error;});await ready;}
export const activeStudentSql=(alias='s')=>`NOT EXISTS(SELECT 1 FROM student_trash hidden_student WHERE hidden_student.student_id=${alias}.id)`;
export const activeAssessmentSql=(alias='a')=>`NOT EXISTS(SELECT 1 FROM student_trash hidden_student WHERE hidden_student.student_id=${alias}.student_id)`;
export async function studentDeleted(id:string){await ensureStudentTrash();return Boolean(await db().prepare('SELECT student_id FROM student_trash WHERE student_id=?').bind(id).first());}

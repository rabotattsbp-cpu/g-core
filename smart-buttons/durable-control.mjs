/** Durable single-host coordinator, no third-party packages.
 * Use one provisioned local database on one trusted host for ALL agents,
 * including remote callers via a trusted coordinator service (not shipped).
 * Never put SQLite WAL on a network filesystem or create per-agent copies.
 * No expiration/takeover; a crashed or uncertain operation remains blocked.
 * Recovery requires external verified reconciliation, intentionally not automated.
 * Database directory must be protected by OS permissions; never store secrets.
 */
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { isAbsolute } from "node:path";
import { createActionControl } from "./action-control.mjs";

export function openDurableStore(path,{initialize=false}={}){
  if(typeof path!=="string"||!isAbsolute(path)||path.includes("\0"))throw TypeError("Absolute local database path required");
  // Opening a missing file is allowed only during explicit provisioning.
  // Never silently recreate a lost journal on restart.
  if(initialize){
    // Exclusive provisioning: never repair or reset an existing journal.
    const fd=fs.openSync(path,"wx",0o600);fs.closeSync(fd);
  }else if(!fs.existsSync(path))throw Error("Coordinator database missing");
  if(!fs.lstatSync(path).isFile())throw Error("Coordinator path must be a regular file");
  const db=new DatabaseSync(path,{timeout:5000});
  try{
    db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;");
    if(initialize)db.exec(`
      CREATE TABLE IF NOT EXISTS meta(version INTEGER PRIMARY KEY CHECK(version=1));
      INSERT OR IGNORE INTO meta VALUES(1);
      CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, project TEXT NOT NULL, fingerprint TEXT NOT NULL, command TEXT NOT NULL, readonly INTEGER NOT NULL, token TEXT NOT NULL UNIQUE, status TEXT NOT NULL, reason TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS locks(project TEXT PRIMARY KEY, id TEXT NOT NULL, token TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS completed(command TEXT PRIMARY KEY);
    `);
    if(db.prepare("SELECT version FROM meta").get()?.version!==1)throw Error("Wrong schema");
    // Fail closed on missing/corrupt schema.
    for(const table of ["records","locks","completed"])db.prepare("SELECT * FROM "+table+" LIMIT 0").all();
  }catch(e){db.close();throw e;}
  function tx(fn){
    db.exec("BEGIN IMMEDIATE");
    try{const x=fn();db.exec("COMMIT");return x;}
    catch(e){try{db.exec("ROLLBACK");}catch{}throw e;}
  }
  function reserve({project,id,fingerprint,command,readOnly,maxRecords}){
    return tx(()=>{
      const previous=db.prepare("SELECT fingerprint,status FROM records WHERE id=?").get(id);
      if(previous){
        if(previous.fingerprint!==fingerprint)return {status:"rejected",reason:"request_id_conflict"};
        return {status:previous.status==="running"?"running":"duplicate",reason:"request_already_recorded",previousStatus:previous.status};
      }
      const lock=db.prepare("SELECT r.status AS status FROM locks l LEFT JOIN records r ON r.id=l.id AND r.token=l.token WHERE l.project=?").get(project);
      if(lock)return {status:lock.status==="running"?"busy":"blocked",reason:lock.status==="running"?"project_action_running":"uncertain_previous_effect"};
      if(!readOnly&&db.prepare("SELECT command FROM completed WHERE command=?").get(command))return {status:"duplicate",reason:"command_already_completed"};
      if(db.prepare("SELECT count(*) AS n FROM records").get().n>=maxRecords)return {status:"blocked",reason:"record_capacity_reached"};
      const token=randomUUID();
      db.prepare("INSERT INTO records VALUES(?,?,?,?,?,?,?,?)").run(id,project,fingerprint,command,readOnly?1:0,token,"running","reserved");
      db.prepare("INSERT INTO locks VALUES(?,?,?)").run(project,id,token);
      return {token};
    });
  }
  function finish({project,id,token,status,reason}){
    if(!["completed","rejected","uncertain"].includes(status))throw Error("Invalid final status");
    return tx(()=>{
      const row=db.prepare("SELECT r.command,r.readonly,r.status FROM records r JOIN locks l ON l.id=r.id AND l.token=r.token AND l.project=r.project WHERE r.id=? AND r.project=? AND r.token=?").get(id,project,token);
      if(!row||row.status!=="running")throw Error("Reservation ownership lost");
      db.prepare("UPDATE records SET status=?,reason=? WHERE id=? AND token=?").run(status,reason,id,token);
      if(status==="completed"&&!row.readonly)db.prepare("INSERT INTO completed VALUES(?)").run(row.command);
      if(status!=="uncertain")db.prepare("DELETE FROM locks WHERE project=? AND id=? AND token=?").run(project,id,token);
      return true;
    });
  }
  return Object.freeze({reserve,finish,close:()=>db.close()});
}
import * as fs from "node:fs";

export function createDurableActionControl(adapter,{path,maxRecords=4096}={}){
  const store=openDurableStore(path);
  try{
    const controller=createActionControl(adapter,{store,maxRecords});
    return Object.freeze({submit:controller.submit,close:store.close});
  }catch(e){store.close();throw e;}
}

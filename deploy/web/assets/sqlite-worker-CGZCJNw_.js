(function(){var e=class extends Error{constructor(e=`本地存储空间不足`){super(e),this.name=`StorageFullError`}};function t(t){if(t instanceof e)return!0;if(!t||typeof t!=`object`)return!1;let n=t;if(n.resultCode===13)return!0;let r=typeof n.name==`string`?n.name:``,i=typeof n.message==`string`?n.message:``;return r===`QuotaExceededError`||r===`StorageFullError`||/SQLITE_FULL|QuotaExceeded|database or disk is full|quota/i.test(i)}function n(n){throw t(n)?new e:n}function r(e){return{exec(t){try{e.exec(t)}catch(e){n(e)}},all(t,r=[]){try{return e.exec({sql:t,bind:r,rowMode:`object`,returnValue:`resultRows`}).map(e=>({...e}))}catch(e){n(e)}},run(t,r=[]){try{return e.exec({sql:t,bind:r}),e.changes()}catch(e){n(e)}},close(){e.close()}}}let i=[{version:1,name:`init`,sql:`
CREATE TABLE account (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  email         TEXT NOT NULL,
  auth_salt     TEXT NOT NULL,
  auth_kdf      TEXT NOT NULL,
  auth_key_hash TEXT NOT NULL,
  created_at    INTEGER NOT NULL
);

CREATE TABLE notes (
  id                TEXT PRIMARY KEY,
  content           TEXT NOT NULL,
  created_at        INTEGER NOT NULL,
  client_created_at INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL,
  pinned            INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  deleted_at        INTEGER,
  conflict_of       TEXT,
  attachments_json  TEXT NOT NULL DEFAULT '[]',
  rev               INTEGER NOT NULL DEFAULT 1,
  last_device_id    TEXT NOT NULL
);
CREATE INDEX idx_notes_created ON notes(created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_notes_pinned  ON notes(pinned, created_at DESC) WHERE deleted_at IS NULL AND pinned = 1;
CREATE INDEX idx_notes_trash   ON notes(deleted_at) WHERE deleted_at IS NOT NULL;

CREATE TABLE note_revisions (
  note_id          TEXT NOT NULL,
  rev              INTEGER NOT NULL,
  content          TEXT NOT NULL,
  pinned           INTEGER NOT NULL,
  deleted_at       INTEGER,
  attachments_json TEXT NOT NULL DEFAULT '[]',
  updated_at       INTEGER NOT NULL,
  device_id        TEXT NOT NULL,
  PRIMARY KEY (note_id, rev)
);

CREATE TABLE changes (
  seq         INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_id   TEXT NOT NULL,
  op          TEXT NOT NULL,
  rev         INTEGER NOT NULL,
  payload     TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  UNIQUE (entity_type, entity_id, rev)
);
CREATE INDEX idx_changes_entity ON changes(entity_type, entity_id, rev);

CREATE TABLE mutation_results (
  mutation_id   TEXT PRIMARY KEY,
  response_json TEXT NOT NULL,
  created_at    INTEGER NOT NULL
);

CREATE TABLE attachments (
  id           TEXT PRIMARY KEY,
  note_id      TEXT,
  mime         TEXT NOT NULL,
  bytes        INTEGER NOT NULL,
  sha256       TEXT NOT NULL,
  thumb_sha256 TEXT,
  created_at   INTEGER NOT NULL,
  detached_at  INTEGER
);
CREATE INDEX idx_attachments_note ON attachments(note_id);
CREATE INDEX idx_attachments_gc   ON attachments(detached_at, created_at);

CREATE TABLE settings (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  value_json TEXT NOT NULL,
  rev        INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

CREATE TABLE devices (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  platform     TEXT NOT NULL,
  last_seen_at INTEGER,
  last_cursor  INTEGER NOT NULL DEFAULT 0,
  created_at   INTEGER NOT NULL,
  revoked_at   INTEGER
);

CREATE TABLE sessions (
  id           TEXT PRIMARY KEY,
  device_id    TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,
  expires_at   INTEGER NOT NULL,
  created_at   INTEGER NOT NULL,
  last_used_at INTEGER,
  refreshed_at INTEGER,
  revoked_at   INTEGER
);
`},{version:2,name:`api_tokens`,sql:`
CREATE TABLE api_tokens (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  token_hash      TEXT NOT NULL UNIQUE,
  created_at      INTEGER NOT NULL,
  last_used_at    INTEGER,
  revoked_at      INTEGER,
  rl_window_start INTEGER NOT NULL DEFAULT 0,
  rl_count        INTEGER NOT NULL DEFAULT 0
);
`},{version:3,name:`passkeys`,sql:`
CREATE TABLE passkeys (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  public_key   TEXT NOT NULL,
  sign_count   INTEGER NOT NULL DEFAULT 0,
  transports   TEXT NOT NULL DEFAULT '[]',
  created_at   INTEGER NOT NULL,
  last_used_at INTEGER
);

CREATE TABLE webauthn_challenges (
  challenge  TEXT PRIMARY KEY,
  kind       TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
`},{version:4,name:`time_capsule`,sql:`
ALTER TABLE notes ADD COLUMN unlock_at INTEGER;
ALTER TABLE note_revisions ADD COLUMN unlock_at INTEGER;
`},{version:5,name:`d1_storage_and_setup`,sql:`
CREATE TABLE blobs (
  key   TEXT NOT NULL,
  chunk INTEGER NOT NULL,
  data  BLOB NOT NULL,
  PRIMARY KEY (key, chunk)
);

CREATE TABLE setup_state (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);
`},{version:6,name:`sync_v3_and_pairing`,sql:`
-- changes 只存索引（快照在 pull 时 JOIN 主表），并新增一次性配对链接表
CREATE TABLE changes_v3 (
  seq         INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_id   TEXT NOT NULL,
  op          TEXT NOT NULL,
  rev         INTEGER NOT NULL,
  created_at  INTEGER NOT NULL,
  UNIQUE (entity_type, entity_id, rev)
);
INSERT INTO changes_v3 (seq, entity_type, entity_id, op, rev, created_at)
  SELECT seq, entity_type, entity_id, op, rev, created_at FROM changes;
DROP TABLE changes;
ALTER TABLE changes_v3 RENAME TO changes;
CREATE INDEX idx_changes_entity ON changes(entity_type, entity_id, rev);
CREATE INDEX idx_changes_created ON changes(created_at);

CREATE TABLE pair_tokens (
  id                   TEXT PRIMARY KEY,
  token_hash           TEXT NOT NULL UNIQUE,
  created_by_device_id TEXT NOT NULL,
  created_at           INTEGER NOT NULL,
  expires_at           INTEGER NOT NULL,
  used_at              INTEGER,
  used_by_device_id    TEXT
);
CREATE INDEX idx_pair_tokens_expires ON pair_tokens(expires_at);
`}];i[i.length-1].version;let a=[{version:1,name:`init`,sql:`
CREATE TABLE notes (
  id                TEXT PRIMARY KEY,
  content           TEXT NOT NULL,
  created_at        INTEGER NOT NULL,
  client_created_at INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL,
  pinned            INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  deleted_at        INTEGER,
  conflict_of       TEXT,
  attachments_json  TEXT NOT NULL DEFAULT '[]',
  rev               INTEGER NOT NULL DEFAULT 1,
  last_device_id    TEXT NOT NULL DEFAULT '',
  -- 本地同步状态（§6.8）
  server_rev        INTEGER NOT NULL DEFAULT 0,
  dirty             INTEGER NOT NULL DEFAULT 0,
  local_edit_seq    INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_notes_created ON notes(created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_notes_dirty   ON notes(dirty, server_rev) WHERE dirty = 1;

CREATE TABLE note_revisions (
  note_id          TEXT NOT NULL,
  rev              INTEGER NOT NULL,
  content          TEXT NOT NULL,
  pinned           INTEGER NOT NULL,
  deleted_at       INTEGER,
  attachments_json TEXT NOT NULL DEFAULT '[]',
  updated_at       INTEGER NOT NULL,
  device_id        TEXT NOT NULL,
  PRIMARY KEY (note_id, rev)
);

CREATE TABLE tags (
  id       TEXT PRIMARY KEY,
  name     TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE
);

CREATE TABLE note_tags (
  note_id  TEXT NOT NULL,
  tag_id   TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY (note_id, tag_id)
);
CREATE INDEX idx_note_tags_tag ON note_tags(tag_id, note_id);

CREATE VIRTUAL TABLE notes_fts USING fts5(search_text, tokenize = 'unicode61 remove_diacritics 2');

CREATE TABLE settings (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  value_json TEXT NOT NULL,
  rev        INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);

CREATE TABLE local_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE drafts (
  key        TEXT PRIMARY KEY,
  content    TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE outbox (
  attachment_id TEXT NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('orig', 'thumb')),
  state         TEXT NOT NULL DEFAULT 'pending',
  attempts      INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  PRIMARY KEY (attachment_id, kind)
);

CREATE TABLE pending_mutations (
  mutation_id  TEXT PRIMARY KEY,
  note_id      TEXT NOT NULL,
  base_rev     INTEGER NOT NULL,
  edit_seq     INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  created_at   INTEGER NOT NULL
);

CREATE TABLE attachments (
  id           TEXT PRIMARY KEY,
  note_id      TEXT,
  mime         TEXT NOT NULL,
  bytes        INTEGER NOT NULL,
  sha256       TEXT NOT NULL,
  thumb_sha256 TEXT,
  width        INTEGER,
  height       INTEGER,
  local_path   TEXT,
  created_at   INTEGER NOT NULL,
  detached_at  INTEGER
);

CREATE TABLE review_seen (
  note_id TEXT NOT NULL,
  shown_on TEXT NOT NULL,
  PRIMARY KEY (note_id, shown_on)
);
`},{version:2,name:`sync_columns`,sql:`
ALTER TABLE notes ADD COLUMN never_synced INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN dirty INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN local_edit_seq INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN pending_json TEXT;
`},{version:3,name:`note_history`,sql:`
CREATE TABLE note_history (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  note_id  TEXT NOT NULL,
  content  TEXT NOT NULL,
  saved_at INTEGER NOT NULL
);
CREATE INDEX idx_note_history_note ON note_history(note_id, saved_at DESC, id DESC);
`},{version:4,name:`time_capsule`,sql:`
ALTER TABLE notes ADD COLUMN unlock_at INTEGER;
`}];a[a.length-1].version;function o(e,t){return e.all(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,[t]).length>0}function s(e){if(!o(e,`local_meta`))return 0;let t=e.all(`SELECT value FROM local_meta WHERE key = ?`,[`schema_version`])[0]?.value,n=t===void 0?0:Number(t);return Number.isFinite(n)?n:0}function c(e,t=a){let n=s(e),r=[...t].sort((e,t)=>e.version-t.version);for(let t of r)if(!(t.version<=n)){e.exec(`BEGIN IMMEDIATE`);try{e.exec(t.sql),e.run(`INSERT INTO local_meta(key, value) VALUES('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,[String(t.version)]),e.exec(`COMMIT`),n=t.version}catch(t){throw e.exec(`ROLLBACK`),t}}return n}function l(e,t,n,r){e.run(`INSERT INTO note_history (note_id, content, saved_at) VALUES (?, ?, ?)`,[t,n,r]),e.run(`DELETE FROM note_history
     WHERE note_id = ? AND id NOT IN (
       SELECT id FROM note_history WHERE note_id = ? ORDER BY saved_at DESC, id DESC LIMIT ?
     )`,[t,t,30])}function u(e,t,n=30){return e.all(`SELECT id, content, saved_at FROM note_history WHERE note_id = ? ORDER BY saved_at DESC, id DESC LIMIT ?`,[t,n]).map(e=>({id:e.id,content:e.content,savedAt:e.saved_at}))}function ee(e,t){e.run(`DELETE FROM note_history WHERE note_id = ?`,[t])}let d=`id, content, created_at, client_created_at, updated_at, pinned, deleted_at, conflict_of, attachments_json, server_rev, dirty, local_edit_seq, never_synced, unlock_at`;function f(e){try{let t=JSON.parse(e);return Array.isArray(t)?t.filter(e=>typeof e==`string`):[]}catch{return[]}}function p(e){return{id:e.id,content:e.content,createdAt:e.created_at,clientCreatedAt:e.client_created_at,updatedAt:e.updated_at,pinned:e.pinned===1,deletedAt:e.deleted_at,conflictOf:e.conflict_of,attachmentIds:f(e.attachments_json),unlockAt:e.unlock_at??null,serverRev:e.server_rev,dirty:e.dirty===1,localEditSeq:e.local_edit_seq,neverSynced:e.never_synced===1}}function te(e){return[e.id,e.content,e.createdAt,e.clientCreatedAt,e.updatedAt,+!!e.pinned,e.deletedAt,e.conflictOf,JSON.stringify(e.attachmentIds),e.serverRev,+!!e.dirty,e.localEditSeq,+!!e.neverSynced,e.unlockAt??null]}function ne(e,t){let n=e.all(`SELECT ${d} FROM notes WHERE id = ?`,[t])[0];return n?p(n):null}function re(e){return e.all(`SELECT ${d} FROM notes ORDER BY created_at DESC, id ASC`).map(p)}function ie(e){return e.all(`SELECT ${d} FROM notes WHERE dirty = 1 ORDER BY local_edit_seq ASC, updated_at ASC`).map(p)}function ae(e,t){e.run(`INSERT INTO notes (${d}, rev, last_device_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '')
     ON CONFLICT(id) DO UPDATE SET
       content = excluded.content,
       created_at = excluded.created_at,
       client_created_at = excluded.client_created_at,
       updated_at = excluded.updated_at,
       pinned = excluded.pinned,
       deleted_at = excluded.deleted_at,
       conflict_of = excluded.conflict_of,
       attachments_json = excluded.attachments_json,
       server_rev = excluded.server_rev,
       dirty = excluded.dirty,
       local_edit_seq = excluded.local_edit_seq,
       never_synced = excluded.never_synced,
       unlock_at = excluded.unlock_at`,[...te(t),t.serverRev])}function m(e,t){e.run(`DELETE FROM notes WHERE id = ?`,[t])}function h(e,t){return e.all(`SELECT rowid AS rid FROM notes WHERE id = ?`,[t])[0]?.rid??null}let g=/[\s\p{Cc}#()[\]{}<>（）【】｛｝「」『』《》〈〉"'“”‘’＂＇,，。；;！!？?、…—]/u,oe=/[/\-.:：·・]+$/u,_=/(?:^|[^a-z0-9+.-])[a-z][a-z0-9+.-]*:\/\/[^\s]*$/i,v=/[\s(\[（【「『《〈{，,。.；;：:、！!？?"'“‘]/;function y(e){return e.length>0&&!g.test(e)}function b(e){return e.normalize(`NFKC`).toLowerCase()}function x(e){return Array.from(e).length}function S(e){let t=[],n=0;for(;n<e.length;){if(e[n]!==`#`){n+=1;continue}let r=n===0?``:e[n-1]??``;if(!(r===``||v.test(r))){n+=1;continue}let i=n+1;for(;i<e.length;){let t=se(e,i);if(!y(t))break;i+=t.length}let a=e.slice(n+1,i);if(a=a.replace(oe,``),a.length===0){n+=1;continue}let o=e.slice(0,n),s=Math.max(o.lastIndexOf(` `),o.lastIndexOf(`
`),o.lastIndexOf(`	`),o.lastIndexOf(`\r`),o.lastIndexOf(`（`)),c=o.slice(s+1);if(_.test(c)){n=i;continue}let l=a.split(`/`);l.length<=4&&l.every(e=>e.length>0)&&x(a)<=32?(t.push({name:a,key:b(a),start:n,end:n+1+a.length,text:e.slice(n,n+1+a.length)}),n=n+1+a.length):n=i>n+1?i:n+1}return t}function se(e,t){let n=e.codePointAt(t);return n===void 0?``:String.fromCodePoint(n)}function ce(e){let t=/* @__PURE__ */ new Set,n=[];for(let r of S(e))t.has(r.key)||(t.add(r.key),n.push(r));return n}function C(e){return e.normalize(`NFKC`).toLowerCase()}let w=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u,T=/[\p{L}\p{N}\p{M}]/u;function E(e){return w.test(e)}function D(e){let t=[],n=null,r=``,i=()=>{n&&r.length>0&&t.push({kind:n,text:r}),r=``,n=null};for(let t of e)E(t)?(n!==`cjk`&&(i(),n=`cjk`),r+=t):T.test(t)?(n!==`word`&&(i(),n=`word`),r+=t):i();return i(),t}function O(e,t){let n=[];for(let r=0;r+t<=e.length;r+=1)n.push(e.slice(r,r+t).join(``));return n}function k(e){let t=[];for(let n of D(C(e))){let e=Array.from(n.text);n.kind===`word`?e.length<=3?t.push(n.text):t.push(...O(e,3)):e.length===1?t.push(e[0]):t.push(...O(e,2))}return t.join(` `)}function A(e){return`"${e.replace(/"/g,`""`)}"`}function j(e){let t=C(e).trim();if(t.length===0)return{fts:null,terms:[]};let n=t.split(/\s+/u).filter(e=>e.length>0),r=[],i=!1;for(let e of n)for(let t of D(e))if(t.kind===`word`){let e=Array.from(t.text);if(e.length<3)continue;for(let t of O(e,3))r.push(A(t)),i=!0}else{let e=Array.from(t.text);if(e.length===1)continue;for(let t=0;t+1<e.length;t+=1)r.push(A(`${e[t]}${e[t+1]}`)),i=!0}return{fts:i?r.join(` AND `):null,terms:n}}function M(e,t){for(let n of t)if(!e.includes(n))return!1;return!0}function N(e){if(!/^\d{4}-\d{2}-\d{2}$/.test(e))return null;let t=(/* @__PURE__ */ new Date(`${e}T00:00:00`)).getTime();return Number.isNaN(t)?null:t}function P(e){let t={terms:[],tag:null,hasImage:!1,pinnedOnly:!1,after:null,before:null};for(let n of e.trim().split(/\s+/u))n&&(n.startsWith(`#`)&&n.length>1?t.tag=n:n===`has:image`?t.hasImage=!0:n===`is:pinned`?t.pinnedOnly=!0:n.startsWith(`after:`)?t.after=N(n.slice(6)):n.startsWith(`before:`)?t.before=N(n.slice(7)):t.terms.push(n));return t}function F(e){let t=new Date(e);return t.setHours(0,0,0,0),t.getTime()}function I(e){return e.all(`SELECT ${d} FROM notes WHERE deleted_at IS NULL ORDER BY created_at DESC, id ASC`).map(p)}function L(e,t){return e.all(`SELECT ${d.split(`, `).map(e=>`n.${e}`).join(`, `)}
     FROM notes_fts JOIN notes n ON n.rowid = notes_fts.rowid
     WHERE notes_fts MATCH ? AND n.deleted_at IS NULL`,[t]).map(p)}let R=/* @__PURE__ */ new Map;function z(e){let t=R.get(e);if(t)return t;let n=S(e);return R.size>=6e3&&R.clear(),R.set(e,n),n}function B(e,t){let n=b(t.replace(/^#/,``)),r=n.endsWith(`/*`),i=r?n.slice(0,-2):n;return z(e).some(e=>r?e.key===i||e.key.startsWith(`${i}/`):e.key===i)}function V(e,t){return!(t.tag!==null&&!B(e.content,t.tag)||t.hasImage&&e.attachmentIds.length===0||t.pinnedOnly&&!e.pinned||t.after!==null&&F(e.createdAt)<t.after||t.before!==null&&F(e.createdAt)>=t.before+864e5)}let H=/[.*+?^${}()|[\]\\]/g;function U(e,t){let n=0;for(let r of t)n+=e.match(r)?.length??0;return n}function W(e,t){let n=P(t);if(n.terms.length===0&&n.tag===null&&!n.hasImage&&!n.pinnedOnly&&n.after===null&&n.before===null)return[];let r=j(n.terms.join(` `)),i=r.fts===null?I(e):L(e,r.fts),a=n.terms.map(e=>new RegExp(e.replace(H,`\\$&`),`giu`)),o=[];for(let e of i)V(e,n)&&(n.terms.length>0&&!M(C(e.content),r.terms)||o.push({note:e,score:U(e.content,a)}));return o.sort((e,t)=>t.score-e.score||t.note.createdAt-e.note.createdAt||(e.note.id<t.note.id?-1:1))}let G={cursor:0,pushLimit:20,pullLimit:50,pushStreak:0,pullStreak:0,lastSyncAt:null,lastBackupAt:null};function K(e){return{mutationId:e.mutation_id,noteId:e.note_id,baseRev:e.base_rev,editSeq:e.edit_seq,payload:JSON.parse(e.payload_json),createdAt:e.created_at}}function le(e,t){let n=e.all(`SELECT * FROM pending_mutations WHERE note_id = ? ORDER BY created_at DESC LIMIT 1`,[t])[0];return n?K(n):null}function ue(e){return e.all(`SELECT * FROM pending_mutations ORDER BY created_at ASC`).map(K)}function de(e,t){e.run(`DELETE FROM pending_mutations WHERE note_id = ?`,[t.noteId]),e.run(`INSERT INTO pending_mutations (mutation_id, note_id, base_rev, edit_seq, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,[t.mutationId,t.noteId,t.baseRev,t.editSeq,JSON.stringify(t.payload),t.createdAt])}function et(e,t){e.run(`DELETE FROM pending_mutations WHERE note_id = ?`,[t])}function tt(e){let t=e.all(`SELECT value_json, rev, dirty, local_edit_seq, pending_json FROM settings WHERE id = 1`)[0];if(!t)return null;let n={};try{let e=JSON.parse(t.value_json);e&&typeof e==`object`&&!Array.isArray(e)&&(n=e)}catch{n={}}let r=null;if(t.pending_json)try{r=JSON.parse(t.pending_json)}catch{r=null}return{value:n,serverRev:t.rev??0,dirty:t.dirty===1,localEditSeq:t.local_edit_seq??0,pending:r}}function nt(e,t){e.run(`INSERT INTO settings (id, value_json, rev, updated_at, dirty, local_edit_seq, pending_json)
     VALUES (1, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       value_json = excluded.value_json,
       rev = excluded.rev,
       updated_at = excluded.updated_at,
       dirty = excluded.dirty,
       local_edit_seq = excluded.local_edit_seq,
       pending_json = excluded.pending_json`,[JSON.stringify(t.value),t.serverRev,Date.now(),+!!t.dirty,t.localEditSeq,t.pending?JSON.stringify(t.pending):null])}let q=`sync_meta`;function rt(e){let t=e.all(`SELECT value FROM local_meta WHERE key = ?`,[q])[0]?.value;if(!t)return{...G};try{let e=JSON.parse(t);return{...G,...e}}catch{return{...G}}}function it(e,t){e.run(`INSERT INTO local_meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,[q,JSON.stringify(t)])}function at(e,t){return e.all(`SELECT content FROM drafts WHERE key = ?`,[t])[0]?.content??``}function ot(e,t,n,r=Date.now()){e.run(`INSERT INTO drafts (key, content, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at`,[t,n,r])}function st(e,t){e.run(`DELETE FROM drafts WHERE key = ?`,[t])}function J(e){for(let t of[`notes_fts`,`note_tags`,`tags`,`notes`,`note_history`,`pending_mutations`,`settings`,`drafts`])e.exec(`DELETE FROM ${t}`);e.run(`DELETE FROM local_meta WHERE key = ?`,[q])}function Y(e){e.run(`DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM note_tags)`)}function ct(e,t,n,r){e.run(`DELETE FROM notes_fts WHERE rowid = ?`,[t]),e.run(`INSERT INTO notes_fts(rowid, search_text) VALUES (?, ?)`,[t,k(r)]),e.run(`DELETE FROM note_tags WHERE note_id = ?`,[n]),ce(r).forEach((t,r)=>{e.run(`INSERT INTO tags(id, name, name_key) VALUES (?, ?, ?)
       ON CONFLICT(name_key) DO UPDATE SET name = excluded.name`,[t.key,t.name,t.key]),e.run(`INSERT OR IGNORE INTO note_tags(note_id, tag_id, position) VALUES (?, ?, ?)`,[n,t.key,r])}),Y(e)}function lt(e,t,n){e.run(`DELETE FROM notes_fts WHERE rowid = ?`,[t]),e.run(`DELETE FROM note_tags WHERE note_id = ?`,[n]),Y(e)}function ut(e){return e.all(`SELECT t.id AS key, t.name AS name, COUNT(nt.note_id) AS count
     FROM tags t LEFT JOIN note_tags nt ON nt.tag_id = t.id
     GROUP BY t.id, t.name
     ORDER BY count DESC, t.name ASC`)}var dt=class{exec;savepointSeq=0;constructor(e){this.exec=e,c(e)}transaction(e){let t=`note_sp_${this.savepointSeq}`;this.savepointSeq+=1,this.exec.exec(`SAVEPOINT ${t}`);try{let n=e();return this.exec.exec(`RELEASE ${t}`),n}catch(e){throw this.exec.exec(`ROLLBACK TO ${t}`),this.exec.exec(`RELEASE ${t}`),e}}getNote(e){return ne(this.exec,e)}listNotes(){return re(this.exec)}putNote(e){this.transaction(()=>{ae(this.exec,e);let t=h(this.exec,e.id);t!==null&&ct(this.exec,t,e.id,e.content)})}deleteNote(e){this.transaction(()=>{let t=h(this.exec,e);t!==null&&lt(this.exec,t,e),m(this.exec,e),ee(this.exec,e)})}recordHistory(e,t,n){this.transaction(()=>l(this.exec,e,t,n))}listHistoryEntries(e,t=30){return u(this.exec,e,t)}listDirtyNotes(){return ie(this.exec)}getPending(e){return le(this.exec,e)}putPending(e){this.transaction(()=>de(this.exec,e))}deletePending(e){this.transaction(()=>et(this.exec,e))}listPending(){return ue(this.exec)}getSetting(){return tt(this.exec)}putSetting(e){this.transaction(()=>nt(this.exec,e))}getMeta(){return rt(this.exec)}putMeta(e){this.transaction(()=>it(this.exec,e))}searchNotes(e){return W(this.exec,e)}listTags(){return ut(this.exec)}getDraft(e){return at(this.exec,e)}putDraft(e,t){this.transaction(()=>ot(this.exec,e,t))}deleteDraft(e){this.transaction(()=>st(this.exec,e))}clearAll(){this.transaction(()=>J(this.exec))}resetLocalData(){this.transaction(()=>J(this.exec))}clearImageCache(){return this.transaction(()=>this.exec.run(`DELETE FROM attachments WHERE local_path IS NOT NULL`))}getSchemaVersion(){return s(this.exec)}close(){this.exec.close?.()}};function X(e,t){let n=Object.values(t.notes??{});return e.transaction(()=>{e.clearAll();for(let t of n)e.putNote(t);for(let n of Object.values(t.pending??{}))e.putPending(n);t.setting&&e.putSetting(t.setting),t.meta&&e.putMeta({...G,...t.meta})}),{notes:n.length}}function en(e){try{let t=JSON.parse(e);if(!t||typeof t!=`object`)return null;let n=t;return!n.notes||typeof n.notes!=`object`||Array.isArray(n.notes)?null:{v:1,notes:n.notes,pending:n.pending??{},setting:n.setting??null,meta:n.meta??{}}}catch{return null}}function tn(e,t){if(!e||t.listNotes().length>0)return{migrated:!1,notes:0};let n=en(e);return n?{migrated:!0,notes:X(t,n).notes}:{migrated:!1,notes:0}}let Z=self,Q=null,$=null;function nn(e){let t={};for(let n of e.listNotes())t[n.id]=n;let n={};for(let t of e.listPending())n[t.noteId]=t;return{notes:t,pending:n,setting:e.getSetting(),meta:e.getMeta()}}function rn(e,t){switch(t.type){case`putNote`:e.putNote(t.note);return;case`deleteNote`:e.deleteNote(t.id);return;case`putPending`:e.putPending(t.pending);return;case`deletePending`:e.deletePending(t.noteId);return;case`putSetting`:e.putSetting(t.setting);return;case`putMeta`:e.putMeta(t.meta);return;case`clearAll`:e.clearAll();return;case`clearImageCache`:return e.clearImageCache();case`importSnapshot`:X(e,t.snapshot);return;case`putHistory`:e.recordHistory(t.noteId,t.content,t.savedAt)}}async function an(e){$=await(await(await import(
/* @vite-ignore */
new URL(`/sqlite-wasm/index.mjs`,self.location.origin).href)).default()).installOpfsSAHPoolVfs({name:`opfs-sahpool`,directory:`note-sahpool`,initialCapacity:e}),Q=new dt(r(new $.OpfsSAHPoolDb(`/note.sqlite3`)))}Z.onmessage=e=>{let n=e.data;try{if(n.type===`init`){(async()=>{try{await an(n.capacityEntries);let e=Q,t=n.legacyRaw?tn(n.legacyRaw,e).migrated:!1;Z.postMessage({id:n.id,ok:!0,snapshot:nn(e),migrated:t,capacity:$?.getCapacity()??0})}catch(e){let r=t(e);Z.postMessage({id:n.id,ok:!1,storageFull:r,message:e instanceof Error?e.message:`本地库初始化失败`})}})();return}let e=Q;if(!e)throw Error(`本地库尚未初始化`);if(n.type===`op`){let t=rn(e,n.op);Z.postMessage({id:n.id,ok:!0,cleared:t})}else n.type===`search`?Z.postMessage({id:n.id,ok:!0,hits:e.searchNotes(n.query)}):n.type===`history`?Z.postMessage({id:n.id,ok:!0,history:Q?.listHistoryEntries(n.noteId)??[]}):n.type===`addCapacity`?(async()=>{try{let e=$?await $.addCapacity(n.entries):0;Z.postMessage({id:n.id,ok:!0,capacity:e})}catch(e){Z.postMessage({id:n.id,ok:!1,storageFull:t(e),message:e instanceof Error?e.message:`扩容失败`})}})():n.type===`close`&&(e.close(),$?.pauseVfs?.(),Z.postMessage({id:n.id,ok:!0}))}catch(e){Z.postMessage({id:n.id,ok:!1,storageFull:t(e),message:e instanceof Error?e.message:`本地库操作失败`})}}})();
(function(){var e=class extends Error{constructor(e=`本地存储空间不足`){super(e),this.name=`StorageFullError`}};function t(t){if(t instanceof e)return!0;if(!t||typeof t!=`object`)return!1;let n=t;if(n.resultCode===13)return!0;let r=typeof n.name==`string`?n.name:``,i=typeof n.message==`string`?n.message:``;return r===`QuotaExceededError`||r===`StorageFullError`||/SQLITE_FULL|QuotaExceeded|database or disk is full|quota/i.test(i)}let n=/^\s*(?:CREATE|DROP|ALTER|REINDEX|VACUUM)\b/i;function r(n){throw t(n)?new e:n}function i(e){let t=/* @__PURE__ */ new Map,i=/* @__PURE__ */ new Set;function a(e){let n=t.get(e);if(n){t.delete(e);try{n.finalize?.()}catch{}}}function o(){for(let e of[...t.keys()])a(e)}function s(n){if(!e.prepare||i.has(n))return null;let r=t.get(n);if(r)return r;let o=e.prepare(n);if(t.size>=64){let e=t.keys().next().value;e!==void 0&&a(e)}return t.set(n,o),o}return{exec(t){try{n.test(t)&&o(),e.exec(t)}catch(e){r(e)}},all(t,n=[]){try{return e.exec({sql:t,bind:n,rowMode:`object`,returnValue:`resultRows`}).map(e=>({...e}))}catch(e){r(e)}},allArrays(t,n=[]){let o=null;try{o=s(t)}catch(e){r(e)}if(!o)try{return e.exec({sql:t,bind:n,rowMode:`array`,returnValue:`resultRows`})}catch(e){r(e)}i.add(t);let c=!1;try{n.length>0&&o.bind(n);let e=[];for(;o.step();)e.push(o.get([]));return e}catch(e){c=!0,a(t),r(e)}finally{if(i.delete(t),!c)try{o.reset()}catch{a(t)}}},run(t,n=[]){let o=null;try{o=s(t)}catch(e){r(e)}if(!o)try{return e.exec({sql:t,bind:n}),e.changes()}catch(e){r(e)}i.add(t);let c=!1;try{return n.length>0&&o.bind(n),o.step(),e.changes()}catch(e){c=!0,a(t),r(e)}finally{if(i.delete(t),!c)try{o.reset()}catch{a(t)}}},close(){o(),e.close()}}}let a=[{version:1,name:`init`,sql:`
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
`},{version:5,name:`pending_kind`,sql:`
ALTER TABLE pending_mutations ADD COLUMN kind TEXT NOT NULL DEFAULT 'put';
`},{version:6,name:`db_index_optimization`,sql:`
DROP INDEX idx_notes_created;
CREATE INDEX idx_notes_timeline ON notes(created_at DESC, id ASC);
DROP INDEX idx_notes_dirty;
CREATE INDEX idx_notes_dirty ON notes(local_edit_seq, updated_at) WHERE dirty = 1;
CREATE UNIQUE INDEX idx_pending_mutations_note ON pending_mutations(note_id);
`},{version:7,name:`docs`,sql:`
CREATE TABLE knowledge_bases (
  id             TEXT PRIMARY KEY,
  title          TEXT NOT NULL,
  description    TEXT NOT NULL DEFAULT '',
  icon           TEXT,
  sort_order     INTEGER NOT NULL DEFAULT 0,
  pinned         INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  deleted_at     INTEGER,
  rev            INTEGER NOT NULL DEFAULT 1,
  last_device_id TEXT NOT NULL DEFAULT '',
  server_rev     INTEGER NOT NULL DEFAULT 0,
  dirty          INTEGER NOT NULL DEFAULT 0,
  local_edit_seq INTEGER NOT NULL DEFAULT 0,
  never_synced   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_kb_list ON knowledge_bases(sort_order, created_at, id) WHERE deleted_at IS NULL;

CREATE TABLE docs (
  id                TEXT PRIMARY KEY,
  kb_id             TEXT NOT NULL,
  parent_id         TEXT,
  title             TEXT NOT NULL DEFAULT '',
  content           TEXT NOT NULL DEFAULT '',
  icon              TEXT,
  attachments_json  TEXT NOT NULL DEFAULT '[]',
  sort_order        INTEGER NOT NULL DEFAULT 0,
  pinned            INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  created_at        INTEGER NOT NULL,
  client_created_at INTEGER NOT NULL,
  updated_at        INTEGER NOT NULL,
  deleted_at        INTEGER,
  conflict_of       TEXT,
  rev               INTEGER NOT NULL DEFAULT 1,
  last_device_id    TEXT NOT NULL DEFAULT '',
  server_rev        INTEGER NOT NULL DEFAULT 0,
  dirty             INTEGER NOT NULL DEFAULT 0,
  local_edit_seq    INTEGER NOT NULL DEFAULT 0,
  never_synced      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_docs_tree ON docs(kb_id, parent_id, sort_order, id) WHERE deleted_at IS NULL;
CREATE INDEX idx_docs_updated ON docs(updated_at DESC, id) WHERE deleted_at IS NULL;
CREATE INDEX idx_docs_trash ON docs(deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX idx_docs_parent ON docs(parent_id, sort_order);

CREATE VIRTUAL TABLE docs_fts USING fts5(search_text, tokenize = 'unicode61 remove_diacritics 2');

CREATE TABLE doc_history (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id   TEXT NOT NULL,
  title    TEXT NOT NULL DEFAULT '',
  content  TEXT NOT NULL,
  saved_at INTEGER NOT NULL,
  name     TEXT
);
CREATE INDEX idx_doc_history_doc ON doc_history(doc_id, saved_at DESC, id DESC);

ALTER TABLE pending_mutations ADD COLUMN entity_type TEXT NOT NULL DEFAULT 'note';

ALTER TABLE attachments ADD COLUMN doc_id TEXT;
CREATE INDEX idx_attachments_doc ON attachments(doc_id);
`},{version:8,name:`pending_entity_unique`,sql:`
DROP INDEX idx_pending_mutations_note;
CREATE UNIQUE INDEX idx_pending_mutations_entity ON pending_mutations(entity_type, note_id);
`},{version:9,name:`docs_index_optimization`,sql:`
DROP INDEX idx_kb_list;
CREATE INDEX idx_kb_list ON knowledge_bases(sort_order, created_at, id);
CREATE INDEX idx_kb_dirty ON knowledge_bases(local_edit_seq, updated_at) WHERE dirty = 1;

DROP INDEX idx_docs_tree;
CREATE INDEX idx_docs_tree ON docs(kb_id, parent_id, sort_order, id);
CREATE INDEX idx_docs_dirty ON docs(local_edit_seq, updated_at) WHERE dirty = 1;
DROP INDEX idx_docs_updated;
DROP INDEX idx_docs_trash;
DROP INDEX idx_docs_parent;
DROP INDEX idx_attachments_doc;

ALTER TABLE doc_history ADD COLUMN bytes INTEGER NOT NULL DEFAULT 0;
UPDATE doc_history SET bytes = LENGTH(CAST(title AS BLOB)) + LENGTH(CAST(content AS BLOB)) + LENGTH(CAST(COALESCE(name, '') AS BLOB));
DROP INDEX idx_doc_history_doc;
CREATE INDEX idx_doc_history_doc ON doc_history(doc_id, saved_at DESC, id DESC, bytes);
`}];a[a.length-1].version;function o(e,t){return e.all(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,[t]).length>0}function s(e){if(!o(e,`local_meta`))return 0;let t=e.all(`SELECT value FROM local_meta WHERE key = ?`,[`schema_version`])[0]?.value,n=t===void 0?0:Number(t);return Number.isFinite(n)?n:0}function c(e,t=a){let n=s(e),r=[...t].sort((e,t)=>e.version-t.version);for(let t of r)if(!(t.version<=n)){e.exec(`BEGIN IMMEDIATE`);try{e.exec(t.sql),e.run(`INSERT INTO local_meta(key, value) VALUES('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,[String(t.version)]),e.exec(`COMMIT`),n=t.version}catch(t){throw e.exec(`ROLLBACK`),t}}return n}function l(e,t,n,r){e.run(`INSERT INTO note_history (note_id, content, saved_at) VALUES (?, ?, ?)`,[t,n,r]),e.run(`DELETE FROM note_history
     WHERE note_id = ? AND id NOT IN (
       SELECT id FROM note_history WHERE note_id = ? ORDER BY saved_at DESC, id DESC LIMIT ?
     )`,[t,t,30])}function u(e,t,n=30){return e.all(`SELECT id, content, saved_at FROM note_history WHERE note_id = ? ORDER BY saved_at DESC, id DESC LIMIT ?`,[t,n]).map(e=>({id:e.id,content:e.content,savedAt:e.saved_at}))}function ee(e,t){e.run(`DELETE FROM note_history WHERE note_id = ?`,[t])}let te=2097152,ne=new TextEncoder,re=e=>({id:e.id,docId:e.doc_id,title:e.title,content:e.content,savedAt:e.saved_at,name:e.name??null}),d=e=>ne.encode(e).length;function ie(e,t,n,r,i,a=!1){let o=e.all(`SELECT id, title, content, saved_at, LENGTH(CAST(COALESCE(name, '') AS BLOB)) AS name_bytes
     FROM doc_history WHERE doc_id = ? ORDER BY saved_at DESC, id DESC LIMIT 1`,[t])[0];if(o&&o.title===n&&o.content===r)return;if(o&&!a&&i>=o.saved_at&&i-o.saved_at<6e4){let t=d(n)+d(r)+o.name_bytes;e.run(`UPDATE doc_history SET title = ?, content = ?, saved_at = ?, bytes = ? WHERE id = ?`,[n,r,i,t,o.id])}else{let a=d(n)+d(r);e.run(`INSERT INTO doc_history(doc_id, title, content, saved_at, bytes) VALUES (?, ?, ?, ?, ?)`,[t,n,r,i,a])}let s=e.all(`SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS bytes FROM doc_history WHERE doc_id = ?`,[t])[0];if(s.n<=30&&s.bytes<=te)return;let c=e.all(`SELECT id, bytes FROM doc_history WHERE doc_id = ? ORDER BY saved_at DESC, id DESC`,[t]),l=s.bytes;for(;c.length>30||l>te;)l-=c.pop().bytes;c=c.filter((e,t)=>t<10||t%10==0);let u=c.map(e=>e.id);u.length===0?e.run(`DELETE FROM doc_history WHERE doc_id = ?`,[t]):e.run(`DELETE FROM doc_history WHERE doc_id = ? AND id NOT IN (${u.map(()=>`?`).join(`,`)})`,[t,...u])}let ae=(e,t,n=30)=>e.all(`SELECT id, doc_id, title, content, saved_at, name FROM doc_history WHERE doc_id = ? ORDER BY saved_at DESC, id DESC LIMIT ?`,[t,n]).map(re),oe=(e,t,n)=>void e.run(`UPDATE doc_history SET name = ?,
       bytes = bytes - LENGTH(CAST(COALESCE(name, '') AS BLOB)) + LENGTH(CAST(COALESCE(?, '') AS BLOB))
     WHERE id = ?`,[n,n,t]),se=(e,t)=>void e.run(`DELETE FROM doc_history WHERE id = ?`,[t]),ce=(e,t)=>{t===void 0?e.exec(`DELETE FROM doc_history`):e.run(`DELETE FROM doc_history WHERE doc_id = ?`,[t])},le=/[\s\p{Cc}#()[\]{}<>（）【】｛｝「」『』"'“”‘’＂＇,，。；;！!？?、…—]/u,f={"（":`）`,"《":`》`,"〈":`〉`},p=new Map(Object.entries(f).map(([e,t])=>[t,e])),ue=/[/\-.:：·・]+$/u,de=/(?:^|[^a-z0-9+.-])[a-z][a-z0-9+.-]*:\/\/[^\s]*$/i,et=/[\s(\[（【「『《〈{，,。.；;：:、！!？?"'“‘]/;function tt(e){return e.length>0&&!le.test(e)}function m(e){return e.normalize(`NFKC`).toLowerCase()}function nt(e,t){let n=t,r=[],i=-1;for(;n<e.length;){let t=it(e,n);if(f[t])r.length===0&&(i=n),r.push(t),n+=t.length;else if(p.has(t)){if(r.length===0||r[r.length-1]!==p.get(t))break;r.pop(),r.length===0&&(i=-1),n+=t.length}else{if(!tt(t))break;n+=t.length}}return r.length>0&&i>=0?i:n}function rt(e){return Array.from(e).length}function h(e){let t=[],n=0;for(;n<e.length;){if(e[n]!==`#`){n+=1;continue}let r=n===0?``:e[n-1]??``;if(!(r===``||et.test(r))){n+=1;continue}let i=nt(e,n+1),a=e.slice(n+1,i);if(a=a.replace(ue,``),a.length===0){n+=1;continue}let o=e.slice(0,n),s=Math.max(o.lastIndexOf(` `),o.lastIndexOf(`
`),o.lastIndexOf(`	`),o.lastIndexOf(`\r`),o.lastIndexOf(`（`)),c=o.slice(s+1);if(de.test(c)){n=i;continue}let l=a.split(`/`);l.length<=4&&l.every(e=>e.length>0)&&rt(a)<=32?(t.push({name:a,key:m(a),start:n,end:n+1+a.length,text:e.slice(n,n+1+a.length)}),n=n+1+a.length):n=i>n+1?i:n+1}return t}function it(e,t){let n=e.codePointAt(t);return n===void 0?``:String.fromCodePoint(n)}function at(e){let t=/* @__PURE__ */ new Set,n=[];for(let r of h(e))t.has(r.key)||(t.add(r.key),n.push(r));return n}function g(e){return e.normalize(`NFKC`).toLowerCase()}let ot=/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u,st=/[\p{L}\p{N}\p{M}]/u;function ct(e){return ot.test(e)}function lt(e){let t=[],n=null,r=``,i=()=>{n&&r.length>0&&t.push({kind:n,text:r}),r=``,n=null};for(let t of e)ct(t)?(n!==`cjk`&&(i(),n=`cjk`),r+=t):st.test(t)?(n!==`word`&&(i(),n=`word`),r+=t):i();return i(),t}function _(e,t){let n=[];for(let r=0;r+t<=e.length;r+=1)n.push(e.slice(r,r+t).join(``));return n}function ut(e){let t=[];for(let n of lt(g(e))){let e=Array.from(n.text);n.kind===`word`?e.length<=3?t.push(n.text):t.push(..._(e,3)):e.length===1?t.push(e[0]):t.push(..._(e,2))}return t.join(` `)}function v(e){return`"${e.replace(/"/g,`""`)}"`}function y(e){let t=g(e).trim();if(t.length===0)return{fts:null,terms:[]};let n=t.split(/\s+/u).filter(e=>e.length>0),r=[],i=!1;for(let e of n)for(let t of lt(e))if(t.kind===`word`){let e=Array.from(t.text);if(e.length<3)continue;for(let t of _(e,3))r.push(v(t)),i=!0}else{let e=Array.from(t.text);if(e.length===1)continue;for(let t=0;t+1<e.length;t+=1)r.push(v(`${e[t]}${e[t+1]}`)),i=!0}return{fts:i?r.join(` AND `):null,terms:n}}function dt(e,t){for(let n of t)if(!e.includes(n))return!1;return!0}function b(e){if(!/^\d{4}-\d{2}-\d{2}$/.test(e))return null;let t=(/* @__PURE__ */ new Date(`${e}T00:00:00`)).getTime();return Number.isNaN(t)?null:t}function x(e){let t={terms:[],tag:null,hasImage:!1,pinnedOnly:!1,after:null,before:null};for(let n of e.trim().split(/\s+/u))n&&(n.startsWith(`#`)&&n.length>1?t.tag=n:n===`has:image`?t.hasImage=!0:n===`is:pinned`?t.pinnedOnly=!0:n.startsWith(`after:`)?t.after=b(n.slice(6)):n.startsWith(`before:`)?t.before=b(n.slice(7)):t.terms.push(n));return t}let en=/!?\[([^\]]*)\]\([^)]*\)/g,tn=/^```[^\n]*$/gm,nn=/^[ \t]*[>#*+-]+\s+/gm,rn=/[*_~`#>|]/g,an=/<[^>\n]{1,120}>/g;function on(e){return e.replace(tn,` `).replace(en,`$1`).replace(an,` `).replace(nn,``).replace(rn,` `)}function sn(e){let t=x(e);return t.tag!==null||t.hasImage||t.pinnedOnly||t.after!==null||t.before!==null||t.terms.length===0?null:t.terms.map(g)}function cn(e){return g(`${e.title}
${on(e.content)}`)}function ln(e,t){let n=0;for(let r of t){let t=0;for(;t<=e.length-r.length;){let i=e.indexOf(r,t);if(i===-1)break;n+=1,t=i+1}}return n}function un(e,t,n){let r=n.content.replace(/^```[^\n]*$/gm,` `).replace(/!?\[([^\]]*)\]\([^)]*\)/g,`$1`).replace(/<[^>\n]{1,120}>/g,` `).replace(/^[ \t]*[>#*+-]+\s+/gm,``).replace(/[*_~`#>|]/g,` `);e.run(`DELETE FROM docs_fts WHERE rowid = ?`,[t]),e.run(`INSERT INTO docs_fts(rowid, search_text) VALUES (?, ?)`,[t,ut(`${n.title}
${r}`)])}function dn(e,t){e.run(`DELETE FROM docs_fts WHERE rowid = ?`,[t])}let S=`SELECT id, title, description, icon, sort_order AS sortOrder, pinned, created_at AS createdAt,
  updated_at AS updatedAt, deleted_at AS deletedAt, server_rev AS serverRev, dirty,
  local_edit_seq AS localEditSeq, never_synced AS neverSynced FROM knowledge_bases`,C=`SELECT id, kb_id AS kbId, parent_id AS parentId, title, content, icon,
  attachments_json AS attachments, sort_order AS sortOrder, pinned, created_at AS createdAt,
  client_created_at AS clientCreatedAt, updated_at AS updatedAt, deleted_at AS deletedAt,
  conflict_of AS conflictOf, server_rev AS serverRev, dirty, local_edit_seq AS localEditSeq,
  never_synced AS neverSynced FROM docs`,w=e=>({...e,pinned:e.pinned===1,dirty:e.dirty===1,neverSynced:e.neverSynced===1}),T=e=>{let{attachments:t,...n}=e,r=[];try{let e=JSON.parse(t);Array.isArray(e)&&(r=e.filter(e=>typeof e==`string`))}catch{}return{...n,attachmentIds:r,pinned:e.pinned===1,dirty:e.dirty===1,neverSynced:e.neverSynced===1}},er=e=>[e.id,e.title,e.description,e.icon,e.sortOrder,+e.pinned,e.createdAt,e.updatedAt,e.deletedAt,e.serverRev,+e.dirty,e.localEditSeq,+e.neverSynced,e.serverRev],tr=e=>[e.id,e.kbId,e.parentId,e.title,e.content,e.icon,JSON.stringify(e.attachmentIds),e.sortOrder,+e.pinned,e.createdAt,e.clientCreatedAt,e.updatedAt,e.deletedAt,e.conflictOf,e.serverRev,+e.dirty,e.localEditSeq,+e.neverSynced,e.serverRev],E=e=>Array(e).fill(`?`).join(`,`),nr=(e,t)=>{let n=e.all(`${S} WHERE id = ?`,[t])[0];return n?w(n):null},D=e=>e.all(`${S} ORDER BY sort_order, created_at, id`).map(w),rr=e=>e.all(`${S} WHERE dirty = 1 ORDER BY local_edit_seq, updated_at`).map(w),ir=(e,t)=>void e.run(`INSERT OR REPLACE INTO knowledge_bases (id, title, description, icon, sort_order, pinned, created_at, updated_at, deleted_at, server_rev, dirty, local_edit_seq, never_synced, rev, last_device_id)
     VALUES (${E(14)}, '')`,er(t)),ar=(e,t)=>void e.run(`DELETE FROM knowledge_bases WHERE id = ?`,[t]),O=(e,t)=>{let n=e.all(`${C} WHERE id = ?`,[t])[0];return n?T(n):null},k=e=>e.all(`${C} ORDER BY kb_id, parent_id, sort_order, id`).map(T),or=e=>e.all(`${C} WHERE dirty = 1 ORDER BY local_edit_seq, updated_at`).map(T),sr=(e,t)=>void e.run(`DELETE FROM docs WHERE id = ?`,[t]),A=(e,t)=>e.all(`SELECT rowid FROM docs WHERE id = ?`,[t])[0]?.rowid??null;function cr(e,t){let n=e.all(`SELECT rowid, title, content FROM docs WHERE id = ?`,[t.id])[0],r=tr(t);return n?(e.run(`UPDATE docs SET kb_id=?, parent_id=?, title=?, content=?, icon=?, attachments_json=?, sort_order=?, pinned=?, created_at=?,
       client_created_at=?, updated_at=?, deleted_at=?, conflict_of=?, server_rev=?, dirty=?, local_edit_seq=?, never_synced=?, rev=?
       WHERE id=?`,[...r.slice(1),t.id]),{rowid:n.rowid,prev:{title:n.title,content:n.content}}):(e.run(`INSERT INTO docs (id, kb_id, parent_id, title, content, icon, attachments_json, sort_order, pinned, created_at, client_created_at, updated_at, deleted_at, conflict_of, server_rev, dirty, local_edit_seq, never_synced, rev, last_device_id)
     VALUES (${E(r.length)}, '')`,r),{rowid:A(e,t.id)??0,prev:null})}let j=`id, content, created_at, client_created_at, updated_at, pinned, deleted_at, conflict_of, attachments_json, server_rev, dirty, local_edit_seq, never_synced, unlock_at`;function M(e){if(e===`[]`||e===``)return[];try{let t=JSON.parse(e);return Array.isArray(t)?t.filter(e=>typeof e==`string`):[]}catch{return[]}}function lr(e){return{id:e.id,content:e.content,createdAt:e.created_at,clientCreatedAt:e.client_created_at,updatedAt:e.updated_at,pinned:e.pinned===1,deletedAt:e.deleted_at,conflictOf:e.conflict_of,attachmentIds:M(e.attachments_json),unlockAt:e.unlock_at??null,serverRev:e.server_rev,dirty:e.dirty===1,localEditSeq:e.local_edit_seq,neverSynced:e.never_synced===1}}function ur(e){return{id:e[0],content:e[1],createdAt:e[2],clientCreatedAt:e[3],updatedAt:e[4],pinned:e[5]===1,deletedAt:e[6]??null,conflictOf:e[7]??null,attachmentIds:M(e[8]),serverRev:e[9],dirty:e[10]===1,localEditSeq:e[11],neverSynced:e[12]===1,unlockAt:e[13]??null}}function N(e,t,n=[]){return e.allArrays?e.allArrays(t,n).map(ur):e.all(t,n).map(lr)}function dr(e){return[e.id,e.content,e.createdAt,e.clientCreatedAt,e.updatedAt,+!!e.pinned,e.deletedAt,e.conflictOf,JSON.stringify(e.attachmentIds),e.serverRev,+!!e.dirty,e.localEditSeq,+!!e.neverSynced,e.unlockAt??null]}function ei(e,t){return N(e,`SELECT id, content, created_at, client_created_at, updated_at, pinned, deleted_at, conflict_of, attachments_json, server_rev, dirty, local_edit_seq, never_synced, unlock_at FROM notes WHERE id = ?`,[t])[0]??null}function ti(e){return N(e,`SELECT ${j} FROM notes ORDER BY created_at DESC, id ASC`)}function ni(e){return N(e,`SELECT ${j} FROM notes WHERE dirty = 1 ORDER BY local_edit_seq ASC, updated_at ASC`)}let P=`INSERT INTO notes (${j}, rev, last_device_id)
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
    unlock_at = excluded.unlock_at`;function F(e,t){let n=[...dr(t),t.serverRev];return e.allArrays?e.allArrays(`${P} RETURNING rowid`,n)[0]?.[0]??null:e.all(`${P} RETURNING rowid AS rid`,n)[0]?.rid??null}function ri(e,t){e.run(`DELETE FROM notes WHERE id = ?`,[t])}function ii(e,t){return e.all(`SELECT rowid AS rid FROM notes WHERE id = ?`,[t])[0]?.rid??null}function I(e){let t=new Date(e);return t.setHours(0,0,0,0),t.getTime()}function ai(e){return N(e,`SELECT ${j} FROM notes WHERE deleted_at IS NULL ORDER BY created_at DESC, id ASC`)}function oi(e,t){return N(e,`SELECT ${j.split(`, `).map(e=>`n.${e}`).join(`, `)}
     FROM notes_fts JOIN notes n ON n.rowid = notes_fts.rowid
     WHERE notes_fts MATCH ? AND n.deleted_at IS NULL`,[t])}let L=/* @__PURE__ */ new Map,si=/* @__PURE__ */ new Map;function R(e,t,n){if(e.size>=5e4){let t=e.keys().next().value;t!==void 0&&e.delete(t)}return e.set(t,n),n}function ci(e){return L.get(e)||R(L,e,h(e))}function li(e){let t=si.get(e);return t===void 0?R(si,e,g(e)):t}function ui(e){let t=m(e.replace(/^#/,``)),n=t.endsWith(`/*`);return{prefix:n,key:n?t.slice(0,-2):t}}function di(e,t){return ci(e).some(e=>t.prefix?e.key===t.key||e.key.startsWith(`${t.key}/`):e.key===t.key)}function ea(e,t,n){return!(n!==null&&!di(e.content,n)||t.hasImage&&e.attachmentIds.length===0||t.pinnedOnly&&!e.pinned||t.after!==null&&I(e.createdAt)<t.after||t.before!==null&&I(e.createdAt)>=t.before+864e5)}let ta=/[.*+?^${}()|[\]\\]/g;function na(e,t){let n=0;for(let r of t)n+=e.match(r)?.length??0;return n}function ra(e,t){let n=x(t);if(n.terms.length===0&&n.tag===null&&!n.hasImage&&!n.pinnedOnly&&n.after===null&&n.before===null)return[];let r=y(n.terms.join(` `)),i=r.fts===null?ai(e):oi(e,r.fts),a=n.terms.map(e=>new RegExp(e.replace(ta,`\\$&`),`giu`)),o=n.tag===null?null:ui(n.tag),s=[];for(let e of i)ea(e,n,o)&&(n.terms.length>0&&!dt(li(e.content),r.terms)||s.push({note:e,score:na(e.content,a)}));return s.sort((e,t)=>t.score-e.score||t.note.createdAt-e.note.createdAt||(e.note.id<t.note.id?-1:1))}function ia(e){let t=/* @__PURE__ */ new Set;for(let n of D(e))n.deletedAt===null&&t.add(n.id);return t}function aa(e,t){let n=e.all(`SELECT d.id AS id
     FROM docs_fts JOIN docs d ON d.rowid = docs_fts.rowid
     JOIN knowledge_bases k ON k.id = d.kb_id
     WHERE docs_fts MATCH ? AND d.deleted_at IS NULL AND k.deleted_at IS NULL`,[t]),r=[];for(let t of n){let n=O(e,t.id);n&&r.push(n)}return r}function oa(e,t){let n=sn(t);if(n===null)return[];let r=y(n.join(` `)),i=r.fts===null?k(e):aa(e,r.fts),a=ia(e),o=[];for(let e of i){if(e.deletedAt!==null||!a.has(e.kbId))continue;let t=cn(e);dt(t,n)&&o.push({doc:e,score:ln(t,n)})}return o.sort((e,t)=>t.score-e.score||t.doc.updatedAt-e.doc.updatedAt||(e.doc.id<t.doc.id?-1:1))}let z={cursor:0,pushLimit:20,pullLimit:50,pushStreak:0,pullStreak:0,lastSyncAt:null,lastBackupAt:null};function B(e){return{mutationId:e.mutation_id,noteId:e.note_id,baseRev:e.base_rev,editSeq:e.edit_seq,...e.kind===`delete`?{kind:`delete`}:{},payload:JSON.parse(e.payload_json),createdAt:e.created_at}}function sa(e,t){let n=e.all(`SELECT * FROM pending_mutations WHERE note_id = ? AND entity_type = 'note' ORDER BY created_at DESC LIMIT 1`,[t])[0];return n?B(n):null}function ca(e){return e.all(`SELECT * FROM pending_mutations WHERE entity_type = 'note' ORDER BY created_at ASC`).map(B)}function V(e,t){e.run(`DELETE FROM pending_mutations WHERE note_id = ? AND entity_type = 'note'`,[t.noteId]),e.run(`INSERT INTO pending_mutations (mutation_id, note_id, base_rev, edit_seq, payload_json, created_at, kind, entity_type)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'note')`,[t.mutationId,t.noteId,t.baseRev,t.editSeq,JSON.stringify(t.payload),t.createdAt,t.kind??`put`])}function la(e,t){e.run(`DELETE FROM pending_mutations WHERE note_id = ? AND entity_type = 'note'`,[t])}function H(e){return{mutationId:e.mutation_id,entityType:e.entity_type===`kb`?`kb`:`doc`,entityId:e.note_id,baseRev:e.base_rev,editSeq:e.edit_seq,kind:e.kind===`delete`?`delete`:`put`,payload:JSON.parse(e.payload_json),createdAt:e.created_at}}let U=`mutation_id, note_id, entity_type, base_rev, edit_seq, payload_json, created_at, kind`;function ua(e,t){let n=e.all(`SELECT ${U} FROM pending_mutations
     WHERE note_id = ? AND entity_type IN ('kb', 'doc') ORDER BY created_at DESC LIMIT 1`,[t])[0];return n?H(n):null}function da(e){return e.all(`SELECT ${U} FROM pending_mutations
       WHERE entity_type IN ('kb', 'doc') ORDER BY created_at ASC`).map(H)}function eo(e,t){e.run(`DELETE FROM pending_mutations WHERE note_id = ? AND entity_type = ?`,[t.entityId,t.entityType]),e.run(`INSERT INTO pending_mutations (mutation_id, note_id, base_rev, edit_seq, payload_json, created_at, kind, entity_type)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,[t.mutationId,t.entityId,t.baseRev,t.editSeq,JSON.stringify(t.payload),t.createdAt,t.kind,t.entityType])}function to(e,t){e.run(`DELETE FROM pending_mutations WHERE note_id = ? AND entity_type IN ('kb', 'doc')`,[t])}function no(e){let t=e.all(`SELECT value_json, rev, dirty, local_edit_seq, pending_json FROM settings WHERE id = 1`)[0];if(!t)return null;let n={};try{let e=JSON.parse(t.value_json);e&&typeof e==`object`&&!Array.isArray(e)&&(n=e)}catch{n={}}let r=null;if(t.pending_json)try{r=JSON.parse(t.pending_json)}catch{r=null}return{value:n,serverRev:t.rev??0,dirty:t.dirty===1,localEditSeq:t.local_edit_seq??0,pending:r}}function W(e,t){e.run(`INSERT INTO settings (id, value_json, rev, updated_at, dirty, local_edit_seq, pending_json)
     VALUES (1, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       value_json = excluded.value_json,
       rev = excluded.rev,
       updated_at = excluded.updated_at,
       dirty = excluded.dirty,
       local_edit_seq = excluded.local_edit_seq,
       pending_json = excluded.pending_json`,[JSON.stringify(t.value),t.serverRev,Date.now(),+!!t.dirty,t.localEditSeq,t.pending?JSON.stringify(t.pending):null])}let G=`sync_meta`;function ro(e){let t=e.all(`SELECT value FROM local_meta WHERE key = ?`,[G])[0]?.value;if(!t)return{...z};try{let e=JSON.parse(t);return{...z,...e}}catch{return{...z}}}function K(e,t){e.run(`INSERT INTO local_meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,[G,JSON.stringify(t)])}function io(e,t){return e.all(`SELECT content FROM drafts WHERE key = ?`,[t])[0]?.content??``}function ao(e,t,n,r=Date.now()){e.run(`INSERT INTO drafts (key, content, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at`,[t,n,r])}function oo(e,t){e.run(`DELETE FROM drafts WHERE key = ?`,[t])}function so(e,t){return e.all(`SELECT value FROM local_meta WHERE key = ?`,[t])[0]?.value??null}function co(e){let t={};for(let n of e.all(`SELECT key, value FROM local_meta`))t[n.key]=n.value;return t}function lo(e,t,n){e.run(`INSERT INTO local_meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,[t,n])}function uo(e){for(let t of[`notes_fts`,`note_tags`,`tags`,`notes`,`note_history`,`settings`,`drafts`])e.exec(`DELETE FROM ${t}`);e.exec(`DELETE FROM pending_mutations WHERE entity_type = 'note'`),e.run(`DELETE FROM local_meta WHERE key = ?`,[`sync_meta`])}function q(e){for(let t of[`notes_fts`,`note_tags`,`tags`,`notes`,`note_history`,`docs_fts`,`docs`,`knowledge_bases`,`doc_history`,`pending_mutations`,`settings`,`drafts`])e.exec(`DELETE FROM ${t}`);e.exec(`DELETE FROM local_meta WHERE key != 'schema_version'`)}function J(e,t){return e.all(`SELECT tag_id FROM note_tags WHERE note_id = ?`,[t]).map(e=>e.tag_id)}function Y(e,t){for(let n of t)e.run(`DELETE FROM tags WHERE id = ? AND NOT EXISTS (SELECT 1 FROM note_tags WHERE tag_id = ?)`,[n,n])}function X(e,t,n,r,i=!1,a){i||e.run(`DELETE FROM notes_fts WHERE rowid = ?`,[t]),e.run(`INSERT INTO notes_fts(rowid, search_text) VALUES (?, ?)`,[t,ut(r)]);let o=i?[]:J(e,n);i||e.run(`DELETE FROM note_tags WHERE note_id = ?`,[n]);let s=at(r),c=new Set(s.map(e=>e.key));s.forEach((t,r)=>{a&&a.get(t.key)===t.name||(e.run(`INSERT INTO tags(id, name, name_key) VALUES (?, ?, ?)
         ON CONFLICT(name_key) DO UPDATE SET name = excluded.name`,[t.key,t.name,t.key]),a?.set(t.key,t.name)),e.run(`INSERT OR IGNORE INTO note_tags(note_id, tag_id, position) VALUES (?, ?, ?)`,[n,t.key,r])});let l=o.filter(e=>!c.has(e));l.length>0&&Y(e,l)}function es(e,t,n){e.run(`DELETE FROM notes_fts WHERE rowid = ?`,[t]);let r=J(e,n);e.run(`DELETE FROM note_tags WHERE note_id = ?`,[n]),r.length>0&&Y(e,r)}function ts(e){return e.all(`SELECT t.id AS key, t.name AS name, COUNT(nt.note_id) AS count
     FROM tags t LEFT JOIN note_tags nt ON nt.tag_id = t.id
     GROUP BY t.id, t.name
     ORDER BY count DESC, t.name ASC`)}var ns=class{exec;txDepth=0;batching=0;constructor(e){this.exec=e,c(e)}transaction(e){let t=this.txDepth,n=`note_sp_${t}`;this.txDepth=t+1;try{this.exec.run(`SAVEPOINT ${n}`)}catch(e){throw this.txDepth=t,e}try{let t=e();return this.exec.run(`RELEASE ${n}`),t}catch(e){throw this.exec.run(`ROLLBACK TO ${n}`),this.exec.run(`RELEASE ${n}`),e}finally{this.txDepth=t}}runBatch(e){return e.length===0?[]:e.length===1?[this.runIsolated(e[0])]:this.transaction(()=>e.map(e=>this.runIsolated(e)))}runIsolated(e){this.batching+=1;try{return{ok:!0,value:this.transaction(e)}}catch(e){return{ok:!1,error:e}}finally{--this.batching}}write(e){return this.batching>0?e():this.transaction(e)}getNote(e){return ei(this.exec,e)}listNotes(){return ti(this.exec)}putNote(e){this.write(()=>{let t=this.exec.all(`SELECT content FROM notes WHERE id = ?`,[e.id])[0],n=F(this.exec,e);n!==null&&(t===void 0||t.content!==e.content)&&X(this.exec,n,e.id,e.content)})}deleteNote(e){this.write(()=>{let t=ii(this.exec,e);t!==null&&es(this.exec,t,e),ri(this.exec,e),ee(this.exec,e)})}recordHistory(e,t,n){this.write(()=>l(this.exec,e,t,n))}listHistoryEntries(e,t=30){return u(this.exec,e,t)}listDirtyNotes(){return ni(this.exec)}getPending(e){return sa(this.exec,e)}putPending(e){this.write(()=>V(this.exec,e))}deletePending(e){this.write(()=>la(this.exec,e))}listPending(){return ca(this.exec)}getSetting(){return no(this.exec)}putSetting(e){this.write(()=>W(this.exec,e))}getMeta(){return ro(this.exec)}putMeta(e){this.write(()=>K(this.exec,e))}searchNotes(e){return ra(this.exec,e)}searchDocs(e){return oa(this.exec,e)}listTags(){return ts(this.exec)}getDraft(e){return io(this.exec,e)}putDraft(e,t){this.write(()=>ao(this.exec,e,t))}deleteDraft(e){this.write(()=>oo(this.exec,e))}clearAll(){this.write(()=>q(this.exec))}resetLocalData(){this.write(()=>q(this.exec))}clearImageCache(){return this.write(()=>this.exec.run(`DELETE FROM attachments WHERE local_path IS NOT NULL`))}getKb(e){return nr(this.exec,e)}listKbs(){return D(this.exec)}putKb(e){this.write(()=>ir(this.exec,e))}deleteKb(e){this.write(()=>ar(this.exec,e))}listDirtyKbs(){return rr(this.exec)}getDoc(e){return O(this.exec,e)}listDocs(){return k(this.exec)}putDoc(e){this.write(()=>{let{rowid:t,prev:n}=cr(this.exec,e);t>0&&(!n||n.title!==e.title||n.content!==e.content)&&un(this.exec,t,e)})}deleteDoc(e){this.write(()=>{let t=A(this.exec,e);t!==null&&dn(this.exec,t),sr(this.exec,e),ce(this.exec,e)})}listDirtyDocs(){return or(this.exec)}getDocPending(e){return ua(this.exec,e)}putDocPending(e){this.write(()=>eo(this.exec,e))}deleteDocPending(e){this.write(()=>to(this.exec,e))}listDocPending(){return da(this.exec)}getLocalMeta(e){return so(this.exec,e)}putLocalMeta(e,t){this.write(()=>lo(this.exec,e,t))}listLocalMeta(){return co(this.exec)}recordDocHistory(e,t,n,r,i){this.write(()=>ie(this.exec,e,t,n,r,i?.forceNew===!0))}listDocHistory(e,t=30){return ae(this.exec,e,t)}renameDocHistory(e,t){this.write(()=>oe(this.exec,e,t))}deleteDocHistory(e){this.write(()=>se(this.exec,e))}resetDocsData(){this.write(()=>{this.exec.exec(`DELETE FROM docs_fts`),this.exec.exec(`DELETE FROM docs`),this.exec.exec(`DELETE FROM knowledge_bases`),this.exec.exec(`DELETE FROM doc_history`),this.exec.exec(`DELETE FROM pending_mutations WHERE entity_type IN ('kb', 'doc')`),this.exec.run(`DELETE FROM local_meta WHERE key NOT IN (?, ?)`,[`sync_meta`,`schema_version`])})}getSchemaVersion(){return s(this.exec)}close(){this.exec.close?.()}};function rs(e,t){let n=Object.values(t.notes??{}),r=e.exec,i=/* @__PURE__ */ new Map;return e.transaction(()=>{uo(r);for(let e of n){let t=F(r,e);t!==null&&X(r,t,e.id,e.content,!0,i)}for(let e of Object.values(t.pending??{}))V(r,e);t.setting&&W(r,t.setting),t.meta&&K(r,{...z,...t.meta})}),{notes:n.length}}function is(e){try{let t=JSON.parse(e);if(!t||typeof t!=`object`)return null;let n=t;return!n.notes||typeof n.notes!=`object`||Array.isArray(n.notes)?null:{v:1,notes:n.notes,pending:n.pending??{},setting:n.setting??null,meta:n.meta??{}}}catch{return null}}function as(e,t){if(!e||t.listNotes().length>0)return{migrated:!1,notes:0};let n=is(e);return n?{migrated:!0,notes:rs(t,n).notes}:{migrated:!1,notes:0}}let Z=self,Q=null,$=null;function os(e){let t={};for(let n of e.listNotes())t[n.id]=n;let n={};for(let t of e.listPending())n[t.noteId]=t;let r={};for(let t of e.listKbs())r[t.id]=t;let i={};for(let t of e.listDocs())i[t.id]=t;let a={};for(let t of e.listDocPending())a[t.entityId]=t;return{notes:t,pending:n,setting:e.getSetting(),meta:e.getMeta(),kbs:r,docs:i,docPending:a,localMeta:e.listLocalMeta()}}function ss(e,t){switch(t.type){case`putNote`:e.putNote(t.note);return;case`deleteNote`:e.deleteNote(t.id);return;case`putPending`:e.putPending(t.pending);return;case`deletePending`:e.deletePending(t.noteId);return;case`putSetting`:e.putSetting(t.setting);return;case`putMeta`:e.putMeta(t.meta);return;case`clearAll`:e.clearAll();return;case`clearImageCache`:return e.clearImageCache();case`importSnapshot`:rs(e,t.snapshot);return;case`putHistory`:e.recordHistory(t.noteId,t.content,t.savedAt);return;case`putKb`:e.putKb(t.kb);return;case`deleteKb`:e.deleteKb(t.id);return;case`putDoc`:e.putDoc(t.doc);return;case`deleteDoc`:e.deleteDoc(t.id);return;case`putDocPending`:e.putDocPending(t.pending);return;case`deleteDocPending`:e.deleteDocPending(t.entityId);return;case`putLocalMeta`:e.putLocalMeta(t.key,t.value);return;case`putDocHistory`:e.recordDocHistory(t.docId,t.title,t.content,t.savedAt,t.forceNew===!0?{forceNew:!0}:void 0);return;case`renameDocHistory`:e.renameDocHistory(t.id,t.name);return;case`deleteDocHistory`:e.deleteDocHistory(t.id);return;case`resetDocsData`:e.resetDocsData()}}function cs(e,t){return e instanceof Error&&e.message?e.message:t}function ls(e,n){return e.runBatch(n.map(t=>()=>ss(e,t))).map(e=>e.ok?e.value===void 0?{ok:!0}:{ok:!0,cleared:e.value}:{ok:!1,storageFull:t(e.error),message:cs(e.error,`本地库操作失败`)})}async function us(e){$=await(await(await import(
/* @vite-ignore */
new URL(`/sqlite-wasm/index.mjs`,self.location.origin).href)).default()).installOpfsSAHPoolVfs({name:`opfs-sahpool`,directory:`note-sahpool`,initialCapacity:e}),Q=new ns(i(new $.OpfsSAHPoolDb(`/note.sqlite3`)))}Z.onmessage=e=>{let n=e.data;try{if(n.type===`init`){(async()=>{try{await us(n.capacityEntries);let e=Q,t=n.legacyRaw?as(n.legacyRaw,e).migrated:!1;Z.postMessage({id:n.id,ok:!0,snapshot:os(e),migrated:t,capacity:$?.getCapacity()??0})}catch(e){let r=t(e);Z.postMessage({id:n.id,ok:!1,storageFull:r,message:e instanceof Error?e.message:`本地库初始化失败`})}})();return}let e=Q;if(!e)throw Error(`本地库尚未初始化`);if(n.type===`op`){let t=ss(e,n.op);Z.postMessage({id:n.id,ok:!0,cleared:t})}else n.type===`batch`?Z.postMessage({id:n.id,ok:!0,results:ls(e,n.ops)}):n.type===`search`?Z.postMessage({id:n.id,ok:!0,hits:e.searchNotes(n.query)}):n.type===`searchDocs`?Z.postMessage({id:n.id,ok:!0,docHits:e.searchDocs(n.query)}):n.type===`history`?Z.postMessage({id:n.id,ok:!0,history:Q?.listHistoryEntries(n.noteId)??[]}):n.type===`docHistory`?Z.postMessage({id:n.id,ok:!0,docHistory:e.listDocHistory(n.docId)}):n.type===`addCapacity`?(async()=>{try{let e=$?await $.addCapacity(n.entries):0;Z.postMessage({id:n.id,ok:!0,capacity:e})}catch(e){Z.postMessage({id:n.id,ok:!1,storageFull:t(e),message:e instanceof Error?e.message:`扩容失败`})}})():n.type===`close`&&(e.close(),$?.pauseVfs?.(),Z.postMessage({id:n.id,ok:!0}))}catch(e){Z.postMessage({id:n.id,ok:!1,storageFull:t(e),message:e instanceof Error?e.message:`本地库操作失败`})}}})();
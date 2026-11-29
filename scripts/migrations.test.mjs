import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
test('actual SQLite schema protects revisions and consumes one-time OAuth attempts',()=>{
  const db=new DatabaseSync(':memory:');
  try{
    for(const path of ['migrations/0001_library.sql','migrations/0002_auth.sql','migrations/0003_rate_limits.sql'])db.exec(readFileSync(path,'utf8'));
    const insert=db.prepare('INSERT INTO anime_library (owner_subject,revision,snapshot) VALUES (?,?,?) ON CONFLICT(owner_subject) DO NOTHING');
    assert.equal(insert.run('owner',1,'{"revision":1}').changes,1);
    assert.equal(insert.run('owner',1,'{"revision":1}').changes,0);
    assert.throws(()=>insert.run('other',1,'{"revision":2}'));
    const update=db.prepare('UPDATE anime_library SET revision=?,snapshot=? WHERE owner_subject=? AND revision=?');
    assert.equal(update.run(2,'{"revision":2}','owner',1).changes,1);
    assert.equal(update.run(2,'{"revision":2}','owner',1).changes,0);
    db.prepare('INSERT INTO anime_oauth_attempts VALUES (?,?,?)').run('state','verifier',200);
    const consume=db.prepare('DELETE FROM anime_oauth_attempts WHERE state_hash=? AND expires_at>? RETURNING verifier');
    assert.equal(consume.get('state',100).verifier,'verifier');
    assert.equal(consume.get('state',100),undefined);
    db.prepare('INSERT INTO anime_sessions VALUES (?,?,?)').run('hash','owner',200);
    assert.equal(db.prepare('SELECT owner_subject FROM anime_sessions WHERE token_hash=? AND expires_at>?').get('hash',100).owner_subject,'owner');
    assert.equal(db.prepare('SELECT owner_subject FROM anime_sessions WHERE token_hash=? AND expires_at>?').get('hash',200),undefined);
  }finally{db.close();}
});

test('rate limits are atomic and reset on expiry',()=>{
  const db=new DatabaseSync(':memory:');
  try{
    db.exec(readFileSync('migrations/0003_rate_limits.sql','utf8'));
    // Exercise the exact parameterised application statement, without duplicating its logic.
    const source=readFileSync('src/server/rateLimit.ts','utf8');
    const statement=source.match(/const SQL = `([\s\S]*?)`;/)?.[1];
    assert.ok(statement);
    const consume=db.prepare(statement);
    assert.equal(consume.run({'?1':'key','?2':160,'?3':100,'?4':2}).changes,1);
    assert.equal(consume.run({'?1':'key','?2':160,'?3':100,'?4':2}).changes,1);
    assert.equal(consume.run({'?1':'key','?2':160,'?3':100,'?4':2}).changes,0);
    assert.equal(consume.run({'?1':'key','?2':220,'?3':160,'?4':2}).changes,1);
    assert.equal(db.prepare('SELECT count FROM anime_rate_limits').get().count,1);
  }finally{db.close();}
});

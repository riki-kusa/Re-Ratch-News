import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { verifyChallenge } from '../src/verify.mjs';

// テスト専用の一時データベース
const raw = new DatabaseSync(':memory:');

raw.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE users (
        scratch_id INTEGER PRIMARY KEY,
        username TEXT NOT NULL COLLATE NOCASE UNIQUE,
        created_at INTEGER NOT NULL,
        display_name TEXT CHECK (
            display_name IS NULL OR length(display_name) BETWEEN 1 AND 40
        ),
        bio TEXT NOT NULL DEFAULT '' CHECK (length(bio) <= 200)
    );

    CREATE TABLE auth_challenges (
        code TEXT PRIMARY KEY NOT NULL,
        username TEXT NOT NULL COLLATE NOCASE,
        verifier TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        consumed_at INTEGER,
        verify_attempts INTEGER NOT NULL DEFAULT 0,
        CHECK (expires_at > created_at)
    );

    CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY NOT NULL,
        scratch_id INTEGER NOT NULL
            REFERENCES users(scratch_id),
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        revoked_at INTEGER,
        CHECK (expires_at > created_at)
    );
`);


// D1の命令をSQLite上で再現
const db = {
    prepare(sql) {
        return {
            bind(...args) {
                return {
                    first: async () =>
                        raw.prepare(sql).get(...args) ?? null,

                    run: () => ({
                        meta: {
                            changes: Number(
                                raw.prepare(sql).run(...args).changes
                            )
                        }
                    })
                };
            }
        };
    },

    async batch(queries) {
        raw.exec('BEGIN');

        try {
            const results = queries.map(q => q.run());
            raw.exec('COMMIT');
            return results;

        } catch (error) {
            raw.exec('ROLLBACK');
            throw error;
        }
    }
};


// テスト用の秘密情報
const secret = 'A'.repeat(43);

const verifier = Buffer.from(
    await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(secret)
    )
).toString('base64url');

const now = Date.now();

let n = 0;


// テスト用の認証情報を登録する関数
function seed(expired = false) {
    const code = 'RRT-' +
        (++n).toString(16).toUpperCase().padStart(16, '0');

    raw.prepare(`
    INSERT INTO auth_challenges
    (code, username, verifier, created_at, expires_at, consumed_at)
    VALUES (?, ?, ?, ?, ?, NULL)
    `).run(
        code,
        'demo_user',
        verifier,
        now - 10000,
        expired ? now - 1 : now + 600000
    );

    return code;
}


// 架空の本人確認結果
const good = async () => ({
    id: 1001,
    username: 'Demo_User'
});


// セッション数を取得
const count = () =>
    raw.prepare(
        'SELECT count(*) AS n FROM sessions'
    ).get().n;


const code = seed();


// ① 異なる秘密情報を拒否
assert.equal(
    (await verifyChallenge(
        db,
        { code, secret: 'B'.repeat(43) },
        good
    )).status,
    403
);

assert.equal(count(), 0);
console.log('wrong secret rejected');


// ② 認証コメントが存在しない場合
assert.equal(
    (await verifyChallenge(
        db,
        { code, secret },
        async () => null
    )).status,
    403
);

console.log('missing comment rejected');


// ③ 異なるユーザーによる認証
assert.equal(
    (await verifyChallenge(
        db,
        { code, secret },
        async () => ({
            id: 1001,
            username: 'other'
        })
    )).status,
    403
);

console.log('wrong author rejected');


// ④ 期限切れの認証情報
assert.equal(
    (await verifyChallenge(
        db,
        { code: seed(true), secret },
        good
    )).status,
    403
);

console.log('expired rejected');


// ⑤ 正常な認証とセッション発行
const result = await verifyChallenge(
    db,
    { code, secret },
    good
);

assert.equal(result.status, 200);
assert.equal(count(), 1);

assert.notEqual(
    raw.prepare(
        'SELECT token_hash FROM sessions'
    ).get().token_hash,
    result.token
);

console.log('success + hash storage');


// ⑥ 使用済み認証コードの再利用拒否
assert.equal(
    (await verifyChallenge(
        db,
        { code, secret },
        good
    )).status,
    403
);

console.log('reuse rejected');


// ⑦ 同時認証による重複発行の防止
const c = seed();

const both = await Promise.all([
    verifyChallenge(db, { code: c, secret }, good),
    verifyChallenge(db, { code: c, secret }, good)
]);

assert.deepEqual(
    both.map(x => x.status).sort(),
    [200, 403]
);

assert.equal(count(), 2);

console.log('concurrent attempt one session');


// ⑧ 会員情報の競合時に変更を取り消す
const d = seed();

await assert.rejects(
    verifyChallenge(
        db,
        { code: d, secret },
        async () => ({
            id: 9999,
            username: 'demo_user'
        })
    )
);

assert.equal(
    raw.prepare(`
        SELECT consumed_at
        FROM auth_challenges
        WHERE code = ?
    `).get(d).consumed_at,
    null
);
assert.equal(count(), 2);

console.log('unique conflict rollback');

// コメント照合処理とセッション管理を読み込む
const { verifyWithComments } =
    await import('../src/scratch-auth.mjs');

const { getSession, revokeSession } =
    await import('../src/session.mjs');

// テスト用の認証コードを作成
const e = seed();

// 架空のScratchコメント
const matchedComment = {
    author: {
        id: 1001,
        username: 'Demo_User'
    },
    content: e,
    datetime_created: new Date(now - 1000).toISOString()
};

// コメント取得回数を記録
let loads = 0;

const loadComments = async () => {
    loads++;
    return [matchedComment];
};

// 秘密情報が不正ならコメント取得前に拒否
assert.equal(
    (await verifyWithComments(
        db,
        { code: e, secret: 'B'.repeat(43) },
        loadComments
    )).status,
    403
);

assert.equal(loads, 0);

// 正常な本人確認
const connected = await verifyWithComments(
    db,
    { code: e, secret },
    loadComments
);

assert.equal(connected.status, 200);
assert.equal(loads, 1);
assert.equal(count(), 3);

// ログイン状態の確認
assert.equal(
    (await getSession(db, connected.token)).id,
    1001
);

// ログアウト
assert.equal(
    await revokeSession(db, connected.token),
    true
);

// ログアウト後は未認証として扱う
assert.equal(
    await getSession(db, connected.token),
    null
);

// 二重ログアウトでは変更しない
assert.equal(
    await revokeSession(db, connected.token),
    false
);

// ログアウトしてもセッションの記録は残る
assert.equal(count(), 3);

console.log('comment verification and logout passed');

// HTTP通信を含めた認証の統合試験
const { default: publicWorker, createWorker } =
    await import('../src/index.mjs');

let comments = [];

// 架空のコメントを使用するテスト専用Worker
const worker = createWorker(
    async () => comments,
    async () => true
);

// HTTP通信を再現する
function call(path, body, token, target = worker) {

    const headers = {
        Origin: 'https://riki-kusa.github.io'
    };

    if (token) {
        headers.Authorization = 'Bearer ' + token;
    }

    if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
    }

    return target.fetch(
        new Request('https://example.test' + path, {
            method: body === undefined ? 'GET' : 'POST',
            headers,
            body: body === undefined
                ? undefined
                : JSON.stringify(body)
        }),
        { DB: db }
    );
}

// 認証コード発行に必要なデータ
const startBody = {
    username: 'api_demo',
    verifier
};

// 公開用Workerでは認証を拒否
assert.equal(
    (await call(
        '/api/auth/start',
        startBody,
        undefined,
        publicWorker
    )).status,
    503
);

assert.equal(
    (await call(
        '/api/auth/verify',
        {},
        undefined,
        publicWorker
    )).status,
    503
);

assert.equal(
    (await call(
        '/api/logout',
        {},
        undefined,
        publicWorker
    )).status,
    200
);

// 認証コード発行
const startResponse = await call(
    '/api/auth/start',
    startBody
);

assert.equal(startResponse.status, 200);

const issued = await startResponse.json();

// D1に保存されたことを確認
assert.equal(
    raw.prepare(
        'SELECT username FROM auth_challenges WHERE code = ?'
    ).get(issued.code).username,
    'api_demo'
);

// 架空のScratchコメント
comments = [{
    author: {
        id: 1002,
        username: 'api_demo'
    },
    content: issued.code,
    datetime_created: new Date().toISOString()
}];

// 本人照合
const verified = await call(
    '/api/auth/verify',
    { code: issued.code, secret }
);

assert.equal(verified.status, 200);

const login = await verified.json();

// ログイン状態確認
const sessionResponse = await call(
    '/api/session',
    undefined,
    login.token
);

const sessionData = await sessionResponse.json();

assert.equal(sessionData.user.id, 1002);

// ログアウト
assert.equal(
    (await call(
        '/api/logout',
        {},
        login.token
    )).status,
    200
);

// ログアウト後の確認
const afterLogout = await call(
    '/api/session',
    undefined,
    login.token
);

assert.equal(
    (await afterLogout.json()).user,
    null
);

console.log('HTTP auth flow and public guard passed');

// Bot確認に失敗した場合の試験
const rejectedWorker = createWorker(
    async () => comments,
    async () => false
);

assert.equal(
    (await call(
        '/api/auth/start',
        startBody,
        undefined,
        rejectedWorker
    )).status,
    403
);

console.log('bot verification rejection passed');

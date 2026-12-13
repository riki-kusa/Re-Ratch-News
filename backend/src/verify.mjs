// Scratch-TWCの認証方式を参考にしたRe:Ratch News向け改変版。
// Copyright (c) 2026 0823ils (scratch-TWC)
// MIT: ../licenses/scratch-TWC-AUTH_LICENSE.md
// Source: https://github.com/0823ils/0823ils.github.io/blob/c75d4f6414b918d9f29099b1fa4ba3ddb342344a/worker/src/index.js#L278

// まだ公開ルートへ接続しない。
// findVerifiedAuthorは信頼済みのサーバー処理に限定する。

// ログイン有効期間（暫定30日、ミリ秒単位）
const SESSION_TTL = 30 * 24 * 60 * 60 * 1000;


// バイナリデータをURLで扱える文字列に変換
function base64url(bytes) {
    return btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}


// 秘密情報をSHA-256でハッシュ化
export async function hashText(text) {
    const bytes = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(text)
    );

    return base64url(new Uint8Array(bytes));
}


// 本人照合とセッション発行
export async function verifyChallenge(db, body, findVerifiedAuthor) {

    const { code, secret } = body ?? {};

    // 入力された認証情報の形式を確認
    if (
        typeof code !== 'string' ||
        !/^(RRT-[A-HJ-NP-Z2-9]{10}|RRT-[0-9A-F]{16})$/.test(code) ||
        typeof secret !== 'string' ||
        !/^[A-Za-z0-9_-]{43}$/.test(secret)
    ) {
        return {
            status: 400,
            data: { error: 'bad_input' }
        };
    }

    // ブラウザの秘密をハッシュ化
    const verifier = await hashText(secret);

    // D1から発行済みの認証情報を取得
    const challenge = await db.prepare(`
        SELECT username, created_at, expires_at,
               consumed_at, verifier
        FROM auth_challenges
        WHERE code = ?
    `).bind(code).first();

    // 存在・使用状態・有効期限・秘密情報を確認
    if (
        !challenge ||
        challenge.consumed_at !== null ||
        challenge.expires_at <= Date.now() ||
        challenge.verifier !== verifier
    ) {
        return {
            status: 403,
            data: { error: 'invalid_challenge' }
        };
    }

        // 一つの認証コードにつき最大8回まで本人照合
    const attempt = await db.prepare(`
        UPDATE auth_challenges
        SET verify_attempts = verify_attempts + 1
        WHERE code = ?
          AND verifier = ?
          AND consumed_at IS NULL
          AND expires_at > ?
          AND verify_attempts < 8
    `).bind(
        code,
        verifier,
        Date.now()
    ).run();

    if (attempt.meta.changes !== 1) {

        const current = await db.prepare(`
            SELECT consumed_at, expires_at
            FROM auth_challenges
            WHERE code = ?
        `).bind(code).first();

        if (
            !current ||
            current.consumed_at !== null ||
            current.expires_at <= Date.now()
        ) {
            return {
                status: 403,
                data: { error: "invalid_challenge" }
            };
        }

        return {
            status: 429,
            data: { error: "verify_limit" }
        };
    }

    // 信頼済みのサーバー側の処理から本人情報を取得
    const author = await findVerifiedAuthor(challenge, code);

    // Scratch IDとユーザー名を確認
    if (
        !Number.isSafeInteger(author?.id) ||
        author.id <= 0 ||
        typeof author.username !== 'string' ||
        author.username.toLowerCase() !==
            challenge.username.toLowerCase()
    ) {
        return {
            status: 403,
            data: { error: 'comment_not_verified' }
        };
    }

    // セッション情報を生成
    const now = Date.now();

    const token = base64url(
        crypto.getRandomValues(new Uint8Array(32))
    );

    const tokenHash = await hashText(token);
    const expiresAt = now + SESSION_TTL;

    // 登録直前にも認証コードが有効か確認する
    const valid = `
        SELECT 1 FROM auth_challenges
        WHERE code = ?
          AND verifier = ?
          AND username = ?
          AND expires_at > ?
          AND consumed_at IS NULL
    `;

    const args = [
        code,
        verifier,
        challenge.username,
        now
    ];

    // 3種類のSQLを一つのトランザクションで実行
    const results = await db.batch([

        // ① 会員情報を登録・更新
        db.prepare(`
            INSERT INTO users
                (scratch_id, username, created_at)
            SELECT ?, ?, ?
            WHERE EXISTS (${valid})
            ON CONFLICT(scratch_id)
            DO UPDATE SET username = excluded.username
        `).bind(
            author.id,
            author.username,
            Math.floor(now / 1000),
            ...args
        ),

        // ② セッション情報を保存
        // 秘密そのものではなくハッシュを保存する
        db.prepare(`
            INSERT INTO sessions
                (token_hash, scratch_id, created_at, expires_at)
            SELECT ?, ?, ?, ?
            WHERE EXISTS (${valid})
        `).bind(
            tokenHash,
            author.id,
            now,
            expiresAt,
            ...args
        ),

        // ③ 認証コードを使用済みにする
        db.prepare(`
            UPDATE auth_challenges
            SET consumed_at = ?
            WHERE code = ?
              AND EXISTS (${valid})
              AND EXISTS (
                  SELECT 1 FROM sessions
                  WHERE token_hash = ?
              )
        `).bind(
            now,
            code,
            ...args,
            tokenHash
        )

    ]);

    // セッション発行とコード消費が成功したか確認
    if (
        results[1].meta.changes !== 1 ||
        results[2].meta.changes !== 1
    ) {
        return {
            status: 403,
            data: { error: 'invalid_challenge' }
        };
    }

    // サーバー内部に認証結果を返す
    // Cookie方式ではtokenをJSON応答に含めない
    return {
        status: 200,
        data: {
            user: {
                id: author.id,
                username: author.username
            },
            expires_at: expiresAt
        },
        token
    };
}


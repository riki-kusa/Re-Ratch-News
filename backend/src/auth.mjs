// Scratch-TWC式認証の発行処理を参考にした改変版。
// Copyright (c) 2026 0823ils (scratch-TWC)
// MIT: ../licenses/scratch-TWC-AUTH_LICENSE.md
// Source: https://github.com/0823ils/0823ils.github.io/blob/c75d4f6414b918d9f29099b1fa4ba3ddb342344a/worker/src/index.js#L204

// 認証コードの有効期限（10分・ミリ秒単位）
const CODE_TTL = 10 * 60 * 1000;

// 同じユーザー名で同時に発行できる最大数
const MAX_PENDING = 3;

// 安全な乱数を使って認証コードを生成
function generateCode() {

    const alphabet =
        "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    const bytes =
        crypto.getRandomValues(new Uint8Array(10));

    return "RRT-" + Array.from(
        bytes,
        byte => alphabet[byte % alphabet.length]
    ).join("");
}

// 認証コードの発行処理
export async function issueChallenge(db, body) {

    // ユーザー名の形式を確認
    if (typeof body?.username !== "string" ||
        !/^[A-Za-z0-9_-]{3,20}$/.test(body.username.trim())) {
        return {
            status: 400,
            data: { error: "bad_username" }
        };
    }

    // 秘密の照合情報の形式を確認
    if (typeof body.verifier !== "string" ||
        !/^[A-Za-z0-9_-]{43}$/.test(body.verifier)) {
        return {
            status: 400,
            data: { error: "bad_verifier" }
        };
    }

    // ユーザー名・発行日時・認証コードを準備
    const username = body.username.trim().toLowerCase();
    const now = Date.now();
    const code = generateCode();

    // 有効な未使用コードが上限未満の場合だけ登録
    const result = await db.prepare(`
        INSERT INTO auth_challenges
            (code, username, verifier, created_at, expires_at)
        SELECT ?, ?, ?, ?, ?
        WHERE (
            SELECT COUNT(*) FROM auth_challenges
            WHERE username = ? AND expires_at > ?
                AND consumed_at IS NULL
        ) < ?
    `).bind(
        code,
        username,
        body.verifier,
        now,
        now + CODE_TTL,
        username,
        now,
        MAX_PENDING
    ).run();

    // 登録されなかった場合は発行上限エラー
    if (result.meta.changes === 0) {
        return {
            status: 429,
            data: { error: "too_many_requests" }
        };
    }

    // 想定外の登録結果を成功扱いしない
    if (result.meta.changes !== 1) {
        throw new Error("unexpected_insert_result");
    }

    // 認証コードと有効期間を返す
    return {
        status: 200,
        data: {
            code,
            expires_in: CODE_TTL / 1000
        }
    };
}

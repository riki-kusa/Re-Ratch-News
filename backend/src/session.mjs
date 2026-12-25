// verify.mjsからハッシュ化関数を読み込む
import { hashText } from './verify.mjs';

// ログイン中の会員情報を取得する
export async function getSession(db, token) {

    // トークンの形式が正しいか確認
    if (
        typeof token !== 'string' ||
        !/^[A-Za-z0-9_-]{43}$/.test(token)
    ) {
        return null;
    }

    // トークンを照合可能な形式に変換
    const tokenHash = await hashText(token);

    // 現在時刻を取得
    const now = Date.now();

    // 有効なセッションと会員情報を取得
    return await db.prepare(`
        SELECT u.scratch_id AS id,
          u.username,
          COALESCE(u.display_name, u.username) AS display_name,
          u.bio,
          s.expires_at

        FROM sessions AS s

        JOIN users AS u
        ON s.scratch_id = u.scratch_id

        WHERE s.token_hash = ?
          AND s.expires_at > ?
          AND s.revoked_at IS NULL

    `).bind(tokenHash, now).first();
}

// 指定されたセッションを失効させる
export async function revokeSession(db, token) {

    // トークンの形式を確認
    if (
        typeof token !== 'string' ||
        !/^[A-Za-z0-9_-]{43}$/.test(token)
    ) {
        return false;
    }

    // トークンをハッシュ化
    const tokenHash = await hashText(token);

    // 現在時刻を取得
    const now = Date.now();

    // SQLによってセッションを失効させる
    const result = await db.prepare(`

        UPDATE sessions
        SET revoked_at = ?
        WHERE token_hash = ?
        AND revoked_at IS NULL;

    `).bind(now, tokenHash).run();

    // 1件の変更に成功した場合はtrue
    return result.meta.changes === 1;
}

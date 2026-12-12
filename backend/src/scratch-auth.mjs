// Scratch-TWCの本人照合方式を参考にした改変版。
// Copyright (c) 2026 0823ils (scratch-TWC)
// MIT: ../licenses/scratch-TWC-AUTH_LICENSE.md
// Source: https://github.com/0823ils/0823ils.github.io/blob/c75d4f6414b918d9f29099b1fa4ba3ddb342344a/worker/src/index.js#L259

import { verifyChallenge } from './verify.mjs';

// 信頼済みのサーバーから取得したコメントだけを照合する
export function findAuthor(comments, challenge, code) {

    // コメント一覧が配列であることを確認
    if (!Array.isArray(comments)) {
        throw new Error('invalid_comments_response');
    }

    // コメントを一件ずつ確認
    for (const comment of comments) {

        const author = comment?.author;
        const created = Date.parse(comment?.created);

        // 本人確認の条件を満たさないコメントは除外
        if (
            !Number.isSafeInteger(author?.id) ||
            author.id <= 0 ||
            typeof author.username !== 'string' ||
            author.username.toLowerCase() !==
                challenge.username.toLowerCase() ||
            typeof comment.content !== 'string' ||
            comment.content.trim() !== code ||
            !Number.isFinite(created) ||
            created < challenge.created_at ||
            created >= challenge.expires_at ||
            created > Date.now()
        ) {
            continue;
        }

        // 本人確認に成功
        return {
            id: author.id,
            username: author.username
        };
    }

    // 一致するコメントが存在しない
    return null;
}

// コメント照合と既存の認証処理を接続する
export async function verifyWithComments(
    db, body, loadComments
) {
    return verifyChallenge(
        db,
        body,
        async (challenge, code) => {

            // サーバー側からコメント一覧を取得する
            const comments = await loadComments();

            return findAuthor(
                comments, challenge, code
            );
        }
    );
}

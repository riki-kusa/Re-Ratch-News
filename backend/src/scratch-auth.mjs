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
        const created = Date.parse(comment?.datetime_created);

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
            created < Math.floor(challenge.created_at / 1000) * 1000 || ||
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
            const comments = await loadComments(challenge, code);

            return findAuthor(
                comments, challenge, code
            );
        }
    );
}


// 認証用プロジェクトの固定情報
const PROJECT_ID = 1450817551;
const PROJECT_OWNER = "riki-kusa-sub";
const OWNER_ID = 127426530;


// Scratch APIから認証コメントを取得する
export async function loadScratchComments(challenge, code) {

    const base = "https://api.scratch.mit.edu";

    // 通信全体の制限時間：10秒
    const signal = AbortSignal.timeout(10000);


    // Scratch APIからJSONを取得する共通関数
    async function getJSON(url) {

        try {

            const response = await fetch(url, {
                signal,
                redirect: "manual",
                headers: {
                    Accept: "application/json"
                }
            });

            if (!response.ok) {
                throw new Error();
            }

            return await response.json();

        } catch {

            throw new Error("scratch_unavailable");

        }
    }


    // 認証用プロジェクトの情報を取得
    const project = await getJSON(
        `${base}/projects/${PROJECT_ID}`
    );


    // 正しい認証用プロジェクトか確認
    if (
        project?.id !== PROJECT_ID ||
        project.author?.id !== OWNER_ID ||
        project.author?.username !== PROJECT_OWNER ||
        project.public !== true ||
        project.comments_allowed !== true
    ) {
        throw new Error("scratch_unavailable");
    }


    // コメントを40件ずつ、最大3ページ取得
    for (let page = 0; page < 3; page++) {

        const comments = await getJSON(
            `${base}/users/${PROJECT_OWNER}/projects/${PROJECT_ID}/comments?limit=40&offset=${page * 40}`
        );

        // コメント一覧の形式を確認
        if (!Array.isArray(comments)) {
            throw new Error("scratch_unavailable");
        }

        // 該当コメントを発見した場合は取得を終了
        if (findAuthor(comments, challenge, code)) {
            return comments;
        }

        // 次のページがない場合は終了
        if (comments.length < 40) {
            break;
        }
    }

    // 一致するコメントがなかった場合
    return [];
}

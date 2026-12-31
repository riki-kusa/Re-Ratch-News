// Scratchによる本人照合
import {
    verifyWithComments,
    loadScratchComments
} from "./scratch-auth.mjs";

import {
    serveNativeThumbnail,
    deleteNativeThumbnail
} from "./native-images.mjs";

// セッション確認・ログアウト
import { getSession, revokeSession } from "./session.mjs";

import {
    readSessionCookie,
    createSessionCookie,
    clearSessionCookie
} from "./cookie.mjs";

// 認証コード発行
import { issueChallenge } from "./auth.mjs";

// 本人照合
import {
    getProjectId,
    loadProject,
    parseArticleSettings
} from "./articles.mjs";

import {
    handleNativeArticle
} from "./native-articles.mjs";



import {
    findActiveRestriction,
    submitReport
} from "./moderation.mjs";


const NO_ACTIVE_WRITE_RESTRICTION = `
    NOT EXISTS (
        SELECT 1
        FROM user_restrictions AS ur
        WHERE ur.scratch_id = ?
          AND ur.scope IN (?, 'all_writes')
          AND ur.starts_at <=
              CAST(unixepoch('subsec') * 1000 AS INTEGER)
          AND (
              ur.expires_at IS NULL
              OR ur.expires_at >
                  CAST(unixepoch('subsec') * 1000 AS INTEGER)
          )
          AND ur.revoked_at IS NULL
    )
`;



// JSON形式の応答を作る
function json(data, status = 200, headers = {}) {
    return Response.json(data, {
        status,
        headers: {
            "Cache-Control": "no-store",
            ...headers
        }
    });
}

// 投稿制限中の応答
function restrictionResponse(restriction) {

    return json({
        error: "posting_restricted",
        scope: restriction.scope,
        expires_at: restriction.expires_at,
        action_id: restriction.action_id
    }, 403);
}

// Scratch IDで会員情報を照合し、表示名だけを現在の設定に切り替える。
// 会員情報のない旧記事は従来のScratchユーザー名を使用する。
// tableには固定されたテーブル名・別名だけを渡す。
function articleDisplayName(table) {
    return `COALESCE(
        (SELECT COALESCE(NULLIF(u.display_name, ''), u.username)
         FROM users AS u WHERE u.scratch_id = ${table}.author_id),
        ${table}.author
    ) AS author_display_name`;
}

// 記事の高評価数と本人の操作状態を取得するSQL
const ARTICLE_REACTION_FIELDS = `
    COALESCE((
        SELECT t.like_count
        FROM article_like_totals AS t
        WHERE t.article_id = a.id
    ), 0) AS like_count,

    EXISTS (
        SELECT 1
        FROM article_likes AS l
        WHERE l.article_id = a.id
        AND l.user_id = ?
    ) AS liked,

    EXISTS (
        SELECT 1
        FROM article_saves AS s
        WHERE s.article_id = a.id
        AND s.user_id = ?
    ) AS saved
`;


// SQLの取得結果をブラウザ向けに整形する
function formatArticleReactions(row, userId) {

    return {
        like_count: row.like_count,

        liked: userId === null
            ? null
            : row.liked === 1,

        saved: userId === null
            ? null
            : row.saved === 1
    };
}


// 報告データを安全に読み取る
async function readReportJson(request) {

    if (!request.body) {
        return {
            error: "invalid_json",
            status: 400
        };
    }

    const reader = request.body.getReader();
    const decoder = new TextDecoder(
        "utf-8", { fatal: true }
    );

    let size = 0;
    let text = "";

    try {

        while (true) {

            const { done, value } = await reader.read();

            if (done) break;

            size += value.byteLength;

            // 16KiBを超えるリクエストを拒否
            if (size > 16384) {

                await reader.cancel();

                return {
                    error: "report_body_too_large",
                    status: 413
                };
            }

            text += decoder.decode(value, {
                stream: true
            });
        }

        text += decoder.decode();

        return {
            data: JSON.parse(text)
        };

    } catch {

        return {
            error: "invalid_json",
            status: 400
        };

    } finally {

        reader.releaseLock();
    }
}


// 読み取りを許可するサイトのオリジン
const SITE_ORIGIN = "https://riki-kusa.github.io";

const COOKIE_ORIGINS = new Set([
    "https://reratch-news-dev.reratch.workers.dev",
    "https://reratch-news.reratch.workers.dev"
]);


// Cookie方式の通信か判定
function usesCookieSession(request) {

    return request.headers.get("X-RR-Session") === "cookie";

}

function getRequestToken(request) {

    // Cookie方式の場合
    if (usesCookieSession(request)) {

        return readSessionCookie(request);

    }

    // 従来のBearer方式の場合
    const authorization =
        request.headers.get("Authorization");

    if (
        authorization !== null &&
        authorization.startsWith("Bearer ")
    ) {

        return authorization.slice(7);

    }

    return null;
}


// CORS用のヘッダーを応答に追加する
function withCors(request, response) {

    const headers = new Headers(response.headers);

    // 通信元によって応答が変わることを示す
    headers.set("Vary", "Origin");

    // 登録したサイトからの通信だけを許可
    if (request.headers.get("Origin") === SITE_ORIGIN) {

        headers.set(
            "Access-Control-Allow-Origin",
            SITE_ORIGIN
        );

        // 許可する通信方法
        headers.set(
            "Access-Control-Allow-Methods",
            "GET, POST, OPTIONS"
        );

        // 許可する追加情報
        headers.set(
            "Access-Control-Allow-Headers",
            "Content-Type, Authorization"
        );

        // 事前確認の結果をキャッシュする時間
        headers.set(
            "Access-Control-Max-Age",
            "86400"
        );
    }

    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
    });
}

// Turnstileの確認結果をCloudflareへ問い合わせる
async function verifyHuman(env, turnstileToken) {

    // 必要な情報がない場合は拒否
    if (
        !env.TURNSTILE_SECRET ||
        typeof turnstileToken !== "string" ||
        !turnstileToken ||
        turnstileToken.length > 2048
    ) {
        return false;
    }

    // Cloudflareへ確認情報を送信
    const response = await fetch(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                secret: env.TURNSTILE_SECRET,
                response: turnstileToken
            })
        }
    );

    // 通信に失敗した場合は拒否
    if (!response.ok) {
        return false;
    }

    // Cloudflareからの確認結果を取得
    const data = await response.json();

    return (
        data.success === true &&
        (
            data.hostname === "riki-kusa.github.io" ||
            data.hostname === "reratch-news-dev.reratch.workers.dev" ||
            data.hostname === "reratch-news.reratch.workers.dev"
        ) &&
        data.action === "login"
    );
}


// APIの実際の処理
async function handleRequest(
    request, env, loadComments, checkHuman,
    pageSizeOverride = 20
) {

    const path = new URL(request.url).pathname;

    // プロフィール画像はサイト内での公開可否を確認してから転送する
    if (path === "/api/avatar") {
        const headers = {
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer"
        };

        if (
            request.method !== "GET" &&
            request.method !== "HEAD"
        ) {
            return new Response(null, {
                status: 405,
                headers: {
                    ...headers,
                    Allow: "GET, HEAD"
                }
            });
        }

        const params = new URL(request.url).searchParams;

        const id = Number(params.get("user_id"));
        const size = Number(params.get("size") || 60);

        // 非表示時の代替アイコン
        let location = new URL(
            "/Re-Ratch-News/Lucide-icon/user-round.svg",
            request.url
        ).href;

        if (
            Number.isSafeInteger(id) &&
            id > 0 &&
            (size === 60 || size === 100)
        ) {
            try {

                const user = await env.DB.prepare(`
                    SELECT avatar_hidden
                    FROM users
                    WHERE scratch_id = ?
                `).bind(id).first();

                if (user?.avatar_hidden === 0) {
                    location =
                        "https://cdn2.scratch.mit.edu/get_image/user/" +
                        id + "_" + size + "x" + size + ".png";
                }

            } catch (error) {

                console.error("Avatar lookup failed", error);

            }
        }

        return new Response(null, {
            status: 302,
            headers: {
                ...headers,
                Location: location
            }
        });
    }

    // サムネイル画像へのアクセスかを確認する
const thumbnailMatch = path.match(
    /^\/Re-Ratch-News\/thumbnails\/(\d+)\.webp$/
);

if (
    path.startsWith(
        "/Re-Ratch-News/native-thumbnails/"
    )
) {

    return serveNativeThumbnail(
        request,
        env
    );
}

// 加工済み画像がまだ存在しない場合に実行する
if (
    thumbnailMatch !== null &&
    (request.method === "GET" || request.method === "HEAD")
) {
    // 画像URLから作品IDを取得する
    const id = Number(thumbnailMatch[1]);

    // 公開中の記事が実際に存在するか確認する
    const article = await env.DB.prepare(`
        SELECT id
        FROM articles
        WHERE id = ?
        AND status = 'public'
        AND image = ?
    `).bind(id, path).first();

    // 公開記事が存在しなければ404を返す
    if (article === null) {
        return new Response(null, {
            status: 404
        });
    }

    // 加工前のScratch画像へ一時的に転送する
    return new Response(null, {
        status: 302,
        headers: {
            Location:
                "https://cdn2.scratch.mit.edu/get_image/project/" +
                id + "_480x360.png",

            "Cache-Control": "no-store"
        }
    });
}


// サムネイル加工対象の記事情報を返す

// サムネイル加工対象の記事情報を返す
if (path === "/api/articles/thumbnail-candidates") {

    if (request.method !== "GET") {
        return json({
            error: "method_not_allowed"
        }, 405);
    }

    const params = new URL(request.url).searchParams;

    const after = Number(params.get("after") ?? 0);
    const recent = params.has("after_time");
    const afterTime = Number(params.get("after_time") ?? 0);

    if (
        !Number.isSafeInteger(after) ||
        after < 0 ||
        !Number.isSafeInteger(afterTime) ||
        afterTime < 0
    ) {
        return json({ error: "invalid_cursor" }, 400);
    }

    const result = recent

        // 通常実行：最近更新された記事
        ? await env.DB.prepare(`
            SELECT id, author_id, updated_at
            FROM articles
            WHERE status = 'public'
              AND image =
                  '/Re-Ratch-News/thumbnails/' || id || '.webp'
              AND (updated_at, id) > (?, ?)
            ORDER BY updated_at ASC, id ASC
            LIMIT 100
        `).bind(afterTime, after).all()

        // 全件確認：従来どおり
        : await env.DB.prepare(`
            SELECT id, author_id
            FROM articles
            WHERE status = 'public'
              AND id > ?
              AND image =
                  '/Re-Ratch-News/thumbnails/' || id || '.webp'
            ORDER BY id ASC
            LIMIT 100
        `).bind(after).all();

    return json({
        articles: result.results,
        has_more: result.results.length === 100,
        cursor_mode: recent ? "recent" : "id"
    });
}


    const origin = request.headers.get("Origin");

    // Cookie方式は正規のCloudflare版に限定
    if (usesCookieSession(request)) {

        const targetOrigin = new URL(request.url).origin;

        if (
            !COOKIE_ORIGINS.has(targetOrigin) ||
            (origin !== null && origin !== targetOrigin)
        ) {
            return json({ error: "invalid_origin" }, 403);
        }

    }

    // データを書き換える通信の送信元を確認
    if (
        path.startsWith("/api/") &&
        request.method !== "GET" &&
        request.method !== "HEAD"
    ) {

        if (
        origin !== SITE_ORIGIN &&
        (
            !COOKIE_ORIGINS.has(origin) ||
            origin !== new URL(request.url).origin
        )
    ) {

            return json({ error: "invalid_origin" }, 403);

        }

    }


// 報告受付API
if (path === "/api/reports/submit") {

    // POST通信以外を拒否
    if (request.method !== "POST") {

        return json({
            error: "method_not_allowed"
        }, 405);
    }

    // 報告受付機能が無効な場合
    if (env.REPORT_POST_ENABLED !== "true") {

        return json({
            error: "report_unavailable"
        }, 503);
    }

    // ログイン状態を取得
    const session = await getSession(
        env.DB,
        getRequestToken(request)
    );

    // 未ログインの場合
    if (!session) {

        return json({
            error: "login_required"
        }, 401);
    }

    // 報告の連続送信を制限
    const limit = await env.ARTICLE_PREVIEW_LIMIT.limit({
        key: "report:" + session.id
    });

    if (!limit.success) {

        return json({
            error: "too_many_reports"
        }, 429);
    }

    // 報告情報を読み取る
    const parsed = await readReportJson(request);

    if (parsed.error) {

        return json({
            error: parsed.error
        }, parsed.status);
    }

    // 報告内容を確認して登録
    const result = await submitReport(
        env.DB,
        session.id,
        parsed.data
    );

    // 登録に失敗
    if (!result.ok) {

        return json({
            error: result.error
        }, result.status);
    }

    // 登録成功
    return json({
        ok: true,
        report_id: result.report_id
    }, 201);
}

// サイト内記事の投稿・更新
if (
    path === "/api/articles/native/submit" ||
    path === "/api/articles/native/update"
) {

    return handleNativeArticle(
        request,
        env,
        {
            token: getRequestToken(request),

            json,

            restrictionResponse,

            noActiveRestriction:
                NO_ACTIVE_WRITE_RESTRICTION
        }
    );
}

// 記事情報の取得APIにアクセスした場合だけ実行する
// プレビューまたは投稿確定の場合
if (
    path === "/api/articles/preview" ||
    path === "/api/articles/submit"
) {

    // 投稿確定の場合はtrue、それ以外はfalse
    const isSubmit = path === "/api/articles/submit";

    // 公開準備が完了するまで投稿確定を停止する
    if (isSubmit && env.ARTICLE_SUBMIT_ENABLED !== "true") {
        return json({ error: "submit_unavailable" }, 503);
    }

    // POST以外の通信方法を拒否する
    if (request.method !== "POST") {
        return json(
            { error: "method_not_allowed" },
            405
        );
    }

    // 通信情報からログイン用トークンを取り出す
    const token = getRequestToken(request);

    // D1でログイン状態を確認し、会員情報を取得する
    const session = await getSession(env.DB, token);

    // 未ログインなら拒否する
    if (session === null) {
        return json(
            { error: "login_required" },
            401
        );
    }

    const restriction = await findActiveRestriction(
    env.DB,
    session.id,
    "article_write"
);

if (isSubmit && restriction) {

    return restrictionResponse(restriction);
}

    // 送信されたJSONを格納する変数
    let data;

    try {

        // ブラウザから送信されたJSONを読み取る
        data = await request.json();

    } catch (error) {

        // JSONの形式が正しくない場合は拒否する
        return json(
            { error: "invalid_json" },
            400
        );
    }

    // 送信されたURLからScratch作品IDを取得する
    // URLが不正な場合、getProjectIdはnullを返す
    const projectId = getProjectId(data?.url);

    // URLが不正なら拒否する
    if (projectId === null) {
        return json(
            { error: "invalid_project_url" },
            400
        );
    }

// 使用する回数制限を格納する変数
let limiter;

if (isSubmit) {
    // 投稿確定用の制限
    limiter = env.ARTICLE_SUBMIT_LIMIT;
} else {
    // プレビュー用の制限
    limiter = env.ARTICLE_PREVIEW_LIMIT;
}

// 選択した回数制限を実行する
const result = await limiter.limit({
    key: String(session.id)
});

    // 制限に達していたらScratchには通信せず終了する
    if (!result.success) {
        return json(
            { error: "too_many_requests" },
            429
        );
    }

    // Scratch APIから作品情報を取得する
    const project = await loadProject(projectId);

    // 作品が見つからなかった場合は拒否する
    if (project === null) {
        return json(
            { error: "project_not_found" },
            404
        );
    }

    // 取得した作品IDが要求したIDと一致するか確認
    if (project.id !== projectId) {
        return json(
            { error: "scratch_unavailable" },
            503
        );
    }

    // 共有されていない作品は拒否する
    if (project.public !== true) {
        return json(
            { error: "project_not_public" },
            403
        );
    }

    // 作品の作者IDとログイン中の会員IDを比較する
    // 一致しなければ他人の作品なので拒否する
    if (project.author?.id !== session.id) {
        return json(
            { error: "not_project_owner" },
            403
        );
    }

    // タイトルと本文が文字列であることを確認する
    if (
        typeof project.title !== "string" ||
        typeof project.instructions !== "string"
    ) {
        return json(
            { error: "scratch_unavailable" },
            503
        );
    }

    // 投稿確定の場合だけ実行する
if (isSubmit) {

    // クレジット情報の形式を確認する
    if (typeof project.description !== "string") {
        return json({ error: "scratch_unavailable" }, 503);
    }

const { seriesName } = parseArticleSettings(
    project.description
);

    // 現在時刻を取得する
    const now = Date.now();

    // SQLを準備する
const statement = env.DB.prepare(`
    INSERT INTO articles (
        id, author_id, author, title,
        body, credits, image,
        published_at, updated_at, series_name
    )

    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?

    WHERE ${NO_ACTIVE_WRITE_RESTRICTION}

    ON CONFLICT(id) DO NOTHING
`);

    // SQLの「?」に値を順番に設定する
const prepared = statement.bind(
    projectId,
    session.id,
    session.username,
    project.title,
    project.instructions,
    project.description,
    "/Re-Ratch-News/thumbnails/" +
        projectId + ".webp",
    now,
    now,
    seriesName,
    session.id,
    "article_write"
);
    // SQLを実行する
    const inserted = await prepared.run();

    // 記事が追加されなかった場合
if (inserted.meta.changes === 0) {

    const currentRestriction =
        await findActiveRestriction(
            env.DB,
            session.id,
            "article_write"
        );

    if (currentRestriction) {

        return restrictionResponse(
            currentRestriction
        );
    }

    return json({
        error: "already_published"
    }, 409);
}

    // 投稿成功を伝える
    return json({ ok: true, id: projectId }, 201);
}

    // プレビューに必要な情報だけをブラウザに返す
    return json({
        id: projectId,

        // 投稿機能が利用可能かをブラウザに知らせる
        canSubmit:
        env.ARTICLE_SUBMIT_ENABLED === "true"
        && !restriction,

        title: project.title,

        // 正規のScratch画像配信URLを組み立てる
        image:
            "https://cdn2.scratch.mit.edu/get_image/project/" +
            projectId + "_480x360.png",

        // 本文の先頭30文字だけを取得する
        body: Array.from(project.instructions)
            .slice(0, 30)
            .join("")
    });
}

// 自分の記事の更新・削除
if (
    path === "/api/articles/update" ||
    path === "/api/articles/delete"
) {

    // POST通信以外は拒否
    if (request.method !== "POST") {
        return json({ error: "method_not_allowed" }, 405);
    }

    // ログイン中の会員IDを取得
    const session = await getSession(
        env.DB,
        getRequestToken(request)
    );

    if (!session) {
        return json({ error: "login_required" }, 401);
    }

    let data;

    try {
        data = await request.json();
    } catch {
        return json({ error: "invalid_json" }, 400);
    }

    // 操作対象の記事IDを取得
    const id = data?.id;

    if (!Number.isSafeInteger(id) || id <= 0) {
        return json({ error: "invalid_article_id" }, 400);
    }

    // ===== 記事削除 =====

    if (path === "/api/articles/delete") {

        // 削除用の回数制限
        const limit = await env.ARTICLE_SUBMIT_LIMIT.limit({
            key: "delete:" + session.id
        });

        if (!limit.success) {
            return json({ error: "too_many_requests" }, 429);
        }

        // ログイン中の本人の公開記事のみ削除する
        const deleted = await env.DB.prepare(`
            DELETE FROM articles
            WHERE id = ?
            AND author_id = ?
            AND status = 'public'

            -- 直接削除した記事のIDを返す
            RETURNING id, source_type, image

            `).bind(id, session.id).all();

            // 記事を1件削除できたか確認
            if (deleted.results.length !== 1) {
                return json({ error: "article_not_found" }, 404);
            }

        const deletedArticle = deleted.results[0];

// サイト内記事の独自画像を削除する
if (deletedArticle.source_type === "native") {

    await deleteNativeThumbnail(
        env,
        deletedArticle.id,
        deletedArticle.image
    );
}

        return json({ ok: true, id });
    }

    // ===== 記事更新 =====

    const restriction = await findActiveRestriction(
    env.DB,
    session.id,
    "article_write"
);

if (restriction) {

    return restrictionResponse(restriction);
}

    // Scratchへ通信する前に、本人の記事か確認する
    const existing = await env.DB.prepare(`
        SELECT published_at, updated_at
        FROM articles
        WHERE id = ?
        AND source_type = 'scratch'
        AND author_id = ?
        AND status = 'public'
    `).bind(id, session.id).first();

    if (!existing) {
        return json({ error: "article_not_found" }, 404);
    }

    // 投稿と更新で共通の回数制限を使用
    const limit = await env.ARTICLE_SUBMIT_LIMIT.limit({
        key: String(session.id)
    });

    if (!limit.success) {
        return json({ error: "too_many_requests" }, 429);
    }

    // D1の記事IDと同じScratch作品を取得する
    const project = await loadProject(id);

    if (project === null) {
        return json({ error: "project_not_found" }, 404);
    }

    if (project.id !== id) {
        return json({ error: "scratch_unavailable" }, 503);
    }

    if (project.public !== true) {
        return json({ error: "project_not_public" }, 403);
    }

    // Scratch側でも作者本人か確認
    if (project.author?.id !== session.id) {
        return json({ error: "not_project_owner" }, 403);
    }

    // 必要な情報が文字列であるか確認する
    if (
        typeof project.title !== "string" ||
        typeof project.instructions !== "string" ||
        typeof project.description !== "string"
    ) {
        return json({ error: "scratch_unavailable" }, 503);
    }

    // 更新されたクレジットからシリーズ名を取得
    const match = project.description.match(
        /\[SERIES:\s*([^\]]+)\]/
    );

    const seriesName = match
        ? match[1].trim() || null
        : null;

    // 新しい更新日時を作る
    const now = Math.max(
        Date.now(),
        existing.updated_at + 1
    );

    // 記事の内容だけを更新する
const updated = await env.DB.prepare(`
    UPDATE articles

    SET title = ?,
        body = ?,
        credits = ?,
        series_name = ?,
        updated_at = ?

    WHERE id = ?
      AND source_type = 'scratch'
      AND author_id = ?
      AND status = 'public'
      AND published_at = ?
      AND updated_at = ?
      AND ${NO_ACTIVE_WRITE_RESTRICTION}

`).bind(
    project.title,
    project.instructions,
    project.description,
    seriesName,
    now,
    id,
    session.id,
    existing.published_at,
    existing.updated_at,
    session.id,
    "article_write"
).run();

    // 通信中に記事が削除・変更されていた場合
if (updated.meta.changes !== 1) {

    const currentRestriction =
        await findActiveRestriction(
            env.DB,
            session.id,
            "article_write"
        );

    if (currentRestriction) {

        return restrictionResponse(
            currentRestriction
        );
    }

    return json({
        error: "article_changed"
    }, 409);
}

    return json({ ok: true, id });
}

// コメント投稿・返信API
if (path === "/api/comments/submit") {

    // POST通信だけを許可
    if (request.method !== "POST") {
        return json({ error: "method_not_allowed" }, 405);
    }

    // 実装がすべて完了するまで公開を停止する
    if (env.COMMENT_POST_ENABLED !== "true") {
        return json({ error: "comment_unavailable" }, 503);
    }

    // ログイン中の会員情報を取得
    const session = await getSession(
        env.DB,
        getRequestToken(request)
    );

    // ログインしていなければ拒否
    if (!session) {
        return json({ error: "login_required" }, 401);
    }

    const restriction = await findActiveRestriction(
    env.DB,
    session.id,
    "comment_write"
);

if (restriction) {

    return restrictionResponse(restriction);
}

    // ブラウザから送られた情報を受け取る
    let data;

    try {
        data = await request.json();
    } catch {
        return json({ error: "invalid_json" }, 400);
    }

    // コメント先の記事ID
    const articleId = data?.article_id;

    // 返信先のコメントID
    // 指定がなければnull
    const parentId = data?.parent_id ?? null;

    // IDが正しい整数であるか確認
    if (
        !Number.isSafeInteger(articleId) ||
        articleId <= 0 ||
        (
            parentId !== null &&
            (
                !Number.isSafeInteger(parentId) ||
                parentId <= 0
            )
        )
    ) {
        return json({ error: "invalid_comment_target" }, 400);
    }

    // 本文が文字列であるか確認
    // 極端に長い文字列も拒否する
    if (
        typeof data?.body !== "string" ||
        data.body.length > 1000
    ) {
        return json({ error: "invalid_comment_body" }, 400);
    }

    // 本文の前後の空白を除去
    const body = data.body.trim();

    // 空欄・500文字超過・不正な制御文字を拒否
    if (
        !body ||
        Array.from(body).length > 500 ||
        body.includes("\0")
    ) {
        return json({ error: "invalid_comment_body" }, 400);
    }

    // 会員単位でコメント投稿回数を制限
    const limit = await env.ARTICLE_SUBMIT_LIMIT.limit({
        key: "comment:" + session.id
    });

    if (!limit.success) {
        return json({ error: "too_many_requests" }, 429);
    }

    // 公開記事・返信先を確認した上で保存する
    const result = await env.DB.prepare(`

        WITH RECURSIVE

        input(
            article_id, author_id,
            parent_id, body, created_at
        ) AS (
            VALUES (?, ?, ?, ?, ?)
        ),

        -- 返信先をさかのぼり、返信の深さを確認
        ancestors(id, parent_id) AS (
            SELECT c.id, c.parent_id
            FROM comments AS c, input AS i
            WHERE c.id = i.parent_id
            AND c.article_id = i.article_id

            UNION ALL

            SELECT c.id, c.parent_id
            FROM comments AS c
            JOIN ancestors AS a
                ON c.id = a.parent_id
            JOIN input AS i
                ON c.article_id = i.article_id

            LIMIT 5
        )

        INSERT INTO comments (
            article_id,
            author_id,
            parent_id,
            body,
            created_at
        )

        SELECT
            i.article_id,
            i.author_id,
            i.parent_id,
            i.body,
            i.created_at

        FROM input AS i

        JOIN articles AS a
            ON a.id = i.article_id

        LEFT JOIN comments AS p
            ON p.id = i.parent_id
            AND p.article_id = i.article_id

        WHERE a.status = 'public'

        AND ${NO_ACTIVE_WRITE_RESTRICTION}

        AND (
            i.parent_id IS NULL
            OR (
                p.status = 'public'
                AND (SELECT COUNT(*) FROM ancestors) < 5
            )
        )

        -- 追加に成功したコメントのIDと投稿日時を返す
        RETURNING id, created_at

    `).bind(
    articleId,
    session.id,
    parentId,
    body,
    Date.now(),
    session.id,
    "comment_write"
    ).all();

    // 追加されたコメントが1件であるか確認
    if (result.results.length !== 1) {

    const currentRestriction =
        await findActiveRestriction(
            env.DB,
            session.id,
            "comment_write"
        );

    if (currentRestriction) {

        return restrictionResponse(
            currentRestriction
        );
    }

    return json({
        error: "comment_target_unavailable"
    }, 409);
}

    // 投稿されたコメントの情報をブラウザに返す
    return json({
        ok: true,
        id: result.results[0].id,
        created_at: result.results[0].created_at,
        author: session.username,
        author_display_name: session.display_name || session.username
    }, 201);

}

// コメント削除API
if (path === "/api/comments/delete") {

    // POST通信のみ許可
    if (request.method !== "POST") {
        return json({ error: "method_not_allowed" }, 405);
    }

    // ログイン用トークンを取得
    const token = getRequestToken(request);

    // ログイン中の会員情報を取得
    const session = await getSession(env.DB, token);

    if (!session) {
        return json({ error: "login_required" }, 401);
    }

    // ブラウザから送られた情報を取得
    let data;

    try {
        data = await request.json();
    } catch {
        return json({ error: "invalid_json" }, 400);
    }

    // 削除するコメントのID
    const commentId = data?.comment_id;

    // IDの形式を確認
    if (
        !Number.isSafeInteger(commentId) ||
        commentId <= 0
    ) {
        return json({ error: "invalid_comment_id" }, 400);
    }

    // 会員ごとに削除回数を制限
    const limit = await env.ARTICLE_SUBMIT_LIMIT.limit({
        key: "comment-delete:" + session.id
    });

    if (!limit.success) {
        return json({ error: "too_many_requests" }, 429);
    }

    // 削除対象と操作権限を確認
    const target = await env.DB.prepare(`
        SELECT c.article_id
        FROM comments AS c

        JOIN articles AS a
            ON a.id = c.article_id

        WHERE c.id = ?
        AND c.author_id = ?
        AND c.status = 'public'
        AND a.status = 'public'

    `).bind(commentId, session.id).first();

    if (!target) {
        return json({ error: "comment_not_found" }, 404);
    }

    // まず対象コメントの本文を削除する
    const markDeleted = env.DB.prepare(`
        UPDATE comments

        SET body = '',
            status = 'deleted'

        WHERE id = ?
        AND author_id = ?
        AND article_id = ?
        AND status = 'public'

        AND EXISTS (
            SELECT 1 FROM articles
            WHERE id = comments.article_id
            AND status = 'public'
        )
        RETURNING id

    `).bind(commentId, session.id, target.article_id);

    // 実行するSQLを格納する
    const statements = [markDeleted];

    // 最大5階層分、不要なコメントを完全削除する
    for (let i = 0; i < 5; i++) {

        statements.push(env.DB.prepare(`
            DELETE FROM comments

            WHERE article_id = ?
            AND status = 'deleted'

            AND EXISTS (
                SELECT 1 FROM articles
                WHERE id = comments.article_id
                AND status = 'public'
            )

            AND NOT EXISTS (
                SELECT 1 FROM comments AS child
                WHERE child.parent_id = comments.id
            )

            RETURNING id

        `).bind(target.article_id));
    }

    // SQLをまとめて実行
    const results = await env.DB.batch(statements);

    // 削除対象が変更されなかった場合
    if (results[0].results.length !== 1)  {
        return json({ error: "comment_not_found" }, 404);
    }

    // 完全削除されたコメントのIDを集める
    const removedIds = results.slice(1)
        .flatMap(result =>
            result.results.map(row => row.id)
        );

    // 削除結果をブラウザへ返す
    return json({
        ok: true,
        id: commentId,
        retained: !removedIds.includes(commentId),
        removed_ids: removedIds
    });

}

// コメント取得API
if (path === "/api/comments/list") {

    if (request.method !== "GET") {
        return json({ error: "method_not_allowed" }, 405);
    }

    const params = new URL(request.url).searchParams;

    const articleId = Number(params.get("article_id"));
    const after = Number(params.get("after") ?? 0);

    if (
        !Number.isSafeInteger(articleId) ||
        articleId <= 0 ||
        !Number.isSafeInteger(after) ||
        after < 0
    ) {
        return json({ error: "invalid_comment_target" }, 400);
    }

    const session = await getSession(env.DB, getRequestToken(request));
    const viewerId = session?.id ?? null;

    const result = await env.DB.prepare(`
        SELECT
            c.id,
            c.parent_id,

            CASE WHEN c.status = 'public'
                THEN c.author_id
                ELSE NULL
            END AS author_id,

            u.username AS author,
            COALESCE(NULLIF(u.display_name, ''), u.username) AS author_display_name,

            CASE WHEN c.status = 'public'
                THEN c.body
                ELSE ''
            END AS text,

            c.created_at,
            c.status,
            CASE WHEN c.status='public' THEN (
                SELECT COUNT(*) FROM comment_likes l WHERE l.comment_id=c.id
            ) ELSE 0 END AS like_count,
            CASE WHEN c.status='public' AND ? IS NOT NULL THEN EXISTS (
                SELECT 1 FROM comment_likes l WHERE l.comment_id=c.id AND l.user_id=?
            ) ELSE NULL END AS liked

        FROM comments AS c

        JOIN articles AS a
            ON a.id = c.article_id

        LEFT JOIN users AS u
            ON u.scratch_id = c.author_id
            AND c.status = 'public'

        WHERE c.article_id = ?
        AND a.status = 'public'
        AND c.id > ?

        ORDER BY c.id ASC
        LIMIT 51

    `).bind(viewerId, viewerId, articleId, after).all();

    const rows = result.results.slice(0, 50).map(row => ({
        ...row,
        liked: row.liked === null ? null : row.liked === 1
    }));

    return json({
        comments: rows,
        has_more: result.results.length > 50,
        next_after: rows.length
            ? rows[rows.length - 1].id
            : after,

        // コメント投稿機能が利用可能か通知
        can_post: env.COMMENT_POST_ENABLED === "true"
    });
}

// ===== 通知取得API =====
if (path === "/api/notifications/list") {

    // GET通信以外は拒否する
    if (request.method !== "GET") {
        return json({ error: "method_not_allowed" }, 405);
    }

    // ログイン中の会員情報を取得する
    const session = await getSession(
        env.DB,
        getRequestToken(request)
    );

    // ログインしていなければ拒否
    if (!session) {
        return json({ error: "login_required" }, 401);
    }

    // URLのパラメーターを取得
    const params = new URL(request.url).searchParams;

    // 指定されたIDより古い通知を取得する
    // 初回は十分に大きな整数を使用する
    const before = Number(
        params.get("before") ?? Number.MAX_SAFE_INTEGER
    );

    // 正しい正の整数か確認する
    if (!Number.isSafeInteger(before) || before <= 0) {
        return json({ error: "invalid_before" }, 400);
    }

    // 通知の一覧を取得するSQLを準備
    const list = env.DB.prepare(`
        SELECT
            n.id,
            n.type,
            n.actor_id,
            u.username AS actor,
            COALESCE(NULLIF(u.display_name, ''), u.username) AS actor_display_name,
            n.article_id,
            a.title AS article_title,
            n.comment_id,
            n.created_at,
            n.read_at

        FROM notifications AS n

        -- 通知を発生させた会員情報を取得
        JOIN users AS u
            ON u.scratch_id = n.actor_id

        -- 記事情報を取得
        JOIN articles AS a
            ON a.id = n.article_id

        -- コメント情報を照合
        JOIN comments AS c
            ON c.id = n.comment_id
            AND c.article_id = n.article_id

        -- 本人宛ての通知だけを取得
        WHERE n.recipient_id = ?
            AND n.id < ?

            -- 非公開の記事やコメントは除外
            AND a.status = 'public'
            AND c.status = 'public'

        -- 新しい通知から取得
        ORDER BY n.id DESC

        LIMIT 31

    `).bind(session.id, before);

    // 未読通知の件数を取得するSQLを準備
    const unread = env.DB.prepare(`
        SELECT COUNT(*) AS count FROM (
            SELECT n.id
            FROM notifications AS n

            JOIN articles AS a
                ON a.id = n.article_id

            JOIN comments AS c
                ON c.id = n.comment_id
                AND c.article_id = n.article_id

            WHERE n.recipient_id = ?
                AND n.read_at IS NULL
                AND a.status = 'public'
                AND c.status = 'public'

            -- 100件を上限に数える
            LIMIT 100
        )
    `).bind(session.id);

    // 未読件数のみ要求された場合
if (params.get("count_only") === "1") {

    const row = await unread.first();

    return json({
        unread_count: row.count
    });
}

    // 2つのSQLをまとめて実行する
    const results = await env.DB.batch([
        list,
        unread
    ]);

    // 通知一覧を取り出す
    const rows = results[0].results;

    // 表示する通知は30件まで
    const notifications = rows.slice(0, 30);

    // ブラウザに通知情報を返す
    return json({
        notifications,

        unread_count: results[1].results[0].count,

        // さらに古い通知が存在するか
        has_more: rows.length > 30,

        // 次回取得する際の基準ID
        next_before: rows.length > 30
            ? notifications[notifications.length - 1].id
            : null
    });
}


// ===== 通知既読API =====
if (path === "/api/notifications/read") {

    // POST通信以外は拒否する
    if (request.method !== "POST") {
        return json({ error: "method_not_allowed" }, 405);
    }

    // ログイン中の会員情報を取得
    const session = await getSession(
        env.DB,
        getRequestToken(request)
    );

    if (!session) {
        return json({ error: "login_required" }, 401);
    }

    // ブラウザから送信された情報を取得
    let data;

    try {
        data = await request.json();
    } catch {
        return json({ error: "invalid_json" }, 400);
    }

    // 既読にする通知のID
    const id = data?.id;

    // IDが正しい整数か確認
    if (!Number.isSafeInteger(id) || id <= 0) {
        return json({
            error: "invalid_notification_id"
        }, 400);
    }

    // 本人宛ての未読通知だけを既読にする
    await env.DB.prepare(`
        UPDATE notifications

        SET read_at = ?

        WHERE id = ?
            AND recipient_id = ?
            AND read_at IS NULL

    `).bind(
        Date.now(),
        id,
        session.id
    ).run();

    // 処理完了を返す
    return json({ ok: true });
}


// 公開フォロー・フォロワー一覧
if (path === "/api/follows/list") {
    if (request.method !== "GET") {
        return json({error:"method_not_allowed"},405);
    }

    const params = new URL(request.url).searchParams;
    const id = Number(params.get("user_id"));
    const mode = params.get("mode");
    const offset = Number(params.get("offset") ?? "0");

    if (!Number.isSafeInteger(id) || id <= 0 ||
        !["following","followers"].includes(mode) ||
        !Number.isSafeInteger(offset) || offset < 0) {
        return json({error:"invalid_follow_request"},400);
    }

    // 列名は固定された候補から選ぶ
    const own = mode === "following" ? "follower_id" : "followed_id";
    const other = mode === "following" ? "followed_id" : "follower_id";

    const target = await env.DB.prepare(
        "SELECT scratch_id FROM users WHERE scratch_id=?"
    ).bind(id).first();
    if (!target) return json({error:"follow_target_not_found"},404);

    // ユーザー情報と公開記事数を取得
    const [list,count] = await env.DB.batch([
        env.DB.prepare(
            "SELECT u.scratch_id AS id,u.username, " +
            "COALESCE(NULLIF(u.display_name, ''), u.username) AS display_name, " +
            "(SELECT COUNT(*) FROM articles a " +
            "WHERE a.author_id=u.scratch_id AND a.status='public') AS article_count " +
            "FROM user_follows f JOIN users u ON u.scratch_id=f." + other +
            " WHERE f." + own + "=? " +
            "ORDER BY f.created_at DESC,u.scratch_id DESC LIMIT 31 OFFSET ?"
        ).bind(id,offset),
        env.DB.prepare(
            "SELECT COUNT(*) AS total FROM user_follows WHERE " + own + "=?"
        ).bind(id)
    ]);

    return json({
        users:list.results.slice(0,30),
        has_more:list.results.length>30,
        total:count.results[0].total
    });
}

// コメントの高評価とフォロー：登録・解除・状態取得
if ([
    "/api/comments/like",
    "/api/follows/state",
    "/api/follows/set"
].includes(path)) {
    const read = path === "/api/follows/state";
    const comment = path === "/api/comments/like";
    if (request.method !== (read ? "GET" : "POST")) {
        return json({error:"method_not_allowed"},405);
    }

    const session = await getSession(env.DB,getRequestToken(request));
    const viewerId = session?.id ?? null;
    let id, active;

    if (read) {
        id = Number(new URL(request.url).searchParams.get("user_id"));
    } else {
        if (!session) return json({error:"login_required"},401);
        if (!env.ARTICLE_REACTION_LIMIT) return json({error:"reaction_unavailable"},503);
        const limit = await env.ARTICLE_REACTION_LIMIT.limit({key:String(session.id)});
        if (!limit.success) return json({error:"too_many_requests"},429);

        const parsed = await readReportJson(request);
        if (parsed.error) return json({error:parsed.status===413?"body_too_large":parsed.error},parsed.status);
        id = comment ? parsed.data?.comment_id : parsed.data?.user_id;
        active = parsed.data?.active;
        if (typeof active !== "boolean") return json({error:"invalid_state"},400);
    }

    if(!Number.isSafeInteger(id)||id<=0) return json({error:"invalid_social_target"},400);
    if(!read&&!comment&&id===viewerId) return json({error:"self_follow"},400);

    // 公開対象の数と本人の状態だけを取得する
    const stateQuery = comment
        ? env.DB.prepare(
            "SELECT c.id AS comment_id, " +
            "(SELECT COUNT(*) FROM comment_likes l WHERE l.comment_id=c.id) AS like_count, " +
            "EXISTS(SELECT 1 FROM comment_likes l WHERE l.comment_id=c.id AND l.user_id=?) AS liked " +
            "FROM comments c JOIN articles a ON a.id=c.article_id " +
            "WHERE c.id=? AND c.status='public' AND a.status='public'"
          ).bind(viewerId,id)
        : env.DB.prepare(
            "SELECT u.scratch_id AS user_id, " +
            "(SELECT COUNT(*) FROM user_follows f WHERE f.followed_id=u.scratch_id) AS follower_count, " +
            "(SELECT COUNT(*) FROM user_follows f WHERE f.follower_id=u.scratch_id) AS following_count, " +
            "EXISTS(SELECT 1 FROM user_follows f WHERE f.followed_id=u.scratch_id AND f.follower_id=?) AS following " +
            "FROM users u WHERE u.scratch_id=?"
          ).bind(viewerId,id);

    const format = row => comment
        ? {comment_id:row.comment_id,like_count:row.like_count,liked:row.liked===1}
        : {user_id:row.user_id,follower_count:row.follower_count,following_count:row.following_count,
            following:viewerId===null?null:row.following===1};

    const missing = () => json({error:comment?"comment_not_found":"follow_target_not_found"},404);

    if(read){
        const row=await stateQuery.first();
        return row?json(format(row)):missing();
    }

    // 記事の高評価と同じ全投稿制限を適用する。解除は可能。
    if(active){
        const restriction=await findActiveRestriction(env.DB,viewerId,"all_writes");
        if(restriction)return restrictionResponse(restriction);
    }

    let change;
    if(comment){
        change=active
            ? env.DB.prepare(
                "INSERT INTO comment_likes(user_id,comment_id,created_at) " +
                "SELECT ?,c.id,? FROM comments c JOIN articles a ON a.id=c.article_id " +
                "WHERE c.id=? AND c.status='public' AND a.status='public' AND " +
                NO_ACTIVE_WRITE_RESTRICTION +
                " ON CONFLICT(user_id,comment_id) DO NOTHING"
              ).bind(viewerId,Date.now(),id,viewerId,"all_writes")
            : env.DB.prepare(
                "DELETE FROM comment_likes WHERE user_id=? AND comment_id=? AND EXISTS (" +
                "SELECT 1 FROM comments c JOIN articles a ON a.id=c.article_id " +
                "WHERE c.id=? AND c.status='public' AND a.status='public')"
              ).bind(viewerId,id,id);
    }else{
        change=active
            ? env.DB.prepare(
                "INSERT INTO user_follows(follower_id,followed_id,created_at) " +
                "SELECT ?,u.scratch_id,? FROM users u WHERE u.scratch_id=? AND " +
                NO_ACTIVE_WRITE_RESTRICTION +
                " ON CONFLICT(follower_id,followed_id) DO NOTHING"
              ).bind(viewerId,Date.now(),id,viewerId,"all_writes")
            : env.DB.prepare(
                "DELETE FROM user_follows WHERE follower_id=? AND followed_id=?"
              ).bind(viewerId,id);
    }

    // 書き込みと結果取得を一括実行
    const results=await env.DB.batch([change,stateQuery]);
    const row=results[1].results[0]??null;
    if(!row)return missing();

    const state=format(row);
    if((comment?state.liked:state.following)!==active){
        if(active){
            const restriction=await findActiveRestriction(env.DB,viewerId,"all_writes");
            if(restriction)return restrictionResponse(restriction);
        }
        return json({error:"state_conflict",state},409);
    }
    return json(state);
}

// 記事の高評価・保存を登録、または解除するAPI
if (
    path === "/api/articles/like" ||
    path === "/api/articles/save"
) {

    // データを書き換えるためPOST通信のみ許可
    if (request.method !== "POST") {
        return json({ error: "method_not_allowed" }, 405);
    }

    // 現在ログインしているユーザーを取得
    const session = await getSession(
        env.DB,
        getRequestToken(request)
    );

    if (!session) {
        return json({ error: "login_required" }, 401);
    }

    // 通信回数を制限
    const limit = await env.ARTICLE_REACTION_LIMIT.limit({
        key: String(session.id)
    });

    if (!limit.success) {
        return json({ error: "too_many_requests" }, 429);
    }

    // 既存の安全なJSON読み取り処理を再利用
    const parsed = await readReportJson(request);

    if (parsed.error) {
        return json({
            error: parsed.status === 413
                ? "body_too_large"
                : parsed.error
        }, parsed.status);
    }

    const data = parsed.data;
    const articleId = data?.article_id;
    const active = data?.active;

    // 記事IDが正の安全な整数か確認
    if (
        !Number.isSafeInteger(articleId) ||
        articleId <= 0
    ) {
        return json({ error: "invalid_article_id" }, 400);
    }

    // 登録・解除の指定が真偽値であるか確認
    if (typeof active !== "boolean") {
        return json({ error: "invalid_state" }, 400);
    }

    // APIのURLに応じて操作対象のテーブルを決定
    const isLike = path === "/api/articles/like";

    const table = isLike
        ? "article_likes"
        : "article_saves";

    // 全投稿制限中の高評価登録を禁止
    if (isLike && active) {

        const restriction = await findActiveRestriction(
            env.DB,
            session.id,
            "all_writes"
        );

        if (restriction) {
            return restrictionResponse(restriction);
        }
    }

    // 実行するSQLを格納する変数
    let statement;

    // 登録する場合
    if (active) {

        // 高評価の場合はSQL実行時にも処分状態を確認
        const restrictionCondition = isLike
            ? `AND ${NO_ACTIVE_WRITE_RESTRICTION}`
            : "";

        const values = [
            session.id,
            Date.now(),
            articleId
        ];

        if (isLike) {
            values.push(session.id, "all_writes");
        }

        statement = env.DB.prepare(`
            INSERT INTO ${table}
                (user_id, article_id, created_at)

            SELECT ?, a.id, ?
            FROM articles AS a
            WHERE a.id = ?
              AND a.status = 'public'
              ${restrictionCondition}

            ON CONFLICT(user_id, article_id)
            DO NOTHING
        `).bind(...values);

    // 解除する場合
    } else {

        statement = env.DB.prepare(`
            DELETE FROM ${table}
            WHERE user_id = ?
              AND article_id = ?
              AND EXISTS (
                  SELECT 1
                  FROM articles
                  WHERE id = ?
                    AND status = 'public'
              )
        `).bind(
            session.id,
            articleId,
            articleId
        );
    }

    // 操作の実行と、その直後の状態取得をまとめる
    const results = await env.DB.batch([
        statement,

        env.DB.prepare(`
            SELECT ${ARTICLE_REACTION_FIELDS}
            FROM articles AS a
            WHERE a.id = ?
              AND a.status = 'public'
        `).bind(
            session.id,
            session.id,
            articleId
        )
    ]);

    const row = results[1].results[0] ?? null;

    // 存在しない記事や非公開記事は拒否
    if (row === null) {
        return json({ error: "article_not_found" }, 404);
    }

    // 現在の状態を取得
    const reactions = formatArticleReactions(
        row,
        session.id
    );

    const actualState = isLike
        ? reactions.liked
        : reactions.saved;

    // 要求された状態にならなかった場合
    if (actualState !== active) {

        // SQL実行直前に処分された可能性を確認
        if (isLike && active) {

            const restriction = await findActiveRestriction(
                env.DB,
                session.id,
                "all_writes"
            );

            if (restriction) {
                return restrictionResponse(restriction);
            }
        }

        return json({
            error: "state_conflict",
            reactions
        }, 409);
    }

    // 操作完了後の正確な状態を返す
    return json({
        article_id: articleId,
        reactions
    });
}

// ログイン中の本人の保存記事を取得するAPI
if (path === "/api/me/saves") {

    // 読み取り処理なのでGET通信のみ許可
    if (request.method !== "GET") {
        return json({ error: "method_not_allowed" }, 405);
    }

    // 本人確認
    const session = await getSession(
        env.DB,
        getRequestToken(request)
    );

    if (!session) {
        return json({ error: "login_required" }, 401);
    }

    // 何件目から取得するか指定
    const params = new URL(request.url).searchParams;
    const offset = Number(params.get("offset") ?? 0);

    if (!Number.isSafeInteger(offset) || offset < 0) {
        return json({ error: "invalid_offset" }, 400);
    }

    const pageSize = 20;

    // 保存テーブルと記事テーブルを結合
    const result = await env.DB.prepare(`
        SELECT
            a.id,
            a.author_id,
            a.author,
            ${articleDisplayName("a")},
            a.title,
            a.image,
            a.published_at

        FROM article_saves AS s

        JOIN articles AS a
          ON a.id = s.article_id

        WHERE s.user_id = ?
          AND a.status = 'public'

        ORDER BY s.created_at DESC, s.article_id DESC

        LIMIT ? OFFSET ?
    `).bind(
        session.id,
        pageSize + 1,
        offset
    ).all();

    // 取得した記事を最大20件に制限
    const response = {
        articles: result.results.slice(0, pageSize),

        has_more: result.results.length > pageSize
    };

    // 初回取得時のみ保存記事の総数を集計
    if (offset === 0) {

        const count = await env.DB.prepare(`
            SELECT COUNT(*) AS count
            FROM article_saves AS s
            JOIN articles AS a
              ON a.id = s.article_id
            WHERE s.user_id = ?
              AND a.status = 'public'
        `).bind(session.id).first();

        response.saved_count = count.count;
    }

    return json(response);
}


// 記事詳細情報を取得するAPI
if (path === "/api/articles/detail") {

    // 読み取り処理なのでGET通信のみ許可
    if (request.method !== "GET") {
        return json({ error: "method_not_allowed" }, 405);
    }

    // URLから記事IDを取得して数値に変換
    const articleId = Number(
        new URL(request.url).searchParams.get("id")
    );

    // IDが正の安全な整数か確認する
    if (!Number.isSafeInteger(articleId) || articleId <= 0) {
        return json({ error: "invalid_article_id" }, 400);
    }

// ログイン状態を確認する
const session = await getSession(
    env.DB,
    getRequestToken(request)
);

// 未ログインの場合はnull
const userId = session?.id ?? null;

// 記事情報・高評価数・本人の操作状態を同時に取得
const row = await env.DB.prepare(`
    SELECT a.*, ${articleDisplayName("a")},
        COALESCE((SELECT u.bio FROM users AS u WHERE u.scratch_id = a.author_id), '') AS author_bio,
        EXISTS (
            SELECT 1
            FROM users AS u
            WHERE u.scratch_id = a.author_id
              AND u.avatar_hidden = 0
        ) AS author_has_avatar,
        ${ARTICLE_REACTION_FIELDS}
    FROM articles AS a
    WHERE a.id = ?
      AND a.status = 'public'
`).bind(
    userId,
    userId,
    articleId
).first();

// 記事が存在しない場合
if (row === null) {
    return json({ error: "article_not_found" }, 404);
}

// 記事情報と高評価・保存の状態を分離
const {
    like_count,
    liked,
    saved,
    ...article
} = row;

const reactions = formatArticleReactions(
    row,
    userId
);

// 関連記事を格納する配列
let related = [];

// シリーズに所属している場合
if (article.series_name) {

    // 同じシリーズの公開記事を最大3件取得する
    const result = await env.DB.prepare(`
        SELECT id, title, image, published_at
        FROM articles
        WHERE series_name = ?
        AND status = 'public'
        AND id != ?
        ORDER BY published_at DESC
        LIMIT 3
    `).bind(
        article.series_name,
        articleId
    ).all();

    related = result.results;
}


// 記事詳細で必要なフォロー状態だけを取得する。
let followState;

if (
    new URL(request.url).searchParams.get(
        "include_follow"
    ) === "1" &&
    userId !== article.author_id
) {

    try {

        const followRow = await env.DB.prepare(`
            SELECT u.scratch_id AS user_id,

                EXISTS (
                    SELECT 1
                    FROM user_follows AS f
                    WHERE f.followed_id = u.scratch_id
                      AND f.follower_id = ?
                ) AS following

            FROM users AS u
            WHERE u.scratch_id = ?

        `).bind(
            userId,
            article.author_id
        ).first();

        followState = followRow ? {

            user_id: followRow.user_id,

            following: userId === null
                ? null
                : followRow.following === 1

        } : null;

    } catch (error) {

        // フォロー情報の取得失敗で
        // 記事自体を表示できなくなることを防止。
        console.error(
            "Article follow state error:",
            error
        );
    }
}

return json({
    article,
    related,
    reactions,

    ...(followState !== undefined ? {
        follow_state: followState,
        follow_viewer_id: userId
    } : {})
});
}



// ホームの4種類の公開情報を1回の通信で取得する。
if (path === "/api/articles/home") {

    if (request.method !== "GET") {
        return json({ error: "method_not_allowed" }, 405);
    }

    // 呼び出せるAPIはここに固定する。
    // 利用者が指定したURLや任意のAPIは受け付けない。
    const routes = {
        latest: "/api/articles/list?offset=0",
        series: "/api/articles/series?offset=0",
        popular: "/api/articles/popular?offset=0",
        trending: "/api/articles/trending?offset=0"
    };

    const homePageSizes = {
    latest: 12,
    series: 20,
    popular: 10,
    trending: 10
};

    const results = await Promise.all(
        Object.entries(routes).map(async ([key, route]) => {

            try {

                // Worker内部の関数呼び出し。
                // 外部へのHTTP通信は発生しない。
                const subRequest = new Request(
                    new URL(route, request.url),
                    { method: "GET" }
                );

                const response = await handleRequest(
                    subRequest,
                    env,
                    loadComments,
                    checkHuman,
                    homePageSizes[key]
                );

                if (!response.ok) {
                    throw new Error("section_unavailable");
                }

                return [key, {
                    status: "fulfilled",
                    value: await response.json()
                }];

            } catch (error) {

                console.error(
                    "Home API section error:",
                    key,
                    error
                );

                // 一つの欄の失敗で、
                // 他の欄まで失敗させない。
                return [key, {
                    status: "rejected"
                }];
            }
        })
    );

    return json(Object.fromEntries(results));
}



// 公開記事・シリーズ・プロフィール収録情報の一覧API
if ([
    "/api/articles/list",
    "/api/articles/series",
    "/api/articles/series/detail",
    "/api/articles/profile",
    "/api/articles/search",
    "/api/articles/popular",
    "/api/articles/trending",
    "/api/articles/selection"
].includes(path)) {
    if (request.method !== "GET") {
        return json({ error: "method_not_allowed" }, 405);
    }

    const params = new URL(request.url).searchParams;
    const offset = Number(params.get("offset") ?? 0);
    if (!Number.isSafeInteger(offset) || offset < 0) {
        return json({ error: "invalid_offset" }, 400);
    }

    const pageSize = pageSizeOverride;

    // SQLへ入れる並び順はこの固定値だけ。
    const direction = params.get("sort") === "old" ? "ASC" : "DESC";
    const articleColumns = `id, author_id, author, ${articleDisplayName("articles")}, title, image, published_at,
        substr(trim(replace(body, '[RERATCH-EMBED]', '')), 1, 30) AS body_preview`;

    // 21件目を取得して、次のページが存在するか確認する。
    function page(rows) {
        return {
            items: rows.slice(0, pageSize),
            has_more: rows.length > pageSize
        };
    }

    if (path === "/api/articles/list") {
        const result = await env.DB.prepare(`
            SELECT ${articleColumns}
            FROM articles
            WHERE status = 'public'
            ORDER BY published_at DESC, id DESC
            LIMIT ? OFFSET ?
        `).bind(pageSize + 1, offset).all();
        const data = page(result.results);
        return json({ articles: data.items, has_more: data.has_more });
    }

    // シリーズ代表画像を、収録されている最古の公開記事から取得する。
    const seriesCover = `(
        SELECT b.image FROM articles AS b
        WHERE b.series_name = a.series_name AND b.status = 'public'
        ORDER BY b.published_at ASC, b.id ASC LIMIT 1
    ) AS image`;

    if (path === "/api/articles/series") {
        const result = await env.DB.prepare(`
            SELECT a.series_name AS name, COUNT(*) AS count,
                   MAX(a.published_at) AS latest_at, ${seriesCover}
            FROM articles AS a
            WHERE a.status = 'public'
              AND a.series_name IS NOT NULL AND a.series_name <> ''
            GROUP BY a.series_name
            ORDER BY latest_at DESC, name ASC
            LIMIT ? OFFSET ?
        `).bind(pageSize + 1, offset).all();
        const data = page(result.results);
        return json({ series: data.items, has_more: data.has_more });
    }

    if (path === "/api/articles/series/detail") {
        const name = params.get("name");
        if (!name) return json({ error: "invalid_series_name" }, 400);

        const info = await env.DB.prepare(`
            SELECT image, (
                SELECT COUNT(*) FROM articles
                WHERE series_name = ? AND status = 'public'
            ) AS count
            FROM articles
            WHERE series_name = ? AND status = 'public'
            ORDER BY published_at ASC, id ASC LIMIT 1
        `).bind(name, name).first();
        if (!info) return json({ error: "series_not_found" }, 404);

        const result = await env.DB.prepare(`
            SELECT ${articleColumns}
            FROM articles
            WHERE series_name = ? AND status = 'public'
            ORDER BY published_at ${direction}, id ${direction}
            LIMIT ? OFFSET ?
        `).bind(name, pageSize + 1, offset).all();
        const data = page(result.results);
        return json({
            series: { name, image: info.image, count: info.count },
            articles: data.items,
            has_more: data.has_more
        });
    }

    if (path === "/api/articles/search") {
        const query = (params.get("q") || "").trim();
        const words = query.split(/\s+/).filter(Boolean);
        // 入力を制限し、1回の検索で発行する条件数を抑える。
        if (!query || Array.from(query).length > 200 || words.length > 10) {
            return json({ error: "invalid_search" }, 400);
        }

        // 複数の検索語はAND、各語についてタイトル・本文・クレジット・表示名はOR。
        // instrを使うので、%や_なども普通の文字として検索できる。
        // SQLite lower/NOCASEは英字の大文字小文字を区別しない。
        const filters = [];
        const values = [];
        for (const word of words) {
            const fields = [
                "instr(lower(title), lower(?)) > 0",
                "instr(lower(body), lower(?)) > 0",
                "instr(lower(credits), lower(?)) > 0",
                "EXISTS (SELECT 1 FROM users AS u WHERE u.scratch_id = articles.author_id AND instr(lower(u.display_name), lower(?)) > 0)"
            ];
            values.push(word, word, word, word);

            // Scratchユーザー名は部分一致ではなく完全一致。
            if (/^[a-zA-Z0-9_-]+$/.test(word)) {
                fields.push("author = ? COLLATE NOCASE");
                values.push(word);
            }

            filters.push("(" + fields.join(" OR ") + ")");
        }

        // タイトルと一致する検索語の数が多い記事を優先し、
        // 同点なら新しい記事を優先する。
        const titleScore = words.map(
            () => "(instr(lower(title), lower(?)) > 0)"
        ).join(" + ");

        const result = await env.DB.prepare(`
            SELECT ${articleColumns}
            FROM articles
            WHERE status = 'public' AND ${filters.join(" AND ")}
            ORDER BY (${titleScore}) DESC, published_at DESC, id DESC
            LIMIT ? OFFSET ?
        `).bind(...values, ...words, pageSize + 1, offset).all();
        const data = page(result.results);
        return json({ articles: data.items, has_more: data.has_more });
    }

    // 人気記事：現在の高評価総数が多い順。
    const popularSql = `
        SELECT ${articleColumns}, t.like_count
        FROM articles
        JOIN article_like_totals AS t ON t.article_id = articles.id
        WHERE articles.status = 'public' AND t.like_count > 0
        ORDER BY t.like_count DESC, t.article_id DESC
        LIMIT ? OFFSET ?
    `;

    if (path === "/api/articles/popular") {
        const result = await env.DB.prepare(popularSql)
            .bind(pageSize + 1, offset).all();
        const data = page(result.results);
        return json({ articles: data.items, has_more: data.has_more });
    }

    if (path === "/api/articles/trending") {
        // DBの時計で、終了済みの直近12時間を求める。単位は秒。
        // JST 0時・12時の境界 = UTC 15時・3時。
        const period = await env.DB.prepare(`
            SELECT first_period,
                ((unixepoch() + 32400) / 43200 - 1)
                * 43200 - 32400 AS period_start
            FROM article_ranking_state WHERE id = 1
        `).first();

        // 最初の完全な12時間が経過するまでは順位を作らない。
        if (!period || period.period_start < period.first_period) {
            return json({ articles: [], has_more: false, ready: false });
        }

        const result = await env.DB.prepare(`
            SELECT ${articleColumns}, d.delta AS increase
            FROM articles
            JOIN article_like_deltas AS d ON d.article_id = articles.id
            WHERE articles.status = 'public'
              AND d.period_start = ? AND d.delta > 0
            ORDER BY d.delta DESC, d.article_id DESC
            LIMIT ? OFFSET ?
        `).bind(period.period_start, pageSize + 1, offset).all();
        const data = page(result.results);

        return json({
            articles: data.items,
            has_more: data.has_more,
            ready: true,
            period_start: period.period_start * 1000,
            period_end: (period.period_start + 43200) * 1000
        });
    }

    if (path === "/api/articles/selection") {
        // トピックは従来の固定選定を維持する。
        const topicId = 1390883910;
        const [topicResult, popularResult] = await env.DB.batch([
            env.DB.prepare(`
                SELECT ${articleColumns}
                FROM articles
                WHERE status = 'public' AND id = ?
            `).bind(topicId),
            env.DB.prepare(popularSql).bind(10, 0)
        ]);

        return json({
            topic: topicResult.results[0] ?? null,
            articles: popularResult.results,
            has_more: false
        });
    }

    // 公開プロフィール：表示ページによらず、本人の公開記事と
    // 参加シリーズの総数を求める。
    const user = params.get("user") || "";
    const mode = params.get("mode") || "articles";
    if (!/^[a-zA-Z0-9_-]{1,20}$/.test(user)) {
        return json({ error: "bad_username" }, 400);
    }
    if (mode !== "articles" && mode !== "series") {
        return json({ error: "invalid_mode" }, 400);
    }

    const counts = await env.DB.prepare(`
        SELECT COUNT(*) AS article_count,
               COUNT(DISTINCT NULLIF(series_name, '')) AS series_count
        FROM articles
        WHERE status = 'public' AND author = ? COLLATE NOCASE
    `).bind(user).first();

    if (mode === "articles") {
        const result = await env.DB.prepare(`
            SELECT ${articleColumns}
            FROM articles
            WHERE status = 'public' AND author = ? COLLATE NOCASE
            ORDER BY published_at ${direction}, id ${direction}
            LIMIT ? OFFSET ?
        `).bind(user, pageSize + 1, offset).all();
        const data = page(result.results);
        return json({ ...counts, articles: data.items, series: [], has_more: data.has_more });
    }

    // 本人が参加しているシリーズについて、全公開収録記事から
    // 記事総数・投稿者総数・本人の投稿数を求める。
    const result = await env.DB.prepare(`
        SELECT a.series_name AS name, COUNT(*) AS count,
               COUNT(DISTINCT LOWER(a.author)) AS contributor_count,
               SUM(CASE WHEN a.author = ? COLLATE NOCASE THEN 1 ELSE 0 END) AS personal_count,
               MAX(a.published_at) AS latest_at, ${seriesCover}
        FROM articles AS a
        WHERE a.status = 'public' AND a.series_name IN (
            SELECT DISTINCT series_name FROM articles
            WHERE status = 'public' AND author = ? COLLATE NOCASE
              AND series_name IS NOT NULL AND series_name <> ''
        )
        GROUP BY a.series_name
        ORDER BY latest_at ${direction}, name ASC
        LIMIT ? OFFSET ?
    `).bind(user, user, pageSize + 1, offset).all();
    const data = page(result.results);
    return json({ ...counts, articles: [], series: data.items, has_more: data.has_more });
}

// 基本的な通信確認
if (path === "/api/health") {

        if (request.method !== "GET") {
            return json(
                { error: "method_not_allowed" },
                405,
                { Allow: "GET" }
            );
        }

        return json({ ok: true });
    }


    // ログイン状態の確認
    if (path === "/api/session") {

        if (request.method !== "GET") {
            return json(
                { error: "method_not_allowed" },
                405,
                { Allow: "GET" }
            );
        }

const token = getRequestToken(request);

// D1からログイン中の会員情報を取得
const session = await getSession(env.DB, token);

// 有効なセッションがなかった場合
if (!session) {
    return json({ user: null });
}

// ログイン中の会員情報を返す
return json({
    user: {
        id: session.id,
        username: session.username,
        display_name: session.display_name,
        bio: session.bio
    },
    expires_at: session.expires_at
});
    }

    // 本人のプロフィールを編集するAPI
if (path === "/api/me/profile") {

    // POST通信のみ許可する
    if (request.method !== "POST") {
        return json({
            error: "method_not_allowed"
        }, 405);
    }

    // ログイン状態を確認する
    const session = await getSession(
        env.DB,
        getRequestToken(request)
    );

    if (!session) {
        return json({
            error: "login_required"
        }, 401);
    }

    // 既存の通信回数制限を別のキーで利用する
    const limit = await env.ARTICLE_PREVIEW_LIMIT.limit({
        key: "profile:" + session.id
    });

    if (!limit.success) {
        return json({
            error: "too_many_requests"
        }, 429);
    }

    // JSONの読み取りと通信データ量の制限
    const parsed = await readReportJson(request);

    if (parsed.error) {
        return json({
            error: parsed.status === 413
                ? "body_too_large"
                : parsed.error
        }, parsed.status);
    }

    const data = parsed.data;

    // 送信された値が文字列か確認
    if (
        typeof data?.display_name !== "string" ||
        typeof data?.bio !== "string"
    ) {
        return json({
            error: "invalid_profile"
        }, 400);
    }

    // 前後の空白を除去し、文字表現を正規化
    const displayName = data.display_name
        .normalize("NFC")
        .trim();

    // 改行コードを統一する
    const bio = data.bio
        .replace(/\r\n?/g, "\n")
        .trim();

    // 表示名の文字数を確認
    if (Array.from(displayName).length > 40) {
        return json({
            error: "invalid_display_name"
        }, 400);
    }

    // 制御文字や一部の文字方向操作文字を拒否
    if (
        /[\p{Cc}\p{Cs}\u2028\u2029\u202A-\u202E\u2066-\u2069]/u
            .test(displayName)
    ) {
        return json({
            error: "invalid_display_name"
        }, 400);
    }

    // 見えない文字だけで構成された表示名を禁止
    if (
        displayName !== "" &&
        displayName.replace(/[\s\p{Cf}]/gu, "") === ""
    ) {
        return json({
            error: "invalid_display_name"
        }, 400);
    }

    // 自己紹介の文字数と制御文字を確認
    if (
        Array.from(bio).length > 200 ||
        /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\p{Cs}]/u
            .test(bio)
    ) {
        return json({
            error: "invalid_bio"
        }, 400);
    }

    // プロフィール編集制限を確認する
    const restriction = await findActiveRestriction(
        env.DB,
        session.id,
        "profile_edit"
    );

    if (restriction) {
        return restrictionResponse(restriction);
    }

    // 空欄ならScratchユーザー名を使用する設定に戻す
    const storedName = displayName === ""
        ? null
        : displayName;

    // 本人のプロフィール情報だけを更新
    const result = await env.DB.prepare(`
        UPDATE users

        SET display_name = ?,
            bio = ?

        WHERE scratch_id = ?
          AND ${NO_ACTIVE_WRITE_RESTRICTION}

        RETURNING
            scratch_id AS id,
            username,
            COALESCE(display_name, username) AS display_name,
            bio
    `).bind(
        storedName,
        bio,
        session.id,
        session.id,
        "profile_edit"
    ).all();

    const user = result.results[0] ?? null;

    // 更新直前に制限が適用された場合にも対応
    if (!user) {

        const restriction = await findActiveRestriction(
            env.DB,
            session.id,
            "profile_edit"
        );

        if (restriction) {
            return restrictionResponse(restriction);
        }

        return json({
            error: "profile_update_failed"
        }, 409);
    }

    // 更新された情報を返す
    return json({
        user
    });
}

    // 公開プロフィールの会員情報を取得
    if (path === "/api/profile") {

        if (request.method !== "GET") {
            return json(
                { error: "method_not_allowed" },
                405,
                { Allow: "GET" }
            );
        }

        const username = new URL(request.url)
            .searchParams.get("user");

        if (!username ||
            !/^[A-Za-z0-9_-]{1,20}$/.test(username)) {

            return json(
                { error: "bad_username" },
                400
            );
        }

        const user = await env.DB.prepare(`
    SELECT
        scratch_id AS id,
        username,
        COALESCE(display_name, username) AS display_name,
        bio
    FROM users
    WHERE username = ? COLLATE NOCASE
`).bind(username).first();

        return json({ user: user ?? null });
    }

    // D1の接続確認
    if (path === "/api/health/db") {

        if (request.method !== "GET") {
            return json(
                { error: "method_not_allowed" },
                405,
                { Allow: "GET" }
            );
        }

        try {

            await env.DB
                .prepare(
                    "SELECT scratch_id FROM users LIMIT 1"
                )
                .first();

            return json({ ok: true });

        } catch (error) {

            console.error("Database error:", error);

            return json(
                { error: "database_unavailable" },
                503
            );
        }
    }

    // POST通信の確認用API
if (path === "/api/health/post") {

    // POST以外の通信を拒否する
    if (request.method !== "POST") {
        return json(
            { error: "method_not_allowed" },
            405,
            { Allow: "POST" }
        );
    }

    let data;

    try {

        // ブラウザから送られたJSONを取得
        data = await request.json();

    } catch {

        // JSONの形式が不正な場合
        return json(
            { error: "invalid_json" },
            400
        );
    }

    if (data?.message !== "ping") {
        return json({ error: "invalid_message" }, 400);
    }

    // 正常な場合の応答
    return json({ ok: true });
    }

    // 認証関連のAPI
if (
    path === "/api/auth/start" ||
    path === "/api/auth/verify" ||
    path === "/api/logout"
) {

    // POST以外を拒否する
    if (request.method !== "POST") {
        return json(
            { error: "method_not_allowed" },
            405,
            { Allow: "POST" }
        );
    }


    // ログアウト
    if (path === "/api/logout") {

        const token = getRequestToken(request);

        // D1のセッションを失効させる
        await revokeSession(env.DB, token);

        // Cookie方式ではブラウザのCookieも削除
        if (usesCookieSession(request)) {

            return json({ ok: true }, 200, {
                "Set-Cookie": clearSessionCookie()
            });

        }

        return json({ ok: true });
    }

    // ブラウザから送信されたデータ
    let data;

    try {
        data = await request.json();
    } catch {
        return json(
            { error: "invalid_json" },
            400
        );
    }

    // コメント取得処理が未接続なら認証を停止
    if (typeof loadComments !== "function") {
        return json(
            { error: "auth_unavailable" },
            503
        );
    }

    // 認証コードの発行
    if (path === "/api/auth/start") {

        // コード発行時に安全確認を実施
        const human = await checkHuman(
            env,
            data?.turnstileToken
        );

        if (!human) {
            return json(
                { error: "bot_verification_failed" },
                403
            );
        }

        const result =
            await issueChallenge(env.DB, data);

        return json(result.data, result.status);
    }

    // Scratchの本人照合
    const result = await verifyWithComments(
        env.DB,
        data,
        loadComments
    );

    // 本人照合に失敗した場合
    if (result.status !== 200) {
        return json(result.data, result.status);
    }

    // Cookie方式でログインする場合
    if (usesCookieSession(request)) {

        return json(result.data, 200, {
            "Set-Cookie": createSessionCookie(
                result.token,
                result.data.expires_at
            )
        });

    }

    // 移行期間中の旧Bearer方式
    return json({
        ...result.data,
        token: result.token
    });
}


    return json({ error: "not_found" }, 404);
}


// Workersが通信を受け取る場所
export function createWorker(
    loadComments = null,
    checkHuman = verifyHuman
) {

    return {

        async fetch(request, env) {

        // ブラウザによる通信前の確認
        if (request.method === "OPTIONS") {

            if (
                request.headers.get("Origin") !== SITE_ORIGIN
            ) {
                return new Response(null, { status: 403 });
            }

            return withCors(
                request,
                new Response(null, { status: 204 })
            );
        }

        let response;

        try {

            // 通常のAPI処理を実行
response = await handleRequest(
    request,
    env,
    loadComments,
    checkHuman
);

        } catch (error) {

            if (error.message === "scratch_unavailable") {

                response = json(
                    { error: "scratch_unavailable" },
                    503
                );

            } else {

                console.error("API error:", error);

                response = json(
                    { error: "internal_server_error" },
                    500
                );

            }

        }

        return withCors(request, response);
        }
    };
}

// 通常のWorkersを起動する
export default {
    async fetch(request, env) {

        const worker = createWorker(
            env.TURNSTILE_SECRET
                ? loadScratchComments
                : null
        );

        return worker.fetch(request, env);
    }
};

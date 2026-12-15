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
    verifyWithComments,
    loadScratchComments
} from "./scratch-auth.mjs";

import {
    getProjectId,
    loadProject
} from "./articles.mjs";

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
    request, env, loadComments, checkHuman
) {

    const path = new URL(request.url).pathname;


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

    if (path === "/api/articles/preview") {

        if (session === null) {
            return json(
                { error: "login_required" },
                401
            );
         }
         if (
            url.origin !== "https://scratch.mit.edu" ||
            url.username ||
            url.password
         ) {
            return json(
                { error: "invalid_project_url" },
                429
            );
         }

    }
    
    const data = await request.json();
    const projectId = getProjectId(data.url);
    const project = await loadProject(projectId);
    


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


    // ログイン状態の確認（現在は仮の応答）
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
        username: session.username
    },
    expires_at: session.expires_at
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
            SELECT scratch_id AS id, username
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

    // ここにデータの検証処理を作成する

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

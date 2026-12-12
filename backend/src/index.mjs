import { getSession } from "./session.mjs";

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


// APIの実際の処理
async function handleRequest(request, env) {

    const path = new URL(request.url).pathname;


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

        // ブラウザから送られた認証情報を取得
const authorization =
    request.headers.get("Authorization");

// トークンが存在しない場合の初期値
let token = null;

// Bearer方式で認証情報が送られた場合
if (
    authorization &&
    authorization.startsWith("Bearer ")
) {
    // Bearerという部分を除いてトークンを取得
    token = authorization.slice(7);
}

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


    return json({ error: "not_found" }, 404);
}


// Workersが通信を受け取る場所
export default {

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
            response = await handleRequest(request, env);

        } catch (error) {

            console.error("API error:", error);

            response = json(
                { error: "internal_server_error" },
                500
            );
        }

        // すべての通常応答にCORS設定を付ける
        return withCors(request, response);
    }
};


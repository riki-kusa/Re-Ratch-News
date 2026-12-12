// 読み取りを許可するオリジン
const SITE_ORIGIN = "https://riki-kusa.github.io";

// 応答にCORS設定を追加する関数
function withCors(request, response) {

    // 既存の応答ヘッダーを取得・複製
    const headers = new Headers(response.headers);

    // オリジンによって応答ヘッダーが異なることを示す
    headers.append("Vary", "Origin");

    // 通信元が許可したオリジンと一致する場合
    if (request.headers.get("Origin") === SITE_ORIGIN) {

        // 応答の読み取りを許可する
        headers.set(
            "Access-Control-Allow-Origin",
            SITE_ORIGIN
        );
    }

    // 元の応答を維持しつつヘッダーを変更
    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
    });
}
function json(data, status = 200, headers = {}) {
    return Response.json(data, {
        status,
        headers: {
            "Cache-Control": "no-store",
            ...headers
        }
    });
}


    // request：ブラウザから届いた通信情報
    // env：Workersに接続されたサービスや設定
async function handleRequest(request, env) {

        const path = new URL(request.url).pathname;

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

        if (path === "/api/session") {

            if (request.method !== "GET") {
                return json(
                { error: "method_not_allowed" },
                405,
                { Allow: "GET" }
                );
            }

            return json({ user: null });
            
        }

// D1の接続確認用API
if (path === "/api/health/db") {

    // GET以外の通信を拒否
    if (request.method !== "GET") {
        return json(
            { error: "method_not_allowed" },
            405,
            { Allow: "GET" }
        );
    }

    try {

        // D1から最大1件のIDを取得する
        await env.DB
            .prepare("SELECT scratch_id FROM users LIMIT 1")
            .first();

        // SQLの実行に成功
        return json({ ok: true });

    } catch {

        // SQLの実行に失敗
        return json(
            { error: "database_unavailable" },
            503
        );

    }
}



    return json({ error: "not_found" }, 404);
}

// Workersが通信を受け取る場所
export default {

    async fetch(request, env) {

        // 従来のAPI処理を実行する
        const response = await handleRequest(request, env);

        // 応答にCORS設定を追加して返す
        return withCors(request, response);
    }
};


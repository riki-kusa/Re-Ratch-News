function json(data, status = 200, headers = {}) {
    return Response.json(data, {
        status,
        headers: {
            "Cache-Control": "no-store",
            ...headers
        }
    });
}

export default {
    // request：ブラウザから届いた通信情報
    // env：Workersに接続されたサービスや設定
    async fetch(request, env) {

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
};


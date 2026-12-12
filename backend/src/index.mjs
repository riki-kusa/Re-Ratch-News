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
    async fetch(request) {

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

            if (data.user === null) {
                 // 未ログイン時の処理
            }
            
        }



        return json({ error: "not_found" }, 404);
    }
};


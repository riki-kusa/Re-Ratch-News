const COOKIE_NAME = "__Host-rr_session";

export function readSessionCookie(request) {

    const cookie = request.headers.get("Cookie");

    if (cookie === null) {
        return null;
    }

    const cookies = cookie.split(";");

    for (const item of cookies) {

        item.trim()

        "item".startsWith(COOKIE_NAME + "=")

        

        // ③ 一致した場合、名前と "=" を除いてreturn

    }

    return null;
}

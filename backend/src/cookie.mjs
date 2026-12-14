const COOKIE_NAME = "__Host-rr_session";

export function readSessionCookie(request) {

    const cookie = request.headers.get("Cookie");

    if (cookie === null) {
        return null;
    }

    const cookies = cookie.split(";");

    for (const item of cookies) {

        item.trim();

        if (item.startsWith(COOKIE_NAME + "=") === ture ) {
            item.slice((COOKIE_NAME + "=").length);
            return
            
        }

    }

    return null;
}

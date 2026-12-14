const COOKIE_NAME = "__Host-rr_session";


// Cookieからセッショントークンを取得
export function readSessionCookie(request) {

    const cookie = request.headers.get("Cookie");

    if (cookie === null) {
        return null;
    }

    const cookies = cookie.split(";");

    let token = null;

    for (const item of cookies) {

        const value = item.trim();

        if (value.startsWith(COOKIE_NAME + "=")) {

            // 同名のCookieが複数あれば拒否
            if (token !== null) {
                return null;
            }

            token = value.slice(
                (COOKIE_NAME + "=").length
            );
        }
    }

    // トークンの形式を検証
    if (
        token === null ||
        !/^[A-Za-z0-9_-]{43}$/.test(token)
    ) {
        return null;
    }

    return token;
}

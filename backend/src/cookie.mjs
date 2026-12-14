const COOKIE_NAME = "__Host-rr_session";

export function readSessionCookie(request) {

    const cookie = request.headers.get("Cookie");
    if (cookie === null) {
      return
    }
    const cookies = cookie.split(";");
   
    for cookies of cookie {
      
    }

}

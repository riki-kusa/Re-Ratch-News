let currentUserId = null;

let currentGeneration = 0;

let resetNotifications = null;


const APPEAL_LABELS = {
    pending: "対応待ち",
    reviewing: "審査中",
    accepted: "認容済み",
    rejected: "棄却済み"
};


const ACTION_LABELS = {

    warning: "運営からの警告",

    correction_required: "内容の訂正要求",

    content_hidden: "投稿の公開停止",

    content_restored: "非表示の解除",

    restriction_applied: "投稿制限のお知らせ",

    restriction_revoked: "投稿制限解除のお知らせ"
};


// プロフィールの処分対象箇所
const PROFILE_FIELD_LABELS = {

    display_name: "表示名",

    bio: "自己紹介",

    avatar: "プロフィール画像",

    other: "その他"
};


// 処分対象箇所を表示用の文章に変換する
function profileFieldText(value) {

    if (typeof value === "string") {

        try {

            value = JSON.parse(value);

        } catch {

            value = value.split(",");

        }
    }

    return Array.isArray(value)

        ? value.filter(
            key => Object.hasOwn(PROFILE_FIELD_LABELS, key)
        ).map(
            key => PROFILE_FIELD_LABELS[key]
        ).join("・")

        : "";
}


// 処分の種類と対象に応じて通知のタイトルを変更
function actionLabel(notice) {

    if (notice.moderation_target_type === "user") {

        if (notice.action_type === "content_hidden") {

            return "プロフィールの公開停止・修正";

        }

        if (notice.action_type === "content_restored") {

            return "プロフィール画像の非表示解除";

        }
    }

    return ACTION_LABELS[notice.action_type] ||
        notice.action_type;
}


const RESULT_LABELS = {

    resolved: "ご報告いただいた内容について対応を行いました。",

    dismissed: "審査の結果、今回は違反を確認できませんでした。",

    unavailable: "審査に必要な対象を確認できませんでした。"
};


const SCOPE_LABELS = {

    article_write: "記事の投稿・更新",

    comment_write: "コメントの投稿・返信",

    profile_edit: "プロフィールの編集",

    all_writes: "投稿・編集・高評価／フォローの追加"
};


function node(tag, text = "", className = "") {

    const element = document.createElement(tag);

    element.textContent = text;

    if (className) {

        element.className = className;
    }

    return element;
}


function integer(value) {

    return Number.isSafeInteger(value) && value > 0;
}


function formatDate(value) {

    if (!integer(value)) return "—";

    return new Date(value).toLocaleString("ja-JP", {

        timeZone: "Asia/Tokyo"
    });
}


// ========================================
// 報告時のエラー表示
// ========================================

export function reportError(error) {

    const messages = {

        login_required:
            "ログインし直してください。",

        already_reported:
            "この対象は既に報告済みです。審査の重複を防ぐため、同じ版の記事・コメントへの報告は1回のみ受け付けます。記事が更新された場合は再度報告できます。ユーザーへの報告は、同じ対象の審査中には再送できません。",

        too_many_reports:
            "報告回数が上限に達しました。しばらくお待ちください。",

        invalid_profile_fields:
            "問題のあるプロフィール箇所を一つ以上選択してください。",

        invalid_report_reason:
            "報告理由を正しく選択してください。",

        invalid_report_detail:
            "報告の詳細を1000文字以内で入力してください。",

        report_target_unavailable:
            "この投稿は現在報告できません。",

        report_unavailable:
            "報告機能は現在公開準備中です。",

        report_body_too_large:
            "報告内容が長すぎます。"
    };

    return messages[error.message] ||

        "報告を送信できませんでした。再試行してください。";
}


// ========================================
// 投稿制限時のエラー表示
// ========================================

export function restrictionMessage(error) {

    if (
        error.message !== "posting_restricted"
    ) return null;

    const data = error.data || {};

    const scope =
        SCOPE_LABELS[data.scope] ||
        "投稿";

    const expiry = data.expires_at;

    const expiryText =

        expiry === null

        ? "制限期間：無期限（運営による解除が可能です）。"

        : integer(expiry)

            ? "制限終了予定：" +
              formatDate(expiry) + "。"

            : "";

    return scope +

        "が制限されています。" +

        expiryText +

        "詳しい理由は通知をご確認ください。";
}


// ========================================
// 追加CSS
// ========================================

function installStyles() {

    if (
        document.getElementById(
            "rr-moderation-styles"
        )
    ) return;

    const style = document.createElement("style");

    style.id = "rr-moderation-styles";

    style.textContent = `

        .rr-admin-notice-button {

            width: 100%;

            border: 0;

            background: transparent;

            text-align: left;

            font: inherit;

            color: inherit;
        }

        .rr-admin-notice-avatar {

            background: #950101 !important;

            color: #950101;

            display: flex !important;

            align-items: center;

            justify-content: center;

            font-size: 13px;

            font-weight: bold;
        }

        .rr-admin-notice-avatar::before {
            display: block !important;
            background-color: #fff;
            -webkit-mask: url('/Re-Ratch-News/Lucide-icon/shield-check.svg') center / contain no-repeat;
            mask: url('/Re-Ratch-News/Lucide-icon/shield-check.svg') center / contain no-repeat;
        }

        .rr-admin-menu-link {
            --icon: url('/Re-Ratch-News/Lucide-icon/shield-check.svg');
        }


        /* 処分通知 */

        .rr-sanction-notice > .rr-admin-notice-button {
            background: #fff2f2;
            box-shadow: inset 4px 0 0 #950101;
        }


        /* 未読の処分通知 */

        .rr-sanction-notice > .rr-admin-notice-button.is-unread {
            background: #fce2e2;
        }

        .rr-sanction-notice > .rr-admin-notice-button:hover {
            background: #f9dddd;
        }

        .rr-sanction-notice > .rr-admin-notice-button.is-unread:hover {
            background: #f9d5d5;
        }


        /* 感嘆符付きの盾アイコン */

        .rr-sanction-notice .rr-admin-notice-avatar::before {

            -webkit-mask:
                url('/Re-Ratch-News/Lucide-icon/shield-alert.svg')
                center / contain no-repeat;

            mask:
                url('/Re-Ratch-News/Lucide-icon/shield-alert.svg')
                center / contain no-repeat;

            background-color: #ffffff;
        }


        /* 通知の文字色 */

        .rr-sanction-notice .notification-type {
            color: #950101;
            font-weight: 700;
        }

        .rr-sanction-notice .notification-title {
            color: #662020;
        }


        /* 展開した詳細欄 */

        .rr-sanction-notice .rr-notice-detail {
            background: #fff7f7;
            border-color: #e6b7b7;
        }

        .rr-notice-detail {

            padding: 14px 16px;

            margin: 0 12px 12px;

            background: #f8f8f8;

            border: 1px solid #e5e5e5;

            border-radius: 6px;

            font-size: 12px;

            line-height: 1.8;

            overflow-wrap: anywhere;
        }

        .rr-notice-detail p {

            margin: 8px 0;

            white-space: pre-wrap;
        }

        .rr-notice-detail strong {

            margin-top: 10px;

            display: block;

            color: #333;
        }

        .rr-notice-expand {

            font-size: 11px;

            color: #950101;
        }


        /* 異議申し立て */

        .rr-appeal {
            margin-top: 12px;
            padding-top: 12px;
            border-top: 1px solid #ddd;
        }

        .rr-appeal-form[hidden] {
            display: none !important;
        }

        .rr-appeal-form textarea {
            box-sizing: border-box;
            width: 100%;
            font: inherit;
            resize: vertical;
            min-height: 90px;
            padding: 8px;
            border: 1px solid #ccc;
            border-radius: 6px;
            margin: 6px 0;
        }

        .rr-appeal button {
            font: inherit;
            padding: 7px 12px;
            border: 1px solid #950101;
            color: #950101;
            background: #fff;
            border-radius: 6px;
            cursor: pointer;
        }

        .rr-appeal button:disabled {
            opacity: .5;
            cursor: wait;
        }

        .rr-notice-detail[hidden],

        .rr-admin-menu-link[hidden] {

            display: none !important;
        }
    `;

    document.head.append(style);
}


// ========================================
// 運営管理ページへの入口
// ========================================

export async function setCurrentUser(
    user,
    request,
    initialHeader = null
) {
    
    const id = user?.id ?? null;

    if (currentUserId === id) return;

    currentUserId = id;

    const generation = ++currentGeneration;

    const dropdown = document.querySelector(
        ".account-dropdown"
    );

    dropdown?.querySelector(
        ".rr-admin-menu-link"
    )?.remove();

    if (resetNotifications) {

        resetNotifications();
    }

    if (!integer(id) || !dropdown) return;

    try {

        const result =
            typeof initialHeader?.moderator === "boolean"
                ? {
                    moderator: initialHeader.moderator,
                    id
                }
                : await request("/api/admin/me");

        if (
            currentGeneration !== generation ||
            currentUserId !== id ||
            result.moderator !== true ||
            result.id !== id ||
            !dropdown.isConnected
        ) return;

        const button = node(

            "button",

            "運営管理",

            "rr-admin-menu-link"
        );

        button.type = "button";

        button.addEventListener("click", () => {

            location.assign(
                "/Re-Ratch-News/admin.html"
            );
        });

        const separator =
            dropdown.querySelector("hr");

        if (separator) {

            separator.before(button);

        } else {

            dropdown.append(button);
        }

    } catch {

        // 運営以外・管理機能無効時には表示しない
    }
}


// ========================================
// 通知詳細
// ========================================

function addDetail(panel, label, value) {

    if (
        value === null ||
        value === undefined ||
        value === ""
    ) return;

    panel.append(

        node("strong", label),

        node("p", String(value))
    );
}


// 異議申し立ての結果、実際に行われた対応を表示
function appealEffect(notice) {

    if (notice.appeal_status !== "accepted") {

        return "";
    }

    // プロフィールを対象とする処分は自動復元しない
    if (
        notice.moderation_target_type === "user" &&
        notice.action_type === "content_hidden"
    ) {

        return "認容しました。表示名・自己紹介は自動復元されません。画像は運営が確認して別途解除します。";
    }

    if (notice.appeal_effect === "restriction_revoked") {

        return "対象の投稿制限を解除しました。";
    }

    if (notice.appeal_effect === "content_restored") {

        return "対象の投稿を復元しました。";
    }

    if (notice.action_type === "content_hidden") {

        return "認容しましたが、対象の現在の状態から自動復元は行っていません。";
    }

    if (notice.action_type === "restriction_applied") {

        return "対象の制限は既に終了・解除済み、または有効な制限がありません。";
    }

    return "原処分を取り消しました。";
}


// 異議申し立ての入力欄と審査状況
function appendAppeal(panel, notice, request) {

    if (
        notice.type !== "moderation_action" ||

        !integer(notice.moderation_action_id) ||

        ![
            "warning",
            "correction_required",
            "content_hidden",
            "restriction_applied"
        ].includes(notice.action_type)

    ) return;

    const box = node(
        "section",
        "",
        "rr-appeal"
    );

    panel.append(box);


    // 提出済みの申し立てを表示
    function show() {

        box.replaceChildren();

        addDetail(
            box,
            "異議申し立て",
            APPEAL_LABELS[notice.appeal_status]
        );

        addDetail(
            box,
            "申立内容",
            notice.appeal_body
        );

        addDetail(
            box,
            "運営からの回答",
            notice.appeal_review_detail
        );

        addDetail(
            box,
            "実際の対応",
            appealEffect(notice)
        );
    }

    if (notice.appeal_status) {

        show();

        return;
    }

    const opener = node(
        "button",
        "異議申し立てを行う"
    );

    opener.type = "button";

    const form = document.createElement("form");

    form.className = "rr-appeal-form";
    form.hidden = true;

    const label = node(
        "label",
        "申立内容（1000文字以内）"
    );

    const field = document.createElement("textarea");

    field.id = "rr-appeal-body-" + notice.id;

    label.htmlFor = field.id;

    field.required = true;
    field.maxLength = 1000;
    field.rows = 5;

    const submit = node(
        "button",
        "提出する"
    );

    submit.type = "submit";

    const status = node("p");

    status.setAttribute(
        "role",
        "status"
    );

    form.append(
        node(
            "p",
            "処分の見直しを求める理由を説明してください。個人情報は記載しないでください。審査中も処分は継続します。"
        ),

        label,

        field,

        submit,

        status
    );

    box.append(opener, form);

    opener.addEventListener("click", () => {

        form.hidden = !form.hidden;

        opener.textContent =

            form.hidden

                ? "異議申し立てを行う"

                : "フォームを閉じる";

        if (!form.hidden) {

            field.focus();

        }
    });

    const generation = currentGeneration;
    const user = currentUserId;

    let busy = false;

    const alive = () =>
        generation === currentGeneration &&
        user === currentUserId &&
        box.isConnected;

    form.addEventListener("submit", async event => {

        event.preventDefault();

        if (busy || !alive()) return;

        const body = field.value.trim();

        if (!body) {

            status.textContent =
                "申立内容を入力してください。";

            return;
        }

        if (!window.confirm(
            "この処分への異議申し立てを提出しますか？"
        )) return;

        busy = true;

        submit.disabled = true;
        field.disabled = true;

        status.textContent =
            "提出しています…";

        try {

            const result = await request(
                "/api/appeals",
                {
                    action_id:
                        notice.moderation_action_id,

                    body
                }
            );

            if (!alive()) return;

            const ap = result.appeal;

            if (
                !ap ||
                !integer(ap.id) ||
                !APPEAL_LABELS[ap.status]
            ) {
                throw Error("invalid_response");
            }

            notice.appeal_id = ap.id;

            notice.appeal_status = ap.status;

            notice.appeal_body = ap.body;

            notice.appeal_review_detail =
                ap.review_detail;

            notice.appeal_effect =
                ap.appeal_effect;

            show();

        } catch (error) {

            if (alive()) {

                const messages = {

                    appeal_unavailable:
                        "この処分については申し立てを受け付けられません。",

                    moderation_unavailable:
                        "異議申し立ての受付を一時停止しています。",

                    invalid_text:
                        "1000文字以内で理由を入力してください。",

                    login_required:
                        "ログインし直してください。"
                };

                status.textContent =
                    messages[error.message] ||
                    "提出結果を確認できませんでした。通知一覧を開き直してください。";
            }

        } finally {

            busy = false;

            if (alive()) {

                submit.disabled = false;
                field.disabled = false;
            }
        }
    });
}


// 通知の詳細欄を作成する
function createDetail(notice) {

    const panel = node(

        "div",

        "",

        "rr-notice-detail"
    );

    panel.hidden = true;

    // 異議申し立ての審査結果
    if (notice.type === "appeal_result") {

        addDetail(
            panel,
            "対象の処分",
            actionLabel(notice)
        );

        addDetail(
            panel,
            "処分箇所",
            profileFieldText(notice.profile_fields)
        );

        addDetail(
            panel,
            "審査結果",
            APPEAL_LABELS[notice.appeal_status]
        );

        addDetail(
            panel,
            "申立内容",
            notice.appeal_body
        );

        addDetail(
            panel,
            "運営からの回答",
            notice.appeal_review_detail
        );

        addDetail(
            panel,
            "実際の対応",
            appealEffect(notice)
        );

        return panel;
    }


    // 報告者への審査結果
    if (notice.type === "report_result") {

        addDetail(

            panel,

            "報告対象",

            notice.report_target_label
        );

        addDetail(

            panel,

            "審査結果",

            RESULT_LABELS[notice.report_status]
                || "審査結果をお知らせします。"
        );

        addDetail(

            panel,

            "運営からの説明",

            notice.review_note
        );

    } else {

        // プロフィールに対する処分の対象箇所
        addDetail(
            panel,
            "処分箇所",
            profileFieldText(notice.profile_fields)
        );

        addDetail(

            panel,

            "処分理由",

            notice.moderation_reason
        );

        addDetail(

            panel,

            "詳細・訂正要求",

            notice.moderation_detail
        );

        if (
            integer(notice.correction_due_at)
        ) {

            addDetail(

                panel,

                "訂正期限",

                formatDate(
                    notice.correction_due_at
                )
            );
        }

        if (notice.restriction_scope) {

            addDetail(

                panel,

                "制限対象",

                SCOPE_LABELS[
                    notice.restriction_scope
                ] || notice.restriction_scope
            );

            addDetail(

                panel,

                "制限期間",

                notice.restriction_expires_at === null

                    ? "無期限"

                    : formatDate(
                        notice.restriction_expires_at
                    )
            );

            if (
                integer(
                    notice.restriction_revoked_at
                )
            ) {

                addDetail(

                    panel,

                    "解除日時",

                    formatDate(
                        notice.restriction_revoked_at
                    )
                );
            }
        }
    }

    return panel;
}


// ========================================
// 通知メニュー全体の初期化
// ========================================

export function initNotifications({
    request,
    avatar,
    date
}) {

    installStyles();

    const menu = document.querySelector(
        ".notification-menu"
    );

    if (!menu) return;

    const bell = menu.querySelector(
        ".notification-button"
    );

    const badge = menu.querySelector(
        ".notification-count"
    );

    const list = menu.querySelector(
        ".notification-list"
    );

    const status = menu.querySelector(
        ".notification-status"
    );

    const more = menu.querySelector(
        ".notification-more"
    );

    const total = menu.querySelector(
        ".notification-unread-total"
    );

    if (
        !bell ||
        !badge ||
        !list ||
        !status ||
        !more
    ) return;

    let before = null;

    let busy = false;

    let unreadCount = 0;

    let countVersion = 0;

    let countBusy = false;

    let listVersion = 0;

    let lastCountSyncAt = 0;
    let lastActivityAt = Date.now();

    const pendingReads = new Set();


    function showCount(value) {

        const count = Math.max(0, value);

        unreadCount = count;

        badge.hidden = count === 0;

        badge.textContent =

            count >= 100

                ? "99+"

                : String(count);

        if (total) {

            total.hidden = count === 0;

            total.textContent =

                count >= 100

                    ? "未読100件以上"

                    : "未読 " + count + "件";
        }

        bell.setAttribute(

            "aria-label",

            count === 0

                ? "通知"

                : "通知（未読 " +
                  badge.textContent + "件）"
        );
    }


    function showStatus(text) {

        status.hidden = !text;

        status.textContent = text;
    }


    // ログアウト・別ユーザーへの切替時に
    // 古い通知や通信結果を引き継がない
    resetNotifications = function() {

        lastCountSyncAt = 0;
        lastActivityAt = Date.now();

        ++countVersion;

        ++listVersion;

        before = null;

        busy = false;

        countBusy = false;

        pendingReads.clear();

        list.replaceChildren();

        more.hidden = true;

        more.disabled = false;

        menu.open = false;

        showCount(0);

        showStatus("");
    };


    async function refreshCount() {

        if (
            !integer(currentUserId) ||
            menu.hidden ||
            busy ||
            countBusy
        ) return;

        countBusy = true;
        lastCountSyncAt = Date.now();

        const generation = currentGeneration;

        const version = ++countVersion;

        try {

            const data = await request(

                "/api/notifications/list?count_only=1"
            );

            if (

                generation === currentGeneration &&

                version === countVersion &&

                Number.isSafeInteger(data.unread_count) &&

                data.unread_count >= 0
            ) {

                showCount(data.unread_count);
            }

        } catch (error) {

            console.warn(
                "通知件数を取得できませんでした。",
                error
            );

        } finally {

            if (
                generation === currentGeneration
            ) {

                countBusy = false;
            }
        }
    }


    async function markRead(notice, element) {

        if (notice.read_at !== null) {

            return true;
        }

        if (pendingReads.has(notice.id)) {

            return false;
        }

        const generation = currentGeneration;

        pendingReads.add(notice.id);

        try {

            const result = await request(

                "/api/notifications/read",

                { id: notice.id }
            );

            if (
                generation !== currentGeneration
            ) return false;

            if (result.ok !== true) {

                throw new Error("read_failed");
            }

            notice.read_at = Date.now();

            element.classList.remove("is-unread");

            // 以前の未読件数の通信結果を無効化
            ++countVersion;

            if (unreadCount < 100) {

                showCount(
                    Math.max(0, unreadCount - 1)
                );
            }

            refreshCount();

            return true;

        } catch {

            if (
                generation === currentGeneration
            ) {

                showStatus(
                    "既読処理に失敗しました。再試行してください。"
                );
            }

            return false;

        } finally {

            if (
                generation === currentGeneration
            ) {

                pendingReads.delete(notice.id);
            }
        }
    }


    // 通常コメント・高評価・フォロー通知
    function createCommentNotice(notice) {

        const actorName =
            notice.actor_display_name || notice.actor || "";

        // 表示名が異なる場合も、Scratchアカウントを確認できるようにする
        const actorLabel =
            notice.actor && actorName !== notice.actor
                ? actorName + " (@" + notice.actor + ")"
                : actorName;

        const item = node("li");

        const link = node(

            "a",

            "",

            "notification-item"
        );

        if (notice.type === "follow") {

            link.href =
                "/Re-Ratch-News/profile/profile.html?user=" +
                encodeURIComponent(notice.actor);

        } else {

            link.href =
                "/Re-Ratch-News/article/article.html?id=" +
                encodeURIComponent(notice.article_id);

            if (notice.comment_id != null) {

                link.href +=
                    "&comment=" +
                    encodeURIComponent(notice.comment_id) +
                    "#comments";
            }
        }

        const picture = node(

            "span",

            "",

            "notification-avatar"
        );

        if (integer(notice.actor_id)) {

            const image =
                document.createElement("img");

            image.alt = "";

            image.loading = "lazy";

            image.addEventListener("load", () => {

                picture.classList.add("has-avatar");
            });

            image.addEventListener("error", () => {

                image.remove();
            });

            picture.append(image);

            // Workersを経由して画像を取得
            image.src = avatar(notice.actor_id);
        }

        const content = node(

            "div",

            "",

            "notification-content"
        );

        content.append(

            node(
                "strong",

                ({
                    article_comment: "記事へのコメント",
                    comment_reply: "コメントへの返信",
                    follow: "あなたをフォローしました",
                    article_like: "記事に高評価がつきました"
                })[notice.type],

                "notification-type"
            ),

            node(

                "span",

                actorLabel + " さん",

                "notification-actor"
            ),

            node(

                "span",

                notice.article_title || "",

                "notification-title"
            ),

            node("time", date(notice.created_at))
        );

        link.append(picture, content);

        item.append(link);

        if (notice.read_at === null) {

            link.classList.add("is-unread");

            link.addEventListener("click", async event => {

                if (notice.read_at !== null) return;

                if (
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                ) return;

                event.preventDefault();

                if (await markRead(notice, link)) {

                    menu.open = false;

                    location.assign(link.href);
                }
            });
        }

        return item;
    }


    // 報告結果・処分通知
    function createModerationNotice(notice) {

        const item = node("li");

        // 処分通知に赤色の専用デザインを適用
        if (
            notice.type === "moderation_action" &&

            notice.appeal_status !== "accepted" &&

            ![
                "restriction_revoked",
                "content_restored"
            ].includes(notice.action_type)
        ) {

            item.classList.add("rr-sanction-notice");
        }

        const button = node(

            "button",

            "",

            "notification-item rr-admin-notice-button"
        );

        button.type = "button";

        button.setAttribute(
            "aria-expanded",
            "false"
        );

        const picture = node(

            "span",

            "",

            "notification-avatar rr-admin-notice-avatar"
        );

        const content = node(

            "div",

            "",

            "notification-content"
        );

        // 通知の種類と処分対象に応じてタイトルを変更
        const title =

            notice.type === "appeal_result"

                ? "異議申し立ての審査結果"

                : notice.appeal_status === "accepted"

                    ? (actionLabel(notice) || "処分") +
                      "（異議申し立て認容）"

                    : notice.type === "report_result"

                        ? "報告結果のお知らせ"

                        : actionLabel(notice) ||
                          "運営からのお知らせ";


        const description =

            notice.type === "appeal_result"

                ? APPEAL_LABELS[notice.appeal_status] +
                  "：詳細をご確認ください。"

                : notice.type === "report_result"

                    ? RESULT_LABELS[notice.report_status] ||
                      "報告の審査結果が届きました。"

                    : notice.moderation_reason ||
                      "詳細をご確認ください。";


        const expand = node(

            "span",

            "詳細を確認 ▾",

            "rr-notice-expand"
        );

        content.append(

            node(

                "strong",

                title,

                "notification-type"
            ),

            node(

                "span",

                "運営",

                "notification-actor"
            ),

            node(

                "span",

                description,

                "notification-title"
            ),

            node("time", date(notice.created_at)),

            expand
        );

        button.append(picture, content);

        const panel = createDetail(notice);

        appendAppeal(
            panel,
            notice,
            request
        );

        panel.id =
            "rr-notice-detail-" + notice.id;

        button.setAttribute(

            "aria-controls",

            panel.id
        );

        if (notice.read_at === null) {

            button.classList.add("is-unread");
        }

        button.addEventListener("click", async () => {

            const open = panel.hidden;

            panel.hidden = !open;

            button.setAttribute(

                "aria-expanded",

                String(open)
            );

            expand.textContent =

                open

                    ? "詳細を閉じる ▴"

                    : "詳細を確認 ▾";

            if (open) {

                await markRead(notice, button);
            }
        });

        item.append(button, panel);

        return item;
    }


    function validateNotice(notice) {

        if (
            !notice ||
            !integer(notice.id) ||
            !integer(notice.created_at)
        ) return false;

        if (

            notice.type === "comment_reply" ||

            notice.type === "article_comment"
        ) {

            return integer(notice.article_id) &&

                integer(notice.comment_id);
        }

        if (notice.type === "article_like") {

            return integer(notice.article_id);
        }

        if (notice.type === "follow") {

            return integer(notice.actor_id) &&

                typeof notice.actor === "string" &&

                !!notice.actor;
        }

        if (notice.type === "report_result") {

            return integer(notice.report_id);
        }

        if (
            notice.type === "moderation_action" ||

            notice.type === "appeal_result"
        ) {

            return integer(
                notice.moderation_action_id
            );
        }

        return false;
    }


    async function loadNotifications(reset) {

        if (
            busy ||
            !integer(currentUserId)
        ) return;

        busy = true;

        const generation = currentGeneration;

        const version = ++listVersion;

        ++countVersion;

        if (reset) {

            before = null;

            list.replaceChildren();
        }

        showStatus(
            "通知を読み込んでいます…"
        );

        more.hidden = true;

        more.disabled = true;

        try {

            let path = "/api/notifications/list";

            if (before !== null) {

                path += "?before=" + before;
            }

            const data = await request(path);

            if (
                generation !== currentGeneration ||
                version !== listVersion
            ) return;

            if (

                !Array.isArray(data.notifications) ||

                !Number.isSafeInteger(data.unread_count) ||

                data.unread_count < 0 ||

                (
                    data.has_more &&
                    !integer(data.next_before)
                )
            ) {

                throw new Error("invalid_response");
            }

            for (const notice of data.notifications) {

                // 未知の種類が存在しても
                // 通知一覧全体を停止させない
                if (!validateNotice(notice)) {

                    continue;
                }

                const management =

                    notice.type === "report_result" ||

                    notice.type === "moderation_action" ||

                    notice.type === "appeal_result";

                list.append(

                    management

                        ? createModerationNotice(notice)

                        : createCommentNotice(notice)
                );
            }

            before = data.next_before;

            lastCountSyncAt = Date.now();
            showCount(data.unread_count);

            more.hidden = data.has_more !== true;

            more.textContent = "さらに表示";

            showStatus(

                list.children.length

                    ? ""

                    : "通知はありません。"
            );

        } catch {

            if (
                generation !== currentGeneration ||
                version !== listVersion
            ) return;

            showStatus(

                "通知を取得できませんでした。再試行してください。"
            );

            more.hidden = false;

            more.textContent = "再試行";

        } finally {

            if (
                generation === currentGeneration &&
                version === listVersion
            ) {

                busy = false;

                more.disabled = false;
            }
        }
    }



menu.addEventListener(
    "rr-notification-refresh",
    event => {

        const count = event.detail?.unread_count;

        if (
            Number.isSafeInteger(count) &&
            count >= 0 &&
            integer(currentUserId) &&
            !menu.hidden &&
            !busy &&
            !countBusy
        ) {
            ++countVersion;
            lastCountSyncAt = Date.now();
            showCount(count);
            return;
        }

        refreshCount();
    }
);


    menu.addEventListener("toggle", () => {

        if (menu.open && !menu.hidden) {

            loadNotifications(true);
        }
    });

    more.addEventListener("click", () => {

        loadNotifications(false);
    });

    // 他のタブなどから戻ってきた場合にも
    // 未読件数を更新する

// 通知を取得したばかりの場合は重複通信しない。
function refreshWhenDue(interval = 60000) {

    if (
        !document.hidden &&
        Date.now() - lastCountSyncAt >= interval
    ) {
        refreshCount();
    }
}

// 長時間操作していなかった人が戻った場合の更新
function registerActivity() {

    const now = Date.now();

    const wasIdle =
        now - lastActivityAt >= 180000;

    lastActivityAt = now;

    if (wasIdle) refreshWhenDue();
}

document.addEventListener(
    "pointerdown",
    registerActivity,
    { passive: true }
);

document.addEventListener(
    "keydown",
    registerActivity
);

document.addEventListener(
    "scroll",
    registerActivity,
    { passive: true, capture: true }
);

document.addEventListener("visibilitychange", () => {

    if (!document.hidden) {
        lastActivityAt = Date.now();
        refreshWhenDue();
    }
});

// 10秒ごとに更新の必要性だけを判定する。
// API通信自体は60秒または180秒間隔。
setInterval(() => {

    const idle =
        Date.now() - lastActivityAt >= 180000;

    refreshWhenDue(
        idle ? 180000 : 60000
    );

}, 10000);

}


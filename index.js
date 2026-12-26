/* =========================
   トースト通知
========================= */

// トースト通知を表示する
function showRRToast(message) {

    // 既存の通知があれば閉じる/* =========================
   トースト通知
========================= */

// トースト通知を表示する
function showRRToast(message) {

    // 既存の通知があれば閉じる
    const existing = document.querySelector(".rr-toast");

    if (existing) {
        existing.dispatchEvent(
            new Event("rr-toast-dismiss")
        );
    }

    // 通知要素を作成
    const toast = document.createElement("div");

    toast.className = "rr-toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");

    // 通知のHTML
    toast.innerHTML = `
        <svg
            class="rr-toast-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
        >
            <circle cx="12" cy="12" r="9"/>
            <path d="m8 12 3 3 5-6"/>
        </svg>

        <span class="rr-toast-message"></span>

        <button
            type="button"
            class="rr-toast-close"
            aria-label="通知を閉じる"
        ></button>
    `;

    document.body.appendChild(toast);

    // 通知の文章を安全に挿入
    toast.querySelector(".rr-toast-message")
        .textContent = message;

    let timer;
    let closed = false;

    // 通知を閉じる
    function closeToast(immediate = false) {

        // 二重実行を防止
        if (closed) return;

        closed = true;

        clearTimeout(timer);

        toast.classList.remove("is-visible");

        if (immediate) {
            toast.remove();
        } else {
            setTimeout(() => {
                toast.remove();
            }, 250);
        }
    }

    // 上部からスライド表示
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {

            if (closed) return;

            toast.classList.add("is-visible");

            // 4秒後に自動で閉じる
            timer = setTimeout(() => {
                closeToast();
            }, 4000);
        });
    });

    // ×ボタンで閉じる
    toast.querySelector(".rr-toast-close")
        .addEventListener("click", () => {
            closeToast();
        });

    // 新しい通知による置き換え
    toast.addEventListener("rr-toast-dismiss", () => {
        closeToast(true);
    });
}


// 再読み込み後の通知を復元する
function restoreRRToast() {
    try {

        // 保存された通知を取得
        const message = sessionStorage.getItem("rr-toast");

        // 通知が存在する場合
        if (message !== null) {

            // 繰り返し表示を防止
            sessionStorage.removeItem("rr-toast");

            // 通知を表示
            showRRToast(message);
        }

    } catch (error) {

        // 通知の不具合を他の機能に波及させない
        console.warn(
            "通知の復元に失敗しました",
            error
        );
    }
}


// ページの読み込み時に実行
if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        restoreRRToast,
        { once: true }
    );
} else {
    restoreRRToast();
}

async function loadSharedHeader() {

    const placeholder =
        document.querySelector("#site-header");

    if (!placeholder) {
        throw new Error("ヘッダーの設置場所がありません");
    }

    const response = await fetch(
        "/Re-Ratch-News/header.html"
    );

    if (!response.ok) {
        throw new Error("共通ヘッダーの取得に失敗しました");
    }

    const html = await response.text();

    const template =
        document.createElement("template");

    template.innerHTML = html;

    const header =
        template.content.querySelector("header");

    const loginModal =
        template.content.querySelector(".login-modal");

    const postModal =
        template.content.querySelector(".post-modal");

    if (!header || !loginModal || !postModal) {
        throw new Error("共通HTMLの構造が正しくありません");
    }

if (document.body.dataset.page === "archive") {
    header.querySelector(".header-search")?.remove();
}

if (!placeholder.isConnected) {
    return;
}

placeholder.replaceWith(header);

document.body.append(loginModal, postModal);

const deleteTemplate =
    template.content.querySelector(
        "#article-delete-template"
    );

if (deleteTemplate) {
    document.body.append(deleteTemplate);
}

const reportTemplate =
    template.content.querySelector("#report-template");

if (reportTemplate) {
    document.body.append(reportTemplate);
}
   

}

let RR_REPORTS_ENABLED = false;

const RR_REPORT_PREVIEW =
    new URLSearchParams(location.search)
        .get("reportPreview") === "1";

const REPORT_OPTIONS = {

    comment: [
        ["harassment", "誹謗中傷・嫌がらせ"],
        ["inappropriate", "不適切な発言・表現"],
        ["discrimination", "差別的な発言"],
        ["privacy", "個人情報の公開・要求"],
        ["spam", "スパム・迷惑な宣伝"],
        ["misinformation", "虚偽情報・なりすまし"],
        ["dangerous_link", "危険・不適切なサイトへの誘導"],
        ["other", "その他"]
    ],

    article: [
        ["harassment", "誹謗中傷・晒し行為"],
        ["inappropriate", "不適切・差別的な内容"],
        ["privacy", "個人情報の公開・収集"],
        ["misinformation", "虚偽情報・誤解を招く内容"],
        ["copyright", "無断転載"],
        ["spam", "スパム・重複投稿"],
        ["insufficient_content", "記事としての内容不足"],
        ["dangerous_link", "不明瞭・危険な外部リンク"],
        ["category_mismatch", "カテゴリーの不一致"],
        ["other", "その他"]
    ],

    user: [
        ["impersonation", "なりすまし"],
        ["inappropriate_profile", "不適切なプロフィール"],
        ["harassment", "継続的な嫌がらせ・迷惑行為"],
        ["privacy", "個人情報の公開・収集"],
        ["spam", "スパム・不正な宣伝活動"],
        ["manipulation", "評価・ランキングの不正操作"],
        ["fraud", "詐欺・悪質な勧誘"],
        ["other", "その他"]
    ]
};

async function openRRReport(type, target, trigger, headerReady) {

    if (!RR_REPORTS_ENABLED && !RR_REPORT_PREVIEW) return;

    const options = REPORT_OPTIONS[type];

    if (!options || !target.id) return;

    if (!await headerReady) return;

    if (document.querySelector(".rr-report-modal[open]")) {
        return;
    }

    const source = document
        .querySelector("#report-template")
        ?.content.querySelector("dialog");

    if (!source) {
        console.error("報告モーダルのHTMLが存在しません");
        return;
    }

    const modal = source.cloneNode(true);
    const form = modal.querySelector("form");
    const q = selector => modal.querySelector(selector);

    const names = {
        comment: "コメント",
        article: "記事",
        user: "ユーザー"
    };

    q("h2").textContent = names[type] + "を報告";

    q("#report-description").textContent =
        "この" + names[type] +
        "を報告する理由を選択してください。";

    // 報告対象の表示

    q(".rr-report-name").textContent = target.name;
    q(".rr-report-meta").textContent = target.meta || "";

    const body = q(".rr-report-text");

    body.textContent = target.text || "";
    body.hidden = !target.text;

    const avatar = q(".rr-report-avatar");

    if (target.avatarId) {
        avatar.src = rrAvatarURL(target.avatarId);
        avatar.hidden = false;

        avatar.addEventListener("error", () => {
            avatar.hidden = true;
        });
    }

    // 報告理由のラジオボタンを作成

    const fieldset = q(".rr-report-reasons");

    for (const [value, label] of options) {

        const row = document.createElement("label");
        row.className = "rr-report-reason";

        const input = document.createElement("input");
        input.type = "radio";
        input.name = "reason";
        input.value = value;
        input.required = true;

        const text = document.createElement("span");
        text.textContent = label;

        row.append(input, text);
        fieldset.append(row);
    }

    // ユーザー報告のみ詳細を必須にする

    const detail = q("textarea");
    const guidance = q(".rr-report-guidance");

    if (type === "user") {

        detail.required = true;

        q(".rr-report-detail-label").textContent =
            "詳細（必須）";

        guidance.hidden = false;

        guidance.textContent =
            "個別の記事やコメントに問題がある場合は、" +
            "そのコンテンツを報告してください。";
    }

    const submit = q(".modal-primary");
    const status = q(".rr-report-status");

    let busy = false;

    function sync() {

        const reason = new FormData(form).get("reason");

        submit.disabled =
            busy ||
            !reason ||
            (type === "user" && !detail.value.trim());
    }

    form.addEventListener("input", sync);

    function close() {
        if (!busy) modal.close();
    }

    q(".modal-close").addEventListener("click", close);
    q(".rr-report-cancel").addEventListener("click", close);

    modal.addEventListener("cancel", event => {
        if (busy) event.preventDefault();
    });

    modal.addEventListener("close", () => {
        modal.remove();

        if (trigger?.isConnected) {
            trigger.focus();
        }
    });

    // 報告を送信

    form.addEventListener("submit", async event => {

        event.preventDefault();

        if (busy || submit.disabled) return;

        if (RR_REPORT_PREVIEW) {

            status.textContent =
                "UI確認用のため、報告は送信されません。";

            return;
        }

        const reason = new FormData(form).get("reason");

        busy = true;

        const controls = form.querySelectorAll(
            "button, input, textarea"
        );

        controls.forEach(el => el.disabled = true);

        status.textContent = "報告を送信しています…";

        try {

            const result = await rrRequest(
                "/api/reports/submit",
                {
                    target_type: type,
                    target_id: target.id,
                    reason,
                    detail: detail.value.trim()
                },
                rrToken
            );

            if (result.ok !== true) {
                throw new Error("report_failed");
            }

            modal.close();

            showRRToast("報告を受け付けました");

        } catch (error) {

            status.textContent = rrModerationUI?.reportError(error) ||
                "報告を送信できませんでした。再試行してください。";

        } finally {

            busy = false;

            controls.forEach(el => el.disabled = false);

            sync();
        }
    });

    if (RR_REPORT_PREVIEW) {
        status.textContent = "UI確認用・実際には送信されません。";
    }

    document.body.append(modal);
    modal.showModal();

    sync();
}



function setArticleImage(img, url, fallback) {

    // WebP画像のURLから作品IDを取得
    const match = typeof url === "string"
        ? url.match(/^\/Re-Ratch-News\/thumbnails\/(\d+)\.webp(?:[?#].*)?$/i)
        : null;

    let triedOriginal = false;

    img.onerror = function() {

        // WebPの読み込みに失敗した場合
        if (match && !triedOriginal) {

            triedOriginal = true;

            img.src =
                "https://cdn2.scratch.mit.edu/get_image/project/" +
                match[1] + "_480x360.png";

            return;
        }

        // 元画像も取得できなかった場合
        img.onerror = null;
        img.src = fallback;

    };

    img.src = url || fallback;
}

function setupCarousel(carousel) {

    const viewport = carousel.parentElement;
    const shell = viewport.parentElement;

    const next = shell.querySelector(".carousel-next");
    const prev = shell.querySelector(".carousel-prev");

    if (!carousel.firstElementChild) {
        prev.hidden = true;
        next.hidden = true;
        return;
    }

    // ライブラリの読み込みに失敗した場合
    if (typeof EmblaCarousel !== "function") {
        viewport.style.overflowX = "auto";
        viewport.style.touchAction = "auto";
        carousel.style.touchAction = "auto";
        prev.hidden = true;
        next.hidden = true;
        return;
    }

    const embla = EmblaCarousel(viewport, {
        align: "start",
        loop: false,
        slidesToScroll: "auto",
        containScroll: "trimSnaps",

        watchDrag: function(api) {
            return api.canScrollPrev() || api.canScrollNext();
        }
    });

    next.addEventListener("click", function() {
        embla.scrollNext();
    });

    prev.addEventListener("click", function() {
        embla.scrollPrev();
    });

    function updateArrows() {
        prev.hidden = !embla.canScrollPrev();
        next.hidden = !embla.canScrollNext();
    }

    embla.on("select", updateArrows);
    embla.on("reInit", updateArrows);

    updateArrows();
}


// コメントの返信構造を作る
function buildCommentTree(rows) {

    const byId = new Map();
    const roots = [];

    for (const row of rows) {
        byId.set(row.id, {
            ...row,
            replies: []
        });
    }

    for (const comment of byId.values()) {

        if (comment.parent_id === null) {
            roots.push(comment);
        } else {
            const parent = byId.get(comment.parent_id);

            if (parent) {
                parent.replies.push(comment);
            }
        }

    }

    return roots;
}


// 投稿日時を表示用の文章にする
function commentDate(time) {

    const minutes = Math.max(
        0,
        Math.floor((Date.now() - time) / 60000)
    );

    if (minutes === 0) return "たった今";

    if (minutes < 60) {
        return minutes + "分前";
    }

    if (minutes < 1440) {
        return Math.floor(minutes / 60) + "時間前";
    }

    return new Date(time).toLocaleDateString("ja-JP", {
        timeZone: "Asia/Tokyo"
    });

}


// エラー名を利用者向けの文章に変換
function commentError(error) {
    const restrictionText = rrModerationUI?.restrictionMessage(error);
    if (restrictionText) return restrictionText;


    const messages = {
        login_required:
            "ログインし直してください。",
        login_unavailable:"ログイン画面を開けませんでした。",
        reaction_unavailable:"機能は現在利用できません。",
        follow_target_not_found:"フォロー対象の会員が見つかりません。",
        self_follow:"自分自身はフォローできません。",
        state_conflict:"状態が変更されました。もう一度確認してください。",
        comment_unavailable:
            "コメント投稿機能は公開準備中です。",
        invalid_comment_body:
            "コメントは1～500文字で入力してください。",
        too_many_requests:
            "操作回数が上限に達しました。1分ほどお待ちください。",
        comment_target_unavailable:
            "この記事・返信先には投稿できません。",
        comment_not_found:
            "コメントが存在しないか、削除する権限がありません。",
        delete_modal_unavailable:
            "削除確認画面を取得できませんでした。"
    };

    return Object.hasOwn(messages, error.message)
        ? messages[error.message]
        : "処理結果を確認できませんでした。再読み込みしてください。";

}


// エラーを赤いトースト通知で表示
function showCommentError(error) {

    showRRToast(commentError(error));

    const toast = document.querySelector(".rr-toast");

    toast?.classList.add("rr-toast-error");

    toast?.querySelector(".rr-toast-icon path")
        ?.setAttribute("d", "M12 7v6m0 3h.01");

}


// 既存の記事削除モーダルをコメント用に再利用
async function openCommentDeleteModal(
    comment,
    focus,
    context
) {

    // ヘッダーのHTMLが読み込まれるまで待機
    await context.headerReady;

    if (
        context.isBusy() ||
        !focus.isConnected ||
        document.querySelector(".article-delete-modal")
    ) return;

    const source = document
        .querySelector("#article-delete-template")
        ?.content.querySelector("dialog");

    if (!source) {
        showCommentError(
            new Error("delete_modal_unavailable")
        );
        return;
    }

    const modal = source.cloneNode(true);

    // モーダルの内容をコメント用に変更
    modal.querySelector("h2").textContent =
        "コメントを削除しますか？";

    modal.querySelector(".article-delete-title")
        .textContent = comment.text;

    modal.querySelector(".modal-description")
        .textContent =
        "コメントの本文を削除します。他の利用者の返信は残ります。";

    const confirm = modal.querySelector(".modal-primary");
    const status = modal.querySelector(".article-delete-status");
    const buttons = modal.querySelectorAll("button");

    confirm.textContent = "削除する";

    let busy = false;

    confirm.addEventListener("click", async function() {

        if (busy || context.isBusy()) return;

        busy = true;

        buttons.forEach(b => b.disabled = true);
        status.textContent = "削除中…";

        try {

            await context.remove(comment.id);

            modal.close();
            showRRToast("コメントを削除しました");

        } catch (error) {

            busy = false;

            buttons.forEach(b => b.disabled = false);
            status.textContent = commentError(error);

        }

    });

    // 通信中のモーダル閉鎖を防止
    modal.addEventListener("cancel", event => {

        if (busy) event.preventDefault();

    });

    modal.querySelector("form")
        .addEventListener("submit", event => {

            if (busy) event.preventDefault();

        });

    modal.addEventListener("close", () => {

        modal.remove();

        if (focus.isConnected) focus.focus();

    }, { once: true });

    // モーダルの外側を押した場合に閉じる
    modal.addEventListener("click", event => {

        if (busy || event.target !== modal) return;

        const r = modal.getBoundingClientRect();

        if (
            event.clientX < r.left ||
            event.clientX > r.right ||
            event.clientY < r.top ||
            event.clientY > r.bottom
        ) {
            modal.close();
        }

    });

    document.body.append(modal);
    modal.showModal();

}


// 表示名と、必要に応じて変更できないScratchユーザー名を表示
function rrRenderAccountLabel(element, displayName, username) {
    const name = displayName || username || "";
    element.textContent = name;

    if (username && name !== username) {
        const handle = document.createElement("span");
        handle.className = "rr-scratch-handle";
        handle.textContent = " @" + username;
        element.append(handle);
    }
}


// コメント1件と、その返信を表示
function renderComment(
    comment,
    container,
    template,
    context,
    depth = 1
) {

    const item =
        template.content.firstElementChild.cloneNode(true);

   // コメントごとに固有のHTML上のIDを設定
   item.id = "comment-" + comment.id;

    // 公開中か・投稿者本人か確認
    const published = comment.status === "public";

    const owned =
        published &&
        context.viewer?.id === comment.author_id;

    const author = item.querySelector(".comment-author");
    const avatar = item.querySelector(".comment-avatar");

    const displayName = published
        ? (comment.author_display_name || comment.author || "")
        : "";

    rrRenderAccountLabel(
        author, displayName, published ? comment.author : null
    );

    if (published) {

        author.href =
            "/Re-Ratch-News/profile/profile.html?user=" +
            encodeURIComponent(comment.author) +
            "&mode=articles";

        // Scratchのプロフィール画像を表示
        const img = document.createElement("img");

        img.alt = "";
        img.loading = "lazy";

        img.addEventListener("error", () => {

            img.remove();
            avatar.classList.remove("has-avatar");

        });

        avatar.append(img);
        avatar.classList.add("has-avatar");

        img.src = rrAvatarURL(comment.author_id);

    } else {

        author.removeAttribute("href");

    }

    // 削除・非表示状態に応じた本文
    item.querySelector(".comment-text").textContent =
        published
            ? comment.text
            : comment.status === "hidden"
                ? "非表示のコメント"
                : "削除されたコメント";

    item.querySelector(".comment-date").textContent =
        commentDate(comment.created_at);

    // 記事投稿者のラベル
    item.querySelector(".comment-author-label").hidden =
        !published ||
        comment.author_id !== context.article.author_id;

    // 削除されたコメントの操作ボタンを非表示
    const toolbar = item.querySelector(".comment-toolbar");
    toolbar.hidden = !published;

    const likeButton=item.querySelector(".comment-like");
    const likeReady=published && Number.isSafeInteger(comment.like_count) &&
        comment.like_count>=0 && (context.viewer
            ? typeof comment.liked==="boolean" : comment.liked===null);
    likeButton.dataset.likeReady=String(likeReady);
    likeButton.disabled=!likeReady||context.isBusy();
    likeButton.setAttribute("aria-pressed",String(comment.liked===true));
    likeButton.setAttribute("aria-label",comment.liked===true?"コメントの高評価を解除":"コメントを高評価");
    likeButton.querySelector(".comment-like-count").textContent=
        Number.isSafeInteger(comment.like_count) ? comment.like_count.toLocaleString("ja-JP") : "—";
    likeButton.addEventListener("click",()=>context.toggleLike(comment.id,likeButton));

    const replyButton = item.querySelector(".comment-reply");
    const replyForm = item.querySelector(".comment-reply-form");
    const replyInput = item.querySelector(".comment-reply-input");
    const replySubmit = replyForm.querySelector(".comment-submit");

    // 投稿可能な会員で、返信の深さが上限未満か確認
    const canReply =
        published &&
        context.canPost &&
        Boolean(context.viewer) &&
        depth < 5;

    replyButton.hidden = !canReply;

    replyForm.hidden =
        !canReply ||
        !context.openReplies.has(comment.id);

    replyButton.setAttribute(
        "aria-expanded",
        String(!replyForm.hidden)
    );

    // 追加読み込み前の入力内容を復元
    replyInput.value =
        context.drafts.get(comment.id) || "";

    replyInput.placeholder =
        displayName + " への返信";

    replySubmit.disabled =
        !replyInput.value.trim();

    // 返信欄の開閉
    replyButton.addEventListener("click", () => {

        if (context.isBusy()) return;

        replyForm.hidden = !replyForm.hidden;

        replyButton.setAttribute(
            "aria-expanded",
            String(!replyForm.hidden)
        );

        if (replyForm.hidden) {

            context.openReplies.delete(comment.id);

        } else {

            context.openReplies.add(comment.id);
            replyInput.focus();

        }

    });

    // 入力内容を一時的に保持
    replyInput.addEventListener("input", () => {

        context.drafts.set(
            comment.id,
            replyInput.value
        );

        replySubmit.disabled =
            !replyInput.value.trim();

    });

    // 返信を投稿
    replySubmit.addEventListener("click", () => {

        context.publish(replyInput, comment.id);

    });

    const menu = item.querySelector(".comment-menu");
    const deleteButton = item.querySelector(".comment-delete");

    const reportButton = item.querySelector(".comment-report");

reportButton.hidden =
    !published || !context.viewer || owned;

reportButton.disabled =
    !RR_REPORTS_ENABLED && !RR_REPORT_PREVIEW;

reportButton.addEventListener("click", () => {

    menu.open = false;

    openRRReport(
        "comment",
        {
            id: comment.id,
            name: displayName,
            meta: "@" + comment.author + " / " + commentDate(comment.created_at),
            text: comment.text,
            avatarId: comment.author_id
        },
        menu.querySelector("summary"),
        context.headerReady
    );
});

    deleteButton.hidden = !owned;
    deleteButton.disabled = !owned;

    menu.hidden = !published || !context.viewer;

    item.querySelector(".comment-menu-target").textContent =
        displayName + " のコメント";

    // 本人の場合のみ削除ボタンを動作させる
    if (owned) {

        deleteButton.addEventListener("click", () => {

            menu.open = false;

            openCommentDeleteModal(
                comment,
                menu.querySelector("summary"),
                context
            ).catch(showCommentError);

        });

    }

    // コメントを画面に追加
    container.append(item);

    // 返信も同じ関数で表示
    const replies = item.querySelector(".comment-replies");

    for (const reply of comment.replies) {

        renderComment(
            reply,
            replies,
            template,
            context,
            depth + 1
        );

    }

    // 親コメントだけに返信一覧の開閉ボタンを設置
    if (depth === 1 && comment.replies.length > 0) {

        const toggle =
            item.querySelector(".comment-thread-toggle");

        function countReplies(node) {

            return node.replies.reduce(
                (total, reply) =>
                    total + 1 + countReplies(reply),
                0
            );

        }

        const count = countReplies(comment);

        replies.id = "replies-" + comment.id;

        toggle.hidden = false;

        toggle.setAttribute("aria-controls", replies.id);

        function showThread(expanded) {

            replies.hidden = !expanded;

            item.classList.toggle(
                "is-thread-collapsed",
                !expanded
            );

            toggle.setAttribute(
                "aria-expanded",
                String(expanded)
            );

            toggle.textContent = expanded
                ? "返信を閉じる"
                : count + "件の返信を表示";

        }

        showThread(
            context.expandedThreads.has(comment.id)
        );

        toggle.addEventListener("click", function() {

            const expanded = replies.hidden;

            if (expanded) {

                context.expandedThreads.add(comment.id);

            } else {

                context.expandedThreads.delete(comment.id);

            }

            showThread(expanded);

        });

    }

}


// 記事詳細のコメント欄を初期化
async function initArticleComments(article, headerReady) {

    const section = document.querySelector(".detail-comments");
    const list = section.querySelector(".comment-list");
    const template = section.querySelector("#comment-template");
    const heading = section.querySelector("h2");
    const input = section.querySelector(".comment-input");
    const submit = section.querySelector(".comment-submit");
    const status = section.querySelector(".comment-status");
    const more = section.querySelector(".comment-more");

    // 現在のログイン情報
    const viewer = await getCurrentUser();

    // 取得済みコメントと入力途中の情報
    const rows = new Map();
    const drafts = new Map();
    const openReplies = new Set();
const expandedThreads = new Set();

let targetComment = Number(
    new URLSearchParams(location.search).get("comment")
);

// 指定したコメントが属する親スレッドを開く
function expandThread(commentId) {

    let row = rows.get(commentId);

    for (let i = 0; row && i < 5; i++) {

        if (row.parent_id === null) {

            expandedThreads.add(row.id);
            return;

        }

        row = rows.get(row.parent_id);

    }

}

    let after = 0;
    let hasMore = true;
    let canPost = false;
    let busy = false;


    // ボタンや入力欄の利用可否を設定
    function syncControls() {

        const allowed =
            Boolean(viewer) &&
            canPost &&
            !busy;

        input.disabled = !allowed;

        submit.disabled =
            !allowed || !input.value.trim();

        more.disabled = busy;
        syncLikeControls();

        section.querySelectorAll(".comment-reply-form")
            .forEach(form => {

                const field =
                    form.querySelector(".comment-reply-input");

                field.disabled = !allowed;

                form.querySelector(".comment-submit").disabled =
                    !allowed || !field.value.trim();

            });

        section.querySelectorAll(".comment-delete")
            .forEach(button => {

                button.disabled = busy || button.hidden;

            });

    }


    function syncLikeControls(){
        section.querySelectorAll(".comment-like").forEach(button=>{
            button.disabled=busy||button.dataset.likeReady!=="true";
        });
    }

    // 取得済みのコメントを画面へ反映
    function render() {

        const ordered = [...rows.values()]
            .sort((a, b) => a.id - b.id);

        const count = ordered
            .filter(c => c.status === "public").length;

        heading.textContent =
            count +
            (hasMore ? "件以上のコメント" : "件のコメント");

            if (Number.isSafeInteger(targetComment) && targetComment > 0) {

                expandThread(targetComment);

            }

            list.replaceChildren();

            const context = {
            article,
            viewer,
            canPost,
            drafts,
            openReplies,
            expandedThreads,
            headerReady,
            publish,
            remove,
            toggleLike,
            isBusy: () => busy
        };

        for (const comment of buildCommentTree(ordered)) {

            renderComment(
                comment,
                list,
                template,
                context
            );

        }

        status.textContent = !canPost
            ? "現在はコメント投稿機能の公開準備中です。"
            : !viewer
                ? "コメントの投稿にはログインが必要です。"
                : "";

        more.hidden = !hasMore;
        more.textContent = "さらに表示";

        syncControls();

    }


    // 次の50件を取得
    async function loadMore() {

        if (busy || !hasMore) return;

        busy = true;
        syncControls();

        status.textContent =
            "コメントを読み込んでいます…";

        try {

            const data = await rrRequest(
                "/api/comments/list?article_id=" +
                article.id +
                "&after=" + after,
                undefined,
                rrToken
            );

            if (!Array.isArray(data.comments)) {
                throw new Error("invalid_response");
            }

            // 取得済みの情報に追加
            for (const comment of data.comments) {

                rows.set(comment.id, comment);

            }

            after = data.next_after;
            hasMore = data.has_more === true;
            canPost = data.can_post === true;

            render();

         // 通知から開いた場合は対象コメントへ移動
if (
    Number.isSafeInteger(targetComment) &&
    targetComment > 0
) {

    const target = document.getElementById(
        "comment-" + targetComment
    );

    if (target) {

        target.classList.add("notification-comment-target");

        target.scrollIntoView({ block: "center" });

        // 同じ移動を繰り返さない
        targetComment = 0;

    } else if (hasMore) {

        status.textContent =
            "通知のコメントを探すには「さらに表示」を押してください。";

    } else {

        status.textContent =
            "通知のコメントは見つかりませんでした。";

        targetComment = 0;

    }
}

        } catch (error) {

            status.textContent =
                "コメントの取得に失敗しました。再試行してください。";

            more.hidden = false;
            more.textContent = "再試行";

        } finally {

            busy = false;
            syncControls();

        }

    }


    // 通常投稿・返信に共通する処理
    async function publish(field, parentId = null) {

        if (busy || !viewer || !canPost) return;

        const body = field.value.trim();

        if (!body || Array.from(body).length > 500) {

            showCommentError(
                new Error("invalid_comment_body")
            );

            return;

        }

        busy = true;
        syncControls();

        try {

            const result = await rrRequest(
                "/api/comments/submit",
                {
                    article_id: article.id,
                    parent_id: parentId,
                    body
                },
                rrToken
            );

            if (!Number.isSafeInteger(result.id)) {
                throw new Error("invalid_response");
            }

            // D1への保存成功後に画面上の情報へ追加
            rows.set(result.id, {
                id: result.id,
                parent_id: parentId,
                author_id: viewer.id,
                author: result.author || viewer.username,
                author_display_name: result.author_display_name ||
                    viewer.display_name || viewer.username,
                text: body,
                created_at: result.created_at ?? Date.now(),
                status: "public",
                like_count: 0,
                liked: false
            });

            field.value = "";

            drafts.delete(parentId);
            openReplies.delete(parentId);

            if (parentId !== null) {

                expandThread(parentId);
   
            }

            render();

            showRRToast(
                parentId === null
                    ? "コメントを投稿しました"
                    : "返信しました"
            );

        } catch (error) {

            showCommentError(error);

        } finally {

            busy = false;
            syncControls();

        }

    }


    // 高評価の登録・解除。成功後、該当ボタンだけ更新する。
    async function toggleLike(id,button){
        const row=rows.get(id);
        if(busy||!row||row.status!=="public"||button.dataset.likeReady!=="true")return;
        busy=true;syncControls();
        const apply=data=>{
            if(data?.comment_id!==id||typeof data.liked!=="boolean"||
                !Number.isSafeInteger(data.like_count)||data.like_count<0)
                throw Error("invalid_response");
            rows.set(id,{...row,liked:data.liked,like_count:data.like_count});
            button.setAttribute("aria-pressed",String(data.liked));
            button.setAttribute("aria-label",data.liked?"コメントの高評価を解除":"コメントを高評価");
            button.querySelector(".comment-like-count").textContent=data.like_count.toLocaleString("ja-JP");
        };
        try{
            if(!viewer){
                await headerReady;
                const login=document.querySelector(".login-button");
                if(!login)throw Error("login_unavailable");
                login.click();
                return;
            }
            const data=await rrRequest("/api/comments/like",
                {comment_id:id,active:!row.liked},rrToken);
            apply(data);
        }catch(error){
            if(error.data?.state){
                try{apply(error.data.state);}catch{}
            }
            showCommentError(error);
        }finally{
            busy=false;syncControls();
        }
    }

    // 削除APIの結果を画面に反映
    async function remove(id) {

        if (busy) throw new Error("busy");

        busy = true;
        syncControls();

        try {

            const result = await rrRequest(
                "/api/comments/delete",
                {
                    comment_id: id
                },
                rrToken
            );

            if (
                typeof result.retained !== "boolean" ||
                !Array.isArray(result.removed_ids)
            ) {
                throw new Error("invalid_response");
            }

            if (result.retained) {

                // 返信があるため本文だけ削除
                const old = rows.get(id);

                rows.set(id, {
                    ...old,
                    author: null,
                    author_display_name: null,
                    author_id: null,
                    text: "",
                    status: "deleted"
                });

            } else {

                // 完全に削除されたコメントを除去
                rows.delete(id);

            }

            // 完全削除されたコメントを画面上から除去
            for (const removedId of result.removed_ids) {

               rows.delete(removedId);
               drafts.delete(removedId);
               openReplies.delete(removedId);

            }

            drafts.delete(id);
            openReplies.delete(id);

            render();

        } finally {

            busy = false;
            syncControls();

        }

    }


    // 各ボタンを動作させる
    input.addEventListener("input", syncControls);

    submit.addEventListener("click", () => publish(input));

    more.addEventListener("click", loadMore);

    // 最初の50件を取得
    await loadMore();

}

document.addEventListener("click", function(event) {

    document.querySelectorAll(".comment-menu[open]")
        .forEach(function(menu) {

            if (!menu.contains(event.target)) {
                menu.open = false;
            }

        });

});

// 記事の高評価・保存機能を初期化する
function initArticleReactions(
    article,
    initialReactions,
    headerReady
) {

    // 記事上下にある全てのボタンを取得
    const likeButtons = document.querySelectorAll(
        ".detail-like"
    );

    const saveButtons = document.querySelectorAll(
        ".detail-save"
    );

    if (!likeButtons.length || !saveButtons.length) return;

    // APIの返却データが正常か確認
    function isValidState(value) {

        return value != null &&
            Number.isSafeInteger(value.like_count) &&
            value.like_count >= 0 &&
            (
                (
                    typeof value.liked === "boolean" &&
                    typeof value.saved === "boolean"
                ) ||
                (
                    value.liked === null &&
                    value.saved === null
                )
            );
    }

    // 上下のボタンが共有する操作状態
    let state = isValidState(initialReactions)
        ? initialReactions
        : null;

    // 通信中の連続操作を防止する
    let busy = false;

    // 全てのボタンへ現在の状態を反映
    function render() {

        likeButtons.forEach(button => {

            button.setAttribute(
                "aria-pressed",
                String(state?.liked === true)
            );

            const count = button.querySelector(
                ".detail-like-count"
            );

            if (count) {
                count.textContent = state
                    ? state.like_count.toLocaleString("ja-JP")
                    : "—";
            }

            button.disabled = busy || state === null;
        });

        saveButtons.forEach(button => {

            button.setAttribute(
                "aria-pressed",
                String(state?.saved === true)
            );

            const label = button.querySelector(
                ".detail-save-label"
            );

            if (label) {
                label.textContent = state?.saved
                    ? "保存済み"
                    : "記事を保存";
            }

            button.disabled = busy || state === null;
        });
    }

    // 以前のエラーメッセージを消去
    function clearMessages() {

        document.querySelectorAll(".detail-reaction-status")
            .forEach(element => {
                element.textContent = "";
                element.hidden = true;
            });
    }

    // 操作したボタンの近くにメッセージを表示
    function showMessage(button, message) {

        clearMessages();

        const element = button
            .closest(".detail-actions")
            ?.querySelector(".detail-reaction-status");

        if (element) {
            element.hidden = false;
            element.textContent = message;
        }
    }

    // 高評価・保存の登録または解除
    async function changeState(kind, button) {

        if (busy || state === null) return;

        clearMessages();

        busy = true;
        render();

        // 現在とは逆の状態をリクエストする
        const desired = state[kind] === false;

        let attempted = false;

        try {

            // 未ログインなら既存のログイン画面を開く
            if (state[kind] === null) {

                const ready = await headerReady;

                const loginButton = document.querySelector(
                    ".login-button"
                );

                if (!ready || !loginButton) {
                    throw new Error("login_unavailable");
                }

                loginButton.click();

                return;
            }

            // 操作に対応したAPIを選択
            const path = kind === "liked"
                ? "/api/articles/like"
                : "/api/articles/save";

            attempted = true;

            // Workersへ操作内容を送信
            const result = await rrRequest(
                path,
                {
                    article_id: article.id,
                    active: desired
                },
                rrToken
            );

            // 対象記事と返却データを確認
            if (
                result.article_id !== article.id ||
                !isValidState(result.reactions) ||
                result.reactions[kind] !== desired
            ) {
                throw new Error("invalid_response");
            }

            // D1から返された状態を正とする
            state = result.reactions;

        } catch (error) {

            // ログイン画面の読み込み失敗
            if (!attempted) {

                showMessage(
                    button,
                    "ログイン画面を開けませんでした。"
                );

            // セッションが失効した場合
            } else if (error.message === "login_required") {

                state = {
                    ...state,
                    liked: null,
                    saved: null
                };

                rrSaveSession(null, null);

                if (await headerReady) {
                    rrRenderHeader(null);
                }

                showMessage(
                    button,
                    "再度ログインしてください。"
                );

            } else if (error.message === "too_many_requests") {

                showMessage(
                    button,
                    "操作が多すぎます。しばらくしてから再試行してください。"
                );

            } else if (error.message === "posting_restricted") {

                showMessage(
                    button,
                    "現在、高評価の操作が制限されています。"
                );

            } else if (error.message === "article_not_found") {

                state = null;

                showMessage(
                    button,
                    "この記事は現在公開されていません。"
                );

            } else if (
                error.message === "state_conflict" &&
                isValidState(error.data?.reactions)
            ) {

                // APIが返した現在の状態へ修正
                state = error.data.reactions;

                showMessage(
                    button,
                    "操作できませんでした。もう一度お試しください。"
                );

            } else {

                // 通信失敗でもD1への登録が完了している
                // 可能性があるため、現在の状態を再取得
                try {

                    const fresh = await rrRequest(
                        "/api/articles/detail?id=" +
                        encodeURIComponent(article.id),
                        undefined,
                        rrToken
                    );

                    if (!isValidState(fresh.reactions)) {
                        throw new Error("invalid_response");
                    }

                    state = fresh.reactions;

                    if (state[kind] !== desired) {
                        showMessage(
                            button,
                            "操作に失敗しました。もう一度お試しください。"
                        );
                    }

                } catch {

                    // 状態が不明なまま操作を続けさせない
                    state = null;

                    showMessage(
                        button,
                        "現在の状態を確認できません。ページを再読み込みしてください。"
                    );
                }
            }

        } finally {

            // 成功・失敗にかかわらず通信中の状態を解除
            busy = false;

            render();
        }
    }

    // 高評価ボタンにクリック処理を設定
    likeButtons.forEach(button => {

        button.addEventListener("click", () => {

            changeState("liked", button);

        });
    });

    // 保存ボタンにクリック処理を設定
    saveButtons.forEach(button => {

        button.addEventListener("click", () => {

            changeState("saved", button);

        });
    });

    // ページ読み込み時の状態を反映
    render();

    if (state === null) {

        showMessage(
            likeButtons[0],
            "高評価・保存情報を取得できませんでした。"
        );
    }
}


async function getArticles(headerReady) {

    if (document.body.dataset.page === "tutorial") {
        return;
    }

if (document.body.dataset.page === "profile") {

    await initProfilePage(headerReady);

    return;
}

    if (document.body.dataset.page === "detail") {

        const params = new URLSearchParams(location.search);
        const articleId = params.get("id");

        // 記事取得APIの応答を格納する
let data;

try {

    // 指定IDの記事をWorkersから取得する
   data = await rrRequest(
    "/api/articles/detail?id=" +
    encodeURIComponent(articleId),
    undefined,
    rrToken
);

} catch (error) {

    // 取得できない場合は理由を表示して終了する
    document.querySelector("main").textContent =
        error.message === "article_not_found"
        ? "この記事は存在しないか、公開されていません。"
        : "記事を取得できませんでした。再読み込みしてください。";

    return;
}

// APIが返した記事情報を取り出す
const foundArticle = data.article;

// 高評価・保存機能を開始
initArticleReactions(
    foundArticle,
    data.reactions,
    headerReady
);

        const seriesName = foundArticle.series_name;

        if (seriesName) {

         const seriesElement = document.querySelector(".detail-series");

         const seriesLink = document.querySelector(".detail-series-link");

         seriesLink.textContent = seriesName;

         seriesLink.href = "../series/series.html?name=" +
         encodeURIComponent(seriesName);

         seriesElement.hidden = false;

         }
        
        document.title = foundArticle.title + " | Re:Ratch News";

        console.log(foundArticle);

        const detailTitle = document.querySelector(".detail-title");
        detailTitle.textContent = foundArticle.title;

        const imageElement = document.querySelector(".detail-image");
        setArticleImage(imageElement, foundArticle.image, "../kari.png");

        const embedElement = document.querySelector(".detail-embed");

        if (foundArticle.body.startsWith("[RERATCH-EMBED]")) {

          imageElement.hidden = true;

          embedElement.src = "https://turbowarp.org/" + foundArticle.id + "/embed";
  
          embedElement.hidden = false;
 
        }

        const detailBody = document.querySelector(".detail-body");
            
        const md = window.markdownit({
           html: false,
           linkify: false,
           breaks: true
        });

　　　　　md.disable("image");

　　　　　detailBody.innerHTML = md.render(
          foundArticle.body.replaceAll("[RERATCH-EMBED]", "")
　　　　　);

        const detailcredits = document.querySelector(".detail-credits");
        detailcredits.innerHTML = md.render(
          foundArticle.credits.replace(/\[SERIES:\s*([^\]]+)\]/g, "")
        );

const metaElement = document.querySelector(".detail-meta");

const sharedDate = new Date(foundArticle.published_at)
    .toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });

metaElement.textContent = sharedDate + " 公開";


const authorProfileURL =
    "/Re-Ratch-News/profile/profile.html?user=" +
    encodeURIComponent(foundArticle.author) +
    "&mode=articles";

document.querySelectorAll(".detail-author-name")
    .forEach(function(name) {

        rrRenderAccountLabel(
            name, foundArticle.author_display_name, foundArticle.author
        );

    });

document.querySelectorAll(".detail-author, .detail-profile-more")
    .forEach(function(link) {

        link.href = authorProfileURL;

    });

// 記事の投稿者本人か確認
getCurrentUser().then(function(viewer) {

    // ユーザー名ではなく不変のScratch IDを比較
    const isOwner =
        viewer !== null &&
        viewer.id === foundArticle.author_id;

    document.querySelector(".detail-owner-actions")
        .hidden = !isOwner;

    if (isOwner) {
      bindArticleManagement(
          foundArticle,
          document.querySelector(".detail-update"),
          document.querySelector(".detail-delete"),
          null,
          authorProfileURL,
          headerReady
      );
    }

    // 記事の報告機能
    const reportButton = document.querySelector(".detail-report");
    if (reportButton) {
        reportButton.hidden = !viewer || isOwner;
        reportButton.disabled = !RR_REPORTS_ENABLED && !RR_REPORT_PREVIEW;
        if (viewer && !isOwner) {
            reportButton.addEventListener("click", () => {
                openRRReport("article", {
                    id: foundArticle.id,
                    name: foundArticle.title,
                    meta: foundArticle.author,
                    avatarId: foundArticle.author_id
                }, reportButton, headerReady);
            });
        }
    }

    initRRFollow(foundArticle.author_id,viewer,
        document.querySelectorAll(".detail-follow"),headerReady);
});
       
// 記事と一緒に取得した投稿者情報を表示（追加のプロフィールAPI通信は不要）
if (Number.isSafeInteger(foundArticle.author_id) && foundArticle.author_id > 0) {
    document.querySelectorAll(".detail-author-icon")
        .forEach(function(avatar) {

            const image = document.createElement("img");

            image.alt = "投稿者のプロフィール画像";

            image.onload = function() {
                avatar.replaceChildren(image);
                avatar.classList.add("has-avatar");
            };

            image.src = rrAvatarURL(foundArticle.author_id);

        });
}

const authorBio = document.querySelector(".detail-author-bio");

if (authorBio) {
    authorBio.textContent = foundArticle.author_bio || "";
    authorBio.hidden = !authorBio.textContent;
}

// Workersが取得した関連記事を既存カードに反映する
const relatedArticles = data.related;
const relatedSection = document.querySelector(".detail-related");
const relatedGrid = relatedSection.querySelector(".detail-related-grid");
const sampleRelatedCard = relatedGrid.querySelector(".detail-related-card");

relatedGrid.replaceChildren();

relatedArticles.forEach(function(article) {
    const card = sampleRelatedCard.cloneNode(true);
    card.href = "article.html?id=" + encodeURIComponent(article.id);
    setArticleImage(card.querySelector("img"), article.image, "../kari.png");
    card.querySelector("h3").textContent = article.title;
    card.querySelector("p").textContent = new Date(article.published_at)
        .toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });
    relatedGrid.append(card);
});

relatedSection.hidden = relatedArticles.length === 0;


        const copyButton = document.querySelector(".detail-copy");

copyButton.addEventListener("click", async function() {

    const url = new URL(location.pathname, RR_PROD_ORIGIN);
    url.searchParams.set("id", foundArticle.id);

    try {
        await navigator.clipboard.writeText(url.href);
        copyButton.textContent = "コピーしました";
    } catch {
        copyButton.textContent = "コピーに失敗しました";
    }

    setTimeout(function() {
        copyButton.textContent = "リンクをコピー";
    }, 1500);

});

        const linkElement = document.querySelector(".detail-original");
        linkElement.href = "https://scratch.mit.edu/projects/" + foundArticle.id;

// 実際のコメント機能を開始
await initArticleComments(foundArticle, headerReady);
    
        return;
    }

    if (document.body.dataset.page === "archive" ||
        document.body.dataset.page === "series") {

        const isSeriesPage = document.body.dataset.page === "series";
        const archiveList = document.querySelector(".archive-list");
        const sampleCard = archiveList.querySelector(".archive-card");

        // 通信状態と追加読み込み用のボタン
        const message = document.createElement("p");
        message.setAttribute("role", "status");
        message.hidden = true;

        const moreButton = document.createElement("button");
        moreButton.type = "button";
        moreButton.className = "article-more";
        moreButton.textContent = "もっと見る";
        moreButton.hidden = true;

        archiveList.after(message, moreButton);

        function showMessage(text) {
            message.textContent = text;
            message.hidden = !text;
        }

        // 記事カードを生成して、現在の一覧の末尾に追加する
        function showArchive(items) {
            const fragment = document.createDocumentFragment();
            for (const item of items) {
                const card = sampleCard.cloneNode(true);
                card.querySelector(".archive-title").textContent = item.title;
                setArticleImage(card.querySelector("img"), item.image, "../kari.png");
                const date = new Date(item.published_at).toLocaleDateString(
                    "ja-JP", { timeZone: "Asia/Tokyo" }
                );
                card.querySelector(".archive-date").textContent = date + " / " + (item.author_display_name || item.author);
                card.querySelector(".archive-desc").textContent =
                    (item.body_preview ?? "").replaceAll("[RERATCH-EMBED]", "").trim().slice(0, 30) + "…";
                card.href = "../article/article.html?id=" + encodeURIComponent(item.id);
                fragment.append(card);
            }
            archiveList.append(fragment);
        }

        // 既存と同じシリーズカードを生成する
        function showSeries(items) {
            const fragment = document.createDocumentFragment();
            for (const item of items) {
                const card = sampleCard.cloneNode(true);
                card.classList.add("series-card");
                card.querySelector(".archive-title").textContent = item.name;
                setArticleImage(card.querySelector("img"), item.image, "../kari.png");
                const count = card.querySelector(".archive-desc");
                count.textContent = item.count + "件の記事";
                const thumbnail = card.querySelector("img");
                const thumbnailContainer = document.createElement("div");
                thumbnailContainer.classList.add("series-thumbnail");
                thumbnail.before(thumbnailContainer);
                thumbnailContainer.append(thumbnail, count);
                card.querySelector(".archive-date").textContent = "";
                card.href = "../series/series.html?name=" + encodeURIComponent(item.name);
                fragment.append(card);
            }
            archiveList.append(fragment);
        }

        const seriesOverview = document.querySelector(".series-overview");
        const seriesCover = document.querySelector(".series-cover");
        let currentCover;

        if (isSeriesPage) {
            seriesCover.addEventListener("load", function() {
                seriesOverview.style.setProperty(
                    "--series-background", 'url("' + seriesCover.src + '")'
                );
            });
        }

        function showSeriesInfo(info) {
            document.querySelector(".series-title").textContent = info.name;
            document.querySelector(".series-count").textContent = "全" + info.count + "件の記事";
            if (currentCover !== info.image) {
                currentCover = info.image;
                setArticleImage(seriesCover, info.image, "../kari.png");
            }
            seriesOverview.hidden = false;
            document.title = info.name + " | Re:Ratch News";
        }

        // 一覧切り替え後に古い通信結果を描画しないための番号
        let generation = 0;
        let currentView;
        let nextOffset = 0;
        let hasMore = false;
        let loading = false;

        function startView(kind, path) {
            generation++;
            currentView = { kind, path };
            nextOffset = 0;
            hasMore = true;
            loading = false;
            archiveList.replaceChildren();
            archiveList.classList.toggle("series-grid", kind === "series-list");
            moreButton.hidden = true;
            return loadPage();
        }

        async function loadPage() {
            if (loading || !hasMore) return;

            const myGeneration = generation;
            const { kind, path } = currentView;
            const offset = nextOffset;
            loading = true;
            moreButton.disabled = true;
            archiveList.setAttribute("aria-busy", "true");
            showMessage("読み込み中…");

            try {
                // 人気記事は選定済みの一覧。それ以外は20件単位で通信する。
                const url = kind === "popular"
                    ? path
                    : path + (path.includes("?") ? "&" : "?") + "offset=" + offset;
                const data = await rrRequest(url);

                // 別のタブ・検索・並び替えに移動済みなら描画しない
                if (myGeneration !== generation) return;

                const items = kind === "series-list" ? data.series : data.articles;
                if (!Array.isArray(items) ||
                    (kind !== "popular" && typeof data.has_more !== "boolean")) {
                    throw new Error("invalid_response");
                }

                if (kind === "series-detail") {
                    if (!data.series) throw new Error("invalid_response");
                    showSeriesInfo(data.series);
                }

                if (kind === "series-list") {
                    showSeries(items);
                } else {
                    showArchive(items);
                }

                // 実際に取得できた件数だけ、次の取得位置を進める
                nextOffset = offset + items.length;
                hasMore = kind !== "popular" && data.has_more && items.length > 0;
                moreButton.hidden = !hasMore;
                moreButton.textContent = "もっと見る";

                if (nextOffset === 0) {
                    showMessage(kind === "search"
                        ? "残念ながらそのワードの記事は見つかりませんでした"
                        : kind === "series-list"
                            ? "公開シリーズはありません"
                            : "表示できる記事はありません");
                } else {
                    showMessage("");
                }
            } catch (error) {
                if (myGeneration !== generation) return;

                if (kind === "series-detail" && error.message === "series_not_found") {
                    archiveList.replaceChildren();
                    seriesOverview.hidden = true;
                    showMessage("シリーズが見つかりません。");
                    hasMore = false;
                    moreButton.hidden = true;
                } else if (kind === "search" && error.message === "invalid_search") {
                    showMessage("検索キーワードは200文字・10語以内で入力してください。");
                    hasMore = false;
                    moreButton.hidden = true;
                } else {
                    showMessage("読み込みに失敗しました。再試行してください。");
                    moreButton.textContent = "再試行";
                    moreButton.hidden = false;
                }
            } finally {
                // 古い通信の終了処理でも、新しい通信の状態を変更しない
                if (myGeneration === generation) {
                    loading = false;
                    moreButton.disabled = false;
                    archiveList.setAttribute("aria-busy", "false");
                }
            }
        }

        moreButton.addEventListener("click", loadPage);

        if (isSeriesPage) {
            const seriesName = new URLSearchParams(location.search).get("name");
            const seriesSort = document.querySelector(".series-sort");

            if (!seriesName) {
                archiveList.replaceChildren();
                showMessage("シリーズが見つかりません。");
                return;
            }

            function sortSeries() {
                const sort = seriesSort.value === "old" ? "old" : "new";
                return startView("series-detail",
                    "/api/articles/series/detail?name=" + encodeURIComponent(seriesName) +
                    "&sort=" + sort
                );
            }

            seriesSort.addEventListener("change", sortSeries);
            await sortSeries();
            return;
        }

        const searchForm = document.querySelector(".archive-search");
        const searchElement = searchForm.querySelector(".search");
        const archiveTabs = document.querySelectorAll(".archive-tabs .archive-tab");

        // URLを読み、対応する一覧を最初から取得する
        function selectArchiveMode() {
            const params = new URLSearchParams(location.search);
            const requestedSearch = (params.get("search") ?? "").trim();
            const requestedMode = params.get("mode");
            const mode = requestedSearch ? "search" :
                ["latest", "popular", "series"].includes(requestedMode) ? requestedMode : "latest";

            searchElement.value = requestedSearch;
            archiveTabs.forEach(function(tab) {
                const active = tab.dataset.mode === mode;
                tab.classList.toggle("is-active", active);
                tab.setAttribute("aria-pressed", String(active));
            });

            if (mode === "search") {
                return startView("search", "/api/articles/search?q=" +
                    encodeURIComponent(requestedSearch.toLowerCase()));
            }
            if (mode === "popular") {
                return startView("popular", "/api/articles/selection");
            }
            if (mode === "series") {
                return startView("series-list", "/api/articles/series");
            }
            return startView("latest", "/api/articles/list");
        }

        searchForm.addEventListener("submit", function(event) {
            event.preventDefault();
            searchElement.blur();
            const word = searchElement.value.trim().toLowerCase();
            if (!word) return;
            history.pushState(null, "", "?search=" + encodeURIComponent(word));
            selectArchiveMode();
        });

        archiveTabs.forEach(function(tab) {
            tab.addEventListener("click", function() {
                history.pushState(null, "", "?mode=" + tab.dataset.mode);
                selectArchiveMode();
            });
        });

        window.addEventListener("popstate", selectArchiveMode);
        await selectArchiveMode();
        return;
    }


// 各欄に必要な公開記事・シリーズ・選定結果を取得する
// 1つのAPIが失敗しても、他の欄は表示できるようにする
const [latestResult, seriesResult, selectionResult] = await Promise.allSettled([
    rrRequest("/api/articles/list?offset=0"),
    rrRequest("/api/articles/series?offset=0"),
    rrRequest("/api/articles/selection")
]);

const latestArticles = latestResult.status === "fulfilled"
    ? latestResult.value.articles : [];
const seriesList = seriesResult.status === "fulfilled"
    ? seriesResult.value.series : [];
const popularArticles = selectionResult.status === "fulfilled"
    ? selectionResult.value.articles : [];
const article = selectionResult.status === "fulfilled"
    ? selectionResult.value.topic : null;

if (article) {

    const titleElement = document.querySelector(".topic .news-title");
    titleElement.textContent = article.title;

    const imageElement = document.querySelector(".topic .news-image");
    setArticleImage(imageElement, article.image, "kari.png");

    const linkElement = document.querySelector(".topic .news-card");
    linkElement.href = "article/article.html?id=" + article.id;
    imageElement.addEventListener("load", function() {
        linkElement.style.setProperty(
           "--topic-image",
           `url("${imageElement.src}")`
         );
     });

    const publishedDate = new Date(article.published_at)
        .toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });

    document.querySelector(".topic .news-subtitle").textContent = publishedDate;
    document.querySelector(".topic .news-author").textContent = article.author_display_name || article.author;

} else if (selectionResult.status === "rejected") {
    // 通信障害のときは空のテンプレートを表示せず、原因を案内する
    const topicArea = document.querySelector(".topic-area");
    topicArea.querySelector(".topic").textContent =
        "トピックを取得できませんでした。再読み込みしてください。";
} else {
    // 選定記事が非公開なら代わりの記事を勝手に選定しない
    document.querySelector(".topic-area").style.display = "none";
}

// 最新記事欄と、複製に使用する元のカードを取得
const latestList = document.querySelector(".latest-list");
const originalCard = latestList.querySelector(".latest-card");

// 元のカードを一度取り除く
latestList.replaceChildren();

if (latestResult.status === "rejected") {
    latestList.textContent = "最新記事を取得できませんでした。再読み込みしてください。";
} else if (latestArticles.length === 0) {
    latestList.textContent = "公開記事はまだありません。";
}
    
    latestArticles.slice(0, 12).forEach(function(item) {
        const card = originalCard.cloneNode(true);
    
        card.querySelector(".latest-title").textContent = item.title;

        setArticleImage(card.querySelector("img"), item.image, "kari.png");

        card.href =  "article/article.html?id=" + item.id;

        const date = new Date(item.published_at).toLocaleDateString("ja-JP", {timeZone: "Asia/Tokyo"});
        card.querySelector(".latest-date").textContent = date + " / " + (item.author_display_name || item.author);
    
        latestList.append(card);
    });

   const latestScroll = latestList.parentElement;

function updateLatestScroll() {

    const remaining =
        latestList.scrollHeight -
        latestList.clientHeight -
        latestList.scrollTop;

    latestScroll.classList.toggle(
        "has-more",
        remaining > 2
    );

       latestScroll.style.setProperty(
           "--latest-scrollbar-width",
          `${latestList.offsetWidth - latestList.clientWidth}px`
       );
    }

    latestList.addEventListener("scroll", updateLatestScroll, {
       passive: true 
    });

    const latestObserver = new ResizeObserver(updateLatestScroll);

    latestObserver.observe(latestList);

    latestList.querySelectorAll(".latest-card").forEach(function(card) {
       latestObserver.observe(card);
    });

    updateLatestScroll();
    
    const popularGrid = document.querySelector(".popular-grid");
    const originalPopularCard = popularGrid.querySelector(".popular-card");

    popularGrid.replaceChildren();

    if (selectionResult.status === "rejected") {
        popularGrid.textContent = "人気記事を取得できませんでした。再読み込みしてください。";
    } else if (popularArticles.length === 0) {
        popularGrid.textContent = "公開中の人気記事はありません。";
    }

    popularArticles.slice(0, 10).forEach(function(item) {

      const card = originalPopularCard.cloneNode(true);

      card.querySelector(".popular-title").textContent = item.title;
 
      setArticleImage(card.querySelector("img"), item.image, "kari.png");

      const date = new Date(item.published_at).toLocaleDateString(
          "ja-JP",  
          { timeZone: "Asia/Tokyo" }
      );

      card.querySelector(".popular-date").textContent = date + " / " + (item.author_display_name || item.author);

      card.href = "article/article.html?id=" + item.id;

      popularGrid.append(card);

   });

    const seriesGrid = document.querySelector(".series-grid");
    const originalSeriesCard = seriesGrid.querySelector(".series-card");

    seriesGrid.replaceChildren();

    if (seriesResult.status === "rejected") {
        seriesGrid.textContent = "シリーズを取得できませんでした。再読み込みしてください。";
    } else if (seriesList.length === 0) {
        seriesGrid.textContent = "公開シリーズはまだありません。";
    }
    seriesList.forEach(function(item) {

    const card = originalSeriesCard.cloneNode(true);

    card.querySelector(".archive-title").textContent = item.name;

    setArticleImage(card.querySelector("img"), item.image, "kari.png");

    card.querySelector(".archive-desc").textContent = item.count + "件の記事";;

    card.href = "series/series.html?name=" + encodeURIComponent(item.name);;

    seriesGrid.append(card);

});

    setupCarousel(popularGrid);
    setupCarousel(seriesGrid);

}


// 記事操作の二重実行を防止
const rrArticleBusy = new Set();

// APIのエラー名を利用者向けの文章に変換
function articleActionError(error) {
    const restrictionText = rrModerationUI?.restrictionMessage(error);
    if (restrictionText) return restrictionText;

    const messages = {
        login_required: "ログインし直してください。",
        article_not_found: "記事が存在しないか、操作する権限がありません。",
        article_changed: "記事が変更されています。再読み込みしてください。",
        too_many_requests: "操作回数の上限に達しました。1分ほどお待ちください。",
        project_not_found: "Scratchの元作品が見つかりません。",
        project_not_public: "Scratchの元作品が共有されていません。",
        not_project_owner: "Scratchの作品の作者が一致しません。",
        scratch_unavailable: "Scratchから作品情報を取得できませんでした。",
        delete_modal_unavailable:"削除確認画面を読み込めませんでした。再読み込みしてください。",
       already_published:"この記事は既に掲載されており、重複して投稿することはできません。内容を変更する場合は既存の記事を更新してください。"
    };

    return Object.hasOwn(messages, error.message)
        ? messages[error.message]
        : "処理結果を確認できませんでした。再読み込みしてください。";
}

// 成功後のトーストを保存し、ページを更新
function finishArticleAction(message, destination = null) {
    try {
        sessionStorage.setItem("rr-toast", message);
    } catch {}

    if (destination) {
        location.assign(destination);
    } else {
        location.reload();
    }
}

// 更新失敗時に赤い通知を表示
function showArticleActionError(error) {
    showRRToast(articleActionError(error));

    const toast = document.querySelector(".rr-toast");
    toast.classList.add("rr-toast-error");
    toast.querySelector(".rr-toast-icon path")
        .setAttribute("d", "M12 7v6m0 3h.01");
}

// 記事詳細とプロフィールで共通のボタン処理
function bindArticleManagement(
    article,
    updateButton,
    deleteButton,
    menu = null,
    deleteDestination = null,
    headerReady = null
) {
    updateButton.disabled = false;
    deleteButton.disabled = false;

    updateButton.addEventListener("click", async function() {
        if (rrArticleBusy.has(article.id)) return;

        rrArticleBusy.add(article.id);

        const originalText = updateButton.textContent;
        updateButton.disabled = true;
        deleteButton.disabled = true;
        updateButton.textContent = "更新中…";

        try {
            await rrRequest(
                "/api/articles/update",
                { id: article.id },
                rrToken
            );

            finishArticleAction("記事を更新しました");

        } catch (error) {
            rrArticleBusy.delete(article.id);
            updateButton.disabled = false;
            deleteButton.disabled = false;
            updateButton.textContent = originalText;
            showArticleActionError(error);
        }
    });

deleteButton.addEventListener(
    "click",
    async function() {

        if (rrArticleBusy.has(article.id)) return;

        await headerReady;

        if (
            !deleteButton.isConnected ||
            rrArticleBusy.has(article.id)
        ) return;

        if (menu) menu.open = false;

        openArticleDeleteModal(
            article,
            menu ? menu.querySelector("summary") : deleteButton,
            deleteDestination
        );

    }
);
}

// 掲載取り消しの確認モーダル
function openArticleDeleteModal(
    article,
    returnFocus,
    destination = null
) {
    if (
        rrArticleBusy.has(article.id) ||
        document.querySelector(".article-delete-modal")
    ) return;

   const template = document.querySelector(
    "#article-delete-template"
);

const source = template?.content.querySelector("dialog");

if (!source) {

    showArticleActionError(
        new Error("delete_modal_unavailable")
    );

    return;
}

const modal = source.cloneNode(true);

    // タイトルをHTMLとして解釈させず、安全に表示
    modal.querySelector(".article-delete-title")
        .textContent = article.title;

    const confirm = modal.querySelector(".modal-primary");
    const status = modal.querySelector(".article-delete-status");
    const buttons = modal.querySelectorAll("button");

    let busy = false;

    confirm.addEventListener("click", async function() {
        if (busy || rrArticleBusy.has(article.id)) return;

        busy = true;
        rrArticleBusy.add(article.id);

        buttons.forEach(button => button.disabled = true);
        status.textContent = "掲載を取り消しています…";

        try {
            await rrRequest(
                "/api/articles/delete",
                { id: article.id },
                rrToken
            );

            modal.close();

            finishArticleAction(
                "記事の掲載を取り消しました",
                destination
            );

        } catch (error) {
            busy = false;
            rrArticleBusy.delete(article.id);
            buttons.forEach(button => button.disabled = false);
            status.textContent = articleActionError(error);
        }
    });

    // 通信中はEscキーやフォーム操作で閉じさせない
    modal.addEventListener("cancel", function(event) {
        if (busy) event.preventDefault();
    });

    modal.querySelector("form").addEventListener("submit", function(event) {
        if (busy) event.preventDefault();
    });

    // モーダルを閉じたら元のボタンへフォーカスを戻す
    modal.addEventListener("close", function() {
        modal.remove();

        if (returnFocus?.isConnected) returnFocus.focus();
    }, { once: true });

    // モーダルの外側を押した場合に閉じる
    modal.addEventListener("click", function(event) {
        if (busy || event.target !== modal) return;

        const rect = modal.getBoundingClientRect();

        if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
        ) {
            modal.close();
        }
    });

    document.body.append(modal);
    modal.showModal();
}

function setupModal(buttonSelector, modalSelector) {

    const button = document.querySelector(buttonSelector);
    const modal = document.querySelector(modalSelector);

    if (!button || !modal) {
        return;
    }

    const closeButton = modal.querySelector(".modal-close");

    button.addEventListener("click", function() {

        if (!modal.open) {
            modal.showModal();
        }

    });

    function closeModal() {

        if (modal.classList.contains("is-closing")) {
            return;
        }

        modal.classList.add("is-closing");

        setTimeout(function() {
            modal.close();
            modal.classList.remove("is-closing");
        }, 100);

    }
    closeButton.addEventListener("click", closeModal);
    
    modal.querySelector(".modal-finish")
    ?.addEventListener("click", closeModal);
    
    modal.addEventListener("click", function(event) {

    const rect = modal.getBoundingClientRect();

    if (
        event.target === modal &&
        (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
        )
    ) {
        closeModal();
    }

    });

    modal.addEventListener("cancel", function(event) {
        event.preventDefault();
        closeModal();
    });

}


// ========================================
// Re:Ratch News 共通ログイン管理
// ========================================

const RR_DEV_ORIGIN =
    "https://reratch-news-dev.reratch.workers.dev";

const RR_PROD_ORIGIN =
    "https://reratch-news.reratch.workers.dev";


// Cookie方式を利用できるオリジン
const RR_COOKIE_MODE = (
    location.origin === RR_DEV_ORIGIN ||
    location.origin === RR_PROD_ORIGIN
);


// APIの接続先
const RR_API = RR_COOKIE_MODE ? "" : RR_DEV_ORIGIN;


const RR_TOKEN_KEY = "reratch-news.dev.session";

let rrToken = null;
let rrUserPromise = null;


// 旧認証方式の保存情報
try {

    if (RR_COOKIE_MODE) {

        sessionStorage.removeItem(RR_TOKEN_KEY);

    } else {

        rrToken = sessionStorage.getItem(RR_TOKEN_KEY);

    }

} catch {}


// Workersとの共通通信関数
async function rrRequest(path, body, token = null) {

    const headers = {};

    if (body !== undefined) {
        headers["Content-Type"] = "application/json";
    }

    if (RR_COOKIE_MODE) {

        headers["X-RR-Session"] = "cookie";

    } else if (token) {

        headers.Authorization = "Bearer " + token;

    }

    // 通信が終わらない場合に中断する
    const controller = new AbortController();

    const timer = setTimeout(
        () => controller.abort(),
        path === "/api/session" ? 5000 : 20000
    );

    try {

        const response = await fetch(RR_API + path, {
        method: body === undefined ? "GET" : "POST",
        credentials: "same-origin",
        headers,
            body: body === undefined
                ? undefined
                : JSON.stringify(body),
            signal: controller.signal
        });

        const data = await response.json();

        if (!response.ok) {
            const error = new Error(data.error || "api_error");
        error.data = data;
        throw error;
        }

        return data;

    } finally {

        clearTimeout(timer);

    }
}


// ログイン情報を保存・削除する
function rrSaveSession(token, user) {

        // Cookie方式ではトークンをJSで保存しない
    if (RR_COOKIE_MODE) {

        rrToken = null;

        rrUserPromise = Promise.resolve(user);

        return;
    }

    rrToken = token;
    rrUserPromise = Promise.resolve(user);

    try {

        if (token) {

            sessionStorage.setItem(RR_TOKEN_KEY, token);

        } else {

            sessionStorage.removeItem(RR_TOKEN_KEY);

        }

    } catch {

        console.warn("ログイン情報を保存できませんでした。");

    }
}


// 現在ログインしている利用者を取得
function getCurrentUser() {

    if (!RR_COOKIE_MODE && !rrToken) {
        return Promise.resolve(null);
    }

    // 同じページ内で何度も通信しない
    if (!rrUserPromise) {

        rrUserPromise = rrRequest(
            "/api/session",
            undefined,
            rrToken
        ).then(function(data) {

            // セッションが失効していた場合
            if (data.user === null) {
                rrSaveSession(null, null);
            }

            return data.user ?? null;

        }).catch(function() {

            // 通信障害時はトークンを削除せず、
            // ログイン未確認として扱う
            return null;

        });
    }

    return rrUserPromise;
}


// Scratchのプロフィール画像URL
function rrAvatarURL(id, size = 60) {

    return "https://cdn2.scratch.mit.edu/get_image/user/"
        + id + "_" + size + "x" + size + ".png";

}


// 公開プロフィールの情報を取得
async function rrGetPublicUser(username) {

    try {

        const data = await rrRequest(
            "/api/profile?user=" +
            encodeURIComponent(username)
        );

        return data.user ?? null;

    } catch {

        return null;

    }
}


// 記事・プロフィール共通のフォローボタン
async function initRRFollow(targetId,viewer,buttons,headerReady,onState){
    const items=Array.from(buttons).filter(Boolean);
    if(!items.length)return;
    const owner=viewer?.id===targetId;
    let state=null,busy=true;
    const valid=data=>data?.user_id===targetId &&
        Number.isSafeInteger(data.follower_count)&&data.follower_count>=0 &&
        Number.isSafeInteger(data.following_count)&&data.following_count>=0 &&
        (viewer?typeof data.following==="boolean":data.following===null);

    function render(){
        for(const button of items){
            button.hidden=owner;
            button.disabled=owner||busy||!state;
            button.setAttribute("aria-pressed",String(state?.following===true));
            button.textContent=state?.following===true?"フォロー中":"フォロー";
        }
        if(state&&onState)onState(state);
    }

    async function change(){
        if(busy||owner||!state)return;
        busy=true;render();
        try{
            if(!viewer){
                await headerReady;
                const login=document.querySelector(".login-button");
                if(!login)throw Error("login_unavailable");
                login.click();return;
            }
            const data=await rrRequest("/api/follows/set",
                {user_id:targetId,active:!state.following},rrToken);
            if(!valid(data))throw Error("invalid_response");
            state=data;
        }catch(error){
            if(valid(error.data?.state))state=error.data.state;
            showCommentError(error);
        }finally{busy=false;render();}
    }

    render();
    if(!Number.isSafeInteger(targetId)||targetId<=0||(owner&&!onState))return;

    for(const button of items)button.addEventListener("click",change);
    try{
        const data=await rrRequest("/api/follows/state?user_id="+targetId,undefined,rrToken);
        if(!valid(data))throw Error("invalid_response");
        state=data;
    }catch(error){
        // 未登録のScratchアカウントにはフォローできない
        for(const button of items)button.title=commentError(error);
    }finally{busy=false;render();}
}

// ヘッダーにログイン情報を反映
function rrRenderHeader(user) {

    const login = document.querySelector(".login");

    if (!login) return;

    login.classList.toggle("is-logged-in", !!user);

    login.querySelector(".login-button").hidden = !!user;

    login.querySelector(".account-menu").hidden = !user;

    login.querySelector(".post-button").hidden = !user;

    const notificationMenu =
    login.querySelector(".notification-menu");

if (rrModerationUI) {
    rrModerationUI.setCurrentUser(user, (path, body) => rrRequest(path, body, rrToken));
}
notificationMenu.hidden = !user;

if (user) {
    notificationMenu.dispatchEvent(
        new Event("rr-notification-refresh")
    );
}

    // 未実装の機能は利用不可
    login.querySelector(".settings-link").disabled = true;


    if (!user) return;

    const accountDisplayName =
    user.display_name || user.username;

   login.querySelector(".account-name")
    .textContent = accountDisplayName;

    const icon = login.querySelector(".login-icon");

    const image = document.createElement("img");

    image.alt = "";
    image.style.cssText =
        "width:100%;height:100%;border-radius:50%;object-fit:cover;";

    image.onerror = function() {

        if (image.isConnected) {
            icon.textContent =
                Array.from(accountDisplayName)[0].toUpperCase();
        }
    };

    image.src = rrAvatarURL(user.id);

    icon.replaceChildren(image);
}


// ========================================
// ログイン画面
// ========================================

function initLogin() {

    const SITE_KEY = "0x4AAAAAAGsy5nkUeKMR8U7V";

    const modal = document.querySelector(".login-modal");
    const form = modal.querySelector(".login-form");
    const status = modal.querySelector(".login-status");

    const stepOne = modal.querySelector(".login-step-one");
    const stepTwo = modal.querySelector(".login-step-two");
    const stepThree = modal.querySelector(".login-step-three");

    const codeText =
        modal.querySelector(".authentication-code strong");

    const verifyButton =
        modal.querySelector(".verify-button");

    let widgetId = null;
    let pending = null;
    let busy = false;

    const api = rrRequest;



    // 認証用の文字列に変換
    function encode(bytes) {
        return btoa(String.fromCharCode(...bytes))
            .replace(/\+/g, "-")
            .replace(/\//g, "_")
            .replace(/=+$/, "");
    }


    const issueButton =
        form.querySelector('button[type="submit"]');

    const widget =
        modal.querySelector("#login-turnstile");

    let humanUsed = false;
    let humanReady = false;

    // 安全確認の状態表示
    const humanMessage = document.createElement("p");

    humanMessage.className = "human-status";
    humanMessage.setAttribute("role", "status");

    widget.after(humanMessage);


    // 通常の状態表示
    function updateHuman(ready, message) {

        humanReady = ready;

        issueButton.disabled = !ready;
        verifyButton.disabled = !pending || busy;

        humanMessage.classList.remove("is-error");

        humanMessage.textContent = message;

    }


    // 安全確認のエラー表示
    function showHumanError(message) {

        clearTimeout(humanTimer);

        updateHuman(false, message);

        humanMessage.classList.add("is-error");

        humanMessage.textContent =
            "安全確認に失敗しました\n" +
            message + "\n" +
            "ログイン画面を開き直してください。" +
            "改善しない場合はページを再読み込みしてください。";

    }

    updateHuman(false, "安全確認を読み込んでいます。");


    let humanTimer = null;
    let apiLoaded = false;

    // 無限に読み込み中になることを防止
    function watchHuman(message) {

        clearTimeout(humanTimer);

        humanTimer = setTimeout(function() {
            if (!humanReady) {
                showHumanError(message);
            }
        }, 20000);

    }


    // Turnstileの画面を生成する
    function renderHuman() {

        if (widgetId !== null || !modal.open) return;

        updateHuman(false, "安全確認を実行しています。");

        watchHuman("安全確認から応答がありません。");

        try {

            widgetId = window.turnstile.render(
                "#login-turnstile",
                {
                    sitekey: SITE_KEY,
                    action: "login",
                    theme: "light",
                    size: widget.clientWidth >= 300 ? "normal" : "compact",
                    appearance: "always",

                    callback: function() {

                        clearTimeout(humanTimer);

                        updateHuman(
                            true,
                            "安全確認が完了しました。"
                        );

                    },

                    "error-callback": function(code) {

                        clearTimeout(humanTimer);

                        updateHuman(
                            false,
                            "安全確認エラー：" + code
                        );

                        console.error("Turnstile:", code);

                    },

                    "expired-callback": function() {

                        updateHuman(
                            false,
                            "安全確認の期限が切れました。"
                        );

                    },

                    "timeout-callback": function() {

                        updateHuman(
                            false,
                            "安全確認がタイムアウトしました。"
                        );

                    }
                }
            );

        } catch (error) {

            clearTimeout(humanTimer);

            updateHuman(
                false,
                "安全確認の生成に失敗：" + error.message
            );

            console.error(error);

        }
    }


    // Cloudflare側の読み込み完了時に実行される
    window.rrTurnstileLoaded = function() {

        apiLoaded = true;

        clearTimeout(humanTimer);

        console.log("Turnstile API ready");

        renderHuman();

    };


    // ログイン画面を開いたときの処理
    document.querySelector(".login-button")
        .addEventListener("click", function() {

            if (pending || busy) return;

if (widgetId !== null) {

    if (!humanReady) {

        updateHuman(
            false,
            "安全確認を再試行しています。"
        );

        watchHuman("安全確認から応答がありません。");

        window.turnstile.reset(widgetId);

    }

    return;
}

            if (apiLoaded) {
                renderHuman();
                return;
            }

            if (document.querySelector("#turnstile-script")) {
                return;
            }

            updateHuman(false, "安全確認を読み込んでいます。");

            watchHuman(
                "Turnstileの初期化が完了しませんでした。"
            );

            const script = document.createElement("script");

            script.id = "turnstile-script";

            script.src =
                "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=rrTurnstileLoaded";

            script.onerror = function() {

                clearTimeout(humanTimer);

                updateHuman(
                    false,
                    "安全確認の読み込みに失敗しました。"
                );

                script.remove();

            };

            document.head.append(script);

        });


    // 安全確認トークンを取得する
    function humanToken() {

        const token =
            widgetId !== null && humanReady
                ? window.turnstile.getResponse(widgetId)
                : null;

        if (!token) {
            throw new Error("bot_not_ready");
        }

        humanUsed = true;

        updateHuman(false, "安全確認済み（通信中）");

        return token;

    }


    // 安全確認の状態を更新する
    function resetHuman() {

        // 認証コード発行済み、またはログイン完了
        if (pending || !stepThree.hidden) {

            humanUsed = false;

            clearTimeout(humanTimer);

            if (widgetId !== null) {

                window.turnstile.remove(widgetId);

                widgetId = null;
            }

            widget.hidden = true;
            humanMessage.hidden = true;

            verifyButton.disabled = !pending;

            return;
        }

        // ユーザー名入力画面へ戻った場合
        widget.hidden = false;
        humanMessage.hidden = false;

        if (widgetId === null && apiLoaded) {

            humanUsed = false;

            renderHuman();

        } else if (humanUsed && widgetId !== null) {

            humanUsed = false;

            updateHuman(false, "安全確認を更新しています。");

            watchHuman("安全確認から応答がありません。");

            window.turnstile.reset(widgetId);

        }
    }


    // エラーを画面に表示
    function showError(error) {

        const messages = {
            auth_unavailable:
                "現在、ログイン機能は準備中です。",
            bot_not_ready:
                "安全確認が完了していません。",
            bot_verification_failed:
                "安全確認に失敗しました。再試行してください。",
            invalid_challenge:
                "認証コードが無効か、期限切れです。",
            comment_not_verified:
                "認証コメントを確認できませんでした。",
            too_many_requests:
                "認証コードの発行上限に達しました。",
            verify_limit:
                "確認回数の上限に達しました。認証コードを再発行してください。",
            scratch_unavailable:
                "現在Scratchとの通信ができません。"
        };

        status.textContent =
            messages[error.message] ||
            "通信に失敗しました。再試行してください。";
    }


    // 認証コード発行ボタン
    form.addEventListener("submit", async function(event) {

        event.preventDefault();

        if (busy) return;

        busy = true;
        status.textContent = "通信中です…";

        try {

            // 入力されたユーザー名を取得
            const username =
                form.querySelector("#scratch-username")
                    .value.trim();

            // ブラウザだけが持つ秘密を生成
            const secret = encode(
                crypto.getRandomValues(new Uint8Array(32))
            );

            // 照合情報を作成
            const verifier = encode(new Uint8Array(
                await crypto.subtle.digest(
                    "SHA-256",
                    new TextEncoder().encode(secret)
                )
            ));

            // Workersへデータを送信
            const data = await api("/api/auth/start", {
                username,
                verifier,
                turnstileToken: humanToken()
            });

            // 本人確認用の情報を一時保存
            pending = {
                code: data.code,
                secret
            };

            // 受け取った認証コードを表示
            codeText.textContent = data.code;

            modal.querySelector(".authentication-user")
                .textContent = username;

            stepOne.hidden = true;
            stepTwo.hidden = false;

            status.textContent = "";

        } catch (error) {

            showError(error);

        } finally {

            busy = false;
            resetHuman();

        }
    });


    // 認証コードをコピーする
    modal.querySelector(".copy-code")
        .addEventListener("click", async function() {

            if (!pending) return;

            try {

                await navigator.clipboard.writeText(
                    pending.code
                );

                this.textContent = "コピーしました";

            } catch {

                this.textContent = "コピーできませんでした";

            }
        });


    // ユーザー名入力画面へ戻る
    modal.querySelector(".modal-back")
        .addEventListener("click", function() {

            if (busy) return;

            pending = null;
            codeText.textContent = "";

            stepOne.hidden = false;
            stepTwo.hidden = true;
            verifyButton.disabled = true;
            status.textContent = "";

            resetHuman();
        });


    // 本人確認を依頼する
    verifyButton.addEventListener("click", async function() {

        if (busy || !pending) return;

        busy = true;
        verifyButton.disabled = true;
        status.textContent = "本人確認中です…";

        try {

            const data = await api("/api/auth/verify", {
                code: pending.code,
                secret: pending.secret
            });

            // 発行されたトークンでログイン状態を確認
            const session = await api(
                "/api/session",
                undefined,
                data.token
            );

            if (!session.user) {
                throw new Error("invalid_session");
            }

            // ログイン情報を保存
            rrSaveSession(data.token, session.user);

            pending = null;

            // 共通ヘッダーを更新
            rrRenderHeader(session.user);

            // ログイン完了画面
            modal.querySelector(".login-complete-name")
             .textContent =
                 session.user.display_name ||
                 session.user.username;

            const completeIcon =
                modal.querySelector(".login-complete-icon");

            completeIcon.src =
                rrAvatarURL(session.user.id);

            completeIcon.hidden = false;

            stepTwo.hidden = true;
            stepThree.hidden = false;
            status.textContent = "";

            // プロフィール閲覧中なら閉じた後に更新
            if (["profile", "detail"].includes(document.body.dataset.page)) {

                if (modal.open) {

                    modal.addEventListener("close", function() {
                        location.reload();
                    }, { once: true });

                } else {
                    location.reload();
                }
            }

        } catch (error) {

            showError(error);

        } finally {

            busy = false;
            resetHuman();

        }
    });


    // アカウントメニューからプロフィールへ移動
    function openProfile(mode) {

        getCurrentUser().then(function(user) {

            if (!user) return;

            const params = new URLSearchParams({
                user: user.username,
                mode: mode
            });

            location.href =
                "/Re-Ratch-News/profile/profile.html?"
                + params.toString();

        });
    }

    document.querySelector(".profile-link")
        .addEventListener("click", function() {
            openProfile("articles");
        });

    document.querySelector(".my-articles-link")
        .addEventListener("click", function() {
            openProfile("articles");
        });

    document.querySelector(".saved-articles-link")
        .addEventListener("click", function() {
            openProfile("saved");
        });


    // ログアウト
    document.querySelector(".logout-button")
        .addEventListener("click", async function() {

            if (busy) return;

            busy = true;

            try {

                // サーバー側でセッションを失効
                await api("/api/logout", {}, rrToken);

                // ブラウザ側のログイン情報も削除
                rrSaveSession(null, null);

                location.reload();

            } catch {

                alert("ログアウトできませんでした。");

            } finally {

                busy = false;

            }
        });


    // ページを開いたときのログイン状態の復元
    const loginButton =
        document.querySelector(".login-button");

    loginButton.disabled = true;

    getCurrentUser().then(function(user) {

        rrRenderHeader(user);

    }).finally(function() {

        loginButton.disabled = false;

    });


    // ブラウザの戻る操作による古い画面の復元対策
    window.addEventListener("pageshow", function(event) {

        if (event.persisted) {
            location.reload();
        }

    });
}

// 記事投稿モーダルの初期化を行う関数
function initPostPreview() {

    // 投稿モーダルのHTML要素を取得
    const modal = document.querySelector(".post-modal");

    // 投稿モーダルが存在しない場合は終了
    if (!modal) return;

    // URL入力欄
    const input = modal.querySelector("#project-url");

    // 記事情報の取得ボタン
    const fetchButton = modal.querySelector(".post-fetch");

    // 新しく追加：投稿確定ボタン
    const submitButton = modal.querySelector(".post-submit");

    // エラーメッセージなどの表示場所
    const message = modal.querySelector(".post-message");

    // 投稿ボタン付近のメッセージ表示場所
    const submitMessage =
    modal.querySelector(".post-submit-message");

    // プレビュー全体の表示場所
    const preview = modal.querySelector(".post-preview");

    // 取得前に表示する案内文
    const placeholder = modal.querySelector(".post-placeholder");

    // 取得した記事を表示する場所
    const result = modal.querySelector(".post-result");

    // 記事タイトル・画像・本文のHTML要素
    const title = modal.querySelector(".post-title");
    const image = modal.querySelector(".post-image");
    const body = modal.querySelector(".post-body");

    // 現在、取得制限によって操作を禁止しているか
    let coolingDown = false;

    // プレビュー取得に成功した作品のURL
    // 最初は取得していないのでnull
    let readyUrl = null;

    // 投稿回数制限によって停止中かどうか
    let submitCoolingDown = false;


    // プレビューを取得前の状態に戻す関数
    // 引数なし・戻り値なし
    function resetPreview() {

        // プレビュー済みURLを消す
        readyUrl = null;

        // 投稿ボタンを無効にする
        submitButton.disabled = true;

        // 取得した記事の表示領域を隠す
        result.hidden = true;

        // 取得前の案内文を表示する
        placeholder.hidden = false;

        // プレビュー取得済みを表すCSSクラスを削除
        preview.classList.remove("is-ready");

        // URLが変更された場合などに案内文を戻す
        submitMessage.textContent =
        "記事情報を取得してから投稿してください。";
    }


    // URLが変更されたら古いプレビューを隠す
    input.addEventListener("input", resetPreview);


    // 取得ボタンが押された場合に実行する
    // asyncによって関数内でawaitが使える
    fetchButton.addEventListener("click", async function() {

        // 古いプレビューを隠す
        resetPreview();

        // 取得中に再びボタンが押されることを防ぐ
        fetchButton.disabled = true;

        // 通信中のURL変更を防ぐ
        input.disabled = true;

        // 利用者に取得中であることを伝える
        message.textContent = "記事情報を取得しています……";

        try {

            // 入力されたURLをWorkerへ送信する
            // 取得した記事情報をarticleに格納する
            const article = await rrRequest(
                "/api/articles/preview",
                { url: input.value },
                rrToken
            );
            
            title.textContent = article.title;
            
            image.src= article.image;

            body.textContent = article.body + "......";

            // 記事データの表示領域を表示する
            result.hidden = false;

            // 取得前の案内文を隠す
            placeholder.hidden = true;

            // CSSを取得成功時のデザインに変更
            preview.classList.add("is-ready");

// Workersが投稿可能と判断した場合
if (article.canSubmit === true) {

    readyUrl = input.value;

    submitButton.disabled = submitCoolingDown;

    if (submitCoolingDown) {
        submitMessage.textContent =
            "投稿回数の上限に達しました。お待ちください。";
    } else {
        submitMessage.textContent =
            "記事の内容を確認してから投稿してください。";
    }

} else {

    // プレビューは表示するが、投稿はさせない
    readyUrl = null;
    submitButton.disabled = true;

    submitMessage.textContent =
        "現在は記事を投稿できません。公開状況や運営からの通知をご確認ください。";
}

            message.textContent = "記事情報を取得しました。";


        } catch (error) {

            // Workerが返すエラー名と
            // 利用者に表示する文章の対応表
            const messages = {

                login_required:
                    "ログインし直してください。",

                invalid_project_url:
                    "Scratchの作品URLを入力してください。",

                project_not_found:
                    "作品が見つかりません。共有状態を確認してください。",

                project_not_public:
                    "共有されていない作品は投稿できません。",

                not_project_owner:
                    "自分が制作した作品のみ投稿できます。",

                scratch_unavailable:
                    "Scratchとの通信に失敗しました。",

                too_many_requests:
                    "取得回数の上限に達しました。1分ほど経ってから再試行してください。"
            };

            // error.messageには発生したエラー名が入る
            // 対応する文章がなければ共通エラーを表示する
            message.textContent =
                messages[error.message] ||
                "記事情報を取得できませんでした。再試行してください。";


            // 取得回数の制限に達した場合
            if (error.message === "too_many_requests") {

                // 取得ボタンを無効のままにする
                coolingDown = true;

                // 60秒後に指定した関数を実行する
                setTimeout(function() {

                    coolingDown = false;

                    // 取得ボタンを再び有効化する
                    fetchButton.disabled = false;

                    message.textContent =
                        "記事情報を再取得できます。";

                }, 60000);
            }

        } finally {

            // 成功・失敗のどちらでも実行される

            // 取得制限中ならtrue、そうでなければfalse
            fetchButton.disabled = coolingDown;

            // URL入力欄を再び操作できるようにする
            input.disabled = false;
        }
    });

    // 投稿ボタンが押された場合
submitButton.addEventListener("click", async function() {

    // プレビュー取得前や投稿制限中は実行しない
    if (readyUrl === null || submitCoolingDown) {
        return;
    }

    // 通信中の操作を禁止する
    submitButton.disabled = true;
    fetchButton.disabled = true;
    input.disabled = true;

    // 利用者に通信中であることを伝える
    message.textContent = "記事を投稿しています……";

    try {

        // Workersの投稿確定APIへURLを送信する
        await rrRequest(
            "/api/articles/submit",
            { url: readyUrl },
            rrToken
        );

        // 投稿成功時にはプレビューを初期状態に戻す
        resetPreview();

        message.textContent = "記事を投稿しました。";

       // 再読み込み後の通知を保存
try {
    sessionStorage.setItem(
        "rr-toast",
        "記事を投稿しました"
    );
} catch (error) {
    console.warn(
        "通知の保存に失敗しました",
        error
    );
}

        // ページを再読み込みする
        window.location.reload();
        
    } catch (error) {

       // 既に掲載されている記事の場合
if (error.message === "already_published") {

    resetPreview();
    message.textContent = "";

    if (modal.open) {
        modal.close();
    }

    showArticleActionError(error);

    return;
}

        // エラー名と表示メッセージの対応表
        const messages = {

            submit_unavailable:
                "現在は投稿機能の公開準備中です。",

            too_many_requests:
                "投稿回数の上限に達しました。1分ほどお待ちください。",

            login_required:
                "ログインし直してください。",

            project_not_public:
                "作品の共有状態を確認してください。",

            not_project_owner:
                "自分の作品のみ投稿できます。",

            project_not_found:
                "作品が見つかりません。",

            scratch_unavailable:
                "Scratchとの通信に失敗しました。"
        };

        // エラーに応じた文章を表示
        const restrictionText = rrModerationUI?.restrictionMessage(error);
        message.textContent = restrictionText || messages[error.message] ||
            "投稿結果を確認できませんでした。再試行してください。";
        if (restrictionText) {
            readyUrl = null;
            submitMessage.textContent = restrictionText;
        }

        // 投稿回数制限の場合
        if (error.message === "too_many_requests") {

            submitCoolingDown = true;

            // 60秒後に投稿制限状態を解除
            setTimeout(function() {

                submitCoolingDown = false;

                // 有効なプレビューが残っている場合
                if (readyUrl !== null) {
                    submitButton.disabled = false;
                    message.textContent = "投稿を再試行できます。";
                }

            }, 60000);
        }

    } finally {

        // 成功・失敗にかかわらず入力欄を再有効化
        input.disabled = false;
        fetchButton.disabled = coolingDown;

        // プレビューなし・投稿制限中なら無効
        submitButton.disabled =
            readyUrl === null || submitCoolingDown;
    }
});
    

}

// 通知メニューの初期化
function initNotifications() {

    const menu = document.querySelector(".notification-menu");
    if (!menu) return;

    const bell = menu.querySelector(".notification-button");
    const badge = menu.querySelector(".notification-count");
    const list = menu.querySelector(".notification-list");
    const status = menu.querySelector(".notification-status");
    const more = menu.querySelector(".notification-more");

    if (!bell || !badge || !list || !status || !more) return;

    let before = null;
    let busy = false;
    let unreadCount = 0;

    // 未読件数をベルに表示する
    function showCount(count) {

        unreadCount = count;

        badge.hidden = count === 0;

        badge.textContent =
            count >= 100 ? "99+" : String(count);

       const total = menu.querySelector(
    ".notification-unread-total"
);

if (total) {

    total.hidden = count === 0;
    total.textContent = "未読 " + count + "件";

}

        bell.setAttribute(
            "aria-label",
            count === 0
                ? "通知"
                : "通知（未読 " + badge.textContent + "件）"
        );
    }

   // 未読件数だけを取得する
let countBusy = false;
let countVersion = 0;

async function refreshUnreadCount() {

    if (menu.hidden || busy || countBusy) return;

    countBusy = true;

    const version = countVersion;

    try {

        const data = await rrRequest(
            "/api/notifications/list?count_only=1",
            undefined,
            rrToken
        );

        if (
            !Number.isSafeInteger(data.unread_count) ||
            data.unread_count < 0
        ) {
            throw new Error("invalid_response");
        }

        if (version === countVersion && !menu.hidden) {
            showCount(data.unread_count);
        }

    } catch (error) {

        console.warn(
            "通知件数を取得できませんでした。",
            error
        );

    } finally {

        countBusy = false;

    }
}

menu.addEventListener(
    "rr-notification-refresh",
    refreshUnreadCount
);


    // 通知1件分のHTMLを作る
    function createNotice(notice) {

        const item = document.createElement("li");
        const link = document.createElement("a");

        link.className = "notification-item";

        // 対象記事・コメントへのリンク
        link.href =
            "/Re-Ratch-News/article/article.html?id=" +
            notice.article_id +
            "&comment=" + notice.comment_id +
            "#comments";

// 通知の種類
const type = document.createElement("strong");

type.className = "notification-type";

type.textContent = notice.type === "comment_reply"
    ? "コメントへの返信"
    : "記事へのコメント";


// 通知元ユーザー
const actor = document.createElement("span");

actor.className = "notification-actor";
rrRenderAccountLabel(actor, notice.actor_display_name, notice.actor);
actor.append(" さん");


// 記事タイトル
const title = document.createElement("span");

title.className = "notification-title";
title.textContent = notice.article_title;


// 通知日時
const time = document.createElement("time");

time.textContent = commentDate(notice.created_at);


// 通知内容をまとめる
const content = document.createElement("div");

content.className = "notification-content";

content.append(type, actor, title, time);


// プロフィール画像
const avatar = document.createElement("span");

avatar.className = "notification-avatar";

if (
    Number.isSafeInteger(notice.actor_id) &&
    notice.actor_id > 0
) {

    const img = document.createElement("img");

    img.alt = "";
    img.loading = "lazy";

    img.addEventListener("load", () => {

        avatar.classList.add("has-avatar");

    });

    img.addEventListener("error", () => {

        img.remove();

    });

    avatar.append(img);

    img.src = rrAvatarURL(notice.actor_id);

}

link.append(avatar, content);

item.append(link);

        // 未読通知の場合
        if (notice.read_at === null) {

            link.classList.add("is-unread");

            let opening = false;

            link.addEventListener("click", async function(event) {

                if (notice.read_at !== null) return;

                // 新しいタブで開く操作はそのまま許可
                if (
                    event.metaKey || event.ctrlKey ||
                    event.shiftKey || event.altKey
                ) return;

                // 既読処理が終わるまでページ移動を止める
                event.preventDefault();

                if (opening) return;

                opening = true;

                try {

                    // Workersに既読処理を依頼
                    const result = await rrRequest(
                        "/api/notifications/read",
                        { id: notice.id },
                        rrToken
                    );

                    if (result.ok !== true) {
                        throw new Error("invalid_response");
                    }

                    // 画面上でも既読状態に変更
                    notice.read_at = Date.now();

                    link.classList.remove("is-unread");

                    if (unreadCount < 100) {
                        showCount(Math.max(0, unreadCount - 1));
                    }

                    // メニューを閉じて記事へ移動
                    menu.open = false;

                    location.assign(link.href);

                } catch {

                    status.hidden = false;

                    status.textContent =
                        "既読処理に失敗しました。もう一度押してください。";

                    opening = false;

                }
            });
        }

        return item;
    }


    // 通知一覧を取得する
    async function loadNotifications(reset) {

        // 通信の重複を防ぐ
        if (busy) return;

        busy = true;

        // 最新の通知を取得する場合
        if (reset) {

            before = null;

            list.replaceChildren();


        }

        status.hidden = false;
        status.textContent = "通知を読み込んでいます...";
        more.hidden = true;
        more.disabled = true;

        try {

            let path = "/api/notifications/list";

            // 古い通知を追加取得する場合
            if (before !== null) {
                path += "?before=" + before;
            }

            // Workersに問い合わせる
            const data = await rrRequest(
                path,
                undefined,
                rrToken
            );

            // 取得した情報の形式を確認
            if (
                !Array.isArray(data.notifications) ||
                !Number.isSafeInteger(data.unread_count) ||
                data.unread_count < 0 ||
                (
                    data.has_more &&
                    (
                        !Number.isSafeInteger(data.next_before) ||
                        data.next_before <= 0
                    )
                )
            ) {
                throw new Error("invalid_response");
            }

            // 通知のIDなどを確認
            for (const notice of data.notifications) {

                if (
                    !Number.isSafeInteger(notice.id) ||
                    notice.id <= 0 ||
                    !Number.isSafeInteger(notice.article_id) ||
                    notice.article_id <= 0 ||
                    !Number.isSafeInteger(notice.comment_id) ||
                    notice.comment_id <= 0 ||
                    !["article_comment", "comment_reply"]
                        .includes(notice.type)
                ) {
                    throw new Error("invalid_response");
                }

            }

            // 通知を1件ずつ画面へ追加
            for (const notice of data.notifications) {

                list.append(createNotice(notice));

            }

            countVersion++;
            showCount(data.unread_count);

            before = data.next_before;

            more.hidden = data.has_more !== true;
            more.textContent = "さらに表示";

            status.hidden = list.children.length > 0;
            status.textContent = "通知はありません。";

        } catch {

            status.hidden = false;

            status.textContent =
                "通知を取得できませんでした。再試行してください。";

            more.hidden = false;
            more.textContent = "再試行";

        } finally {

            busy = false;
            more.disabled = false;

        }

    }


    // ベルを開いたときだけ最新の通知を取得
    menu.addEventListener("toggle", function() {

        if (menu.open && !menu.hidden) {

            loadNotifications(true);

        }

    });


    // 古い通知の取得・通信失敗時の再試行
    more.addEventListener("click", function() {

        loadNotifications(false);

    });
}

function initSharedHeader() {

    /* アカウント・通知メニュー */

    const headerMenus = document.querySelectorAll(
        ".account-menu, .notification-menu"
    );

    document.addEventListener("click", function(event) {

        headerMenus.forEach(function(menu) {

            if (!menu.contains(event.target)) {
                menu.open = false;
            }

        });

    });


    /* モーダルの設定 */

    setupModal(".login-button", ".login-modal");

    setupModal(".post-button", ".post-modal");


    /* ログイン画面 */

// 通知メニューの初期化
if (rrModerationUI) {
    rrModerationUI.initNotifications({
        request: (path, body) => rrRequest(path, body, rrToken),
        avatar: rrAvatarURL,
        date: commentDate
    });
} else {
    initNotifications();
}

// ログイン画面の初期化
initLogin();

// 記事投稿画面の初期化
initPostPreview();

}



/* メンテナンスモード */

const maintenanceMode = true;

const params = new URLSearchParams(location.search);

if (params.has("preview")) {

    sessionStorage.setItem("previewMode", "true");

}

const previewMode =
    sessionStorage.getItem("previewMode") === "true";


/* サイトの起動 */

async function startSite() {

        // 旧GitHub Pagesから正式サイトへ転送
    if (location.origin === "https://riki-kusa.github.io") {

        location.replace(
            RR_PROD_ORIGIN +
            location.pathname +
            location.search +
            location.hash
        );

        return;
    }

    if (maintenanceMode && !previewMode) {
        location.replace(
            "/Re-Ratch-News/maintenance.html"
        );
        return;
    }

    const headerReady = loadSharedHeader()
        .then(function() {

            initSharedHeader();
            return true;

        })
        .catch(function(error) {

            console.error(
                "ヘッダーの初期化に失敗:",
                error
            );

            return false;

        });

    try {

        await getArticles(headerReady);

    } catch (error) {

        console.error(
            "ページの初期化に失敗:",
            error
        );

        const message = document.createElement("p");

        message.textContent =
            "ページの読み込みに失敗しました。再読み込みしてください。";

        document.querySelector("main")?.prepend(message);

    }
}

let rrModerationUI = null;

import("/Re-Ratch-News/moderation-ui.js")
    .then(module => {
        rrModerationUI = module;
        RR_REPORTS_ENABLED = true;
    })
    .catch(error => {
        console.error("管理機能の読み込みに失敗しました。", error);
    })
    .then(() => startSite());

    const existing = document.querySelector(".rr-toast");

    if (existing) {
        existing.dispatchEvent(
            new Event("rr-toast-dismiss")
        );
    }

    // 通知要素を作成
    const toast = document.createElement("div");

    toast.className = "rr-toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");

    // 通知のHTML
    toast.innerHTML = `
        <svg
            class="rr-toast-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
        >
            <circle cx="12" cy="12" r="9"/>
            <path d="m8 12 3 3 5-6"/>
        </svg>

        <span class="rr-toast-message"></span>

        <button
            type="button"
            class="rr-toast-close"
            aria-label="通知を閉じる"
        ></button>
    `;

    document.body.appendChild(toast);

    // 通知の文章を安全に挿入
    toast.querySelector(".rr-toast-message")
        .textContent = message;

    let timer;
    let closed = false;

    // 通知を閉じる
    function closeToast(immediate = false) {

        // 二重実行を防止
        if (closed) return;

        closed = true;

        clearTimeout(timer);

        toast.classList.remove("is-visible");

        if (immediate) {
            toast.remove();
        } else {
            setTimeout(() => {
                toast.remove();
            }, 250);
        }
    }

    // 上部からスライド表示
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {

            if (closed) return;

            toast.classList.add("is-visible");

            // 4秒後に自動で閉じる
            timer = setTimeout(() => {
                closeToast();
            }, 4000);
        });
    });

    // ×ボタンで閉じる
    toast.querySelector(".rr-toast-close")
        .addEventListener("click", () => {
            closeToast();
        });

    // 新しい通知による置き換え
    toast.addEventListener("rr-toast-dismiss", () => {
        closeToast(true);
    });
}


// 再読み込み後の通知を復元する
function restoreRRToast() {
    try {

        // 保存された通知を取得
        const message = sessionStorage.getItem("rr-toast");

        // 通知が存在する場合
        if (message !== null) {

            // 繰り返し表示を防止
            sessionStorage.removeItem("rr-toast");

            // 通知を表示
            showRRToast(message);
        }

    } catch (error) {

        // 通知の不具合を他の機能に波及させない
        console.warn(
            "通知の復元に失敗しました",
            error
        );
    }
}


// ページの読み込み時に実行
if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        restoreRRToast,
        { once: true }
    );
} else {
    restoreRRToast();
}

async function loadSharedHeader() {

    const placeholder =
        document.querySelector("#site-header");

    if (!placeholder) {
        throw new Error("ヘッダーの設置場所がありません");
    }

    const response = await fetch(
        "/Re-Ratch-News/header.html"
    );

    if (!response.ok) {
        throw new Error("共通ヘッダーの取得に失敗しました");
    }

    const html = await response.text();

    const template =
        document.createElement("template");

    template.innerHTML = html;

    const header =
        template.content.querySelector("header");

    const loginModal =
        template.content.querySelector(".login-modal");

    const postModal =
        template.content.querySelector(".post-modal");

    if (!header || !loginModal || !postModal) {
        throw new Error("共通HTMLの構造が正しくありません");
    }

if (document.body.dataset.page === "archive") {
    header.querySelector(".header-search")?.remove();
}

if (!placeholder.isConnected) {
    return;
}

placeholder.replaceWith(header);

document.body.append(loginModal, postModal);

const deleteTemplate =
    template.content.querySelector(
        "#article-delete-template"
    );

if (deleteTemplate) {
    document.body.append(deleteTemplate);
}

const reportTemplate =
    template.content.querySelector("#report-template");

if (reportTemplate) {
    document.body.append(reportTemplate);
}
   

}

let RR_REPORTS_ENABLED = false;

const RR_REPORT_PREVIEW =
    new URLSearchParams(location.search)
        .get("reportPreview") === "1";

const REPORT_OPTIONS = {

    comment: [
        ["harassment", "誹謗中傷・嫌がらせ"],
        ["inappropriate", "不適切な発言・表現"],
        ["discrimination", "差別的な発言"],
        ["privacy", "個人情報の公開・要求"],
        ["spam", "スパム・迷惑な宣伝"],
        ["misinformation", "虚偽情報・なりすまし"],
        ["dangerous_link", "危険・不適切なサイトへの誘導"],
        ["other", "その他"]
    ],

    article: [
        ["harassment", "誹謗中傷・晒し行為"],
        ["inappropriate", "不適切・差別的な内容"],
        ["privacy", "個人情報の公開・収集"],
        ["misinformation", "虚偽情報・誤解を招く内容"],
        ["copyright", "無断転載"],
        ["spam", "スパム・重複投稿"],
        ["insufficient_content", "記事としての内容不足"],
        ["dangerous_link", "不明瞭・危険な外部リンク"],
        ["category_mismatch", "カテゴリーの不一致"],
        ["other", "その他"]
    ],

    user: [
        ["impersonation", "なりすまし"],
        ["inappropriate_profile", "不適切なプロフィール"],
        ["harassment", "継続的な嫌がらせ・迷惑行為"],
        ["privacy", "個人情報の公開・収集"],
        ["spam", "スパム・不正な宣伝活動"],
        ["manipulation", "評価・ランキングの不正操作"],
        ["fraud", "詐欺・悪質な勧誘"],
        ["other", "その他"]
    ]
};

async function openRRReport(type, target, trigger, headerReady) {

    if (!RR_REPORTS_ENABLED && !RR_REPORT_PREVIEW) return;

    const options = REPORT_OPTIONS[type];

    if (!options || !target.id) return;

    if (!await headerReady) return;

    if (document.querySelector(".rr-report-modal[open]")) {
        return;
    }

    const source = document
        .querySelector("#report-template")
        ?.content.querySelector("dialog");

    if (!source) {
        console.error("報告モーダルのHTMLが存在しません");
        return;
    }

    const modal = source.cloneNode(true);
    const form = modal.querySelector("form");
    const q = selector => modal.querySelector(selector);

    const names = {
        comment: "コメント",
        article: "記事",
        user: "ユーザー"
    };

    q("h2").textContent = names[type] + "を報告";

    q("#report-description").textContent =
        "この" + names[type] +
        "を報告する理由を選択してください。";

    // 報告対象の表示

    q(".rr-report-name").textContent = target.name;
    q(".rr-report-meta").textContent = target.meta || "";

    const body = q(".rr-report-text");

    body.textContent = target.text || "";
    body.hidden = !target.text;

    const avatar = q(".rr-report-avatar");

    if (target.avatarId) {
        avatar.src = rrAvatarURL(target.avatarId);
        avatar.hidden = false;

        avatar.addEventListener("error", () => {
            avatar.hidden = true;
        });
    }

    // 報告理由のラジオボタンを作成

    const fieldset = q(".rr-report-reasons");

    for (const [value, label] of options) {

        const row = document.createElement("label");
        row.className = "rr-report-reason";

        const input = document.createElement("input");
        input.type = "radio";
        input.name = "reason";
        input.value = value;
        input.required = true;

        const text = document.createElement("span");
        text.textContent = label;

        row.append(input, text);
        fieldset.append(row);
    }

    // ユーザー報告のみ詳細を必須にする

    const detail = q("textarea");
    const guidance = q(".rr-report-guidance");

    if (type === "user") {

        detail.required = true;

        q(".rr-report-detail-label").textContent =
            "詳細（必須）";

        guidance.hidden = false;

        guidance.textContent =
            "個別の記事やコメントに問題がある場合は、" +
            "そのコンテンツを報告してください。";
    }

    const submit = q(".modal-primary");
    const status = q(".rr-report-status");

    let busy = false;

    function sync() {

        const reason = new FormData(form).get("reason");

        submit.disabled =
            busy ||
            !reason ||
            (type === "user" && !detail.value.trim());
    }

    form.addEventListener("input", sync);

    function close() {
        if (!busy) modal.close();
    }

    q(".modal-close").addEventListener("click", close);
    q(".rr-report-cancel").addEventListener("click", close);

    modal.addEventListener("cancel", event => {
        if (busy) event.preventDefault();
    });

    modal.addEventListener("close", () => {
        modal.remove();

        if (trigger?.isConnected) {
            trigger.focus();
        }
    });

    // 報告を送信

    form.addEventListener("submit", async event => {

        event.preventDefault();

        if (busy || submit.disabled) return;

        if (RR_REPORT_PREVIEW) {

            status.textContent =
                "UI確認用のため、報告は送信されません。";

            return;
        }

        const reason = new FormData(form).get("reason");

        busy = true;

        const controls = form.querySelectorAll(
            "button, input, textarea"
        );

        controls.forEach(el => el.disabled = true);

        status.textContent = "報告を送信しています…";

        try {

            const result = await rrRequest(
                "/api/reports/submit",
                {
                    target_type: type,
                    target_id: target.id,
                    reason,
                    detail: detail.value.trim()
                },
                rrToken
            );

            if (result.ok !== true) {
                throw new Error("report_failed");
            }

            modal.close();

            showRRToast("報告を受け付けました");

        } catch (error) {

            status.textContent = rrModerationUI?.reportError(error) ||
                "報告を送信できませんでした。再試行してください。";

        } finally {

            busy = false;

            controls.forEach(el => el.disabled = false);

            sync();
        }
    });

    if (RR_REPORT_PREVIEW) {
        status.textContent = "UI確認用・実際には送信されません。";
    }

    document.body.append(modal);
    modal.showModal();

    sync();
}



function setArticleImage(img, url, fallback) {

    // WebP画像のURLから作品IDを取得
    const match = typeof url === "string"
        ? url.match(/^\/Re-Ratch-News\/thumbnails\/(\d+)\.webp(?:[?#].*)?$/i)
        : null;

    let triedOriginal = false;

    img.onerror = function() {

        // WebPの読み込みに失敗した場合
        if (match && !triedOriginal) {

            triedOriginal = true;

            img.src =
                "https://cdn2.scratch.mit.edu/get_image/project/" +
                match[1] + "_480x360.png";

            return;
        }

        // 元画像も取得できなかった場合
        img.onerror = null;
        img.src = fallback;

    };

    img.src = url || fallback;
}

function setupCarousel(carousel) {

    const viewport = carousel.parentElement;
    const shell = viewport.parentElement;

    const next = shell.querySelector(".carousel-next");
    const prev = shell.querySelector(".carousel-prev");

    if (!carousel.firstElementChild) {
        prev.hidden = true;
        next.hidden = true;
        return;
    }

    // ライブラリの読み込みに失敗した場合
    if (typeof EmblaCarousel !== "function") {
        viewport.style.overflowX = "auto";
        viewport.style.touchAction = "auto";
        carousel.style.touchAction = "auto";
        prev.hidden = true;
        next.hidden = true;
        return;
    }

    const embla = EmblaCarousel(viewport, {
        align: "start",
        loop: false,
        slidesToScroll: "auto",
        containScroll: "trimSnaps",

        watchDrag: function(api) {
            return api.canScrollPrev() || api.canScrollNext();
        }
    });

    next.addEventListener("click", function() {
        embla.scrollNext();
    });

    prev.addEventListener("click", function() {
        embla.scrollPrev();
    });

    function updateArrows() {
        prev.hidden = !embla.canScrollPrev();
        next.hidden = !embla.canScrollNext();
    }

    embla.on("select", updateArrows);
    embla.on("reInit", updateArrows);

    updateArrows();
}


// コメントの返信構造を作る
function buildCommentTree(rows) {

    const byId = new Map();
    const roots = [];

    for (const row of rows) {
        byId.set(row.id, {
            ...row,
            replies: []
        });
    }

    for (const comment of byId.values()) {

        if (comment.parent_id === null) {
            roots.push(comment);
        } else {
            const parent = byId.get(comment.parent_id);

            if (parent) {
                parent.replies.push(comment);
            }
        }

    }

    return roots;
}


// 投稿日時を表示用の文章にする
function commentDate(time) {

    const minutes = Math.max(
        0,
        Math.floor((Date.now() - time) / 60000)
    );

    if (minutes === 0) return "たった今";

    if (minutes < 60) {
        return minutes + "分前";
    }

    if (minutes < 1440) {
        return Math.floor(minutes / 60) + "時間前";
    }

    return new Date(time).toLocaleDateString("ja-JP", {
        timeZone: "Asia/Tokyo"
    });

}


// エラー名を利用者向けの文章に変換
function commentError(error) {
    const restrictionText = rrModerationUI?.restrictionMessage(error);
    if (restrictionText) return restrictionText;


    const messages = {
        login_required:
            "ログインし直してください。",
        login_unavailable:"ログイン画面を開けませんでした。",
        reaction_unavailable:"機能は現在利用できません。",
        follow_target_not_found:"フォロー対象の会員が見つかりません。",
        self_follow:"自分自身はフォローできません。",
        state_conflict:"状態が変更されました。もう一度確認してください。",
        comment_unavailable:
            "コメント投稿機能は公開準備中です。",
        invalid_comment_body:
            "コメントは1～500文字で入力してください。",
        too_many_requests:
            "操作回数が上限に達しました。1分ほどお待ちください。",
        comment_target_unavailable:
            "この記事・返信先には投稿できません。",
        comment_not_found:
            "コメントが存在しないか、削除する権限がありません。",
        delete_modal_unavailable:
            "削除確認画面を取得できませんでした。"
    };

    return Object.hasOwn(messages, error.message)
        ? messages[error.message]
        : "処理結果を確認できませんでした。再読み込みしてください。";

}


// エラーを赤いトースト通知で表示
function showCommentError(error) {

    showRRToast(commentError(error));

    const toast = document.querySelector(".rr-toast");

    toast?.classList.add("rr-toast-error");

    toast?.querySelector(".rr-toast-icon path")
        ?.setAttribute("d", "M12 7v6m0 3h.01");

}


// 既存の記事削除モーダルをコメント用に再利用
async function openCommentDeleteModal(
    comment,
    focus,
    context
) {

    // ヘッダーのHTMLが読み込まれるまで待機
    await context.headerReady;

    if (
        context.isBusy() ||
        !focus.isConnected ||
        document.querySelector(".article-delete-modal")
    ) return;

    const source = document
        .querySelector("#article-delete-template")
        ?.content.querySelector("dialog");

    if (!source) {
        showCommentError(
            new Error("delete_modal_unavailable")
        );
        return;
    }

    const modal = source.cloneNode(true);

    // モーダルの内容をコメント用に変更
    modal.querySelector("h2").textContent =
        "コメントを削除しますか？";

    modal.querySelector(".article-delete-title")
        .textContent = comment.text;

    modal.querySelector(".modal-description")
        .textContent =
        "コメントの本文を削除します。他の利用者の返信は残ります。";

    const confirm = modal.querySelector(".modal-primary");
    const status = modal.querySelector(".article-delete-status");
    const buttons = modal.querySelectorAll("button");

    confirm.textContent = "削除する";

    let busy = false;

    confirm.addEventListener("click", async function() {

        if (busy || context.isBusy()) return;

        busy = true;

        buttons.forEach(b => b.disabled = true);
        status.textContent = "削除中…";

        try {

            await context.remove(comment.id);

            modal.close();
            showRRToast("コメントを削除しました");

        } catch (error) {

            busy = false;

            buttons.forEach(b => b.disabled = false);
            status.textContent = commentError(error);

        }

    });

    // 通信中のモーダル閉鎖を防止
    modal.addEventListener("cancel", event => {

        if (busy) event.preventDefault();

    });

    modal.querySelector("form")
        .addEventListener("submit", event => {

            if (busy) event.preventDefault();

        });

    modal.addEventListener("close", () => {

        modal.remove();

        if (focus.isConnected) focus.focus();

    }, { once: true });

    // モーダルの外側を押した場合に閉じる
    modal.addEventListener("click", event => {

        if (busy || event.target !== modal) return;

        const r = modal.getBoundingClientRect();

        if (
            event.clientX < r.left ||
            event.clientX > r.right ||
            event.clientY < r.top ||
            event.clientY > r.bottom
        ) {
            modal.close();
        }

    });

    document.body.append(modal);
    modal.showModal();

}


// コメント1件と、その返信を表示
function renderComment(
    comment,
    container,
    template,
    context,
    depth = 1
) {

    const item =
        template.content.firstElementChild.cloneNode(true);

   // コメントごとに固有のHTML上のIDを設定
   item.id = "comment-" + comment.id;

    // 公開中か・投稿者本人か確認
    const published = comment.status === "public";

    const owned =
        published &&
        context.viewer?.id === comment.author_id;

    const author = item.querySelector(".comment-author");
    const avatar = item.querySelector(".comment-avatar");

    author.textContent =
        published ? comment.author : "";

    if (published) {

        author.href =
            "/Re-Ratch-News/profile/profile.html?user=" +
            encodeURIComponent(comment.author) +
            "&mode=articles";

        // Scratchのプロフィール画像を表示
        const img = document.createElement("img");

        img.alt = "";
        img.loading = "lazy";

        img.addEventListener("error", () => {

            img.remove();
            avatar.classList.remove("has-avatar");

        });

        avatar.append(img);
        avatar.classList.add("has-avatar");

        img.src = rrAvatarURL(comment.author_id);

    } else {

        author.removeAttribute("href");

    }

    // 削除・非表示状態に応じた本文
    item.querySelector(".comment-text").textContent =
        published
            ? comment.text
            : comment.status === "hidden"
                ? "非表示のコメント"
                : "削除されたコメント";

    item.querySelector(".comment-date").textContent =
        commentDate(comment.created_at);

    // 記事投稿者のラベル
    item.querySelector(".comment-author-label").hidden =
        !published ||
        comment.author_id !== context.article.author_id;

    // 削除されたコメントの操作ボタンを非表示
    const toolbar = item.querySelector(".comment-toolbar");
    toolbar.hidden = !published;

    const likeButton=item.querySelector(".comment-like");
    const likeReady=published && Number.isSafeInteger(comment.like_count) &&
        comment.like_count>=0 && (context.viewer
            ? typeof comment.liked==="boolean" : comment.liked===null);
    likeButton.dataset.likeReady=String(likeReady);
    likeButton.disabled=!likeReady||context.isBusy();
    likeButton.setAttribute("aria-pressed",String(comment.liked===true));
    likeButton.setAttribute("aria-label",comment.liked===true?"コメントの高評価を解除":"コメントを高評価");
    likeButton.querySelector(".comment-like-count").textContent=
        Number.isSafeInteger(comment.like_count) ? comment.like_count.toLocaleString("ja-JP") : "—";
    likeButton.addEventListener("click",()=>context.toggleLike(comment.id,likeButton));

    const replyButton = item.querySelector(".comment-reply");
    const replyForm = item.querySelector(".comment-reply-form");
    const replyInput = item.querySelector(".comment-reply-input");
    const replySubmit = replyForm.querySelector(".comment-submit");

    // 投稿可能な会員で、返信の深さが上限未満か確認
    const canReply =
        published &&
        context.canPost &&
        Boolean(context.viewer) &&
        depth < 5;

    replyButton.hidden = !canReply;

    replyForm.hidden =
        !canReply ||
        !context.openReplies.has(comment.id);

    replyButton.setAttribute(
        "aria-expanded",
        String(!replyForm.hidden)
    );

    // 追加読み込み前の入力内容を復元
    replyInput.value =
        context.drafts.get(comment.id) || "";

    replyInput.placeholder =
        (comment.author || "") + " への返信";

    replySubmit.disabled =
        !replyInput.value.trim();

    // 返信欄の開閉
    replyButton.addEventListener("click", () => {

        if (context.isBusy()) return;

        replyForm.hidden = !replyForm.hidden;

        replyButton.setAttribute(
            "aria-expanded",
            String(!replyForm.hidden)
        );

        if (replyForm.hidden) {

            context.openReplies.delete(comment.id);

        } else {

            context.openReplies.add(comment.id);
            replyInput.focus();

        }

    });

    // 入力内容を一時的に保持
    replyInput.addEventListener("input", () => {

        context.drafts.set(
            comment.id,
            replyInput.value
        );

        replySubmit.disabled =
            !replyInput.value.trim();

    });

    // 返信を投稿
    replySubmit.addEventListener("click", () => {

        context.publish(replyInput, comment.id);

    });

    const menu = item.querySelector(".comment-menu");
    const deleteButton = item.querySelector(".comment-delete");

    const reportButton = item.querySelector(".comment-report");

reportButton.hidden =
    !published || !context.viewer || owned;

reportButton.disabled =
    !RR_REPORTS_ENABLED && !RR_REPORT_PREVIEW;

reportButton.addEventListener("click", () => {

    menu.open = false;

    openRRReport(
        "comment",
        {
            id: comment.id,
            name: comment.author,
            meta: commentDate(comment.created_at),
            text: comment.text,
            avatarId: comment.author_id
        },
        menu.querySelector("summary"),
        context.headerReady
    );
});

    deleteButton.hidden = !owned;
    deleteButton.disabled = !owned;

    menu.hidden = !published || !context.viewer;

    item.querySelector(".comment-menu-target").textContent =
        (comment.author || "") + " のコメント";

    // 本人の場合のみ削除ボタンを動作させる
    if (owned) {

        deleteButton.addEventListener("click", () => {

            menu.open = false;

            openCommentDeleteModal(
                comment,
                menu.querySelector("summary"),
                context
            ).catch(showCommentError);

        });

    }

    // コメントを画面に追加
    container.append(item);

    // 返信も同じ関数で表示
    const replies = item.querySelector(".comment-replies");

    for (const reply of comment.replies) {

        renderComment(
            reply,
            replies,
            template,
            context,
            depth + 1
        );

    }

    // 親コメントだけに返信一覧の開閉ボタンを設置
    if (depth === 1 && comment.replies.length > 0) {

        const toggle =
            item.querySelector(".comment-thread-toggle");

        function countReplies(node) {

            return node.replies.reduce(
                (total, reply) =>
                    total + 1 + countReplies(reply),
                0
            );

        }

        const count = countReplies(comment);

        replies.id = "replies-" + comment.id;

        toggle.hidden = false;

        toggle.setAttribute("aria-controls", replies.id);

        function showThread(expanded) {

            replies.hidden = !expanded;

            item.classList.toggle(
                "is-thread-collapsed",
                !expanded
            );

            toggle.setAttribute(
                "aria-expanded",
                String(expanded)
            );

            toggle.textContent = expanded
                ? "返信を閉じる"
                : count + "件の返信を表示";

        }

        showThread(
            context.expandedThreads.has(comment.id)
        );

        toggle.addEventListener("click", function() {

            const expanded = replies.hidden;

            if (expanded) {

                context.expandedThreads.add(comment.id);

            } else {

                context.expandedThreads.delete(comment.id);

            }

            showThread(expanded);

        });

    }

}


// 記事詳細のコメント欄を初期化
async function initArticleComments(article, headerReady) {

    const section = document.querySelector(".detail-comments");
    const list = section.querySelector(".comment-list");
    const template = section.querySelector("#comment-template");
    const heading = section.querySelector("h2");
    const input = section.querySelector(".comment-input");
    const submit = section.querySelector(".comment-submit");
    const status = section.querySelector(".comment-status");
    const more = section.querySelector(".comment-more");

    // 現在のログイン情報
    const viewer = await getCurrentUser();

    // 取得済みコメントと入力途中の情報
    const rows = new Map();
    const drafts = new Map();
    const openReplies = new Set();
const expandedThreads = new Set();

let targetComment = Number(
    new URLSearchParams(location.search).get("comment")
);

// 指定したコメントが属する親スレッドを開く
function expandThread(commentId) {

    let row = rows.get(commentId);

    for (let i = 0; row && i < 5; i++) {

        if (row.parent_id === null) {

            expandedThreads.add(row.id);
            return;

        }

        row = rows.get(row.parent_id);

    }

}

    let after = 0;
    let hasMore = true;
    let canPost = false;
    let busy = false;


    // ボタンや入力欄の利用可否を設定
    function syncControls() {

        const allowed =
            Boolean(viewer) &&
            canPost &&
            !busy;

        input.disabled = !allowed;

        submit.disabled =
            !allowed || !input.value.trim();

        more.disabled = busy;
        syncLikeControls();

        section.querySelectorAll(".comment-reply-form")
            .forEach(form => {

                const field =
                    form.querySelector(".comment-reply-input");

                field.disabled = !allowed;

                form.querySelector(".comment-submit").disabled =
                    !allowed || !field.value.trim();

            });

        section.querySelectorAll(".comment-delete")
            .forEach(button => {

                button.disabled = busy || button.hidden;

            });

    }


    function syncLikeControls(){
        section.querySelectorAll(".comment-like").forEach(button=>{
            button.disabled=busy||button.dataset.likeReady!=="true";
        });
    }

    // 取得済みのコメントを画面へ反映
    function render() {

        const ordered = [...rows.values()]
            .sort((a, b) => a.id - b.id);

        const count = ordered
            .filter(c => c.status === "public").length;

        heading.textContent =
            count +
            (hasMore ? "件以上のコメント" : "件のコメント");

            if (Number.isSafeInteger(targetComment) && targetComment > 0) {

                expandThread(targetComment);

            }

            list.replaceChildren();

            const context = {
            article,
            viewer,
            canPost,
            drafts,
            openReplies,
            expandedThreads,
            headerReady,
            publish,
            remove,
            toggleLike,
            isBusy: () => busy
        };

        for (const comment of buildCommentTree(ordered)) {

            renderComment(
                comment,
                list,
                template,
                context
            );

        }

        status.textContent = !canPost
            ? "現在はコメント投稿機能の公開準備中です。"
            : !viewer
                ? "コメントの投稿にはログインが必要です。"
                : "";

        more.hidden = !hasMore;
        more.textContent = "さらに表示";

        syncControls();

    }


    // 次の50件を取得
    async function loadMore() {

        if (busy || !hasMore) return;

        busy = true;
        syncControls();

        status.textContent =
            "コメントを読み込んでいます…";

        try {

            const data = await rrRequest(
                "/api/comments/list?article_id=" +
                article.id +
                "&after=" + after,
                undefined,
                rrToken
            );

            if (!Array.isArray(data.comments)) {
                throw new Error("invalid_response");
            }

            // 取得済みの情報に追加
            for (const comment of data.comments) {

                rows.set(comment.id, comment);

            }

            after = data.next_after;
            hasMore = data.has_more === true;
            canPost = data.can_post === true;

            render();

         // 通知から開いた場合は対象コメントへ移動
if (
    Number.isSafeInteger(targetComment) &&
    targetComment > 0
) {

    const target = document.getElementById(
        "comment-" + targetComment
    );

    if (target) {

        target.classList.add("notification-comment-target");

        target.scrollIntoView({ block: "center" });

        // 同じ移動を繰り返さない
        targetComment = 0;

    } else if (hasMore) {

        status.textContent =
            "通知のコメントを探すには「さらに表示」を押してください。";

    } else {

        status.textContent =
            "通知のコメントは見つかりませんでした。";

        targetComment = 0;

    }
}

        } catch (error) {

            status.textContent =
                "コメントの取得に失敗しました。再試行してください。";

            more.hidden = false;
            more.textContent = "再試行";

        } finally {

            busy = false;
            syncControls();

        }

    }


    // 通常投稿・返信に共通する処理
    async function publish(field, parentId = null) {

        if (busy || !viewer || !canPost) return;

        const body = field.value.trim();

        if (!body || Array.from(body).length > 500) {

            showCommentError(
                new Error("invalid_comment_body")
            );

            return;

        }

        busy = true;
        syncControls();

        try {

            const result = await rrRequest(
                "/api/comments/submit",
                {
                    article_id: article.id,
                    parent_id: parentId,
                    body
                },
                rrToken
            );

            if (!Number.isSafeInteger(result.id)) {
                throw new Error("invalid_response");
            }

            // D1への保存成功後に画面上の情報へ追加
            rows.set(result.id, {
                id: result.id,
                parent_id: parentId,
                author_id: viewer.id,
                author: viewer.username,
                text: body,
                created_at: result.created_at ?? Date.now(),
                status: "public",
                like_count: 0,
                liked: false
            });

            field.value = "";

            drafts.delete(parentId);
            openReplies.delete(parentId);

            if (parentId !== null) {

                expandThread(parentId);
   
            }

            render();

            showRRToast(
                parentId === null
                    ? "コメントを投稿しました"
                    : "返信しました"
            );

        } catch (error) {

            showCommentError(error);

        } finally {

            busy = false;
            syncControls();

        }

    }


    // 高評価の登録・解除。成功後、該当ボタンだけ更新する。
    async function toggleLike(id,button){
        const row=rows.get(id);
        if(busy||!row||row.status!=="public"||button.dataset.likeReady!=="true")return;
        busy=true;syncControls();
        const apply=data=>{
            if(data?.comment_id!==id||typeof data.liked!=="boolean"||
                !Number.isSafeInteger(data.like_count)||data.like_count<0)
                throw Error("invalid_response");
            rows.set(id,{...row,liked:data.liked,like_count:data.like_count});
            button.setAttribute("aria-pressed",String(data.liked));
            button.setAttribute("aria-label",data.liked?"コメントの高評価を解除":"コメントを高評価");
            button.querySelector(".comment-like-count").textContent=data.like_count.toLocaleString("ja-JP");
        };
        try{
            if(!viewer){
                await headerReady;
                const login=document.querySelector(".login-button");
                if(!login)throw Error("login_unavailable");
                login.click();
                return;
            }
            const data=await rrRequest("/api/comments/like",
                {comment_id:id,active:!row.liked},rrToken);
            apply(data);
        }catch(error){
            if(error.data?.state){
                try{apply(error.data.state);}catch{}
            }
            showCommentError(error);
        }finally{
            busy=false;syncControls();
        }
    }

    // 削除APIの結果を画面に反映
    async function remove(id) {

        if (busy) throw new Error("busy");

        busy = true;
        syncControls();

        try {

            const result = await rrRequest(
                "/api/comments/delete",
                {
                    comment_id: id
                },
                rrToken
            );

            if (
                typeof result.retained !== "boolean" ||
                !Array.isArray(result.removed_ids)
            ) {
                throw new Error("invalid_response");
            }

            if (result.retained) {

                // 返信があるため本文だけ削除
                const old = rows.get(id);

                rows.set(id, {
                    ...old,
                    author: null,
                    author_id: null,
                    text: "",
                    status: "deleted"
                });

            } else {

                // 完全に削除されたコメントを除去
                rows.delete(id);

            }

            // 完全削除されたコメントを画面上から除去
            for (const removedId of result.removed_ids) {

               rows.delete(removedId);
               drafts.delete(removedId);
               openReplies.delete(removedId);

            }

            drafts.delete(id);
            openReplies.delete(id);

            render();

        } finally {

            busy = false;
            syncControls();

        }

    }


    // 各ボタンを動作させる
    input.addEventListener("input", syncControls);

    submit.addEventListener("click", () => publish(input));

    more.addEventListener("click", loadMore);

    // 最初の50件を取得
    await loadMore();

}

document.addEventListener("click", function(event) {

    document.querySelectorAll(".comment-menu[open]")
        .forEach(function(menu) {

            if (!menu.contains(event.target)) {
                menu.open = false;
            }

        });

});

// 記事の高評価・保存機能を初期化する
function initArticleReactions(
    article,
    initialReactions,
    headerReady
) {

    // 記事上下にある全てのボタンを取得
    const likeButtons = document.querySelectorAll(
        ".detail-like"
    );

    const saveButtons = document.querySelectorAll(
        ".detail-save"
    );

    if (!likeButtons.length || !saveButtons.length) return;

    // APIの返却データが正常か確認
    function isValidState(value) {

        return value != null &&
            Number.isSafeInteger(value.like_count) &&
            value.like_count >= 0 &&
            (
                (
                    typeof value.liked === "boolean" &&
                    typeof value.saved === "boolean"
                ) ||
                (
                    value.liked === null &&
                    value.saved === null
                )
            );
    }

    // 上下のボタンが共有する操作状態
    let state = isValidState(initialReactions)
        ? initialReactions
        : null;

    // 通信中の連続操作を防止する
    let busy = false;

    // 全てのボタンへ現在の状態を反映
    function render() {

        likeButtons.forEach(button => {

            button.setAttribute(
                "aria-pressed",
                String(state?.liked === true)
            );

            const count = button.querySelector(
                ".detail-like-count"
            );

            if (count) {
                count.textContent = state
                    ? state.like_count.toLocaleString("ja-JP")
                    : "—";
            }

            button.disabled = busy || state === null;
        });

        saveButtons.forEach(button => {

            button.setAttribute(
                "aria-pressed",
                String(state?.saved === true)
            );

            const label = button.querySelector(
                ".detail-save-label"
            );

            if (label) {
                label.textContent = state?.saved
                    ? "保存済み"
                    : "記事を保存";
            }

            button.disabled = busy || state === null;
        });
    }

    // 以前のエラーメッセージを消去
    function clearMessages() {

        document.querySelectorAll(".detail-reaction-status")
            .forEach(element => {
                element.textContent = "";
                element.hidden = true;
            });
    }

    // 操作したボタンの近くにメッセージを表示
    function showMessage(button, message) {

        clearMessages();

        const element = button
            .closest(".detail-actions")
            ?.querySelector(".detail-reaction-status");

        if (element) {
            element.hidden = false;
            element.textContent = message;
        }
    }

    // 高評価・保存の登録または解除
    async function changeState(kind, button) {

        if (busy || state === null) return;

        clearMessages();

        busy = true;
        render();

        // 現在とは逆の状態をリクエストする
        const desired = state[kind] === false;

        let attempted = false;

        try {

            // 未ログインなら既存のログイン画面を開く
            if (state[kind] === null) {

                const ready = await headerReady;

                const loginButton = document.querySelector(
                    ".login-button"
                );

                if (!ready || !loginButton) {
                    throw new Error("login_unavailable");
                }

                loginButton.click();

                return;
            }

            // 操作に対応したAPIを選択
            const path = kind === "liked"
                ? "/api/articles/like"
                : "/api/articles/save";

            attempted = true;

            // Workersへ操作内容を送信
            const result = await rrRequest(
                path,
                {
                    article_id: article.id,
                    active: desired
                },
                rrToken
            );

            // 対象記事と返却データを確認
            if (
                result.article_id !== article.id ||
                !isValidState(result.reactions) ||
                result.reactions[kind] !== desired
            ) {
                throw new Error("invalid_response");
            }

            // D1から返された状態を正とする
            state = result.reactions;

        } catch (error) {

            // ログイン画面の読み込み失敗
            if (!attempted) {

                showMessage(
                    button,
                    "ログイン画面を開けませんでした。"
                );

            // セッションが失効した場合
            } else if (error.message === "login_required") {

                state = {
                    ...state,
                    liked: null,
                    saved: null
                };

                rrSaveSession(null, null);

                if (await headerReady) {
                    rrRenderHeader(null);
                }

                showMessage(
                    button,
                    "再度ログインしてください。"
                );

            } else if (error.message === "too_many_requests") {

                showMessage(
                    button,
                    "操作が多すぎます。しばらくしてから再試行してください。"
                );

            } else if (error.message === "posting_restricted") {

                showMessage(
                    button,
                    "現在、高評価の操作が制限されています。"
                );

            } else if (error.message === "article_not_found") {

                state = null;

                showMessage(
                    button,
                    "この記事は現在公開されていません。"
                );

            } else if (
                error.message === "state_conflict" &&
                isValidState(error.data?.reactions)
            ) {

                // APIが返した現在の状態へ修正
                state = error.data.reactions;

                showMessage(
                    button,
                    "操作できませんでした。もう一度お試しください。"
                );

            } else {

                // 通信失敗でもD1への登録が完了している
                // 可能性があるため、現在の状態を再取得
                try {

                    const fresh = await rrRequest(
                        "/api/articles/detail?id=" +
                        encodeURIComponent(article.id),
                        undefined,
                        rrToken
                    );

                    if (!isValidState(fresh.reactions)) {
                        throw new Error("invalid_response");
                    }

                    state = fresh.reactions;

                    if (state[kind] !== desired) {
                        showMessage(
                            button,
                            "操作に失敗しました。もう一度お試しください。"
                        );
                    }

                } catch {

                    // 状態が不明なまま操作を続けさせない
                    state = null;

                    showMessage(
                        button,
                        "現在の状態を確認できません。ページを再読み込みしてください。"
                    );
                }
            }

        } finally {

            // 成功・失敗にかかわらず通信中の状態を解除
            busy = false;

            render();
        }
    }

    // 高評価ボタンにクリック処理を設定
    likeButtons.forEach(button => {

        button.addEventListener("click", () => {

            changeState("liked", button);

        });
    });

    // 保存ボタンにクリック処理を設定
    saveButtons.forEach(button => {

        button.addEventListener("click", () => {

            changeState("saved", button);

        });
    });

    // ページ読み込み時の状態を反映
    render();

    if (state === null) {

        showMessage(
            likeButtons[0],
            "高評価・保存情報を取得できませんでした。"
        );
    }
}


async function getArticles(headerReady) {

    if (document.body.dataset.page === "tutorial") {
        return;
    }

if (document.body.dataset.page === "profile") {

    await initProfilePage(headerReady);

    return;
}

    if (document.body.dataset.page === "detail") {

        const params = new URLSearchParams(location.search);
        const articleId = params.get("id");

        // 記事取得APIの応答を格納する
let data;

try {

    // 指定IDの記事をWorkersから取得する
   data = await rrRequest(
    "/api/articles/detail?id=" +
    encodeURIComponent(articleId),
    undefined,
    rrToken
);

} catch (error) {

    // 取得できない場合は理由を表示して終了する
    document.querySelector("main").textContent =
        error.message === "article_not_found"
        ? "この記事は存在しないか、公開されていません。"
        : "記事を取得できませんでした。再読み込みしてください。";

    return;
}

// APIが返した記事情報を取り出す
const foundArticle = data.article;

// 高評価・保存機能を開始
initArticleReactions(
    foundArticle,
    data.reactions,
    headerReady
);

        const seriesName = foundArticle.series_name;

        if (seriesName) {

         const seriesElement = document.querySelector(".detail-series");

         const seriesLink = document.querySelector(".detail-series-link");

         seriesLink.textContent = seriesName;

         seriesLink.href = "../series/series.html?name=" +
         encodeURIComponent(seriesName);

         seriesElement.hidden = false;

         }
        
        document.title = foundArticle.title + " | Re:Ratch News";

        console.log(foundArticle);

        const detailTitle = document.querySelector(".detail-title");
        detailTitle.textContent = foundArticle.title;

        const imageElement = document.querySelector(".detail-image");
        setArticleImage(imageElement, foundArticle.image, "../kari.png");

        const embedElement = document.querySelector(".detail-embed");

        if (foundArticle.body.startsWith("[RERATCH-EMBED]")) {

          imageElement.hidden = true;

          embedElement.src = "https://turbowarp.org/" + foundArticle.id + "/embed";
  
          embedElement.hidden = false;
 
        }

        const detailBody = document.querySelector(".detail-body");
            
        const md = window.markdownit({
           html: false,
           linkify: false,
           breaks: true
        });

　　　　　md.disable("image");

　　　　　detailBody.innerHTML = md.render(
          foundArticle.body.replaceAll("[RERATCH-EMBED]", "")
　　　　　);

        const detailcredits = document.querySelector(".detail-credits");
        detailcredits.innerHTML = md.render(
          foundArticle.credits.replace(/\[SERIES:\s*([^\]]+)\]/g, "")
        );

const metaElement = document.querySelector(".detail-meta");

const sharedDate = new Date(foundArticle.published_at)
    .toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });

metaElement.textContent = sharedDate + " 公開";


const authorProfileURL =
    "/Re-Ratch-News/profile/profile.html?user=" +
    encodeURIComponent(foundArticle.author) +
    "&mode=articles";

document.querySelectorAll(".detail-author-name")
    .forEach(function(name) {

        name.textContent = foundArticle.author;

    });

document.querySelectorAll(".detail-author, .detail-profile-more")
    .forEach(function(link) {

        link.href = authorProfileURL;

    });

// 記事の投稿者本人か確認
getCurrentUser().then(function(viewer) {

    // ユーザー名ではなく不変のScratch IDを比較
    const isOwner =
        viewer !== null &&
        viewer.id === foundArticle.author_id;

    document.querySelector(".detail-owner-actions")
        .hidden = !isOwner;

    if (isOwner) {
      bindArticleManagement(
          foundArticle,
          document.querySelector(".detail-update"),
          document.querySelector(".detail-delete"),
          null,
          authorProfileURL,
          headerReady
      );
    }

    // 記事の報告機能
    const reportButton = document.querySelector(".detail-report");
    if (reportButton) {
        reportButton.hidden = !viewer || isOwner;
        reportButton.disabled = !RR_REPORTS_ENABLED && !RR_REPORT_PREVIEW;
        if (viewer && !isOwner) {
            reportButton.addEventListener("click", () => {
                openRRReport("article", {
                    id: foundArticle.id,
                    name: foundArticle.title,
                    meta: foundArticle.author,
                    avatarId: foundArticle.author_id
                }, reportButton, headerReady);
            });
        }
    }

    initRRFollow(foundArticle.author_id,viewer,
        document.querySelectorAll(".detail-follow"),headerReady);
});
       
// 記事投稿者の公開プロフィール画像を表示
rrGetPublicUser(foundArticle.author).then(function(author) {

    if (!author) return;

    document.querySelectorAll(".detail-author-icon")
        .forEach(function(avatar) {

            const image = document.createElement("img");

            image.alt = "投稿者のプロフィール画像";

            image.onload = function() {
                avatar.replaceChildren(image);
                avatar.classList.add("has-avatar");
            };

            image.src = rrAvatarURL(author.id);

        });
});
        
// Workersが取得した関連記事を既存カードに反映する
const relatedArticles = data.related;
const relatedSection = document.querySelector(".detail-related");
const relatedGrid = relatedSection.querySelector(".detail-related-grid");
const sampleRelatedCard = relatedGrid.querySelector(".detail-related-card");

relatedGrid.replaceChildren();

relatedArticles.forEach(function(article) {
    const card = sampleRelatedCard.cloneNode(true);
    card.href = "article.html?id=" + encodeURIComponent(article.id);
    setArticleImage(card.querySelector("img"), article.image, "../kari.png");
    card.querySelector("h3").textContent = article.title;
    card.querySelector("p").textContent = new Date(article.published_at)
        .toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });
    relatedGrid.append(card);
});

relatedSection.hidden = relatedArticles.length === 0;


        const copyButton = document.querySelector(".detail-copy");

copyButton.addEventListener("click", async function() {

    const url = new URL(location.pathname, RR_PROD_ORIGIN);
    url.searchParams.set("id", foundArticle.id);

    try {
        await navigator.clipboard.writeText(url.href);
        copyButton.textContent = "コピーしました";
    } catch {
        copyButton.textContent = "コピーに失敗しました";
    }

    setTimeout(function() {
        copyButton.textContent = "リンクをコピー";
    }, 1500);

});

        const linkElement = document.querySelector(".detail-original");
        linkElement.href = "https://scratch.mit.edu/projects/" + foundArticle.id;

// 既存のプロフィール表示テスト
if (params.get("comment-ui") === "1") {

    const authorBio =
        document.querySelector(".detail-author-bio");

    authorBio.textContent =
        "表示例：Scratchでゲームや描画技術の研究をしています。";

    authorBio.hidden = false;

}

// 実際のコメント機能を開始
await initArticleComments(foundArticle, headerReady);
    
        return;
    }

    if (document.body.dataset.page === "archive" ||
        document.body.dataset.page === "series") {

        const isSeriesPage = document.body.dataset.page === "series";
        const archiveList = document.querySelector(".archive-list");
        const sampleCard = archiveList.querySelector(".archive-card");

        // 通信状態と追加読み込み用のボタン
        const message = document.createElement("p");
        message.setAttribute("role", "status");
        message.hidden = true;

        const moreButton = document.createElement("button");
        moreButton.type = "button";
        moreButton.className = "article-more";
        moreButton.textContent = "もっと見る";
        moreButton.hidden = true;

        archiveList.after(message, moreButton);

        function showMessage(text) {
            message.textContent = text;
            message.hidden = !text;
        }

        // 記事カードを生成して、現在の一覧の末尾に追加する
        function showArchive(items) {
            const fragment = document.createDocumentFragment();
            for (const item of items) {
                const card = sampleCard.cloneNode(true);
                card.querySelector(".archive-title").textContent = item.title;
                setArticleImage(card.querySelector("img"), item.image, "../kari.png");
                const date = new Date(item.published_at).toLocaleDateString(
                    "ja-JP", { timeZone: "Asia/Tokyo" }
                );
                card.querySelector(".archive-date").textContent = date + " / " + item.author;
                card.querySelector(".archive-desc").textContent =
                    (item.body_preview ?? "").replaceAll("[RERATCH-EMBED]", "").trim().slice(0, 30) + "…";
                card.href = "../article/article.html?id=" + encodeURIComponent(item.id);
                fragment.append(card);
            }
            archiveList.append(fragment);
        }

        // 既存と同じシリーズカードを生成する
        function showSeries(items) {
            const fragment = document.createDocumentFragment();
            for (const item of items) {
                const card = sampleCard.cloneNode(true);
                card.classList.add("series-card");
                card.querySelector(".archive-title").textContent = item.name;
                setArticleImage(card.querySelector("img"), item.image, "../kari.png");
                const count = card.querySelector(".archive-desc");
                count.textContent = item.count + "件の記事";
                const thumbnail = card.querySelector("img");
                const thumbnailContainer = document.createElement("div");
                thumbnailContainer.classList.add("series-thumbnail");
                thumbnail.before(thumbnailContainer);
                thumbnailContainer.append(thumbnail, count);
                card.querySelector(".archive-date").textContent = "";
                card.href = "../series/series.html?name=" + encodeURIComponent(item.name);
                fragment.append(card);
            }
            archiveList.append(fragment);
        }

        const seriesOverview = document.querySelector(".series-overview");
        const seriesCover = document.querySelector(".series-cover");
        let currentCover;

        if (isSeriesPage) {
            seriesCover.addEventListener("load", function() {
                seriesOverview.style.setProperty(
                    "--series-background", 'url("' + seriesCover.src + '")'
                );
            });
        }

        function showSeriesInfo(info) {
            document.querySelector(".series-title").textContent = info.name;
            document.querySelector(".series-count").textContent = "全" + info.count + "件の記事";
            if (currentCover !== info.image) {
                currentCover = info.image;
                setArticleImage(seriesCover, info.image, "../kari.png");
            }
            seriesOverview.hidden = false;
            document.title = info.name + " | Re:Ratch News";
        }

        // 一覧切り替え後に古い通信結果を描画しないための番号
        let generation = 0;
        let currentView;
        let nextOffset = 0;
        let hasMore = false;
        let loading = false;

        function startView(kind, path) {
            generation++;
            currentView = { kind, path };
            nextOffset = 0;
            hasMore = true;
            loading = false;
            archiveList.replaceChildren();
            archiveList.classList.toggle("series-grid", kind === "series-list");
            moreButton.hidden = true;
            return loadPage();
        }

        async function loadPage() {
            if (loading || !hasMore) return;

            const myGeneration = generation;
            const { kind, path } = currentView;
            const offset = nextOffset;
            loading = true;
            moreButton.disabled = true;
            archiveList.setAttribute("aria-busy", "true");
            showMessage("読み込み中…");

            try {
                // 人気記事は選定済みの一覧。それ以外は20件単位で通信する。
                const url = kind === "popular"
                    ? path
                    : path + (path.includes("?") ? "&" : "?") + "offset=" + offset;
                const data = await rrRequest(url);

                // 別のタブ・検索・並び替えに移動済みなら描画しない
                if (myGeneration !== generation) return;

                const items = kind === "series-list" ? data.series : data.articles;
                if (!Array.isArray(items) ||
                    (kind !== "popular" && typeof data.has_more !== "boolean")) {
                    throw new Error("invalid_response");
                }

                if (kind === "series-detail") {
                    if (!data.series) throw new Error("invalid_response");
                    showSeriesInfo(data.series);
                }

                if (kind === "series-list") {
                    showSeries(items);
                } else {
                    showArchive(items);
                }

                // 実際に取得できた件数だけ、次の取得位置を進める
                nextOffset = offset + items.length;
                hasMore = kind !== "popular" && data.has_more && items.length > 0;
                moreButton.hidden = !hasMore;
                moreButton.textContent = "もっと見る";

                if (nextOffset === 0) {
                    showMessage(kind === "search"
                        ? "残念ながらそのワードの記事は見つかりませんでした"
                        : kind === "series-list"
                            ? "公開シリーズはありません"
                            : "表示できる記事はありません");
                } else {
                    showMessage("");
                }
            } catch (error) {
                if (myGeneration !== generation) return;

                if (kind === "series-detail" && error.message === "series_not_found") {
                    archiveList.replaceChildren();
                    seriesOverview.hidden = true;
                    showMessage("シリーズが見つかりません。");
                    hasMore = false;
                    moreButton.hidden = true;
                } else if (kind === "search" && error.message === "invalid_search") {
                    showMessage("検索キーワードは200文字・10語以内で入力してください。");
                    hasMore = false;
                    moreButton.hidden = true;
                } else {
                    showMessage("読み込みに失敗しました。再試行してください。");
                    moreButton.textContent = "再試行";
                    moreButton.hidden = false;
                }
            } finally {
                // 古い通信の終了処理でも、新しい通信の状態を変更しない
                if (myGeneration === generation) {
                    loading = false;
                    moreButton.disabled = false;
                    archiveList.setAttribute("aria-busy", "false");
                }
            }
        }

        moreButton.addEventListener("click", loadPage);

        if (isSeriesPage) {
            const seriesName = new URLSearchParams(location.search).get("name");
            const seriesSort = document.querySelector(".series-sort");

            if (!seriesName) {
                archiveList.replaceChildren();
                showMessage("シリーズが見つかりません。");
                return;
            }

            function sortSeries() {
                const sort = seriesSort.value === "old" ? "old" : "new";
                return startView("series-detail",
                    "/api/articles/series/detail?name=" + encodeURIComponent(seriesName) +
                    "&sort=" + sort
                );
            }

            seriesSort.addEventListener("change", sortSeries);
            await sortSeries();
            return;
        }

        const searchForm = document.querySelector(".archive-search");
        const searchElement = searchForm.querySelector(".search");
        const archiveTabs = document.querySelectorAll(".archive-tabs .archive-tab");

        // URLを読み、対応する一覧を最初から取得する
        function selectArchiveMode() {
            const params = new URLSearchParams(location.search);
            const requestedSearch = (params.get("search") ?? "").trim();
            const requestedMode = params.get("mode");
            const mode = requestedSearch ? "search" :
                ["latest", "popular", "series"].includes(requestedMode) ? requestedMode : "latest";

            searchElement.value = requestedSearch;
            archiveTabs.forEach(function(tab) {
                const active = tab.dataset.mode === mode;
                tab.classList.toggle("is-active", active);
                tab.setAttribute("aria-pressed", String(active));
            });

            if (mode === "search") {
                return startView("search", "/api/articles/search?q=" +
                    encodeURIComponent(requestedSearch.toLowerCase()));
            }
            if (mode === "popular") {
                return startView("popular", "/api/articles/selection");
            }
            if (mode === "series") {
                return startView("series-list", "/api/articles/series");
            }
            return startView("latest", "/api/articles/list");
        }

        searchForm.addEventListener("submit", function(event) {
            event.preventDefault();
            searchElement.blur();
            const word = searchElement.value.trim().toLowerCase();
            if (!word) return;
            history.pushState(null, "", "?search=" + encodeURIComponent(word));
            selectArchiveMode();
        });

        archiveTabs.forEach(function(tab) {
            tab.addEventListener("click", function() {
                history.pushState(null, "", "?mode=" + tab.dataset.mode);
                selectArchiveMode();
            });
        });

        window.addEventListener("popstate", selectArchiveMode);
        await selectArchiveMode();
        return;
    }


// 各欄に必要な公開記事・シリーズ・選定結果を取得する
// 1つのAPIが失敗しても、他の欄は表示できるようにする
const [latestResult, seriesResult, selectionResult] = await Promise.allSettled([
    rrRequest("/api/articles/list?offset=0"),
    rrRequest("/api/articles/series?offset=0"),
    rrRequest("/api/articles/selection")
]);

const latestArticles = latestResult.status === "fulfilled"
    ? latestResult.value.articles : [];
const seriesList = seriesResult.status === "fulfilled"
    ? seriesResult.value.series : [];
const popularArticles = selectionResult.status === "fulfilled"
    ? selectionResult.value.articles : [];
const article = selectionResult.status === "fulfilled"
    ? selectionResult.value.topic : null;

if (article) {

    const titleElement = document.querySelector(".topic .news-title");
    titleElement.textContent = article.title;

    const imageElement = document.querySelector(".topic .news-image");
    setArticleImage(imageElement, article.image, "kari.png");

    const linkElement = document.querySelector(".topic .news-card");
    linkElement.href = "article/article.html?id=" + article.id;
    imageElement.addEventListener("load", function() {
        linkElement.style.setProperty(
           "--topic-image",
           `url("${imageElement.src}")`
         );
     });

    const publishedDate = new Date(article.published_at)
        .toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });

    document.querySelector(".topic .news-subtitle").textContent = publishedDate;
    document.querySelector(".topic .news-author").textContent = article.author;

} else if (selectionResult.status === "rejected") {
    // 通信障害のときは空のテンプレートを表示せず、原因を案内する
    const topicArea = document.querySelector(".topic-area");
    topicArea.querySelector(".topic").textContent =
        "トピックを取得できませんでした。再読み込みしてください。";
} else {
    // 選定記事が非公開なら代わりの記事を勝手に選定しない
    document.querySelector(".topic-area").style.display = "none";
}

// 最新記事欄と、複製に使用する元のカードを取得
const latestList = document.querySelector(".latest-list");
const originalCard = latestList.querySelector(".latest-card");

// 元のカードを一度取り除く
latestList.replaceChildren();

if (latestResult.status === "rejected") {
    latestList.textContent = "最新記事を取得できませんでした。再読み込みしてください。";
} else if (latestArticles.length === 0) {
    latestList.textContent = "公開記事はまだありません。";
}
    
    latestArticles.slice(0, 12).forEach(function(item) {
        const card = originalCard.cloneNode(true);
    
        card.querySelector(".latest-title").textContent = item.title;

        setArticleImage(card.querySelector("img"), item.image, "kari.png");

        card.href =  "article/article.html?id=" + item.id;

        const date = new Date(item.published_at).toLocaleDateString("ja-JP", {timeZone: "Asia/Tokyo"});
        card.querySelector(".latest-date").textContent = date + " / " + item.author;
    
        latestList.append(card);
    });

   const latestScroll = latestList.parentElement;

function updateLatestScroll() {

    const remaining =
        latestList.scrollHeight -
        latestList.clientHeight -
        latestList.scrollTop;

    latestScroll.classList.toggle(
        "has-more",
        remaining > 2
    );

       latestScroll.style.setProperty(
           "--latest-scrollbar-width",
          `${latestList.offsetWidth - latestList.clientWidth}px`
       );
    }

    latestList.addEventListener("scroll", updateLatestScroll, {
       passive: true 
    });

    const latestObserver = new ResizeObserver(updateLatestScroll);

    latestObserver.observe(latestList);

    latestList.querySelectorAll(".latest-card").forEach(function(card) {
       latestObserver.observe(card);
    });

    updateLatestScroll();
    
    const popularGrid = document.querySelector(".popular-grid");
    const originalPopularCard = popularGrid.querySelector(".popular-card");

    popularGrid.replaceChildren();

    if (selectionResult.status === "rejected") {
        popularGrid.textContent = "人気記事を取得できませんでした。再読み込みしてください。";
    } else if (popularArticles.length === 0) {
        popularGrid.textContent = "公開中の人気記事はありません。";
    }

    popularArticles.slice(0, 10).forEach(function(item) {

      const card = originalPopularCard.cloneNode(true);

      card.querySelector(".popular-title").textContent = item.title;
 
      setArticleImage(card.querySelector("img"), item.image, "kari.png");

      const date = new Date(item.published_at).toLocaleDateString(
          "ja-JP",  
          { timeZone: "Asia/Tokyo" }
      );

      card.querySelector(".popular-date").textContent = date + " / " + item.author;

      card.href = "article/article.html?id=" + item.id;

      popularGrid.append(card);

   });

    const seriesGrid = document.querySelector(".series-grid");
    const originalSeriesCard = seriesGrid.querySelector(".series-card");

    seriesGrid.replaceChildren();

    if (seriesResult.status === "rejected") {
        seriesGrid.textContent = "シリーズを取得できませんでした。再読み込みしてください。";
    } else if (seriesList.length === 0) {
        seriesGrid.textContent = "公開シリーズはまだありません。";
    }
    seriesList.forEach(function(item) {

    const card = originalSeriesCard.cloneNode(true);

    card.querySelector(".archive-title").textContent = item.name;

    setArticleImage(card.querySelector("img"), item.image, "kari.png");

    card.querySelector(".archive-desc").textContent = item.count + "件の記事";;

    card.href = "series/series.html?name=" + encodeURIComponent(item.name);;

    seriesGrid.append(card);

});

    setupCarousel(popularGrid);
    setupCarousel(seriesGrid);

}


// 記事操作の二重実行を防止
const rrArticleBusy = new Set();

// APIのエラー名を利用者向けの文章に変換
function articleActionError(error) {
    const restrictionText = rrModerationUI?.restrictionMessage(error);
    if (restrictionText) return restrictionText;

    const messages = {
        login_required: "ログインし直してください。",
        article_not_found: "記事が存在しないか、操作する権限がありません。",
        article_changed: "記事が変更されています。再読み込みしてください。",
        too_many_requests: "操作回数の上限に達しました。1分ほどお待ちください。",
        project_not_found: "Scratchの元作品が見つかりません。",
        project_not_public: "Scratchの元作品が共有されていません。",
        not_project_owner: "Scratchの作品の作者が一致しません。",
        scratch_unavailable: "Scratchから作品情報を取得できませんでした。",
        delete_modal_unavailable:"削除確認画面を読み込めませんでした。再読み込みしてください。",
       already_published:"この記事は既に掲載されており、重複して投稿することはできません。内容を変更する場合は既存の記事を更新してください。"
    };

    return Object.hasOwn(messages, error.message)
        ? messages[error.message]
        : "処理結果を確認できませんでした。再読み込みしてください。";
}

// 成功後のトーストを保存し、ページを更新
function finishArticleAction(message, destination = null) {
    try {
        sessionStorage.setItem("rr-toast", message);
    } catch {}

    if (destination) {
        location.assign(destination);
    } else {
        location.reload();
    }
}

// 更新失敗時に赤い通知を表示
function showArticleActionError(error) {
    showRRToast(articleActionError(error));

    const toast = document.querySelector(".rr-toast");
    toast.classList.add("rr-toast-error");
    toast.querySelector(".rr-toast-icon path")
        .setAttribute("d", "M12 7v6m0 3h.01");
}

// 記事詳細とプロフィールで共通のボタン処理
function bindArticleManagement(
    article,
    updateButton,
    deleteButton,
    menu = null,
    deleteDestination = null,
    headerReady = null
) {
    updateButton.disabled = false;
    deleteButton.disabled = false;

    updateButton.addEventListener("click", async function() {
        if (rrArticleBusy.has(article.id)) return;

        rrArticleBusy.add(article.id);

        const originalText = updateButton.textContent;
        updateButton.disabled = true;
        deleteButton.disabled = true;
        updateButton.textContent = "更新中…";

        try {
            await rrRequest(
                "/api/articles/update",
                { id: article.id },
                rrToken
            );

            finishArticleAction("記事を更新しました");

        } catch (error) {
            rrArticleBusy.delete(article.id);
            updateButton.disabled = false;
            deleteButton.disabled = false;
            updateButton.textContent = originalText;
            showArticleActionError(error);
        }
    });

deleteButton.addEventListener(
    "click",
    async function() {

        if (rrArticleBusy.has(article.id)) return;

        await headerReady;

        if (
            !deleteButton.isConnected ||
            rrArticleBusy.has(article.id)
        ) return;

        if (menu) menu.open = false;

        openArticleDeleteModal(
            article,
            menu ? menu.querySelector("summary") : deleteButton,
            deleteDestination
        );

    }
);
}

// 掲載取り消しの確認モーダル
function openArticleDeleteModal(
    article,
    returnFocus,
    destination = null
) {
    if (
        rrArticleBusy.has(article.id) ||
        document.querySelector(".article-delete-modal")
    ) return;

   const template = document.querySelector(
    "#article-delete-template"
);

const source = template?.content.querySelector("dialog");

if (!source) {

    showArticleActionError(
        new Error("delete_modal_unavailable")
    );

    return;
}

const modal = source.cloneNode(true);

    // タイトルをHTMLとして解釈させず、安全に表示
    modal.querySelector(".article-delete-title")
        .textContent = article.title;

    const confirm = modal.querySelector(".modal-primary");
    const status = modal.querySelector(".article-delete-status");
    const buttons = modal.querySelectorAll("button");

    let busy = false;

    confirm.addEventListener("click", async function() {
        if (busy || rrArticleBusy.has(article.id)) return;

        busy = true;
        rrArticleBusy.add(article.id);

        buttons.forEach(button => button.disabled = true);
        status.textContent = "掲載を取り消しています…";

        try {
            await rrRequest(
                "/api/articles/delete",
                { id: article.id },
                rrToken
            );

            modal.close();

            finishArticleAction(
                "記事の掲載を取り消しました",
                destination
            );

        } catch (error) {
            busy = false;
            rrArticleBusy.delete(article.id);
            buttons.forEach(button => button.disabled = false);
            status.textContent = articleActionError(error);
        }
    });

    // 通信中はEscキーやフォーム操作で閉じさせない
    modal.addEventListener("cancel", function(event) {
        if (busy) event.preventDefault();
    });

    modal.querySelector("form").addEventListener("submit", function(event) {
        if (busy) event.preventDefault();
    });

    // モーダルを閉じたら元のボタンへフォーカスを戻す
    modal.addEventListener("close", function() {
        modal.remove();

        if (returnFocus?.isConnected) returnFocus.focus();
    }, { once: true });

    // モーダルの外側を押した場合に閉じる
    modal.addEventListener("click", function(event) {
        if (busy || event.target !== modal) return;

        const rect = modal.getBoundingClientRect();

        if (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
        ) {
            modal.close();
        }
    });

    document.body.append(modal);
    modal.showModal();
}

function setupModal(buttonSelector, modalSelector) {

    const button = document.querySelector(buttonSelector);
    const modal = document.querySelector(modalSelector);

    if (!button || !modal) {
        return;
    }

    const closeButton = modal.querySelector(".modal-close");

    button.addEventListener("click", function() {

        if (!modal.open) {
            modal.showModal();
        }

    });

    function closeModal() {

        if (modal.classList.contains("is-closing")) {
            return;
        }

        modal.classList.add("is-closing");

        setTimeout(function() {
            modal.close();
            modal.classList.remove("is-closing");
        }, 100);

    }
    closeButton.addEventListener("click", closeModal);
    
    modal.querySelector(".modal-finish")
    ?.addEventListener("click", closeModal);
    
    modal.addEventListener("click", function(event) {

    const rect = modal.getBoundingClientRect();

    if (
        event.target === modal &&
        (
            event.clientX < rect.left ||
            event.clientX > rect.right ||
            event.clientY < rect.top ||
            event.clientY > rect.bottom
        )
    ) {
        closeModal();
    }

    });

    modal.addEventListener("cancel", function(event) {
        event.preventDefault();
        closeModal();
    });

}


// ========================================
// Re:Ratch News 共通ログイン管理
// ========================================

const RR_DEV_ORIGIN =
    "https://reratch-news-dev.reratch.workers.dev";

const RR_PROD_ORIGIN =
    "https://reratch-news.reratch.workers.dev";


// Cookie方式を利用できるオリジン
const RR_COOKIE_MODE = (
    location.origin === RR_DEV_ORIGIN ||
    location.origin === RR_PROD_ORIGIN
);


// APIの接続先
const RR_API = RR_COOKIE_MODE ? "" : RR_DEV_ORIGIN;


const RR_TOKEN_KEY = "reratch-news.dev.session";

let rrToken = null;
let rrUserPromise = null;


// 旧認証方式の保存情報
try {

    if (RR_COOKIE_MODE) {

        sessionStorage.removeItem(RR_TOKEN_KEY);

    } else {

        rrToken = sessionStorage.getItem(RR_TOKEN_KEY);

    }

} catch {}


// Workersとの共通通信関数
async function rrRequest(path, body, token = null) {

    const headers = {};

    if (body !== undefined) {
        headers["Content-Type"] = "application/json";
    }

    if (RR_COOKIE_MODE) {

        headers["X-RR-Session"] = "cookie";

    } else if (token) {

        headers.Authorization = "Bearer " + token;

    }

    // 通信が終わらない場合に中断する
    const controller = new AbortController();

    const timer = setTimeout(
        () => controller.abort(),
        path === "/api/session" ? 5000 : 20000
    );

    try {

        const response = await fetch(RR_API + path, {
        method: body === undefined ? "GET" : "POST",
        credentials: "same-origin",
        headers,
            body: body === undefined
                ? undefined
                : JSON.stringify(body),
            signal: controller.signal
        });

        const data = await response.json();

        if (!response.ok) {
            const error = new Error(data.error || "api_error");
        error.data = data;
        throw error;
        }

        return data;

    } finally {

        clearTimeout(timer);

    }
}


// ログイン情報を保存・削除する
function rrSaveSession(token, user) {

        // Cookie方式ではトークンをJSで保存しない
    if (RR_COOKIE_MODE) {

        rrToken = null;

        rrUserPromise = Promise.resolve(user);

        return;
    }

    rrToken = token;
    rrUserPromise = Promise.resolve(user);

    try {

        if (token) {

            sessionStorage.setItem(RR_TOKEN_KEY, token);

        } else {

            sessionStorage.removeItem(RR_TOKEN_KEY);

        }

    } catch {

        console.warn("ログイン情報を保存できませんでした。");

    }
}


// 現在ログインしている利用者を取得
function getCurrentUser() {

    if (!RR_COOKIE_MODE && !rrToken) {
        return Promise.resolve(null);
    }

    // 同じページ内で何度も通信しない
    if (!rrUserPromise) {

        rrUserPromise = rrRequest(
            "/api/session",
            undefined,
            rrToken
        ).then(function(data) {

            // セッションが失効していた場合
            if (data.user === null) {
                rrSaveSession(null, null);
            }

            return data.user ?? null;

        }).catch(function() {

            // 通信障害時はトークンを削除せず、
            // ログイン未確認として扱う
            return null;

        });
    }

    return rrUserPromise;
}


// Scratchのプロフィール画像URL
function rrAvatarURL(id, size = 60) {

    return "https://cdn2.scratch.mit.edu/get_image/user/"
        + id + "_" + size + "x" + size + ".png";

}


// 公開プロフィールの情報を取得
async function rrGetPublicUser(username) {

    try {

        const data = await rrRequest(
            "/api/profile?user=" +
            encodeURIComponent(username)
        );

        return data.user ?? null;

    } catch {

        return null;

    }
}


// 記事・プロフィール共通のフォローボタン
async function initRRFollow(targetId,viewer,buttons,headerReady,onState){
    const items=Array.from(buttons).filter(Boolean);
    if(!items.length)return;
    const owner=viewer?.id===targetId;
    let state=null,busy=true;
    const valid=data=>data?.user_id===targetId &&
        Number.isSafeInteger(data.follower_count)&&data.follower_count>=0 &&
        Number.isSafeInteger(data.following_count)&&data.following_count>=0 &&
        (viewer?typeof data.following==="boolean":data.following===null);

    function render(){
        for(const button of items){
            button.hidden=owner;
            button.disabled=owner||busy||!state;
            button.setAttribute("aria-pressed",String(state?.following===true));
            button.textContent=state?.following===true?"フォロー中":"フォロー";
        }
        if(state&&onState)onState(state);
    }

    async function change(){
        if(busy||owner||!state)return;
        busy=true;render();
        try{
            if(!viewer){
                await headerReady;
                const login=document.querySelector(".login-button");
                if(!login)throw Error("login_unavailable");
                login.click();return;
            }
            const data=await rrRequest("/api/follows/set",
                {user_id:targetId,active:!state.following},rrToken);
            if(!valid(data))throw Error("invalid_response");
            state=data;
        }catch(error){
            if(valid(error.data?.state))state=error.data.state;
            showCommentError(error);
        }finally{busy=false;render();}
    }

    render();
    if(!Number.isSafeInteger(targetId)||targetId<=0||(owner&&!onState))return;

    for(const button of items)button.addEventListener("click",change);
    try{
        const data=await rrRequest("/api/follows/state?user_id="+targetId,undefined,rrToken);
        if(!valid(data))throw Error("invalid_response");
        state=data;
    }catch(error){
        // 未登録のScratchアカウントにはフォローできない
        for(const button of items)button.title=commentError(error);
    }finally{busy=false;render();}
}

// ヘッダーにログイン情報を反映
function rrRenderHeader(user) {

    const login = document.querySelector(".login");

    if (!login) return;

    login.classList.toggle("is-logged-in", !!user);

    login.querySelector(".login-button").hidden = !!user;

    login.querySelector(".account-menu").hidden = !user;

    login.querySelector(".post-button").hidden = !user;

    const notificationMenu =
    login.querySelector(".notification-menu");

if (rrModerationUI) {
    rrModerationUI.setCurrentUser(user, (path, body) => rrRequest(path, body, rrToken));
}
notificationMenu.hidden = !user;

if (user) {
    notificationMenu.dispatchEvent(
        new Event("rr-notification-refresh")
    );
}

    // 未実装の機能は利用不可
    login.querySelector(".settings-link").disabled = true;


    if (!user) return;

    const accountDisplayName =
    user.display_name || user.username;

   login.querySelector(".account-name")
    .textContent = accountDisplayName;

    const icon = login.querySelector(".login-icon");

    const image = document.createElement("img");

    image.alt = "";
    image.style.cssText =
        "width:100%;height:100%;border-radius:50%;object-fit:cover;";

    image.onerror = function() {

        if (image.isConnected) {
            icon.textContent =
                Array.from(accountDisplayName)[0].toUpperCase();
        }
    };

    image.src = rrAvatarURL(user.id);

    icon.replaceChildren(image);
}


// ========================================
// ログイン画面
// ========================================

function initLogin() {

    const SITE_KEY = "0x4AAAAAAGsy5nkUeKMR8U7V";

    const modal = document.querySelector(".login-modal");
    const form = modal.querySelector(".login-form");
    const status = modal.querySelector(".login-status");

    const stepOne = modal.querySelector(".login-step-one");
    const stepTwo = modal.querySelector(".login-step-two");
    const stepThree = modal.querySelector(".login-step-three");

    const codeText =
        modal.querySelector(".authentication-code strong");

    const verifyButton =
        modal.querySelector(".verify-button");

    let widgetId = null;
    let pending = null;
    let busy = false;

    const api = rrRequest;



    // 認証用の文字列に変換
    function encode(bytes) {
        return btoa(String.fromCharCode(...bytes))
            .replace(/\+/g, "-")
            .replace(/\//g, "_")
            .replace(/=+$/, "");
    }


    const issueButton =
        form.querySelector('button[type="submit"]');

    const widget =
        modal.querySelector("#login-turnstile");

    let humanUsed = false;
    let humanReady = false;

    // 安全確認の状態表示
    const humanMessage = document.createElement("p");

    humanMessage.className = "human-status";
    humanMessage.setAttribute("role", "status");

    widget.after(humanMessage);


    // 通常の状態表示
    function updateHuman(ready, message) {

        humanReady = ready;

        issueButton.disabled = !ready;
        verifyButton.disabled = !pending || busy;

        humanMessage.classList.remove("is-error");

        humanMessage.textContent = message;

    }


    // 安全確認のエラー表示
    function showHumanError(message) {

        clearTimeout(humanTimer);

        updateHuman(false, message);

        humanMessage.classList.add("is-error");

        humanMessage.textContent =
            "安全確認に失敗しました\n" +
            message + "\n" +
            "ログイン画面を開き直してください。" +
            "改善しない場合はページを再読み込みしてください。";

    }

    updateHuman(false, "安全確認を読み込んでいます。");


    let humanTimer = null;
    let apiLoaded = false;

    // 無限に読み込み中になることを防止
    function watchHuman(message) {

        clearTimeout(humanTimer);

        humanTimer = setTimeout(function() {
            if (!humanReady) {
                showHumanError(message);
            }
        }, 20000);

    }


    // Turnstileの画面を生成する
    function renderHuman() {

        if (widgetId !== null || !modal.open) return;

        updateHuman(false, "安全確認を実行しています。");

        watchHuman("安全確認から応答がありません。");

        try {

            widgetId = window.turnstile.render(
                "#login-turnstile",
                {
                    sitekey: SITE_KEY,
                    action: "login",
                    theme: "light",
                    size: widget.clientWidth >= 300 ? "normal" : "compact",
                    appearance: "always",

                    callback: function() {

                        clearTimeout(humanTimer);

                        updateHuman(
                            true,
                            "安全確認が完了しました。"
                        );

                    },

                    "error-callback": function(code) {

                        clearTimeout(humanTimer);

                        updateHuman(
                            false,
                            "安全確認エラー：" + code
                        );

                        console.error("Turnstile:", code);

                    },

                    "expired-callback": function() {

                        updateHuman(
                            false,
                            "安全確認の期限が切れました。"
                        );

                    },

                    "timeout-callback": function() {

                        updateHuman(
                            false,
                            "安全確認がタイムアウトしました。"
                        );

                    }
                }
            );

        } catch (error) {

            clearTimeout(humanTimer);

            updateHuman(
                false,
                "安全確認の生成に失敗：" + error.message
            );

            console.error(error);

        }
    }


    // Cloudflare側の読み込み完了時に実行される
    window.rrTurnstileLoaded = function() {

        apiLoaded = true;

        clearTimeout(humanTimer);

        console.log("Turnstile API ready");

        renderHuman();

    };


    // ログイン画面を開いたときの処理
    document.querySelector(".login-button")
        .addEventListener("click", function() {

            if (pending || busy) return;

if (widgetId !== null) {

    if (!humanReady) {

        updateHuman(
            false,
            "安全確認を再試行しています。"
        );

        watchHuman("安全確認から応答がありません。");

        window.turnstile.reset(widgetId);

    }

    return;
}

            if (apiLoaded) {
                renderHuman();
                return;
            }

            if (document.querySelector("#turnstile-script")) {
                return;
            }

            updateHuman(false, "安全確認を読み込んでいます。");

            watchHuman(
                "Turnstileの初期化が完了しませんでした。"
            );

            const script = document.createElement("script");

            script.id = "turnstile-script";

            script.src =
                "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=rrTurnstileLoaded";

            script.onerror = function() {

                clearTimeout(humanTimer);

                updateHuman(
                    false,
                    "安全確認の読み込みに失敗しました。"
                );

                script.remove();

            };

            document.head.append(script);

        });


    // 安全確認トークンを取得する
    function humanToken() {

        const token =
            widgetId !== null && humanReady
                ? window.turnstile.getResponse(widgetId)
                : null;

        if (!token) {
            throw new Error("bot_not_ready");
        }

        humanUsed = true;

        updateHuman(false, "安全確認済み（通信中）");

        return token;

    }


    // 安全確認の状態を更新する
    function resetHuman() {

        // 認証コード発行済み、またはログイン完了
        if (pending || !stepThree.hidden) {

            humanUsed = false;

            clearTimeout(humanTimer);

            if (widgetId !== null) {

                window.turnstile.remove(widgetId);

                widgetId = null;
            }

            widget.hidden = true;
            humanMessage.hidden = true;

            verifyButton.disabled = !pending;

            return;
        }

        // ユーザー名入力画面へ戻った場合
        widget.hidden = false;
        humanMessage.hidden = false;

        if (widgetId === null && apiLoaded) {

            humanUsed = false;

            renderHuman();

        } else if (humanUsed && widgetId !== null) {

            humanUsed = false;

            updateHuman(false, "安全確認を更新しています。");

            watchHuman("安全確認から応答がありません。");

            window.turnstile.reset(widgetId);

        }
    }


    // エラーを画面に表示
    function showError(error) {

        const messages = {
            auth_unavailable:
                "現在、ログイン機能は準備中です。",
            bot_not_ready:
                "安全確認が完了していません。",
            bot_verification_failed:
                "安全確認に失敗しました。再試行してください。",
            invalid_challenge:
                "認証コードが無効か、期限切れです。",
            comment_not_verified:
                "認証コメントを確認できませんでした。",
            too_many_requests:
                "認証コードの発行上限に達しました。",
            verify_limit:
                "確認回数の上限に達しました。認証コードを再発行してください。",
            scratch_unavailable:
                "現在Scratchとの通信ができません。"
        };

        status.textContent =
            messages[error.message] ||
            "通信に失敗しました。再試行してください。";
    }


    // 認証コード発行ボタン
    form.addEventListener("submit", async function(event) {

        event.preventDefault();

        if (busy) return;

        busy = true;
        status.textContent = "通信中です…";

        try {

            // 入力されたユーザー名を取得
            const username =
                form.querySelector("#scratch-username")
                    .value.trim();

            // ブラウザだけが持つ秘密を生成
            const secret = encode(
                crypto.getRandomValues(new Uint8Array(32))
            );

            // 照合情報を作成
            const verifier = encode(new Uint8Array(
                await crypto.subtle.digest(
                    "SHA-256",
                    new TextEncoder().encode(secret)
                )
            ));

            // Workersへデータを送信
            const data = await api("/api/auth/start", {
                username,
                verifier,
                turnstileToken: humanToken()
            });

            // 本人確認用の情報を一時保存
            pending = {
                code: data.code,
                secret
            };

            // 受け取った認証コードを表示
            codeText.textContent = data.code;

            modal.querySelector(".authentication-user")
                .textContent = username;

            stepOne.hidden = true;
            stepTwo.hidden = false;

            status.textContent = "";

        } catch (error) {

            showError(error);

        } finally {

            busy = false;
            resetHuman();

        }
    });


    // 認証コードをコピーする
    modal.querySelector(".copy-code")
        .addEventListener("click", async function() {

            if (!pending) return;

            try {

                await navigator.clipboard.writeText(
                    pending.code
                );

                this.textContent = "コピーしました";

            } catch {

                this.textContent = "コピーできませんでした";

            }
        });


    // ユーザー名入力画面へ戻る
    modal.querySelector(".modal-back")
        .addEventListener("click", function() {

            if (busy) return;

            pending = null;
            codeText.textContent = "";

            stepOne.hidden = false;
            stepTwo.hidden = true;
            verifyButton.disabled = true;
            status.textContent = "";

            resetHuman();
        });


    // 本人確認を依頼する
    verifyButton.addEventListener("click", async function() {

        if (busy || !pending) return;

        busy = true;
        verifyButton.disabled = true;
        status.textContent = "本人確認中です…";

        try {

            const data = await api("/api/auth/verify", {
                code: pending.code,
                secret: pending.secret
            });

            // 発行されたトークンでログイン状態を確認
            const session = await api(
                "/api/session",
                undefined,
                data.token
            );

            if (!session.user) {
                throw new Error("invalid_session");
            }

            // ログイン情報を保存
            rrSaveSession(data.token, session.user);

            pending = null;

            // 共通ヘッダーを更新
            rrRenderHeader(session.user);

            // ログイン完了画面
            modal.querySelector(".login-complete-name")
             .textContent =
                 session.user.display_name ||
                 session.user.username;

            const completeIcon =
                modal.querySelector(".login-complete-icon");

            completeIcon.src =
                rrAvatarURL(session.user.id);

            completeIcon.hidden = false;

            stepTwo.hidden = true;
            stepThree.hidden = false;
            status.textContent = "";

            // プロフィール閲覧中なら閉じた後に更新
            if (["profile", "detail"].includes(document.body.dataset.page)) {

                if (modal.open) {

                    modal.addEventListener("close", function() {
                        location.reload();
                    }, { once: true });

                } else {
                    location.reload();
                }
            }

        } catch (error) {

            showError(error);

        } finally {

            busy = false;
            resetHuman();

        }
    });


    // アカウントメニューからプロフィールへ移動
    function openProfile(mode) {

        getCurrentUser().then(function(user) {

            if (!user) return;

            const params = new URLSearchParams({
                user: user.username,
                mode: mode
            });

            location.href =
                "/Re-Ratch-News/profile/profile.html?"
                + params.toString();

        });
    }

    document.querySelector(".profile-link")
        .addEventListener("click", function() {
            openProfile("articles");
        });

    document.querySelector(".my-articles-link")
        .addEventListener("click", function() {
            openProfile("articles");
        });

    document.querySelector(".saved-articles-link")
        .addEventListener("click", function() {
            openProfile("saved");
        });


    // ログアウト
    document.querySelector(".logout-button")
        .addEventListener("click", async function() {

            if (busy) return;

            busy = true;

            try {

                // サーバー側でセッションを失効
                await api("/api/logout", {}, rrToken);

                // ブラウザ側のログイン情報も削除
                rrSaveSession(null, null);

                location.reload();

            } catch {

                alert("ログアウトできませんでした。");

            } finally {

                busy = false;

            }
        });


    // ページを開いたときのログイン状態の復元
    const loginButton =
        document.querySelector(".login-button");

    loginButton.disabled = true;

    getCurrentUser().then(function(user) {

        rrRenderHeader(user);

    }).finally(function() {

        loginButton.disabled = false;

    });


    // ブラウザの戻る操作による古い画面の復元対策
    window.addEventListener("pageshow", function(event) {

        if (event.persisted) {
            location.reload();
        }

    });
}

// 記事投稿モーダルの初期化を行う関数
function initPostPreview() {

    // 投稿モーダルのHTML要素を取得
    const modal = document.querySelector(".post-modal");

    // 投稿モーダルが存在しない場合は終了
    if (!modal) return;

    // URL入力欄
    const input = modal.querySelector("#project-url");

    // 記事情報の取得ボタン
    const fetchButton = modal.querySelector(".post-fetch");

    // 新しく追加：投稿確定ボタン
    const submitButton = modal.querySelector(".post-submit");

    // エラーメッセージなどの表示場所
    const message = modal.querySelector(".post-message");

    // 投稿ボタン付近のメッセージ表示場所
    const submitMessage =
    modal.querySelector(".post-submit-message");

    // プレビュー全体の表示場所
    const preview = modal.querySelector(".post-preview");

    // 取得前に表示する案内文
    const placeholder = modal.querySelector(".post-placeholder");

    // 取得した記事を表示する場所
    const result = modal.querySelector(".post-result");

    // 記事タイトル・画像・本文のHTML要素
    const title = modal.querySelector(".post-title");
    const image = modal.querySelector(".post-image");
    const body = modal.querySelector(".post-body");

    // 現在、取得制限によって操作を禁止しているか
    let coolingDown = false;

    // プレビュー取得に成功した作品のURL
    // 最初は取得していないのでnull
    let readyUrl = null;

    // 投稿回数制限によって停止中かどうか
    let submitCoolingDown = false;


    // プレビューを取得前の状態に戻す関数
    // 引数なし・戻り値なし
    function resetPreview() {

        // プレビュー済みURLを消す
        readyUrl = null;

        // 投稿ボタンを無効にする
        submitButton.disabled = true;

        // 取得した記事の表示領域を隠す
        result.hidden = true;

        // 取得前の案内文を表示する
        placeholder.hidden = false;

        // プレビュー取得済みを表すCSSクラスを削除
        preview.classList.remove("is-ready");

        // URLが変更された場合などに案内文を戻す
        submitMessage.textContent =
        "記事情報を取得してから投稿してください。";
    }


    // URLが変更されたら古いプレビューを隠す
    input.addEventListener("input", resetPreview);


    // 取得ボタンが押された場合に実行する
    // asyncによって関数内でawaitが使える
    fetchButton.addEventListener("click", async function() {

        // 古いプレビューを隠す
        resetPreview();

        // 取得中に再びボタンが押されることを防ぐ
        fetchButton.disabled = true;

        // 通信中のURL変更を防ぐ
        input.disabled = true;

        // 利用者に取得中であることを伝える
        message.textContent = "記事情報を取得しています……";

        try {

            // 入力されたURLをWorkerへ送信する
            // 取得した記事情報をarticleに格納する
            const article = await rrRequest(
                "/api/articles/preview",
                { url: input.value },
                rrToken
            );
            
            title.textContent = article.title;
            
            image.src= article.image;

            body.textContent = article.body + "......";

            // 記事データの表示領域を表示する
            result.hidden = false;

            // 取得前の案内文を隠す
            placeholder.hidden = true;

            // CSSを取得成功時のデザインに変更
            preview.classList.add("is-ready");

// Workersが投稿可能と判断した場合
if (article.canSubmit === true) {

    readyUrl = input.value;

    submitButton.disabled = submitCoolingDown;

    if (submitCoolingDown) {
        submitMessage.textContent =
            "投稿回数の上限に達しました。お待ちください。";
    } else {
        submitMessage.textContent =
            "記事の内容を確認してから投稿してください。";
    }

} else {

    // プレビューは表示するが、投稿はさせない
    readyUrl = null;
    submitButton.disabled = true;

    submitMessage.textContent =
        "現在は記事を投稿できません。公開状況や運営からの通知をご確認ください。";
}

            message.textContent = "記事情報を取得しました。";


        } catch (error) {

            // Workerが返すエラー名と
            // 利用者に表示する文章の対応表
            const messages = {

                login_required:
                    "ログインし直してください。",

                invalid_project_url:
                    "Scratchの作品URLを入力してください。",

                project_not_found:
                    "作品が見つかりません。共有状態を確認してください。",

                project_not_public:
                    "共有されていない作品は投稿できません。",

                not_project_owner:
                    "自分が制作した作品のみ投稿できます。",

                scratch_unavailable:
                    "Scratchとの通信に失敗しました。",

                too_many_requests:
                    "取得回数の上限に達しました。1分ほど経ってから再試行してください。"
            };

            // error.messageには発生したエラー名が入る
            // 対応する文章がなければ共通エラーを表示する
            message.textContent =
                messages[error.message] ||
                "記事情報を取得できませんでした。再試行してください。";


            // 取得回数の制限に達した場合
            if (error.message === "too_many_requests") {

                // 取得ボタンを無効のままにする
                coolingDown = true;

                // 60秒後に指定した関数を実行する
                setTimeout(function() {

                    coolingDown = false;

                    // 取得ボタンを再び有効化する
                    fetchButton.disabled = false;

                    message.textContent =
                        "記事情報を再取得できます。";

                }, 60000);
            }

        } finally {

            // 成功・失敗のどちらでも実行される

            // 取得制限中ならtrue、そうでなければfalse
            fetchButton.disabled = coolingDown;

            // URL入力欄を再び操作できるようにする
            input.disabled = false;
        }
    });

    // 投稿ボタンが押された場合
submitButton.addEventListener("click", async function() {

    // プレビュー取得前や投稿制限中は実行しない
    if (readyUrl === null || submitCoolingDown) {
        return;
    }

    // 通信中の操作を禁止する
    submitButton.disabled = true;
    fetchButton.disabled = true;
    input.disabled = true;

    // 利用者に通信中であることを伝える
    message.textContent = "記事を投稿しています……";

    try {

        // Workersの投稿確定APIへURLを送信する
        await rrRequest(
            "/api/articles/submit",
            { url: readyUrl },
            rrToken
        );

        // 投稿成功時にはプレビューを初期状態に戻す
        resetPreview();

        message.textContent = "記事を投稿しました。";

       // 再読み込み後の通知を保存
try {
    sessionStorage.setItem(
        "rr-toast",
        "記事を投稿しました"
    );
} catch (error) {
    console.warn(
        "通知の保存に失敗しました",
        error
    );
}

        // ページを再読み込みする
        window.location.reload();
        
    } catch (error) {

       // 既に掲載されている記事の場合
if (error.message === "already_published") {

    resetPreview();
    message.textContent = "";

    if (modal.open) {
        modal.close();
    }

    showArticleActionError(error);

    return;
}

        // エラー名と表示メッセージの対応表
        const messages = {

            submit_unavailable:
                "現在は投稿機能の公開準備中です。",

            too_many_requests:
                "投稿回数の上限に達しました。1分ほどお待ちください。",

            login_required:
                "ログインし直してください。",

            project_not_public:
                "作品の共有状態を確認してください。",

            not_project_owner:
                "自分の作品のみ投稿できます。",

            project_not_found:
                "作品が見つかりません。",

            scratch_unavailable:
                "Scratchとの通信に失敗しました。"
        };

        // エラーに応じた文章を表示
        const restrictionText = rrModerationUI?.restrictionMessage(error);
        message.textContent = restrictionText || messages[error.message] ||
            "投稿結果を確認できませんでした。再試行してください。";
        if (restrictionText) {
            readyUrl = null;
            submitMessage.textContent = restrictionText;
        }

        // 投稿回数制限の場合
        if (error.message === "too_many_requests") {

            submitCoolingDown = true;

            // 60秒後に投稿制限状態を解除
            setTimeout(function() {

                submitCoolingDown = false;

                // 有効なプレビューが残っている場合
                if (readyUrl !== null) {
                    submitButton.disabled = false;
                    message.textContent = "投稿を再試行できます。";
                }

            }, 60000);
        }

    } finally {

        // 成功・失敗にかかわらず入力欄を再有効化
        input.disabled = false;
        fetchButton.disabled = coolingDown;

        // プレビューなし・投稿制限中なら無効
        submitButton.disabled =
            readyUrl === null || submitCoolingDown;
    }
});
    

}

// 通知メニューの初期化
function initNotifications() {

    const menu = document.querySelector(".notification-menu");
    if (!menu) return;

    const bell = menu.querySelector(".notification-button");
    const badge = menu.querySelector(".notification-count");
    const list = menu.querySelector(".notification-list");
    const status = menu.querySelector(".notification-status");
    const more = menu.querySelector(".notification-more");

    if (!bell || !badge || !list || !status || !more) return;

    let before = null;
    let busy = false;
    let unreadCount = 0;

    // 未読件数をベルに表示する
    function showCount(count) {

        unreadCount = count;

        badge.hidden = count === 0;

        badge.textContent =
            count >= 100 ? "99+" : String(count);

       const total = menu.querySelector(
    ".notification-unread-total"
);

if (total) {

    total.hidden = count === 0;
    total.textContent = "未読 " + count + "件";

}

        bell.setAttribute(
            "aria-label",
            count === 0
                ? "通知"
                : "通知（未読 " + badge.textContent + "件）"
        );
    }

   // 未読件数だけを取得する
let countBusy = false;
let countVersion = 0;

async function refreshUnreadCount() {

    if (menu.hidden || busy || countBusy) return;

    countBusy = true;

    const version = countVersion;

    try {

        const data = await rrRequest(
            "/api/notifications/list?count_only=1",
            undefined,
            rrToken
        );

        if (
            !Number.isSafeInteger(data.unread_count) ||
            data.unread_count < 0
        ) {
            throw new Error("invalid_response");
        }

        if (version === countVersion && !menu.hidden) {
            showCount(data.unread_count);
        }

    } catch (error) {

        console.warn(
            "通知件数を取得できませんでした。",
            error
        );

    } finally {

        countBusy = false;

    }
}

menu.addEventListener(
    "rr-notification-refresh",
    refreshUnreadCount
);


    // 通知1件分のHTMLを作る
    function createNotice(notice) {

        const item = document.createElement("li");
        const link = document.createElement("a");

        link.className = "notification-item";

        // 対象記事・コメントへのリンク
        link.href =
            "/Re-Ratch-News/article/article.html?id=" +
            notice.article_id +
            "&comment=" + notice.comment_id +
            "#comments";

// 通知の種類
const type = document.createElement("strong");

type.className = "notification-type";

type.textContent = notice.type === "comment_reply"
    ? "コメントへの返信"
    : "記事へのコメント";


// 通知元ユーザー
const actor = document.createElement("span");

actor.className = "notification-actor";
actor.textContent = notice.actor + " さん";


// 記事タイトル
const title = document.createElement("span");

title.className = "notification-title";
title.textContent = notice.article_title;


// 通知日時
const time = document.createElement("time");

time.textContent = commentDate(notice.created_at);


// 通知内容をまとめる
const content = document.createElement("div");

content.className = "notification-content";

content.append(type, actor, title, time);


// プロフィール画像
const avatar = document.createElement("span");

avatar.className = "notification-avatar";

if (
    Number.isSafeInteger(notice.actor_id) &&
    notice.actor_id > 0
) {

    const img = document.createElement("img");

    img.alt = "";
    img.loading = "lazy";

    img.addEventListener("load", () => {

        avatar.classList.add("has-avatar");

    });

    img.addEventListener("error", () => {

        img.remove();

    });

    avatar.append(img);

    img.src = rrAvatarURL(notice.actor_id);

}

link.append(avatar, content);

item.append(link);

        // 未読通知の場合
        if (notice.read_at === null) {

            link.classList.add("is-unread");

            let opening = false;

            link.addEventListener("click", async function(event) {

                if (notice.read_at !== null) return;

                // 新しいタブで開く操作はそのまま許可
                if (
                    event.metaKey || event.ctrlKey ||
                    event.shiftKey || event.altKey
                ) return;

                // 既読処理が終わるまでページ移動を止める
                event.preventDefault();

                if (opening) return;

                opening = true;

                try {

                    // Workersに既読処理を依頼
                    const result = await rrRequest(
                        "/api/notifications/read",
                        { id: notice.id },
                        rrToken
                    );

                    if (result.ok !== true) {
                        throw new Error("invalid_response");
                    }

                    // 画面上でも既読状態に変更
                    notice.read_at = Date.now();

                    link.classList.remove("is-unread");

                    if (unreadCount < 100) {
                        showCount(Math.max(0, unreadCount - 1));
                    }

                    // メニューを閉じて記事へ移動
                    menu.open = false;

                    location.assign(link.href);

                } catch {

                    status.hidden = false;

                    status.textContent =
                        "既読処理に失敗しました。もう一度押してください。";

                    opening = false;

                }
            });
        }

        return item;
    }


    // 通知一覧を取得する
    async function loadNotifications(reset) {

        // 通信の重複を防ぐ
        if (busy) return;

        busy = true;

        // 最新の通知を取得する場合
        if (reset) {

            before = null;

            list.replaceChildren();


        }

        status.hidden = false;
        status.textContent = "通知を読み込んでいます...";
        more.hidden = true;
        more.disabled = true;

        try {

            let path = "/api/notifications/list";

            // 古い通知を追加取得する場合
            if (before !== null) {
                path += "?before=" + before;
            }

            // Workersに問い合わせる
            const data = await rrRequest(
                path,
                undefined,
                rrToken
            );

            // 取得した情報の形式を確認
            if (
                !Array.isArray(data.notifications) ||
                !Number.isSafeInteger(data.unread_count) ||
                data.unread_count < 0 ||
                (
                    data.has_more &&
                    (
                        !Number.isSafeInteger(data.next_before) ||
                        data.next_before <= 0
                    )
                )
            ) {
                throw new Error("invalid_response");
            }

            // 通知のIDなどを確認
            for (const notice of data.notifications) {

                if (
                    !Number.isSafeInteger(notice.id) ||
                    notice.id <= 0 ||
                    !Number.isSafeInteger(notice.article_id) ||
                    notice.article_id <= 0 ||
                    !Number.isSafeInteger(notice.comment_id) ||
                    notice.comment_id <= 0 ||
                    !["article_comment", "comment_reply"]
                        .includes(notice.type)
                ) {
                    throw new Error("invalid_response");
                }

            }

            // 通知を1件ずつ画面へ追加
            for (const notice of data.notifications) {

                list.append(createNotice(notice));

            }

            countVersion++;
            showCount(data.unread_count);

            before = data.next_before;

            more.hidden = data.has_more !== true;
            more.textContent = "さらに表示";

            status.hidden = list.children.length > 0;
            status.textContent = "通知はありません。";

        } catch {

            status.hidden = false;

            status.textContent =
                "通知を取得できませんでした。再試行してください。";

            more.hidden = false;
            more.textContent = "再試行";

        } finally {

            busy = false;
            more.disabled = false;

        }

    }


    // ベルを開いたときだけ最新の通知を取得
    menu.addEventListener("toggle", function() {

        if (menu.open && !menu.hidden) {

            loadNotifications(true);

        }

    });


    // 古い通知の取得・通信失敗時の再試行
    more.addEventListener("click", function() {

        loadNotifications(false);

    });
}

function initSharedHeader() {

    /* アカウント・通知メニュー */

    const headerMenus = document.querySelectorAll(
        ".account-menu, .notification-menu"
    );

    document.addEventListener("click", function(event) {

        headerMenus.forEach(function(menu) {

            if (!menu.contains(event.target)) {
                menu.open = false;
            }

        });

    });


    /* モーダルの設定 */

    setupModal(".login-button", ".login-modal");

    setupModal(".post-button", ".post-modal");


    /* ログイン画面 */

// 通知メニューの初期化
if (rrModerationUI) {
    rrModerationUI.initNotifications({
        request: (path, body) => rrRequest(path, body, rrToken),
        avatar: rrAvatarURL,
        date: commentDate
    });
} else {
    initNotifications();
}

// ログイン画面の初期化
initLogin();

// 記事投稿画面の初期化
initPostPreview();

}



/* メンテナンスモード */

const maintenanceMode = true;

const params = new URLSearchParams(location.search);

if (params.has("preview")) {

    sessionStorage.setItem("previewMode", "true");

}

const previewMode =
    sessionStorage.getItem("previewMode") === "true";


/* サイトの起動 */

async function startSite() {

        // 旧GitHub Pagesから正式サイトへ転送
    if (location.origin === "https://riki-kusa.github.io") {

        location.replace(
            RR_PROD_ORIGIN +
            location.pathname +
            location.search +
            location.hash
        );

        return;
    }

    if (maintenanceMode && !previewMode) {
        location.replace(
            "/Re-Ratch-News/maintenance.html"
        );
        return;
    }

    const headerReady = loadSharedHeader()
        .then(function() {

            initSharedHeader();
            return true;

        })
        .catch(function(error) {

            console.error(
                "ヘッダーの初期化に失敗:",
                error
            );

            return false;

        });

    try {

        await getArticles(headerReady);

    } catch (error) {

        console.error(
            "ページの初期化に失敗:",
            error
        );

        const message = document.createElement("p");

        message.textContent =
            "ページの読み込みに失敗しました。再読み込みしてください。";

        document.querySelector("main")?.prepend(message);

    }
}

let rrModerationUI = null;

import("/Re-Ratch-News/moderation-ui.js")
    .then(module => {
        rrModerationUI = module;
        RR_REPORTS_ENABLED = true;
    })
    .catch(error => {
        console.error("管理機能の読み込みに失敗しました。", error);
    })
    .then(() => startSite());

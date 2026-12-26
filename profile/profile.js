
async function initProfilePage(headerReady) { 

    const q = selector => document.querySelector(selector);

    const initialParams = new URLSearchParams(location.search);

    const username = initialParams.get("user") || "";

    const main = q(".profile-main");

    if (!/^[a-zA-Z0-9_-]{1,20}$/.test(username)) {
        main.textContent = "プロフィールのユーザー名を指定してください。";
        return;
    }


    // 仮のプロフィール表示を停止
    const isMock = false;

    // 現在ログインしている利用者を取得
    const viewer = await getCurrentUser();

    // 閲覧しているプロフィールが本人のものか確認
    const isOwner =
        viewer !== null &&
        viewer.username.toLowerCase() ===
            username.toLowerCase();


    // 公開記事・参加シリーズの件数（D1で集計）
    let articleCount = null;
    let seriesCount = null;


    /* プロフィールの基本情報 */

// 取得したプロフィール情報を画面に反映する
function renderProfileIdentity(user) {

    // Scratchのユーザー名
    const scratchName = user?.username || username;

    // 表示名がなければScratchユーザー名を使用
    const displayName =
        user?.display_name || scratchName;

    // 自己紹介がない場合は空文字列
    const profileBio = user?.bio || "";

    document.title =
        displayName + " | Re:Ratch News";

    q(".profile-username").textContent =
        displayName;

    const bioElement = q(".profile-bio");

    bioElement.textContent = profileBio;
    bioElement.hidden = !profileBio;

    // Scratchユーザー名とプロフィールへのリンク
    const scratchLink = q(".profile-scratch-link");

    scratchLink.href =
        "https://scratch.mit.edu/users/" +
        encodeURIComponent(scratchName) + "/";

    scratchLink.textContent =
        "@" + scratchName + " ↗";

    scratchLink.title = "Scratchプロフィール";
}

// 取得前の情報を表示
renderProfileIdentity(isOwner ? viewer : null);

// 閲覧している人のプロフィール情報
const profilePromise = isOwner
    ? Promise.resolve(viewer)
    : rrGetPublicUser(username);

// APIから取得した情報を表示する
profilePromise.then(renderProfileIdentity);

    profilePromise.then(function(user) {

    const button = q(".profile-report");

    if (!user || isOwner || !viewer) return;

    button.hidden = false;

    button.disabled =
        !RR_REPORTS_ENABLED && !RR_REPORT_PREVIEW;

    button.addEventListener("click", () => {

        openRRReport(
            "user",
            {
                id: user.id,
                name: user.username || username,
                meta: "Scratchアカウント",
                avatarId: user.id
            },
            button,
            headerReady
        );
    });

});

    profilePromise.then(function(user) {

        if (!user) return;

        const avatar = q(".profile-avatar");
        const image = document.createElement("img");

        image.alt = "Scratchプロフィール画像";

        image.onload = function() {

            avatar.replaceChildren(image);
            avatar.classList.add("has-avatar");

        };

        image.src = rrAvatarURL(user.id, 100);

    });

    q(".profile-article-count").textContent = "—";

    q(".profile-series-count").textContent = "—";


    /* 確認用の仮データ */

    const mockFollowing = isMock
        ? [
            { name: "SampleScratcher", count: 8 },
            { name: "CreativeLab", count: 12 }
          ]
        : [];

    const mockFollowers = isMock
        ? [
            { name: "PreviewUser", count: 3 },
            { name: "GameDeveloper", count: 5 }
          ]
        : [];


    let bio = isMock
        ? "ScratchでゲームやWebサイトを制作しています。\n主に技術解説や開発記録を投稿しています。"
        : "";

    let followingCount = null;
    let followerCount = null;

    if (isMock) {

        q(".profile-bio").textContent = bio;
        q(".profile-bio").hidden = false;

        q(".profile-joined").textContent =
            "2026年12月から参加（表示例）";

        q(".profile-joined").hidden = false;

        q(".profile-following-count").textContent =
            mockFollowing.length;

        q(".profile-follower-count").textContent =
            mockFollowers.length;

        const previewNotice = document.createElement("p");

        previewNotice.textContent =
            "UI確認用：プロフィール・フォロー・履歴は仮データです。";

        previewNotice.style.cssText =
            "font-size:12px;color:#950101;margin-bottom:18px;";

        main.prepend(previewNotice);

    }


    /* 本人限定の表示 */

    main.querySelectorAll("[data-owner-only]")
        .forEach(function(element) {
            element.hidden = !isOwner;
        });

    const followButton = q(".profile-follow-button");
    followButton.hidden=isOwner;
    followButton.disabled=true;

    profilePromise.then(user=>{
        if(!user)return;
        return initRRFollow(user.id,viewer,[followButton],headerReady,data=>{
            const oldFollowerCount=followerCount;
            followingCount=data.following_count;
            followerCount=data.follower_count;
            q(".profile-following-count").textContent=followingCount.toLocaleString("ja-JP");
            q(".profile-follower-count").textContent=followerCount.toLocaleString("ja-JP");
            if (currentMode==="followers" && oldFollowerCount!==null && oldFollowerCount!==followerCount) {
                renderProfileMode();
            }
            if(currentMode==="following"||currentMode==="followers"){
                const count=currentMode==="following"?followingCount:followerCount;
                q(".profile-content-title").textContent=count+"人";
            }
        });
    });

    /* 以下の続きにタブ切り替え処理を記述 */

  
    const modeNames = {
        articles: "投稿記事",
        series: "参加シリーズ",
        following: "フォロー中",
        followers: "フォロワー",
        saved: "保存した記事"
    };

    const privateModes = ["saved"];

    const grid = q(".profile-grid");
    const people = q(".profile-people");
    const empty = q(".profile-empty");
    const sort = q(".profile-sort");

    // 公開記事・シリーズの読み込みと追加表示
    const more = document.createElement("button");
    more.type = "button";
    more.className = "article-more";
    more.textContent = "もっと見る";
    more.hidden = true;
    people.after(more);

    let version = 0;
    let currentMode = "";
    let nextOffset = 0;
    let loading = false;
    let countRequest = null;

    function requestProfilePage(mode, offset, order) {

    // 保存記事の場合は本人専用APIを利用
    if (mode === "saved") {

        return rrRequest(
            "/api/me/saves?offset=" +
            encodeURIComponent(offset),
            undefined,
            rrToken
        );
    }

    // 従来の公開プロフィールの取得処理
    const params = new URLSearchParams({
        user: username,
        mode: mode,
        sort: order === "old" ? "old" : "new",
        offset: String(offset)
    });

    return rrRequest("/api/articles/profile?" + params);
}

    function updateCounts(data) {
        if (!Number.isSafeInteger(data.article_count) ||
            !Number.isSafeInteger(data.series_count)) {
            throw new Error("invalid_profile_counts");
        }

        articleCount = data.article_count;
        seriesCount = data.series_count;
        q(".profile-article-count").textContent = articleCount;
        q(".profile-series-count").textContent = seriesCount;
    }

    // フォロー等のタブを最初に開いた場合も件数だけは表示する
    function ensureCounts() {
        if (articleCount !== null || countRequest) return;
        countRequest = requestProfilePage("articles", 0, "new")
            .then(function(data) {
                if (articleCount === null) updateCounts(data);
            })
            .catch(function() {
                // 件数を取得できない場合は「—」のままにする
            })
            .finally(function() {
                countRequest = null;
            });
    }

    async function loadPublicPage(
    mode,
    requestVersion,
    offset
) {

    // 本人以外は保存記事を取得しない
    if (mode === "saved" && !isOwner) return;

    if (requestVersion !== version || loading) return;

    loading = true;
    more.disabled = true;
    more.textContent = "読み込み中…";

    if (offset === 0) {
        showEmpty("読み込み中…");
    }

    try {

        const data = await requestProfilePage(
            mode,
            offset,
            sort.value
        );

        // タブを切り替えていたら古い応答を無視
        if (requestVersion !== version) return;

        // シリーズ以外では記事一覧を使用
        const list = mode === "series"
            ? data.series
            : data.articles;

        if (
            !Array.isArray(list) ||
            typeof data.has_more !== "boolean"
        ) {
            throw new Error("invalid_profile_response");
        }

        // 保存記事の件数
        if (mode === "saved") {

            if (offset === 0) {

                if (
                    !Number.isSafeInteger(data.saved_count) ||
                    data.saved_count < 0
                ) {
                    throw new Error("invalid_saved_count");
                }

                q(".profile-content-title").textContent =
                    data.saved_count + "件の記事";
            }

        } else {

            // 従来の記事数とシリーズ数の表示処理
            updateCounts(data);

            q(".profile-content-title").textContent =
                mode === "articles"
                    ? articleCount + "件の記事"
                    : seriesCount + "件のシリーズ";
        }

        empty.hidden = true;

        // 記事カードの表示
        if (mode !== "series") {

            if (offset === 0 && list.length === 0) {

                showEmpty(
                    mode === "saved"
                        ? "保存した記事はありません。"
                        : "表示できる記事がありません。"
                );
            }

            // 保存記事には投稿者用の管理ボタンを表示しない
            renderProfileArticles(
                list,
                mode === "articles" && isOwner
            );

        } else {

            if (offset === 0 && list.length === 0) {
                showEmpty(
                    "参加しているシリーズはありません。"
                );
            }

            renderProfileSeries(list);
        }

        nextOffset = offset + list.length;

        more.textContent = "もっと見る";

        more.hidden =
            !data.has_more || list.length === 0;

    } catch (error) {

        if (requestVersion !== version) return;

        showEmpty(
            error.message === "login_required"
                ? "保存記事を見るには再度ログインしてください。"
                : offset === 0
                    ? "プロフィール情報を取得できませんでした。"
                    : "続きの情報を取得できませんでした。"
        );

        more.textContent = "再試行";
        more.hidden = false;

    } finally {

        if (requestVersion === version) {

            loading = false;
            more.disabled = false;
        }
    }
}

    more.addEventListener("click", function() {

    if (["following","followers"].includes(currentMode)) {
        loadPeoplePage(currentMode,version,nextOffset);
    } else if (
        ["articles", "series", "saved"]
            .includes(currentMode)
    ) {
        loadPublicPage(
            currentMode,
            version,
            nextOffset
        );
    }
});


    function profileURL(mode, user = username) {

        const url = new URL(location.href);

        url.searchParams.set("user", user);
        url.searchParams.set("mode", mode);

        if (user !== username) {
            url.searchParams.delete("profile-ui");
        }

        return url.href;

    }

    main.querySelectorAll("[data-profile-mode]")
        .forEach(function(link) {

            link.href = profileURL(
                link.dataset.profileMode
            );

            link.addEventListener("click", function(event) {

                if (
                    event.ctrlKey ||
                    event.metaKey ||
                    event.shiftKey ||
                    event.altKey
                ) {
                    return;
                }

                event.preventDefault();

                history.pushState(null, "", link.href);

                renderProfileMode();

            });

        });


    function showEmpty(message) {

        empty.textContent = message;
        empty.hidden = false;

    }


    function renderProfileMode() {

        const params = new URLSearchParams(location.search);

        let mode = params.get("mode") || "articles";

        if (!Object.hasOwn(modeNames, mode)) {
            mode = "articles";
        }

        const requestVersion = ++version;
        currentMode = mode;
        nextOffset = 0;
        loading = false;
        more.hidden = true;
        more.disabled = false;
        more.textContent = "もっと見る";

        if (mode !== "articles" && mode !== "series") ensureCounts();

        grid.replaceChildren();
        people.replaceChildren();

        grid.classList.remove("series-grid");

        empty.hidden = true;

        q(".profile-private-message").hidden = true;
        q(".profile-private-label").hidden = true;

        q(".profile-content-heading").hidden = false;

        const modeCounts = {

    articles: articleCount,

    series: seriesCount,

    following: followingCount,

    followers: followerCount,

    saved: null


};

const modeUnits = {

    articles: "件の記事",

    series: "件のシリーズ",

    following: "人",

    followers: "人",

    saved: "件の記事"

};

const contentCount = modeCounts[mode];

q(".profile-content-title").textContent =
    contentCount === null
        ? ""
        : contentCount + modeUnits[mode];


        /* 選択中のタブ */

        main.querySelectorAll(".profile-tab")
            .forEach(function(tab) {

                const active =
                    tab.dataset.profileMode === mode;

                tab.classList.toggle("is-active", active);

                if (active) {
                    tab.setAttribute("aria-current", "page");
                } else {
                    tab.removeAttribute("aria-current");
                }

            });


        /* 本人限定の情報 */

        if (privateModes.includes(mode) && !isOwner) {

            q(".profile-content-heading").hidden = true;
            q(".profile-private-message").hidden = false;

            return;

        }

        q(".profile-private-label").hidden =
            !privateModes.includes(mode);

        sort.hidden =
            !["articles", "series"].includes(mode);


        /* 各タブの内容 */

        if (
                ["articles", "series", "saved"].includes(mode)
        ) {

                loadPublicPage(mode, requestVersion, 0);

        
            
        } else if (mode === "following" || mode === "followers") {
            loadPeoplePage(mode,requestVersion,0);
        }

    }

  
    function renderProfileArticles(list, canManage) {

        const template = q("#profile-article-template");

        list.forEach(function(article) {

            const item =
                template.content.firstElementChild.cloneNode(true);

const card =
    item.querySelector(".profile-article-link");

const thumbnail =
    item.querySelector(".profile-thumbnail-link");

const articleURL =
    "../article/article.html?id=" +
    encodeURIComponent(article.id);

card.href = articleURL;

thumbnail.href = articleURL;

setArticleImage(
    thumbnail.querySelector("img"),
    article.image,
    "../kari.png"
);

            card.querySelector(".popular-title").textContent =
                article.title;

            card.querySelector(".popular-date").textContent =
                new Date(article.published_at)
                    .toLocaleDateString("ja-JP", {
                        timeZone: "Asia/Tokyo"
                    });

            item.querySelector(".profile-card-menu").hidden =
                !canManage;

// 記事の作者本人にだけ操作メニューを表示
const menu = item.querySelector(".profile-card-menu");

const ownsArticle =
    canManage &&
    viewer !== null &&
    viewer.id === article.author_id;

menu.hidden = !ownsArticle;

if (ownsArticle) {
    bindArticleManagement(
        article,
        menu.querySelector(".profile-update-article"),
        menu.querySelector(".profile-delete-article"),
        menu,
        null,
        headerReady
    );
}

            grid.append(item);

        });

    }


    function renderProfileSeries(list) {

        grid.classList.add("series-grid");
        const template = q("#profile-series-template");

        list.forEach(function(series) {

            const card =
                template.content.firstElementChild.cloneNode(true);

            card.href =
                "../series/series.html?name=" +
                encodeURIComponent(series.name);

            setArticleImage(
                card.querySelector("img"),
                series.image,
                "../kari.png"
            );

            card.querySelector(".archive-title").textContent =
                series.name;

            card.querySelector(".archive-desc").textContent =
                series.count + "件の記事";

            card.querySelector(".profile-series-info").textContent =
                "投稿者" + series.contributor_count + "人 / " +
                "本人の記事" + series.personal_count + "件";

            grid.append(card);

        });

    }


    // フォロー・フォロワーを30人ずつ読み込む
    async function loadPeoplePage(mode,requestVersion,offset) {
        if (loading || requestVersion !== version) return;
        loading = true;
        more.disabled = true;
        more.textContent = "読み込み中…";
        if (offset === 0) showEmpty("読み込み中…");

        try {
            const user = await profilePromise;
            if (requestVersion !== version) return;
            if (!user) {
                showEmpty("Re:Ratch Newsに登録されていないユーザーです。");
                more.hidden = true;
                return;
            }

            const params = new URLSearchParams({
                user_id:String(user.id),
                mode,
                offset:String(offset)
            });
            const data = await rrRequest("/api/follows/list?" + params,undefined,rrToken);
            if (requestVersion !== version) return;

            if (!Array.isArray(data.users) ||
                typeof data.has_more !== "boolean" ||
                !Number.isSafeInteger(data.total) || data.total < 0) {
                throw Error("invalid_follow_response");
            }

            if (mode === "following") {
                followingCount = data.total;
                q(".profile-following-count").textContent = data.total.toLocaleString("ja-JP");
            } else {
                followerCount = data.total;
                q(".profile-follower-count").textContent = data.total.toLocaleString("ja-JP");
            }
            q(".profile-content-title").textContent = data.total.toLocaleString("ja-JP")+"人";

            empty.hidden = true;
            if (offset === 0 && data.users.length === 0) {
                showEmpty(mode === "following"
                    ? "フォローしているユーザーはいません。"
                    : "フォロワーはいません。");
            }

            renderProfilePeople(data.users);
            nextOffset = offset + data.users.length;
            more.hidden = !data.has_more || data.users.length === 0;
            more.textContent = "もっと見る";
        } catch (error) {
            if (requestVersion !== version) return;
            showEmpty("フォロー情報を取得できませんでした。");
            more.hidden = false;
            more.textContent = "再試行";
        } finally {
            if (requestVersion === version) {
                loading = false;
                more.disabled = false;
            }
        }
    }

    function renderProfilePeople(list) {
        const template = q("#profile-person-template");
        for (const person of list) {
            const card = template.content.firstElementChild.cloneNode(true);
            card.href = profileURL("articles",person.username);
            rrRenderAccountLabel(
                card.querySelector(".profile-person-name"),
                person.display_name,
                person.username
            );
            card.querySelector(".profile-person-count").textContent =
                person.article_count.toLocaleString("ja-JP")+"件の記事";

            const avatar = card.querySelector(".profile-person-avatar");
            const img = document.createElement("img");
            img.alt = "";
            img.loading = "eager";
            img.addEventListener("load",()=>{
                avatar.replaceChildren(img);
                avatar.classList.add("has-avatar");
            });
            img.src = rrAvatarURL(person.id,60);
            avatar.append(img);
            img.addEventListener("error",()=>img.remove());
            people.append(card);
        }
    }

/* プロフィール編集 */

const editForm = q(".profile-edit-form");

const editButton = q(".profile-edit-button");
const cancelButton = q(".profile-edit-cancel");
const saveButton = q(".profile-edit-save");

const usernameHeading = q(".profile-username");
const displayNameInput = q("#profile-display-name-input");

const bioDisplay = q(".profile-bio");
const bioInput = q("#profile-bio-input");
const bioCounter = q(".profile-bio-counter");

const nameEditor = q(".profile-name-editor");
const bioEditor = q(".profile-bio-editor");
const editControls = q(".profile-edit-controls");
const editStatus = q(".profile-edit-status");
const profileActions = q(".profile-actions");

// 編集中かどうか
let editing = false;

// API通信中かどうか
let busy = false;

// 編集前の情報
let originalName = "";
let originalBio = "";

// 本人以外の編集を禁止
editButton.disabled = !isOwner;


// 編集画面のメッセージを表示する
function showEditStatus(message) {

    editStatus.textContent = message;
    editStatus.hidden = !message;
}


// 現在入力されている内容を取得する
function getDraftProfile() {

    return {
        display_name: displayNameInput.value
            .normalize("NFC")
            .trim(),

        bio: bioInput.value
            .replace(/\r\n?/g, "\n")
            .trim()
    };
}


// 入力欄・保存ボタンの状態を更新する
function updateEditControls() {

    const draft = getDraftProfile();

    const nameLength =
        Array.from(draft.display_name).length;

    const bioLength =
        Array.from(draft.bio).length;

    bioCounter.textContent =
        bioLength + " / 200";

    // 編集前と内容が異なるか確認
    const changed =
        draft.display_name !== originalName ||
        draft.bio !== originalBio;

    // 通信中は全ての編集操作を無効化
    displayNameInput.disabled = busy;
    bioInput.disabled = busy;
    cancelButton.disabled = busy;

    // 内容に変更がない場合や文字数超過時は保存不可
    saveButton.disabled =
        !editing ||
        busy ||
        !changed ||
        nameLength > 40 ||
        bioLength > 200;

    saveButton.textContent = busy
        ? "保存中…"
        : "保存する";
}


// プロフィール編集開始
editButton.addEventListener("click", function() {

    if (!isOwner || busy) return;

    // 現在表示されている情報を入力欄に反映
    originalName = usernameHeading.textContent;

    originalBio = bioDisplay.textContent;

    displayNameInput.value = originalName;
    bioInput.value = originalBio;

    editing = true;

    showEditStatus("");

    // 通常表示を非表示
    usernameHeading.hidden = true;
    bioDisplay.hidden = true;
    profileActions.hidden = true;

    // 編集欄を表示
    nameEditor.hidden = false;
    bioEditor.hidden = false;
    editControls.hidden = false;

    editForm.classList.add("is-editing");

    updateEditControls();

    displayNameInput.focus();
});


// 編集画面を閉じる共通処理
function closeEditor() {

    editing = false;

    // 編集欄を非表示
    nameEditor.hidden = true;
    bioEditor.hidden = true;
    editControls.hidden = true;

    // 通常表示へ戻す
    usernameHeading.hidden = false;
    bioDisplay.hidden = !bioDisplay.textContent;
    profileActions.hidden = false;

    editForm.classList.remove("is-editing");

    showEditStatus("");

    editButton.focus();
}


// 編集をキャンセルする
cancelButton.addEventListener("click", function() {

    if (busy) return;

    closeEditor();
});


// 入力内容が変更された際の処理
function onProfileInput() {

    showEditStatus("");

    updateEditControls();
}

displayNameInput.addEventListener(
    "input",
    onProfileInput
);

bioInput.addEventListener(
    "input",
    onProfileInput
);


// プロフィールの保存処理
editForm.addEventListener("submit", async function(event) {

    // 通常のフォーム送信を停止
    event.preventDefault();

    if (
        !isOwner ||
        !editing ||
        busy ||
        saveButton.disabled
    ) {
        return;
    }

    const draft = getDraftProfile();

    busy = true;

    showEditStatus("");

    updateEditControls();

    try {

        // Workerに表示名と自己紹介を送信
        const result = await rrRequest(
            "/api/me/profile",
            draft,
            rrToken
        );

        const user = result.user;

        // 更新された情報が本人のものか確認
        if (
            !user ||
            user.id !== viewer.id ||
            typeof user.username !== "string" ||
            typeof user.display_name !== "string" ||
            typeof user.bio !== "string"
        ) {
            throw new Error("invalid_response");
        }

        // 現在のユーザー情報を更新
        Object.assign(viewer, user);

        // 共通のログイン情報にも反映
        rrSaveSession(rrToken, viewer);

        // 更新されたプロフィールを画面に反映
        renderProfileIdentity(viewer);

        // 編集画面を閉じる
        closeEditor();

        // 共通ヘッダーも更新する
        headerReady.then(function(ready) {

            if (ready) {
                rrRenderHeader(viewer);
            }

        }).catch(function(error) {

            console.warn(
                "ヘッダーの更新に失敗:",
                error
            );
        });

        // 成功通知を表示する
        showRRToast("プロフィールを更新しました");

    } catch (error) {

        // エラーに対応したメッセージ
        const messages = {
            login_required:
                "ログインの有効期限が切れました。再度ログインしてください。",

            posting_restricted:
                "現在、プロフィールの編集が制限されています。",

            invalid_display_name:
                "表示名が正しくありません。入力内容を確認してください。",

            invalid_bio:
                "自己紹介が正しくありません。入力内容を確認してください。",

            too_many_requests:
                "操作が多すぎます。しばらくしてから再試行してください。"
        };

        // 保存に失敗しても入力内容を保持する
        showEditStatus(
            messages[error.message] ||
            "プロフィールの更新結果を確認できませんでした。再試行してください。"
        );

    } finally {

        busy = false;

        updateEditControls();
    }
});

    /* メニュー外のクリック */

    document.addEventListener("click", function(event) {

        main.querySelectorAll(".profile-card-menu[open]")
            .forEach(function(menu) {

                if (!menu.contains(event.target)) {
                    menu.open = false;
                }

            });

    });


    /* 並び替えとブラウザーの戻る・進む */

    sort.addEventListener("change", renderProfileMode);

    window.addEventListener("popstate", renderProfileMode);

    renderProfileMode();

}



async function initProfilePage() {

    const q = selector => document.querySelector(selector);

    const initialParams = new URLSearchParams(location.search);

    const username = initialParams.get("user") || "";

    const main = q(".profile-main");

    if (!/^[a-zA-Z0-9_-]{1,20}$/.test(username)) {
        main.textContent = "プロフィールのユーザー名を指定してください。";
        return;
    }


    /* UI確認専用：本物のログイン認証ではない */

    const previewType = initialParams.get("profile-ui");

    const isMock =
        maintenanceMode &&
        previewMode &&
        ["owner", "public"].includes(previewType);

    const isOwner = isMock && previewType === "owner";


    /* 記事データを取得 */

    let articles;

    try {

        const response = await fetch("../articles.json");

        if (!response.ok) {
            throw new Error("記事の取得に失敗");
        }

        articles = await response.json();

    } catch {

        q(".profile-empty").textContent =
            "プロフィール情報を取得できませんでした。";

        q(".profile-empty").hidden = false;

        return;

    }


    /* 投稿者本人の記事 */

    const ownArticles = articles.filter(function(article) {

        return String(article.author).toLowerCase() ===
            username.toLowerCase();

    });


    /* 参加シリーズ */

    const allSeries = groupSeries(articles);

    const participatedSeries = getSeriesList(allSeries)
        .filter(function(series) {

            return ownArticles.some(function(article) {

                return getSeriesName(article.credits || "") ===
                    series.name;

            });

        });


    /* プロフィールの基本情報 */

    document.title = username + " | Re:Ratch News";

    q(".profile-username").textContent = username;

    q(".profile-scratch-link").href =
        "https://scratch.mit.edu/users/" +
        encodeURIComponent(username) + "/";

    q(".profile-article-count").textContent =
        ownArticles.length;

    q(".profile-series-count").textContent =
        participatedSeries.length;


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

    const mockSaved = isOwner
        ? articles.slice(0, 2)
        : [];

    const mockLiked = isOwner
        ? articles.slice(2, 5)
        : [];

    let bio = isMock
        ? "ScratchでゲームやWebサイトを制作しています。\n主に技術解説や開発記録を投稿しています。"
        : "";

    let followed = false;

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

    followButton.hidden = isOwner;
    followButton.disabled = !isMock;

    followButton.setAttribute("aria-pressed", "false");

    followButton.addEventListener("click", function() {

        followed = !followed;

        followButton.textContent =
            followed ? "フォロー中" : "フォロー";

        followButton.setAttribute(
            "aria-pressed", String(followed)
        );

        q(".profile-follower-count").textContent =
            mockFollowers.length + Number(followed);

    });


    /* 以下の続きにタブ切り替え処理を記述 */

  
    const modeNames = {
        articles: "投稿記事",
        series: "参加シリーズ",
        following: "フォロー中",
        followers: "フォロワー",
        saved: "保存した記事",
        liked: "高評価した記事"
    };

    const privateModes = ["saved", "liked"];

    const grid = q(".profile-grid");
    const people = q(".profile-people");
    const empty = q(".profile-empty");
    const sort = q(".profile-sort");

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

        grid.replaceChildren();
        people.replaceChildren();

        grid.classList.remove("series-grid");

        empty.hidden = true;

        q(".profile-private-message").hidden = true;
        q(".profile-private-label").hidden = true;

        q(".profile-content-heading").hidden = false;

        const modeCounts = {

    articles: ownArticles.length,

    series: participatedSeries.length,

    following: isMock
        ? mockFollowing.length
        : null,

    followers: isMock
        ? mockFollowers.length
        : null,

    saved: mockSaved.length,

    liked: mockLiked.length

};

const modeUnits = {

    articles: "件の記事",

    series: "件のシリーズ",

    following: "人",

    followers: "人",

    saved: "件の記事",

    liked: "件の記事"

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

        if (mode === "articles") {

            renderProfileArticles(ownArticles, isOwner);

        } else if (mode === "series") {

            renderProfileSeries();

        } else if (mode === "saved") {

            renderProfileArticles(mockSaved, false);

        } else if (mode === "liked") {

            renderProfileArticles(mockLiked, false);

        } else if (mode === "following") {

            renderProfilePeople(mockFollowing);

        } else if (mode === "followers") {

            renderProfilePeople(mockFollowers);

        }

    }

  
    function sortArticles(list) {

        return list.slice().sort(function(a, b) {

            const difference =
                new Date(b.sharedAt) - new Date(a.sharedAt);

            return sort.value === "old"
                ? -difference
                : difference;

        });

    }


    function renderProfileArticles(list, canManage) {

        const template = q("#profile-article-template");

        if (list.length === 0) {

            showEmpty("表示できる記事がありません。");

            return;

        }

        sortArticles(list).forEach(function(article) {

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
                new Date(article.sharedAt)
                    .toLocaleDateString("ja-JP", {
                        timeZone: "Asia/Tokyo"
                    });

            item.querySelector(".profile-card-menu").hidden =
                !canManage;

            grid.append(item);

        });

    }


    function renderProfileSeries() {

        grid.classList.add("series-grid");

        const template = q("#profile-series-template");

        if (participatedSeries.length === 0) {

            showEmpty("参加しているシリーズはありません。");

            return;

        }

        const seriesDate = series =>
            Math.max(
                ...allSeries.get(series.name).map(
                    article => new Date(article.sharedAt).getTime()
                )
            );

        const sorted = participatedSeries.slice()
            .sort(function(a, b) {

                const difference =
                    seriesDate(b) - seriesDate(a);

                return sort.value === "old"
                    ? -difference
                    : difference;

            });

        sorted.forEach(function(series) {

            const card =
                template.content.firstElementChild.cloneNode(true);

            const seriesArticles = allSeries.get(series.name);

            const contributorCount = new Set(
                seriesArticles.map(article =>
                    String(article.author).toLowerCase()
                )
            ).size;

            const personalCount = seriesArticles.filter(
                article => String(article.author).toLowerCase() ===
                    username.toLowerCase()
            ).length;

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
                "投稿者" + contributorCount + "人 / " +
                "本人の記事" + personalCount + "件";

            grid.append(card);

        });

    }


    function renderProfilePeople(list) {

        const template = q("#profile-person-template");

        if (!isMock) {

            showEmpty("フォロー情報は現在取得できません。");

            return;

        }

        if (list.length === 0) {

            showEmpty("表示できるユーザーはいません。");

            return;

        }

        list.forEach(function(person) {

            const card =
                template.content.firstElementChild.cloneNode(true);

            card.href = profileURL("articles", person.name);

            card.querySelector(".profile-person-name").textContent =
                person.name;

            card.querySelector(".profile-person-count").textContent =
                person.count + "件の記事";

            people.append(card);

        });

    }

  
    const bioInput = q("#profile-bio-input");
    const bioCounter = q(".profile-bio-counter");
    const editButton = q(".profile-edit-button");
    const editModal = q(".profile-edit-modal");

    function updateBioCounter() {

        bioCounter.textContent =
            bioInput.value.length + " / 200";

    }

    editButton.addEventListener("click", function() {

        bioInput.value = bio;

        updateBioCounter();

    });

    setupModal(
        ".profile-edit-button",
        ".profile-edit-modal"
    );

    bioInput.addEventListener("input", updateBioCounter);

    q(".profile-edit-form")
        .addEventListener("submit", function(event) {

            event.preventDefault();

            if (!isOwner || bioInput.value.length > 200) {
                return;
            }

            bio = bioInput.value.trim();

            q(".profile-bio").textContent = bio;
            q(".profile-bio").hidden = !bio;

            editModal.querySelector(".modal-close").click();

        });


    /* 本人確認用ヘッダー */

    if (isOwner) {

    headerReady.then(function(ready) {

        if (!ready) return;

                const login = q(".login");

        login.classList.add("is-logged-in");

        q(".login-button").hidden = true;
        q(".post-button").hidden = false;
        q(".notification-menu").hidden = false;
        q(".account-menu").hidden = false;

        q(".account-name").textContent = username;

        q(".login-icon").textContent =
            username.charAt(0).toUpperCase();

        q(".account-dropdown .profile-link")
            .addEventListener("click", function() {

                location.href = profileURL("articles");

            });

        q(".my-articles-link")
            .addEventListener("click", function() {

                location.href = profileURL("articles");

            });

        q(".saved-articles-link")
            .addEventListener("click", function() {

                location.href = profileURL("saved");

            });

        q(".settings-link")
            .addEventListener("click", function() {

                q(".account-menu").open = false;

                editButton.click();

            });

        q(".logout-button")
            .addEventListener("click", function() {

                const url = new URL(location.href);

                url.searchParams.set("profile-ui", "public");

                location.href = url.href;

            });

    }).catch(function(error) {

        console.error(error);

    });
}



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




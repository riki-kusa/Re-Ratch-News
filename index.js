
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

}



function setArticleImage(img, url, fallback) {

    img.onerror = function() {
        img.onerror = null;
        img.src = fallback;
    };

    img.src = url;
}

function getSeriesName(credits) {

    const result = credits.match(/\[SERIES:\s*([^\]]+)\]/);

    if (result) {
        return result[1].trim();
    }

    return null;
}

function groupSeries(articles) {

    const series = new Map();

    articles.forEach(function(article) {

        const name = getSeriesName(article.credits);

        if (!name) {
            return;
        }

        if (!series.has(name)) {
            series.set(name, []);
        }

        series.get(name).push(article);

    });

    return series;
}

function getSeriesList(series) {

    const seriesList = [];

    series.forEach(function(seriesArticles, name) {

        const sorted = seriesArticles.slice().sort(function(a, b) {
            return new Date(a.sharedAt) - new Date(b.sharedAt);
        });

        seriesList.push({
            name: name,
            image: sorted[0].image,
            count: seriesArticles.length
        });

    });

    return seriesList;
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


function renderComment(comment, container, template,
                       currentUser, articleAuthor) {

    const item =
        template.content.firstElementChild.cloneNode(true);

    item.querySelector(".comment-author").textContent =
        comment.author;

    item.querySelector(".comment-author").href =
    "/Re-Ratch-News/profile/profile.html?user=" +
    encodeURIComponent(comment.author) +
    "&mode=articles";

    item.querySelector(".comment-text").textContent =
        comment.text;

    item.querySelector(".comment-date").textContent =
        comment.date || "";

    item.querySelector(".comment-author-label").hidden =
        comment.author !== articleAuthor;

    const isOwnComment =
        Boolean(currentUser) &&
        currentUser === comment.author;

    item.querySelector(".comment-delete").hidden =
        !isOwnComment;

    item.querySelector(".comment-report").hidden =
        !currentUser || isOwnComment;

    item.querySelector(".comment-menu").hidden =
        !currentUser;

    item.querySelector(".comment-reply").hidden =
        !currentUser;

    const replyButton =
    item.querySelector(".comment-reply");

const replyForm =
    item.querySelector(".comment-reply-form");

const replyInput =
    item.querySelector(".comment-reply-input");

replyInput.placeholder =
    comment.author + " への返信";

replyButton.addEventListener("click", function() {

    replyForm.hidden = !replyForm.hidden;

    replyButton.setAttribute(
        "aria-expanded",
        String(!replyForm.hidden)
    );

    if (!replyForm.hidden) {
        replyInput.focus();
    }

});


item.querySelector(".comment-menu-target")
    .textContent = comment.author + " のコメント";

item.querySelector(".comment-menu summary")
    .setAttribute(
        "aria-label",
        comment.author + " のコメントの操作"
    );


item.querySelector(".comment-like-count")
    .textContent = comment.likes ?? 0;

    container.append(item);

    const repliesContainer =
        item.querySelector(".comment-replies");

    (comment.replies || []).forEach(function(reply) {

        renderComment(
            reply,
            repliesContainer,
            template,
            currentUser,
            articleAuthor
        );

    });

}

document.addEventListener("click", function(event) {

    document.querySelectorAll(".comment-menu[open]")
        .forEach(function(menu) {

            if (!menu.contains(event.target)) {
                menu.open = false;
            }

        });

});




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
        encodeURIComponent(articleId)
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

        const seriesName = getSeriesName(foundArticle.credits);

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

    const isOwner =
        viewer !== null &&
        viewer.username.toLowerCase() ===
            String(foundArticle.author).toLowerCase();

    // 本人専用の操作ボタン
    document.querySelector(".detail-owner-actions")
        .hidden = !isOwner;

    // 自分自身へのフォローボタンを非表示
    document.querySelectorAll(".detail-follow")
        .forEach(function(button) {

            button.hidden = isOwner;

        });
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

const relatedSection =
    document.querySelector(".detail-related");

const relatedGrid =
    relatedSection.querySelector(".detail-related-grid");

const relatedTemplate =
    relatedGrid.querySelector(".detail-related-card");

const relatedArticles = seriesName
    ? articles.filter(function(article) {

        return String(article.id) !== String(foundArticle.id) &&
            getSeriesName(article.credits || "") === seriesName;

    }).sort(function(a, b) {

        return new Date(b.sharedAt) - new Date(a.sharedAt);

    }).slice(0, 3)
    : [];


relatedGrid.replaceChildren();

relatedArticles.forEach(function(article) {

    const card = relatedTemplate.cloneNode(true);

    card.href =
        "../article/article.html?id=" +
        encodeURIComponent(article.id);

    setArticleImage(
        card.querySelector("img"),
        article.image,
        "../kari.png"
    );

    card.querySelector("h3").textContent = article.title;

    card.querySelector("p").textContent =
        new Date(article.sharedAt).toLocaleDateString("ja-JP", {
            timeZone: "Asia/Tokyo"
        });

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

        if (params.get("comment-ui") === "1") {

            const authorBio =
            document.querySelector(".detail-author-bio");

            authorBio.textContent =
            "表示例：Scratchでゲームや描画技術の研究をしています。";

            authorBio.hidden = false;

    const sampleComments = [
        {
            author: "SampleScratcher",
            text: "とても参考になりました。",
            date: "2時間前",
            replies: [
                {
                    author: foundArticle.author,
                    text: "ありがとうございます。",
                    date: "1時間前",
                    replies: [
                        {
                            author: "SampleScratcher",
                            text: "次回も楽しみにしています！",
                            date: "30分前",
                            replies: []
                        }
                    ]
                }
            ]
        },
        {
            author: "PreviewUser",
            text: "制作中の作品にも応用できそうです。",
            date: "10分前",
            replies: []
        }
    ];

    const container =
        document.querySelector(".comment-list");

    const template =
        document.querySelector("#comment-template");

    sampleComments.forEach(function(comment) {

        renderComment(
            comment,
            container,
            template,
            "PreviewUser",
            foundArticle.author
        );

    });

}
    
        return;
    }

    if (document.body.dataset.page === "archive" ||
    document.body.dataset.page === "series") { 

        const response = await fetch("../articles.json");
        const articles = await response.json();

        const series = groupSeries(articles);
        const seriesList = getSeriesList(series);

        const sortedArticles = articles.slice().sort(function(a, b) {
            return new Date(b.sharedAt) - new Date(a.sharedAt);
        });

        const popularArticles = articles.slice().sort(function(a, b) {
            return (b.favorites * 2 + b.loves) - (a.favorites * 2 + a.loves);
        });
    
        const archiveList = document.querySelector(".archive-list");
        const sampleCard = archiveList.querySelector(".archive-card");
        const SearchResult = document.querySelector(".Search-results");

        
        function showArchive(articleList) {

            archiveList.classList.remove("series-grid");

            archiveList.replaceChildren();

            articleList.forEach(function(item) {
                const card = sampleCard.cloneNode(true);

                card.querySelector(".archive-title").textContent = item.title;
                setArticleImage(card.querySelector("img"), item.image, "../kari.png");

                const sharedDate = new Date(item.sharedAt).toLocaleDateString("ja-JP", {timeZone: "Asia/Tokyo"});

                card.querySelector(".archive-date").textContent = sharedDate + " / " + item.author;
                
                card.querySelector(".archive-desc").textContent =
                item.body.replaceAll("[RERATCH-EMBED]", "").trim().slice(0, 30) + "…";
                
                card.href = "../article/article.html?id=" + item.id;

                
                archiveList.append(card);

            });
        }

        function showSeries(seriesList) {

   　　　　archiveList.classList.add("series-grid");

    　　　 archiveList.replaceChildren();

          seriesList.forEach(function(item) {

            const card = sampleCard.cloneNode(true);

　　　　　　　　card.classList.add("series-card");

            card.querySelector(".archive-title").textContent = item.name;
            

            setArticleImage(card.querySelector("img"), item.image, "../kari.png");

            card.querySelector(".archive-desc").textContent = item.count + "件の記事";

            const thumbnail = card.querySelector("img");
            const count = card.querySelector(".archive-desc");

            const thumbnailContainer = document.createElement("div");

            thumbnailContainer.classList.add("series-thumbnail");

            thumbnail.before(thumbnailContainer);

            thumbnailContainer.append(thumbnail, count);

            card.querySelector(".archive-date").textContent = "";

            card.href = "../series/series.html?name=" +
            encodeURIComponent(item.name);

            archiveList.append(card);

         });
       }
            

        if (document.body.dataset.page === "series") {

          const params = new URLSearchParams(location.search);

          const seriesName = params.get("name");

          const seriesArticles = series.get(seriesName);

          if (!seriesArticles) {
            archiveList.textContent = "シリーズが見つかりません。";
            return; 
          }

          const seriesInfo = seriesList.find(function(item) {
            return item.name === seriesName;
          });

          document.querySelector(".series-title").textContent = seriesInfo.name;

          document.querySelector(".series-count").textContent =
          "全" + seriesInfo.count + "件の記事";

         const seriesCover = document.querySelector(".series-cover");

         const seriesOverview = document.querySelector(".series-overview");

         seriesCover.addEventListener("load", function() {

           seriesOverview.style.setProperty(
             "--series-background",
            `url("${seriesCover.src}")`
           );

         });

         setArticleImage(
          seriesCover,
          seriesInfo.image,
          "../kari.png" 
         );

          document.querySelector(".series-overview").hidden = false;
          document.title = seriesName + " | Re:Ratch News";

          const seriesSort = document.querySelector(".series-sort");

          function sortSeries() {

           const sorted = seriesArticles.slice().sort(function(a, b) {

             if (seriesSort.value === "old") {
               return new Date(a.sharedAt) - new Date(b.sharedAt);
             } else {
               return new Date(b.sharedAt) - new Date(a.sharedAt);
             }

          });

         showArchive(sorted);
}

seriesSort.addEventListener("change", sortSeries);

sortSeries();

          return;
       }

 const options = {
      keys: [
          { name: 'title', weight: 5 },
          { name: 'body', weight: 1 },
          { name: 'credits', weight: 1 },
          { name: 'author', weight: 1 }
      ],
      threshold: 0.3,
      ignoreLocation: true,
      includeScore: true,
      useExtendedSearch: true
 };

const fuse = new Fuse(articles, options);       

const searchForm = document.querySelector(".archive-search");
const searchElement = searchForm.querySelector(".search");

        let searchTimer;

function showSearchResults(searchDate) {
    const words = searchDate.split(/\s+/);

        const conditions = words.map(function(word) {
          const fields = [
             { title: word },
             { body: word },
             { credits: word }
          ];

          if (/^[a-z0-9_-]+$/.test(word)) {
              fields.push({ author: "=" + word });
          }

              return {
                  $or: fields
              };
        });
        
        const results = fuse.search({
            $and: conditions
        });


        const newArray = results.map(function(result) {
          return result.item;
        });

        archiveList.style.opacity = "0.3";

        searchTimer = setTimeout(function() {

           showArchive(newArray)

           archiveTabs.forEach((tab) => {
              tab.classList.remove("is-active");
              tab.setAttribute("aria-pressed", "false");
           });

           if (newArray.length === 0) {
              archiveList.append(SearchResult);
              SearchResult.hidden = false;
           }

            archiveList.style.opacity = "1";
            
        }, 　300);

}

searchForm.addEventListener("submit", function(event) {

    event.preventDefault();

    searchElement.blur();

    const searchDate =
        searchElement.value.trim().toLowerCase();

    if (searchDate === "") {
        return;
    }

    history.pushState(
        null,
        "",
        "?search=" + encodeURIComponent(searchDate)
    );

    selectArchiveMode();

});
     
        
        const archiveTabs = document.querySelectorAll(".archive-tab");

        function selectArchiveMode() {
            clearTimeout(searchTimer);
            archiveList.style.opacity = "1";

            const params = new URLSearchParams(location.search);
            const requestedMode = params.get("mode");
            const requestedSearch = params.get("search");

            if (requestedSearch !== null && requestedSearch.trim() !== "") {

                searchElement.value = requestedSearch;

                showSearchResults(requestedSearch.trim().toLowerCase());

                return;
            }

            searchElement.value = "";

            let mode;

            if (["latest", "popular", "series"].includes(requestedMode)) {
                mode = requestedMode;
            } else {
                mode = "latest";
            }

            archiveTabs.forEach(function(tab) {

                if (tab.dataset.mode === mode) {
                    tab.classList.add("is-active");
                    tab.setAttribute("aria-pressed", "true");
                } else {
                    tab.classList.remove("is-active");
                    tab.setAttribute("aria-pressed", "false");
                }

            });

            if (mode === "latest") {
                showArchive(sortedArticles);
            } else if (mode === "popular") {
                showArchive(popularArticles);
            } else if (mode === "series") {
                showSeries(seriesList);
            }

         }


        archiveTabs.forEach(function(button) {

            button.addEventListener("click", function() {

                history.pushState(null, "", "?mode=" + button.dataset.mode);
                selectArchiveMode();

            });
        
        });
        selectArchiveMode();

        window.addEventListener("popstate", function() {

           selectArchiveMode()

        });
        
        return;
    }

    const response = await fetch("./articles.json");
    const articles = await response.json();

    const series = groupSeries(articles);
    const seriesList = getSeriesList(series);

    console.log(seriesList);

    const latestArticles = articles.slice().sort(function(a, b) {
        return new Date(b.sharedAt) - new Date(a.sharedAt);
    });

    const popularArticles = articles.slice().sort(function(a, b) {
        return (b.favorites * 2 + b.loves) - (a.favorites * 2 + a.loves);
    });
    
    const start = Math.floor(popularArticles.length / 3);
    const end = Math.ceil(popularArticles.length * 2 / 3);

    const topicCandidates = popularArticles.slice(start, end);

    const article = articles.find(a => a.topicPeriod !== undefined) ?? topicCandidates[0];

    const titleElement = document.querySelector(".topic .news-title");
    titleElement.textContent = article.title;

    const imageElement = document.querySelector(".topic .news-image");
    setArticleImage(imageElement, article.image, "kari.png");

    const linkElement = document.querySelector(".topic .news-card");
    linkElement.href = "article/article.html?id=" + article.id;
    linkElement.style.setProperty("--topic-image", `url("${article.image}")`);

    const sharedDate = new Date(article.sharedAt).toLocaleDateString("ja-JP", {timeZone: "Asia/Tokyo"});
    const subtitleElement = document.querySelector(".topic .news-subtitle");
    const authorElement = document.querySelector(".topic .news-author");
    subtitleElement.textContent = sharedDate;
    authorElement.textContent = article.author;

    const latestList = document.querySelector(".latest-list");
    const originalCard = latestList.querySelector(".latest-card");
    
    latestList.replaceChildren();
    
    latestArticles.slice(0, 12).forEach(function(item) {
        const card = originalCard.cloneNode(true);
    
        card.querySelector(".latest-title").textContent = item.title;

        setArticleImage(card.querySelector("img"), item.image, "kari.png");

        card.href =  "article/article.html?id=" + item.id;

        const date = new Date(item.sharedAt).toLocaleDateString("ja-JP", {timeZone: "Asia/Tokyo"});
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

    popularArticles.slice(0, 10).forEach(function(item) {

      const card = originalPopularCard.cloneNode(true);

      card.querySelector(".popular-title").textContent = item.title;
 
      setArticleImage(card.querySelector("img"), item.image, "kari.png");

      const date = new Date(item.sharedAt).toLocaleDateString(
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
            throw new Error(data.error || "api_error");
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


// ヘッダーにログイン情報を反映
function rrRenderHeader(user) {

    const login = document.querySelector(".login");

    if (!login) return;

    login.classList.toggle("is-logged-in", !!user);

    login.querySelector(".login-button").hidden = !!user;

    login.querySelector(".account-menu").hidden = !user;

    login.querySelector(".post-button").hidden = !user;

    login.querySelector(".notification-menu").hidden = !user;

    // 未実装の機能は利用不可
    login.querySelector(".settings-link").disabled = true;

    login.querySelector(".notification-dropdown p")
        .textContent = "通知機能は準備中です。";

    if (!user) return;

    login.querySelector(".account-name")
        .textContent = user.username;

    const icon = login.querySelector(".login-icon");

    const image = document.createElement("img");

    image.alt = "";
    image.style.cssText =
        "width:100%;height:100%;border-radius:50%;object-fit:cover;";

    image.onerror = function() {

        if (image.isConnected) {
            icon.textContent =
                user.username.charAt(0).toUpperCase();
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
                .textContent = session.user.username;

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
        "現在は記事投稿機能の公開準備中です。";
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

    } catch (error) {

        // エラー名と表示メッセージの対応表
        const messages = {
            already_published:
                "この作品は既に投稿されています。",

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
        message.textContent =
            messages[error.message] ||
            "投稿結果を確認できませんでした。再試行してください。";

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

    /* ログイン画面の初期化 */
    initLogin();

    /* 記事投稿画面の初期化 */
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

startSite();



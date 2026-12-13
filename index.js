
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

        const response = await fetch("../articles.json");
        const articles = await response.json();
        
        const foundArticle = articles.find(function(article) {
            return String(article.id) === articleId;
        });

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

const sharedDate = new Date(foundArticle.sharedAt)
    .toLocaleDateString("ja-JP", {
        timeZone: "Asia/Tokyo"
    });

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

    const url = new URL(location.pathname, location.origin);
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


function initLogin() {

    const API_URL =
        "https://reratch-news-dev.reratch.workers.dev";

    const SITE_KEY = "0x4AAAAAAGsy5nkUeKMR8U7V";

    // ログイン画面の各要素を取得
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
    let sessionToken = null;
    let busy = false;


    // Workersと通信する共通関数
    async function api(path, body, token = null) {

        const headers = {};

        if (body !== undefined) {
            headers["Content-Type"] = "application/json";
        }

        if (token) {
            headers.Authorization = "Bearer " + token;
        }

        const response = await fetch(API_URL + path, {
            method: body === undefined ? "GET" : "POST",
            headers,
            body: body === undefined
                ? undefined
                : JSON.stringify(body)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "api_error");
        }

        return data;
    }


    // 認証用の文字列に変換
    function encode(bytes) {
        return btoa(String.fromCharCode(...bytes))
            .replace(/\+/g, "-")
            .replace(/\//g, "_")
            .replace(/=+$/, "");
    }


    // Turnstileを読み込む
    document.querySelector(".login-button")
        .addEventListener("click", function() {

            if (widgetId !== null ||
                document.querySelector("#turnstile-script")) {
                return;
            }

            const script = document.createElement("script");

            script.id = "turnstile-script";
            script.src =
                "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

            script.onload = function() {

                window.turnstile.ready(function() {

                    widgetId = window.turnstile.render(
                        "#login-turnstile",
                        {
                            sitekey: SITE_KEY,
                            action: "login",
                            theme: "light"
                        }
                    );

                });
            };

            script.onerror = function() {
                status.textContent =
                    "安全確認を読み込めませんでした。";

                script.remove();
            };

            document.head.append(script);
        });


    // Turnstileの確認結果を取得
    function humanToken() {

        if (widgetId === null) {
            throw new Error("bot_not_ready");
        }

        const token =
            window.turnstile.getResponse(widgetId);

        if (!token) {
            throw new Error("bot_not_ready");
        }

        return token;
    }


    // 使用した確認結果を更新
    function resetHuman() {

        if (widgetId !== null) {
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
                "認証コードの発行上限に達しました。"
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
            verifyButton.disabled = false;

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
        status.textContent = "本人確認中です…";

        try {

            const data = await api("/api/auth/verify", {
                code: pending.code,
                secret: pending.secret,
                turnstileToken: humanToken()
            });

            // ログイン用トークンを一時保存
            sessionToken = data.token;

            // ログイン状態を確認
            const session = await api(
                "/api/session",
                undefined,
                sessionToken
            );

            if (!session.user) {
                throw new Error("invalid_session");
            }

            pending = null;

            modal.querySelector(".login-complete-name")
                .textContent = session.user.username;

            document.querySelector(".account-name")
                .textContent = session.user.username;

            document.querySelector(".login-button")
                .hidden = true;

            document.querySelector(".account-menu")
                .hidden = false;

            stepTwo.hidden = true;
            stepThree.hidden = false;
            status.textContent = "";

        } catch (error) {

            showError(error);

        } finally {

            busy = false;
            resetHuman();

        }
    });


    // ログアウト
    document.querySelector(".logout-button")
        .addEventListener("click", async function() {

            try {

                await api("/api/logout", {}, sessionToken);

                sessionToken = null;
                pending = null;

                document.querySelector(".account-menu")
                    .hidden = true;

                document.querySelector(".login-button")
                    .hidden = false;

                stepThree.hidden = true;
                stepTwo.hidden = true;
                stepOne.hidden = false;

            } catch {

                alert("ログアウトできませんでした。");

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

    initLogin();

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



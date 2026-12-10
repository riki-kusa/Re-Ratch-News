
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

    placeholder.replaceWith(header);

    document.body.append(loginModal, postModal);

    placeholder.replaceWith(header);

document.body.append(loginModal, postModal);


/* 記事一覧ページの場合 */

if (document.body.dataset.page === "archive") {

    const searchForm =
        header.querySelector(".header-search");

    const archiveTabs =
        document.querySelector(".archive-tabs");

    searchForm.classList.add("archive-search");

    archiveTabs.before(searchForm);

}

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




async function getArticles() {

    async function getArticles() {

    if (document.body.dataset.page === "tutorial") {
        return;
    }

    if (document.body.dataset.page === "profile") {

        await initProfilePage();

        return;

    }

    if (document.body.dataset.page === "profile") {

        await initProfilePage();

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

const searchForm = document.querySelector(".header-search");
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

    const loginForm =
        document.querySelector(".login-form");

    const loginStepOne =
        document.querySelector(".login-step-one");

    const loginStepTwo =
        document.querySelector(".login-step-two");

    const loginBack =
        document.querySelector(".modal-back");


    loginForm.addEventListener("submit", function(event) {

        event.preventDefault();

        const username =
            document.querySelector("#scratch-username")
                .value.trim();

        if (!username) {
            return;
        }

        document.querySelector(".authentication-user")
            .textContent = username;

        loginStepOne.hidden = true;
        loginStepTwo.hidden = false;

    });


    loginBack.addEventListener("click", function() {

        loginStepOne.hidden = false;
        loginStepTwo.hidden = true;

    });


    document.querySelector(".copy-code")
        .addEventListener("click", async function() {

            try {

                await navigator.clipboard.writeText(
                    "RRT-123456"
                );

                this.textContent = "コピーしました";

            } catch {

                this.textContent = "コピーできませんでした";

            }

        });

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

    try {

        await loadSharedHeader();

        initSharedHeader();

    } catch (error) {

        console.error(error);

        const message = document.createElement("p");

        message.textContent =
            "共通ヘッダーを読み込めませんでした。ページを再読み込みしてください。";

        document.body.prepend(message);

        return;

    }

    await getArticles();

}

startSite();

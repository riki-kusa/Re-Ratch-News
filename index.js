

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

function moveCarousel(carousel, distance) {

    const windowWidth = carousel.parentElement.clientWidth
    const totalWidth = carousel.scrollWidth

    const maxDistance = Math.max(0, totalWidth - windowWidth);

    const limitedDistance = Math.max(0, Math.min(maxDistance, distance));

    const transform = -limitedDistance;

    carousel.style.transform = "translateX(" + transform + "px)";

    return limitedDistance;

}
function setupCarousel(carousel) {

    const shell = carousel.parentElement.parentElement;
    const next = shell.querySelector(".carousel-next");
    const prev = shell.querySelector(".carousel-prev");
    if (carousel.firstElementChild === null) {
        prev.hidden = true;
        next.hidden = true;
        return
    }
    let page = 0;
    let position = 0;
    let windowWidth = 0;
    let pageDistance = 0;
    
    function updateSize() {

        const rowSpacing = parseFloat(getComputedStyle(carousel).columnGap);

        windowWidth = carousel.parentElement.clientWidth;

        const cardWidth = carousel.firstElementChild.offsetWidth;

        const visibleCount = Math.max(1, Math.floor(
             (windowWidth + rowSpacing) / (cardWidth + rowSpacing)
        ));

        pageDistance = visibleCount *(cardWidth + rowSpacing);

    }
    updateSize();

    window.addEventListener("resize", function() {

        const oldWidth = windowWidth;
        updateSize();
        if (oldWidth !== windowWidth) {
           page = 0; 
           position = moveCarousel(carousel, 0);
           updateArrows();
        }
        
    });

    function changePage(direction) {

    const maxDistance = Math.max(0,
        carousel.scrollWidth - carousel.parentElement.clientWidth
    );

    const maxPage = Math.ceil(maxDistance / pageDistance);

    page = Math.max(0, Math.min(maxPage, page + direction));

    position = moveCarousel(carousel, page * pageDistance)

    updateArrows();

    }

    function updateArrows() {

        const maxDistance = Math.max(0,
        carousel.scrollWidth - carousel.parentElement.clientWidth
        );
        
        prev.hidden = position <= 0;

        next.hidden = position >= maxDistance;

    }

    next.addEventListener("click", function() {
        changePage(1);
     });

     prev.addEventListener("click", function() {
         changePage(-1);
     });

    let startX = 0;
    let isDragging = false;
    let suppressClick = false;
    let activePointerId = null;
    

    carousel.addEventListener("pointerdown", function(event) {

        if (isDragging) {
            return
        }
        
        activePointerId = event.pointerId;

        event.target.setPointerCapture(event.pointerId);
        
        carousel.style.transition = "none";
        startX = event.clientX;
        isDragging =  true;
        suppressClick = false;

    });
    
    carousel.addEventListener("pointermove", function(event) {

        if (event.pointerId !== activePointerId) {
            return
        }
        
        if (!isDragging) {
            return
        }        
        const difference = startX - event.clientX;
        moveCarousel(carousel, position + difference);
        
        if(Math.abs(difference) > 8) {
            suppressClick = true;
        }

    });
    carousel.addEventListener("pointerup", function(event) {
        
        if (event.pointerId !== activePointerId) {
            return
        }
        
        activePointerId = null;
        
        if (!isDragging) {
            return;
        }

        isDragging = false;
        carousel.style.transition = "";

        const threshold = Math.min(windowWidth * 0.1, 80);
        const difference = startX - event.clientX;

        if (difference >= threshold) {
           changePage(1);

        } else if (difference <= -threshold) {
           changePage(-1);
            
        } else {
           moveCarousel(carousel, position);
        }
        updateArrows();

});
    carousel.addEventListener("pointercancel", function(event) {

        if (event.pointerId !== activePointerId) {
            return
        }
        
        activePointerId = null;        

       isDragging = false;
       carousel.style.transition = "";
       moveCarousel(carousel, position);

    });
    carousel.addEventListener("click", function(event) {

        if (suppressClick) {
            event.preventDefault();
        }

        
    });
    carousel.addEventListener("dragstart", function(event) {

        event.preventDefault()

    });
    updateArrows();
}




async function getArticles() {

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
        const sharedDate = new Date(foundArticle.sharedAt).toLocaleDateString("ja-JP", {timeZone: "Asia/Tokyo"});
        metaElement.textContent = sharedDate + " / 投稿者：" + foundArticle.author;

        const linkElement = document.querySelector(".detail-original");
        linkElement.href = "https://scratch.mit.edu/projects/" + foundArticle.id;
    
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

const searchElement = document.querySelector(".search");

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

searchElement.addEventListener("keydown", function(event) {

    if (event.key === "Enter" && !event.isComposing) {

        searchElement.blur(); 

        const searchDate = searchElement.value.trim().toLowerCase();

        if (searchDate === "") {
            return;
        }

        history.pushState(null, "", "?search=" + encodeURIComponent(searchDate));

        selectArchiveMode();
        
    }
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
const maintenanceMode = true;


const params = new URLSearchParams(location.search);

if (params.has("preview")) {
    sessionStorage.setItem("previewMode", "true");
}

const previewMode =
    sessionStorage.getItem("previewMode") === "true";

if (maintenanceMode && !previewMode) {
    location.replace("/Re-Ratch-News/maintenance.html");
} else {
    getArticles();
}

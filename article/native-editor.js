// ========================================
// タイトル入力欄の自動伸長
// ========================================

function rrNativeSetupTitle(title) {

    function resize() {

        title.style.height = "auto";

        title.style.height =
            title.scrollHeight + 1 + "px";
    }

    function update(event) {

        // 日本語の変換中は入力内容を書き換えない
        if (!event?.isComposing) {

            const start = title.selectionStart;
            const end = title.selectionEnd;

            const value = title.value.replace(
                /\r?\n/g,
                " "
            );

            if (value !== title.value) {

                title.value = value;

                title.setSelectionRange(start, end);
            }
        }

        resize();
    }

    title.addEventListener("input", update);

    title.addEventListener(
        "compositionend",
        update
    );

    title.addEventListener("keydown", event => {

        // 改行による複数段落のタイトルは作らない
        // ただし日本語の変換確定は妨げない

        if (
            event.key === "Enter" &&
            !event.isComposing &&
            event.keyCode !== 229
        ) {
            event.preventDefault();
        }
    });

    // 横幅が変更された場合にも高さを再計算
    if (typeof ResizeObserver !== "undefined") {

        let previousWidth = -1;

        const observer = new ResizeObserver(entries => {

            if (!title.isConnected) {

                observer.disconnect();
                return;
            }

            const width =
                entries[0].contentRect.width;

            if (width !== previousWidth) {

                previousWidth = width;
                resize();
            }
        });

        observer.observe(title);
    }

    update();
}

// ========================================
// リアルタイムMarkdownプレビュー
// ========================================

function rrNativeSetupMarkdownPreview(root) {

    root.querySelectorAll(".native-text-editor")
        .forEach(editor => {

            const textarea =
                editor.querySelector("textarea");

            const toolbar =
                editor.querySelector(".native-toolbar");

            if (
                !textarea ||
                !toolbar ||
                editor.querySelector(".native-preview-layout")
            ) return;

            const isCredits =
                textarea.id === "native-credits";

            // 入力欄とプレビューを並べる領域
            const layout = document.createElement("div");

            layout.className = "native-preview-layout";

            const panel = document.createElement("div");

            panel.className = "native-preview-panel";

            const heading = document.createElement("div");

            heading.className = "native-preview-heading";
            heading.textContent = "プレビュー";

            // 実際の記事と同じ表示スタイル
            const content = document.createElement("div");

            content.className =
                "native-preview-content " +
                (isCredits ? "detail-credits" : "detail-body");

            panel.append(heading, content);

            textarea.after(layout);

            layout.append(textarea, panel);

            // プレビューの表示切り替え
            const toggle = document.createElement("button");

            toggle.type = "button";
            toggle.textContent = "プレビューを隠す";
            toggle.setAttribute("aria-expanded", "true");

            toolbar.append(toggle);

            let timer;

            function render() {

                if (
                    !panel.isConnected ||
                    panel.hidden
                ) return;

                if (!textarea.value.trim()) {

                    content.textContent = "";

                    const empty =
                        document.createElement("p");

                    empty.className = "native-preview-empty";

                    empty.textContent =
                        "入力した文章がここに表示されます。";

                    content.append(empty);

                    return;
                }

                content.innerHTML =
                    rrRenderArticleMarkdown(textarea.value);

                // リンクを押しても編集中のページから離れない
                content.querySelectorAll("a")
                    .forEach(link => {

                        link.target = "_blank";

                        link.rel = "noopener noreferrer";
                    });
            }

            // 連続入力時の処理負荷を抑える
            textarea.addEventListener("input", () => {

                clearTimeout(timer);

                if (!panel.hidden) {

                    timer = setTimeout(render, 120);
                }
            });

            toggle.addEventListener("click", () => {

                panel.hidden = !panel.hidden;

                toggle.textContent = panel.hidden
                    ? "プレビューを表示"
                    : "プレビューを隠す";

                toggle.setAttribute(
                    "aria-expanded",
                    String(!panel.hidden)
                );

                clearTimeout(timer);

                if (!panel.hidden) render();
            });

            render();
        });
}

// ========================================
// Markdownツールバー
// ========================================

// ========================================
// Markdownツールバー
// ========================================

function rrNativeSetupToolbar(root) {

    const iconPath = "/Re-Ratch-News/Lucide-icon/";

    const tools = [

        {
            icon: "heading-1.svg",
            title: "大見出し",
            before: "\n# ",
            after: "\n",
            placeholder: "見出し"
        },

        {
            icon: "heading-2.svg",
            title: "中見出し",
            before: "\n## ",
            after: "\n",
            placeholder: "見出し"
        },

        {
            icon: "heading-3.svg",
            title: "小見出し",
            before: "\n### ",
            after: "\n",
            placeholder: "見出し"
        },

        {
            icon: "bold.svg",
            title: "太字",
            before: "**",
            after: "**",
            placeholder: "太字"
        },

        {
            icon: "italic.svg",
            title: "斜体",
            before: "*",
            after: "*",
            placeholder: "斜体"
        },

        {
            icon: "strikethrough.svg",
            title: "取り消し線",
            before: "~~",
            after: "~~",
            placeholder: "文章"
        },

        {
            icon: "list.svg",
            title: "箇条書き",
            before: "\n- ",
            after: "\n",
            placeholder: "項目"
        },

        {
            icon: "list-ordered.svg",
            title: "番号付きリスト",
            before: "\n1. ",
            after: "\n",
            placeholder: "項目"
        },

        {
            icon: "quote.svg",
            title: "引用",
            before: "\n> ",
            after: "\n",
            placeholder: "引用文"
        },

        {
            icon: "link.svg",
            title: "リンク",
            before: "[",
            after: "](https://example.com)",
            placeholder: "リンク名",
            isLink: true
        },

        {
            icon: "code.svg",
            title: "コードブロック",
            before: "\n```\n",
            after: "\n```\n",
            placeholder: "コード"
        },

        {
            icon: "minus.svg",
            title: "水平線",
            before: "\n\n---\n\n",
            after: "",
            placeholder: "",
            horizontalRule: true
        }
    ];

    root.querySelectorAll(".native-toolbar")
        .forEach(toolbar => {

            const textarea = document.getElementById(
                toolbar.dataset.textarea
            );

            if (!textarea) return;

            if (toolbar.dataset.initialized === "true") {
                return;
            }

            toolbar.dataset.initialized = "true";

            for (const tool of tools) {

                const button =
                    document.createElement("button");

                button.type = "button";
                button.title = tool.title;

                button.setAttribute(
                    "aria-label",
                    tool.title
                );

                // Lucideアイコンを使用
                const icon =
                    document.createElement("img");

                icon.src = iconPath + tool.icon;
                icon.alt = "";

                icon.draggable = false;

                // 読み込み失敗時の予備表示
                icon.onerror = () => {

                    button.textContent = tool.title;
                };

                button.append(icon);

                button.addEventListener("mousedown", event => {

                    // 選択している文章を維持
                    event.preventDefault();
                });

                button.addEventListener("click", () => {

                    const start =
                        textarea.selectionStart;

                    const end =
                        textarea.selectionEnd;

                    const selected =
                        textarea.value.slice(start, end);

                    const content =
                        selected || tool.placeholder;

                    const inserted = tool.horizontalRule
                        ? tool.before
                        : tool.before + content + tool.after;

                    // 文字数上限を超える挿入を防止
                    if (
                        textarea.maxLength >= 0 &&
                        textarea.value.length -
                            (end - start) +
                            inserted.length >
                            textarea.maxLength
                    ) return;

                    textarea.setRangeText(
                        inserted,
                        start,
                        end,
                        "end"
                    );

                    textarea.focus();

                    if (tool.isLink) {

                        // URL部分を選択
                        const urlStart =
                            start + tool.before.length +
                            content.length + 2;

                        textarea.setSelectionRange(
                            urlStart,
                            urlStart +
                                "https://example.com".length
                        );

                    } else if (
                        !selected &&
                        !tool.horizontalRule
                    ) {

                        // 仮の文章を選択しておく
                        const textStart =
                            start + tool.before.length;

                        textarea.setSelectionRange(
                            textStart,
                            textStart + content.length
                        );
                    }

                    textarea.dispatchEvent(
                        new Event("input", {
                            bubbles: true
                        })
                    );
                });

                toolbar.append(button);
            }
        });
}


// ========================================
// 画像の読み込み
// ========================================

function rrNativeLoadImage(url) {

    return new Promise((resolve, reject) => {

        const image = new Image();

        image.onload = () => resolve(image);

        image.onerror = () => {

            reject(new Error("invalid_image"));
        };

        image.src = url;
    });
}


function rrNativeCanvasBlob(canvas, quality) {

    return new Promise(resolve => {

        canvas.toBlob(
            resolve,
            "image/jpeg",
            quality
        );
    });
}


function rrNativeReadDataURL(blob) {

    return new Promise((resolve, reject) => {

        const reader = new FileReader();

        reader.onload = () => resolve(reader.result);

        reader.onerror = reject;

        reader.readAsDataURL(blob);
    });
}


// ========================================
// サムネイル画像の圧縮
// ========================================

async function rrNativeCompressImage(file) {

    const supportedTypes = new Set([
        "image/jpeg",
        "image/png",
        "image/webp"
    ]);

    if (!supportedTypes.has(file.type)) {

        throw new Error("invalid_image");
    }

    // 加工前のファイルの上限
    if (file.size > 12 * 1024 * 1024) {

        throw new Error("image_too_large");
    }

    const url = URL.createObjectURL(file);

    try {

        const image = await rrNativeLoadImage(url);

        if (
            !image.naturalWidth ||
            !image.naturalHeight ||
            image.naturalWidth *
                image.naturalHeight > 25000000
        ) {

            throw new Error("image_too_large");
        }

        const canvas =
            document.createElement("canvas");

        const context =
            canvas.getContext("2d");

        if (!context) {

            throw new Error("image_processing_failed");
        }

        // 縦横比は変更しない
        let scale = Math.min(
            1,
            1600 / Math.max(
                image.naturalWidth,
                image.naturalHeight
            )
        );

        // 可能な限り高画質を維持しながら圧縮
        for (let attempt = 0; attempt < 5; attempt++) {

            canvas.width = Math.max(
                1,
                Math.round(image.naturalWidth * scale)
            );

            canvas.height = Math.max(
                1,
                Math.round(image.naturalHeight * scale)
            );

            // 透明部分は白背景にする
            context.fillStyle = "#ffffff";

            context.fillRect(
                0,
                0,
                canvas.width,
                canvas.height
            );

            context.drawImage(
                image,
                0,
                0,
                canvas.width,
                canvas.height
            );

            for (const quality of [.92, .85, .78, .70]) {

                const blob = await rrNativeCanvasBlob(
                    canvas,
                    quality
                );

                if (
                    blob &&
                    blob.type === "image/jpeg" &&
                    blob.size <= 300000
                ) {

                    const dataURL =
                        await rrNativeReadDataURL(blob);

                    return {

                        preview: dataURL,

                        base64: dataURL.split(",")[1],

                        size: blob.size
                    };
                }
            }

            // 容量が大きすぎる場合は解像度を下げる
            scale *= .8;
        }

        throw new Error("image_processing_failed");

    } finally {

        URL.revokeObjectURL(url);
    }
}


// ========================================
// エラー表示
// ========================================

function rrNativeError(error) {

    const messages = {

        login_required:
            "ログインが必要です。",

        native_unavailable:
            "現在、サイト内投稿は利用できません。",

        submit_unavailable:
            "現在、記事投稿は停止されています。",

        posting_restricted:
            "記事の投稿が制限されています。",

        invalid_title:
            "タイトルが入力されていないか、長すぎます。",

        invalid_body:
            "本文を確認してください。",

        invalid_credits:
            "クレジットを確認してください。",

        invalid_series:
            "シリーズ名を確認してください。",

        invalid_embed_url:
            "ScratchプロジェクトのURLを確認してください。",

        invalid_embed_project:
            "公開されているScratchプロジェクトを指定してください。",

        reserved_credit_tag:
            "シリーズや埋め込みは専用の設定欄を使用してください。",

        invalid_image:
            "対応していない画像形式です。",

        image_too_large:
            "画像が大きすぎます。",

        image_capacity_exceeded:
            "画像の保存容量が上限に達しました。画像なしで投稿できます。",

        image_upload_failed:
            "画像を保存できませんでした。",

        image_unavailable:
            "現在、画像保存機能は利用できません。",

        image_processing_failed:
            "画像を加工できませんでした。",

        request_too_large:
            "投稿内容の容量が上限を超えています。",

        too_many_requests:
            "投稿回数が制限されています。時間をおいてお試しください。"
    };

    if (error.name === "AbortError") {

        return "通信結果を確認できませんでした。再投稿する前に記事一覧を確認してください。";
    }

    return messages[error.message] ||
        "処理に失敗しました。";
}


// ========================================
// 新規投稿・記事編集 共通フォーム
// ========================================

async function initNativeArticlePage(headerReady, article = null) {

    await headerReady;

    const get = id => document.getElementById(id);
    const form = get("native-article-form");

    if (!form) return;

    const editing = article !== null;
    const fields = get("native-editor-fields");
    const status = get("native-editor-status");
    const submit = get("native-submit");

    const user = await getCurrentUser();

    if (!user) {

        status.textContent = "ログインが必要です。";

        const login = get("native-editor-login");

        login.hidden = false;

        login.addEventListener("click", () => {
            document.querySelector(".login-button")?.click();
        });

        return;
    }

    // 本人が投稿したサイト内記事のみ編集を許可
    if (editing && (
        article.source_type !== "native" ||
        user.id !== article.author_id
    )) {

        status.textContent = "この記事は編集できません。";

        return;
    }

    rrNativeSetupToolbar(form);

    const title = get("native-title");
    const body = get("native-body");
    const credits = get("native-credits");

    const imageFile = get("native-image-file");
    const imageSelect = get("native-image-select");
    const preview = get("native-image-preview");
    const previewButton = get("native-image-preview-button");
    const imageStatus = get("native-image-status");
    const clearImage = get("native-image-clear");

    const imageActions =
        form.querySelector(".native-image-actions");

    const embedEnabled = get("native-embed-enabled");
    const embedFields = get("native-embed-fields");
    const embedUrl = get("native-embed-url");

    const seriesMode = get("native-series-mode");
    const seriesExisting = get("native-series-existing");
    const seriesNew = get("native-series-new");
    const seriesSelect = get("native-series-select");
    const seriesName = get("native-series-name");
    const seriesMore = get("native-series-more");
    const seriesStatus = get("native-series-status");

    const editorPlaceholder =
    "/Re-Ratch-News/Lucide-icon/image-up.svg";

    // undefined：既存画像を維持
    // null：画像なし
    let imageBase64 = editing ? undefined : null;

    let hasCustomImage = editing &&
        article.embed_project_id == null &&
        typeof article.image === "string" &&
        article.image.startsWith(
            "/Re-Ratch-News/native-thumbnails/" +
            article.id + "/"
        );

    let customPreview = hasCustomImage
        ? article.image
        : editorPlaceholder;

    let customMessage = "";
    let customError = false;

    let imageBusy = false;
    let imageVersion = 0;
    let submitting = false;

    let seriesOffset = 0;
    let seriesBusy = false;
    let seriesLoaded = false;
    let seriesHasMore = true;


    function updateSubmit() {

        submit.disabled = imageBusy || submitting;

    }


    // ========================================
    // Scratchサムネイル
    // ========================================

    function getEmbedThumbnail() {

        try {

            const url = new URL(embedUrl.value.trim());

            if (
                url.origin !== "https://scratch.mit.edu" ||
                url.username ||
                url.password
            ) return null;

            const match = url.pathname.match(
                /^\/projects\/(\d+)\/?$/
            );

            if (!match) return null;

            const id = Number(match[1]);

            if (
                !Number.isSafeInteger(id) ||
                id <= 0 ||
                id >= 8000000000000000
            ) return null;

            return "https://cdn2.scratch.mit.edu/get_image/project/" +
                id + "_480x360.png";

        } catch {

            return null;

        }
    }


function renderThumbnail() {

    const embedded = embedEnabled.checked;

    imageActions.hidden = embedded;
    imageFile.disabled = embedded;
    previewButton.disabled = embedded;

    clearImage.disabled =
        !hasCustomImage && !imageBusy;

    if (embedded) {

        const thumbnail = getEmbedThumbnail();

        preview.src = thumbnail || editorPlaceholder;

        preview.classList.toggle(
            "is-placeholder",
            !thumbnail
        );

        imageStatus.classList.remove("is-error");

        imageStatus.textContent = thumbnail
            ? "埋め込み先のサムネイルを使用します。"
            : "ScratchプロジェクトのURLを入力してください。";

    } else {

        preview.src = customPreview;

        preview.classList.toggle(
            "is-placeholder",
            !hasCustomImage
        );

        imageStatus.textContent = customMessage;

        imageStatus.classList.toggle(
            "is-error",
            customError
        );
    }

       // 画像設定の有無に応じて表示領域を変更

    const empty =
        preview.classList.contains("is-placeholder");

    previewButton.classList.toggle(
        "is-empty",
        empty
    );

    const placeholderText =
        previewButton.querySelector(
            ".native-image-placeholder-text"
        );

    if (placeholderText) {

        placeholderText.textContent = embedded
            ? "ScratchプロジェクトのURLを入力"
            : "サムネイル画像を追加";
    }

    previewButton.setAttribute(
        "aria-label",
        embedded
            ? "Scratch作品のサムネイル"
            : empty
                ? "サムネイル画像を追加"
                : "サムネイル画像を変更"
    );

    // 設定前は画像の追加領域だけを表示する
    imageSelect.hidden = !hasCustomImage;

    imageSelect.textContent = "画像を変更";

    clearImage.hidden =
        !hasCustomImage && !imageBusy;
    
}

preview.onerror = () => {

    if (
        preview.getAttribute("src") !== editorPlaceholder
    ) {

        preview.src = editorPlaceholder;

        preview.classList.add("is-placeholder");

        previewButton.classList.add("is-empty");
    }
};


    // ========================================
    // 独自画像
    // ========================================

    imageSelect.addEventListener("click", () => {

        imageFile.click();

    });

    previewButton.addEventListener("click", () => {

    if (!embedEnabled.checked && !submitting) {

        imageFile.click();

    }

});


    imageFile.addEventListener("change", async () => {

        const file = imageFile.files[0];

        if (!file) return;

        const version = ++imageVersion;

        imageBusy = true;
        customError = false;

        customMessage = "画像を加工しています…";

        renderThumbnail();

        updateSubmit();

        try {

            const result =
                await rrNativeCompressImage(file);

            if (version !== imageVersion) return;

            customPreview = result.preview;
            imageBase64 = result.base64;
            hasCustomImage = true;

            customMessage =
                Math.ceil(result.size / 1000) + " KB";

        } catch (error) {

            if (version !== imageVersion) return;

            customError = true;
            customMessage = rrNativeError(error);

        } finally {

            if (version === imageVersion) {

                imageBusy = false;

                imageFile.value = "";

                renderThumbnail();

                updateSubmit();
            }
        }
    });


    clearImage.addEventListener("click", () => {

        imageVersion++;

        imageBusy = false;
        imageBase64 = null;
        hasCustomImage = false;

        customPreview = editorPlaceholder;
        customError = false;
        customMessage = "";

        imageFile.value = "";

        renderThumbnail();

        updateSubmit();

    });


    function syncEmbedSettings() {

        embedFields.hidden = !embedEnabled.checked;

        embedUrl.disabled = !embedEnabled.checked;
        embedUrl.required = embedEnabled.checked;

        renderThumbnail();

    }


    embedEnabled.addEventListener(
        "change", syncEmbedSettings
    );

    embedUrl.addEventListener(
        "change", renderThumbnail
    );


    // ========================================
    // シリーズ設定
    // ========================================

    function addSeries(name) {

        if (typeof name !== "string" || !name) return;

        // 同じシリーズを二重に追加しない
        if (
            Array.from(seriesSelect.options).some(
                option => option.value === name
            )
        ) return;

        const option = document.createElement("option");

        option.value = name;
        option.textContent = name;

        seriesSelect.append(option);

    }


    async function loadSeries() {

        if (seriesBusy || !seriesHasMore) return;

        seriesBusy = true;
        seriesMore.disabled = true;

        seriesStatus.textContent =
            "シリーズを読み込んでいます…";

        try {

            const result = await rrRequest(
                "/api/articles/series?offset=" +
                seriesOffset
            );

            if (!Array.isArray(result.series)) {

                throw new Error("invalid_response");

            }

            for (const series of result.series) {

                addSeries(series.name);

            }

            seriesOffset += result.series.length;

            seriesHasMore = result.has_more === true;
            seriesLoaded = true;

            seriesMore.hidden = !seriesHasMore;

            seriesStatus.textContent = "";

        } catch {

            seriesMore.hidden = false;

            seriesStatus.textContent =
                "シリーズを取得できませんでした。";

        } finally {

            seriesBusy = false;

            seriesMore.disabled = false;
        }
    }


    function syncSeries() {

        const existing =
            seriesMode.value === "existing";

        const creating =
            seriesMode.value === "new";

        seriesExisting.hidden = !existing;
        seriesNew.hidden = !creating;

        seriesSelect.disabled = !existing;
        seriesName.disabled = !creating;

        seriesSelect.required = existing;
        seriesName.required = creating;

        if (existing && !seriesLoaded) {

            loadSeries();

        }
    }


    seriesMode.addEventListener("change", syncSeries);

    seriesMore.addEventListener("click", loadSeries);


    // ========================================
    // 編集時に現在の記事内容を復元
    // ========================================

    if (editing) {

        title.value = article.title ?? "";
        body.value = article.body ?? "";
        credits.value = article.credits ?? "";

        const embedId = article.embed_project_id;

        if (
            Number.isSafeInteger(embedId) &&
            embedId > 0
        ) {

            embedEnabled.checked = true;

            embedUrl.value =
                "https://scratch.mit.edu/projects/" +
                embedId;
        }

        if (article.series_name) {

            addSeries(article.series_name);

            seriesMode.value = "existing";

            seriesSelect.value = article.series_name;

        }

        submit.textContent = "変更を保存";


        // 編集キャンセル時はフォームを閉じる
        form.querySelector(".native-submit-area a")
            ?.addEventListener("click", event => {

                event.preventDefault();

                if (submitting) return;

                const section =
                    get("native-article-edit");

                section.hidden = true;

                section.replaceChildren();

                document.querySelector(".detail-update")
                    ?.focus();

            });
    }


    rrNativeSetupMarkdownPreview(form);

fields.disabled = false;

rrNativeSetupTitle(title);

syncEmbedSettings();

syncSeries();

updateSubmit();


    // ========================================
    // 投稿・更新処理
    // ========================================

    form.addEventListener("submit", async event => {

        event.preventDefault();

        if (submitting || imageBusy) return;

        const data = {

            title: title.value,

            body: body.value,

            credits: credits.value,

            series_name: seriesMode.value === "existing"
                ? seriesSelect.value
                : seriesMode.value === "new"
                    ? seriesName.value.trim()
                    : "",

            embed_url: embedEnabled.checked
                ? embedUrl.value.trim()
                : ""

        };


        // 変更されていない画像は再送信しない
        if (embedEnabled.checked) {

            data.image_base64 = null;

        } else if (imageBase64 !== undefined) {

            data.image_base64 = imageBase64;

        }


        // 更新には記事IDと更新日時を追加
        if (editing) {

            data.id = article.id;

            data.updated_at = article.updated_at;

        }


        submitting = true;

        fields.disabled = true;

        submit.textContent = editing
            ? "保存中…"
            : "投稿中…";

        status.textContent = "";

        status.classList.remove("is-error");

        try {

            const result = await rrRequest(

                editing
                    ? "/api/articles/native/update"
                    : "/api/articles/native/submit",

                data,

                rrToken

            );

            if (
                result.ok !== true ||
                !Number.isSafeInteger(result.id) ||
                result.id <= 0
            ) {

                throw new Error("invalid_response");

            }


            try {

                sessionStorage.setItem(
                    "rr-toast",

                    editing
                        ? "記事を更新しました"
                        : "記事を投稿しました"
                );

            } catch {}


            location.assign(

                "/Re-Ratch-News/article/article.html?id=" +
                encodeURIComponent(result.id)

            );

        } catch (error) {

            status.textContent =
                error.message === "article_changed"
                    ? "他の操作で記事が変更されました。入力内容を控えてから再読み込みしてください。"
                    : rrNativeError(error);

            status.classList.add("is-error");

            status.scrollIntoView({
                block: "nearest"
            });

            fields.disabled = false;

            submitting = false;

            submit.textContent = editing
                ? "変更を保存"
                : "記事を投稿";

            updateSubmit();

        }
    });
}


// ========================================
// 記事詳細ページへの編集画面追加
// ========================================

async function openNativeArticleEditor(article, headerReady) {

    const section =
        document.getElementById("native-article-edit");

    if (!section ||
        section.dataset.loading === "true"
    ) return;


    // 既に編集画面がある場合は再生成しない
    if (section.querySelector("#native-article-form")) {

        section.hidden = false;

        section.scrollIntoView({
            block: "start"
        });

        return;
    }


    section.hidden = false;

    section.dataset.loading = "true";

    section.textContent =
        "編集画面を読み込んでいます…";


    try {

        // 新規投稿ページから共通フォームを取得
        const response = await fetch(
            "/Re-Ratch-News/article/create.html"
        );

        if (!response.ok) {

            throw new Error("editor_unavailable");

        }


        const source = new DOMParser().parseFromString(
            await response.text(),
            "text/html"
        );

        const ids = [
            "native-editor-status",
            "native-editor-login",
            "native-article-form"
        ];

        const elements = ids.map(
            id => source.getElementById(id)
        );

        if (elements.some(element => !element)) {

            throw new Error("editor_unavailable");

        }


        const heading = document.createElement("h2");

        heading.textContent = "記事を編集";

        section.replaceChildren(

            heading,

            ...elements.map(
                element => document.importNode(element, true)
            )

        );


        // 同じフォームに現在の記事情報を渡す
        await initNativeArticlePage(
            headerReady,
            article
        );

    } catch (error) {

        console.error(
            "記事編集画面の取得に失敗:",
            error
        );

        section.textContent =
            "編集画面の読み込みに失敗しました。もう一度お試しください。";

    } finally {

        delete section.dataset.loading;

        section.scrollIntoView({
            block: "start"
        });
    }
}

const list = document.querySelector("#report-list");
const detail = document.querySelector("#report-detail");
const statusMessage = document.querySelector("#admin-status");

const typeSelect = document.querySelector("#report-type");
const sortSelect = document.querySelector("#report-sort");
const more = document.querySelector("#report-more");

let filterStatus = "open";
let nextCursor = null;
let loading = false;

const types = {
    article: "記事",
    comment: "コメント",
    user: "ユーザー"
};

const statuses = {
    open: "未対応",
    reviewing: "対応中",
    closed: "対応済み"
};

async function adminRequest(path, body) {

    const response = await fetch("/api/admin/" + path, {
        method: body === undefined ? "GET" : "POST",
        credentials: "same-origin",
        headers: {
            "Content-Type": "application/json",
            "X-RR-Session": "cookie"
        },
        body: body === undefined
            ? undefined
            : JSON.stringify(body)
    });

    if (!response.ok) {
        throw new Error(String(response.status));
    }

    return response.json();
}

function formatDate(value) {
    return new Date(value).toLocaleString("ja-JP");
}

function renderReport(report) {

    const button = document.createElement("button");

    button.type = "button";
    button.className = "report-row";

    const meta = document.createElement("div");
    meta.className = "report-row-meta";

    const kind = document.createElement("span");
    kind.textContent = types[report.target_type] || "報告";

    const date = document.createElement("span");
    date.textContent = formatDate(report.created_at);

    meta.append(kind, date);

    const reason = document.createElement("strong");
    reason.textContent = report.reason_label;

    const target = document.createElement("p");
    target.textContent = report.target_name;

    button.append(meta, reason, target);

    button.addEventListener("click", () => {

        list.querySelectorAll(".report-row").forEach(row => {
            row.removeAttribute("aria-current");
        });

        button.setAttribute("aria-current", "true");

        showReportDetail(report);

        if (matchMedia("(max-width: 760px)").matches) {
            detail.scrollIntoView({ block: "start" });
        }
    });

    return button;
}

function showReportDetail(report) {

    const template = document.querySelector(
        "#admin-report-detail-template"
    );

    const fragment = template.content.cloneNode(true);
    const q = selector => fragment.querySelector(selector);

    q(".report-id").textContent = "報告 #" + report.id;

    q(".report-status").textContent =
        statuses[report.status] || "";

    q(".report-target-name").textContent =
        report.target_name;

    q(".report-target-text").textContent =
        report.target_text || "";

    q(".report-reason").textContent =
        report.reason_label;

    q(".report-description").textContent =
        report.detail || "詳細の記載なし";

    q(".report-date").textContent =
        formatDate(report.created_at);

    const source = q(".report-source");

    // 遷移先は報告対象のIDから組み立てる

    if (
        report.target_type === "article" &&
        /^\d+$/.test(String(report.target_id))
    ) {
        source.href = "../article/article.html?id=" +
            encodeURIComponent(report.target_id);

        source.hidden = false;
    }

    if (
        report.target_type === "comment" &&
        /^\d+$/.test(String(report.article_id)) &&
        /^\d+$/.test(String(report.target_id))
    ) {
        source.href = "../article/article.html?id=" +
            encodeURIComponent(report.article_id) +
            "&comment=" +
            encodeURIComponent(report.target_id);

        source.hidden = false;
    }

    if (
        report.target_type === "user" &&
        /^[a-zA-Z0-9_-]{1,20}$/.test(report.username || "")
    ) {
        source.href = "../profile/profile.html?user=" +
            encodeURIComponent(report.username);

        source.hidden = false;
    }

    const form = q(".report-decision");

    form.hidden = report.status === "closed";

    if (report.status === "reviewing") {

        form.querySelector('button[value="start"]')
            .hidden = true;
    }

    form.addEventListener("submit", async event => {

        event.preventDefault();

        const action = event.submitter?.value;
        const note = form.elements.note.value.trim();

        if (!["start", "dismiss", "resolve"].includes(action)) {
            return;
        }

        if (action !== "start" && !note) {
            statusMessage.textContent = "対応メモを入力してください。";
            return;
        }

        if (
            action !== "start" &&
            !confirm("この対応結果を確定しますか？")
        ) return;

        const controls = form.querySelectorAll("button, textarea");

        controls.forEach(el => el.disabled = true);

        try {

            const result = await adminRequest("reports/decision", {
                id: report.id,
                version: report.version,
                action,
                note
            });

            if (result.ok !== true) {
                throw new Error("decision_failed");
            }

            await loadReports();

        } catch (error) {

            statusMessage.textContent =
                "対応結果を保存できませんでした。再読み込みしてください。";

        } finally {
            controls.forEach(el => el.disabled = false);
        }
    });

    detail.replaceChildren(fragment);
}

async function loadReports(append = false) {

    if (loading) return;

    loading = true;

    statusMessage.textContent = "報告を読み込んでいます…";

    if (!append) {

        list.replaceChildren();
        detail.textContent = "確認する報告を選択してください。";
        nextCursor = null;
    }

    more.disabled = true;

    try {

        const params = new URLSearchParams({
            status: filterStatus,
            type: typeSelect.value,
            sort: sortSelect.value
        });

        if (nextCursor) {
            params.set("cursor", nextCursor);
        }

        const data = await adminRequest(
            "reports?" + params.toString()
        );

        if (!Array.isArray(data.reports)) {
            throw new Error("invalid_response");
        }

        for (const report of data.reports) {
            list.append(renderReport(report));
        }

        nextCursor = data.next_cursor || null;
        more.hidden = !nextCursor;

        statusMessage.textContent =
            list.children.length ? "" : "該当する報告はありません。";

    } catch (error) {

        list.replaceChildren();
        more.hidden = true;

        statusMessage.textContent =
            ["401", "403"].includes(error.message)
                ? "管理画面を閲覧する権限がありません。"
                : "報告一覧を取得できませんでした。";

    } finally {

        loading = false;
        more.disabled = false;
    }
}

document.querySelectorAll("[data-status]").forEach(button => {

    button.addEventListener("click", () => {

        if (loading) return;

        document.querySelectorAll("[data-status]").forEach(el => {
            el.setAttribute("aria-selected", "false");
        });

        button.setAttribute("aria-selected", "true");

        filterStatus = button.dataset.status;

        loadReports();
    });
});

typeSelect.addEventListener("change", () => loadReports());
sortSelect.addEventListener("change", () => loadReports());

more.addEventListener("click", () => loadReports(true));

loadReports();

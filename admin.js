const q = selector => document.querySelector(selector);

const STATUS_LABELS = {
    pending: "対応待ち",
    reviewing: "審査中",
    resolved: "対応済み",
    dismissed: "却下",
    unavailable: "対象を確認できず",
    active: "制限中",
    revoked: "解除済み",
    expired: "期限終了",
    scheduled: "開始前",
    public: "公開中",
    hidden: "運営による非表示",
    deleted: "削除済み",
    withdrawn: "掲載取り下げ"
};

const TARGET_LABELS = {
    article: "記事",
    comment: "コメント",
    user: "ユーザー"
};

const ACTION_LABELS = {
    warning: "警告",
    correction_required: "訂正要求",
    content_hidden: "非表示",
    content_restored: "非表示解除",
    restriction_applied: "投稿制限",
    restriction_revoked: "投稿制限解除"
};

const SCOPE_LABELS = {
    article_write: "記事の投稿・更新",
    comment_write: "コメントの投稿・返信",
    profile_edit: "プロフィール編集",
    all_writes: "記事・コメントの投稿"
};

const REASON_LABELS = {
    harassment: "誹謗中傷・嫌がらせ",
    inappropriate: "不適切な内容",
    discrimination: "差別的な発言",
    privacy: "個人情報の公開・要求",
    spam: "スパム・迷惑な宣伝",
    misinformation: "虚偽情報・誤解を招く内容",
    dangerous_link: "不明瞭・危険な外部リンク",
    copyright: "無断転載",
    insufficient_content: "記事としての内容不足",
    category_mismatch: "カテゴリーの不一致",
    impersonation: "なりすまし",
    inappropriate_profile: "不適切なプロフィール",
    manipulation: "評価などの不正操作",
    fraud: "詐欺・悪質な勧誘",
    other: "その他"
};

const ERRORS = {

    login_required:
        "ログインが必要です。",

    moderator_required:
        "このページを利用する運営権限がありません。",

    moderation_unavailable:
        "運営管理機能は現在無効です。",

    conflict_of_interest:
        "自身が報告者または報告対象者となっている報告は審査できません。",

    report_changed:
        "報告の状態が変更されています。再取得してください。",

    report_or_target_changed:
        "報告または対象の状態が変更されています。同じ投稿への対応済み報告が存在する可能性もあります。",

    restriction_unavailable:
        "この投稿制限は既に解除されているか、期限が終了しています。",

    invalid_prior_report:
        "関連付ける報告のIDを確認してください。",

    invalid_text:
        "理由・詳細・審査結果を指定された文字数以内で入力してください。",

    invalid_restriction_expiry:
        "制限期限が正しくありません。",

    action_required:
        "違反を認定する場合は処分内容を選択してください。"
};

const state = {

    tab: "reports",

    before: null,

    selected: null,

    user: null,

    listVersion: 0,

    detailVersion: 0,

    mutating: false
};


// ========================================
// 共通処理
// ========================================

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


function date(value) {

    if (!integer(value)) return "—";

    return new Date(value).toLocaleString("ja-JP", {

        timeZone: "Asia/Tokyo"
    });
}


function statusBadge(value) {

    const badge = node(
        "span",
        STATUS_LABELS[value] || value || "不明",
        "badge"
    );

    badge.dataset.status = value || "";

    return badge;
}


function message(error) {

    if (error.name === "AbortError") {

        return "通信がタイムアウトしました。";
    }

    return ERRORS[error.message] ||
        "処理に失敗しました。再取得して状態を確認してください。";
}


function setStatus(selector, text, error = false) {

    const element = q(selector);

    element.textContent = text;

    element.classList.toggle("is-error", error);
}


async function request(path, body) {

    const controller = new AbortController();

    const timer = setTimeout(
        () => controller.abort(),
        20000
    );

    try {

        const headers = {

            "X-RR-Session": "cookie"
        };

        if (body !== undefined) {

            headers["Content-Type"] =
                "application/json";
        }

        const response = await fetch(path, {

            method:
                body === undefined ? "GET" : "POST",

            credentials: "same-origin",

            cache: "no-store",

            headers,

            body:
                body === undefined
                    ? undefined
                    : JSON.stringify(body),

            signal: controller.signal
        });

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                data.error || "api_error"
            );
        }

        return data;

    } finally {

        clearTimeout(timer);
    }
}


function facts(entries) {

    const list = node("dl", "", "facts");

    for (const [label, value] of entries) {

        list.append(

            node("dt", label),

            node("dd", String(value ?? "—"))
        );
    }

    return list;
}


function section(title) {

    const element = node("section", "", "section");

    element.append(node("h3", title));

    return element;
}


function addField(
    parent,
    name,
    label,
    options = {}
) {

    const field = document.createElement(
        options.multiline ? "textarea" : "input"
    );

    field.id = name;

    field.name = name;

    if (!options.multiline) {

        field.type = options.type || "text";
    }

    if (options.maxLength) {

        field.maxLength = options.maxLength;
    }

    if (options.required) {

        field.required = true;
    }

    const fieldLabel = node(
        "label",
        label,
        "field"
    );

    fieldLabel.htmlFor = name;

    parent.append(fieldLabel, field);

    return field;
}


function addSelect(parent, name, label, options) {

    const fieldLabel = node(
        "label",
        label,
        "field"
    );

    fieldLabel.htmlFor = name;

    const select = document.createElement("select");

    select.id = name;
    select.name = name;

    for (const [value, text] of options) {

        const option = node("option", text);

        option.value = value;

        select.append(option);
    }

    parent.append(fieldLabel, select);

    return select;
}


function addCheckbox(parent, name, label) {

    const row = node("label", "", "choice");

    const input = document.createElement("input");

    input.type = "checkbox";

    input.name = name;

    row.append(

        input,
        node("span", label)
    );

    parent.append(row);

    return input;
}


async function mutate(form, work) {

    if (state.mutating) return;

    state.mutating = true;

    const controls =
        form.querySelectorAll(
            "input, textarea, select, button"
        );

    const disabledBefore = Array.from(
        controls,
        control => control.disabled
    );

    controls.forEach(
        control => control.disabled = true
    );

    document.querySelectorAll(".tab")
        .forEach(button => button.disabled = true);

    try {

        setStatus(
            "#detail-status",
            "処理しています…"
        );

        await work();

    } catch (error) {

        setStatus(

            "#detail-status",

            message(error),

            true
        );

    } finally {

        state.mutating = false;

        controls.forEach((control, index) => {

            control.disabled = disabledBefore[index];
        });

        document.querySelectorAll(".tab")
            .forEach(button => button.disabled = false);
    }
}


// ========================================
// 一覧取得
// ========================================

function listPath() {

    const params = new URLSearchParams();

    if (state.before !== null) {

        params.set("before", state.before);
    }

    if (state.tab === "reports") {

        params.set(

            "status",

            q("#report-filter").value
        );

        return "/api/admin/reports?" + params;
    }

    const subject =
        q("#subject-filter").value.trim();

    if (subject) {

        const id = Number(subject);

        if (!integer(id)) {

            throw new Error("invalid_subject_id");
        }

        params.set("subject_user_id", String(id));
    }

    if (state.tab === "restrictions") {

        return "/api/admin/restrictions?" + params;
    }

    if (!subject) {

        throw new Error("subject_required");
    }

    return "/api/admin/actions?" + params;
}


function createRecord(record) {

    const item = node("li");

    const button = node(
        "button",
        "",
        "record"
    );

    button.type = "button";

    button.dataset.id = record.id;

    if (state.selected === record.id) {

        button.classList.add("is-selected");
    }

    if (state.tab === "reports") {

        button.append(

            statusBadge(record.status),

            node(

                "strong",

                (TARGET_LABELS[record.target_type] || "") +
                "：" + record.target_label,

                "record-title"
            ),

            node(

                "p",

                REASON_LABELS[record.reason] ||
                record.reason,

                "record-meta"
            ),

            node(

                "p",

                "#" + record.id +
                "　" + date(record.created_at),

                "record-meta"
            )
        );

        button.addEventListener("click", () => {

            if (!state.mutating) {

                openReport(record.id);
            }
        });

    } else if (state.tab === "restrictions") {

        button.append(

            statusBadge(record.status),

            node(

                "strong",

                record.username ||
                String(record.scratch_id),

                "record-title"
            ),

            node(

                "p",

                SCOPE_LABELS[record.scope] ||
                record.scope,

                "record-meta"
            ),

            node(

                "p",

                record.expires_at === null
                    ? "無期限"
                    : "期限：" + date(record.expires_at),

                "record-meta"
            )
        );

        button.addEventListener("click", () => {

            if (!state.mutating) {

                openRestriction(record);
            }
        });

    } else {

        button.append(

            node(

                "strong",

                ACTION_LABELS[record.action_type] ||
                record.action_type,

                "record-title"
            ),

            node(

                "p",

                record.reason,

                "record-meta"
            ),

            node(

                "p",

                date(record.created_at),

                "record-meta"
            )
        );

        button.addEventListener("click", () => {

            if (!state.mutating) {

                openAction(record);
            }
        });
    }

    item.append(button);

    return item;
}


async function loadList(reset = true) {

    const version = ++state.listVersion;

    const tab = state.tab;

    if (reset) {

        state.before = null;

        q("#record-list").replaceChildren();
    }

    const more = q("#list-more");

    more.hidden = true;
    more.disabled = true;

    setStatus(
        "#list-status",
        "読み込んでいます…"
    );

    try {

        const data = await request(listPath());

        if (
            version !== state.listVersion ||
            tab !== state.tab
        ) return;

        if (
            !Array.isArray(data.items) ||
            (
                data.has_more &&
                !integer(data.next_before)
            )
        ) {

            throw new Error("invalid_response");
        }

        for (const record of data.items) {

            q("#record-list").append(

                createRecord(record)
            );
        }

        state.before = data.next_before;

        more.hidden = data.has_more !== true;

        more.textContent = "さらに表示";

        setStatus(

            "#list-status",

            q("#record-list").children.length
                ? ""
                : "対象の項目はありません。"
        );

    } catch (error) {

        if (version !== state.listVersion) return;

        setStatus(

            "#list-status",

            error.message === "subject_required"
                ? "確認するユーザーのScratch IDを入力してください。"
                : error.message === "invalid_subject_id"
                    ? "有効なScratch IDを入力してください。"
                    : message(error),

            true
        );

    } finally {

        if (version === state.listVersion) {

            more.disabled = false;
        }
    }
}


function selectRecord(id) {

    state.selected = id;

    document.querySelectorAll(".record")
        .forEach(button => {

            button.classList.toggle(

                "is-selected",

                Number(button.dataset.id) === id
            );
        });
}


// ========================================
// 報告詳細
// ========================================

async function openReport(id) {

    const version = ++state.detailVersion;

    selectRecord(id);

    q("#detail-content").replaceChildren();

    setStatus(
        "#detail-status",
        "報告詳細を取得しています…"
    );

    try {

        const data = await request(

            "/api/admin/reports/detail?id=" + id
        );

        if (
            version !== state.detailVersion ||
            state.tab !== "reports"
        ) return;

        renderReport(data);

        setStatus("#detail-status", "");

    } catch (error) {

        if (version !== state.detailVersion) return;

        setStatus(

            "#detail-status",

            message(error),

            true
        );
    }
}


function renderReport(data) {

    const report = data.report;

    const current = data.current_target;

    const content = q("#detail-content");

    content.replaceChildren();

    q("#detail-heading").textContent =
        "報告 #" + report.id;

    const overview = section("報告内容");

    overview.append(

        statusBadge(report.status),

        facts([

            [
                "対象",
                TARGET_LABELS[report.target_type] +
                " / " + report.target_label
            ],

            ["報告者", report.reporter],

            [
                "報告対象者",
                report.subject ||
                report.subject_user_id
            ],

            [
                "報告理由",
                REASON_LABELS[report.reason] ||
                report.reason
            ],

            ["報告日時", date(report.created_at)],

            ["報告詳細", report.detail || "記載なし"]
        ])
    );

    const history = node(
        "details",
        "",
        "snapshot"
    );

    history.append(

        node("summary", "報告時の投稿内容"),

        node(
            "pre",
            report.target_snapshot || "記録なし"
        )
    );

    overview.append(history);

    content.append(overview);

    // 現在状態を表示

    const currentSection =
        section("現在の対象情報");

    const matchingVersion =

        report.target_type === "user"

        ? Boolean(current)

        : Boolean(current) &&
          current.version === report.target_version &&
          current.author_id === report.subject_user_id &&
          current.status === "public" &&
          (
              report.target_type !== "comment" ||
              current.article_status === "public"
          );

    currentSection.append(

        facts([

            [
                "状態",

                current
                    ? STATUS_LABELS[current.status] ||
                      current.status ||
                      "存在を確認"
                    : "存在を確認できず"
            ],

            [
                "報告内容との一致",

                report.target_type === "user"
                    ? "対象アカウントを確認"

                    : matchingVersion
                        ? "報告時と同じバージョン"

                        : "報告時と異なるか、非公開"
            ]
        ])
    );

    if (
        report.target_type !== "user" &&
        !matchingVersion
    ) {

        currentSection.append(

            node(

                "p",

                "対象が更新・削除・非公開になっています。更新後の投稿を、この報告に基づいて非表示にすることはできません。",

                "info-box is-warning"
            )
        );
    }

    content.append(currentSection);

    // 処分履歴

    if (data.actions?.length) {

        const actionsSection =
            section("関連する処分");

        for (const action of data.actions) {

            const box = node(
                "div",
                "",
                "info-box"
            );

            box.append(

                node(

                    "strong",

                    ACTION_LABELS[action.action_type] ||
                    action.action_type
                ),

                facts([

                    ["処分理由", action.reason],

                    ["詳細", action.detail],

                    ["担当者", action.moderator],

                    ["処分日時", date(action.created_at)]
                ])
            );

            actionsSection.append(box);
        }

        content.append(actionsSection);
    }

    // 審査済みの報告

    if (
        !["pending", "reviewing"]
            .includes(report.status)
    ) {

        const result = section("審査結果");

        result.append(

            facts([

                ["結果", STATUS_LABELS[report.status]],

                ["審査日時", date(report.reviewed_at)],

                ["報告者への説明", report.review_note]
            ])
        );

        content.append(result);

        return;
    }

    // 利益相反の防止

    if (
        report.reporter_id === state.user.id ||
        report.subject_user_id === state.user.id
    ) {

        content.append(

            node(

                "p",

                "自身に関係する報告の審査はできません。",

                "info-box is-warning"
            )
        );

        return;
    }

    // 審査開始

    if (report.status === "pending") {

        const startSection = section("審査開始");

        const button = node(

            "button",

            "審査を開始する",

            "button"
        );

        button.type = "button";

        startSection.append(button);

        button.addEventListener("click", () => {

            mutate(startSection, async () => {

                await request(

                    "/api/admin/reports/start",

                    {

                        report_id: report.id,

                        review_version:
                            report.review_version
                    }
                );

                await loadList();

                await openReport(report.id);
            });
        });

        content.append(startSection);
    }

    renderDecisionForm(
        content,
        report,
        matchingVersion
    );
}


// ========================================
// 審査結果・処分の登録
// ========================================

function renderDecisionForm(
    content,
    report,
    matchingVersion
) {

    const panel = section("審査結果を確定");

    const form = document.createElement("form");

    const decision = addSelect(

        form,

        "decision",

        "審査結果",

        [

            ["", "選択してください"],

            ["resolved", "違反を確認した"],

            ["dismissed", "違反を確認できず・却下"],

            ["unavailable", "対象を確認できず"]
        ]
    );

    decision.required = true;

    const actionArea = node("div");

    actionArea.hidden = true;

    actionArea.append(

        node("h3", "実施する処分")
    );

    const warning = addCheckbox(

        actionArea,

        "warning",

        "警告"
    );

    const correction = addCheckbox(

        actionArea,

        "correction",

        "内容の訂正を要求する"
    );

    const hide = addCheckbox(

        actionArea,

        "hide",

        "対象の記事・コメントを非表示にする"
    );

    const canHide =

        report.target_type !== "user" &&
        matchingVersion;

    hide.disabled = !canHide;

    hide.closest("label").hidden = !canHide;

    const restrict = addCheckbox(

        actionArea,

        "restrict",

        "投稿を制限する"
    );

    const correctionArea = node("div");

    const correctionDue = addField(

        correctionArea,

        "correction-due",

        "訂正期限（任意）",

        { type: "datetime-local" }
    );

    correctionArea.hidden = true;

    const restrictionArea = node("div");

    restrictionArea.hidden = true;

    const scope = addSelect(

        restrictionArea,

        "scope",

        "制限対象",

        [

            ["article_write", "記事の投稿・更新"],

            ["comment_write", "コメントの投稿・返信"],

            ["all_writes", "記事・コメントの投稿"]
        ]
    );

    const duration = addSelect(

        restrictionArea,

        "duration",

        "制限期間",

        [

            ["1", "1日間"],

            ["3", "3日間"],

            ["7", "7日間"],

            ["30", "30日間"],

            ["custom", "期限を指定する"],

            ["permanent", "無期限"]
        ]
    );

    const customArea = node("div");

    customArea.hidden = true;

    const customExpiry = addField(

        customArea,

        "restriction-expiry",

        "制限終了日時",

        { type: "datetime-local" }
    );

    restrictionArea.append(customArea);

    actionArea.append(

        correctionArea,

        restrictionArea
    );

    const priorArea = node("div");

    const prior = addField(

        priorArea,

        "prior-report",

        "対応済み報告のID（同一投稿への既存処分を関連付ける場合）",

        { type: "number" }
    );

    prior.min = "1";
    prior.step = "1";

    priorArea.hidden =
        report.target_type === "user";

    actionArea.append(priorArea);

    const explanationArea = node("div");

    const reason = addField(

        explanationArea,

        "action-reason",

        "処分理由",

        { maxLength: 200 }
    );

    const detail = addField(

        explanationArea,

        "action-detail",

        "処分対象者への詳しい説明・訂正要求",

        {

            multiline: true,

            maxLength: 2000
        }
    );

    actionArea.append(explanationArea);

    form.append(actionArea);

    const note = addField(

        form,

        "review-note",

        "報告者に通知する審査結果",

        {

            multiline: true,

            maxLength: 2000,

            required: true
        }
    );

    form.append(

        node(

            "p",

            "報告者への説明と処分対象者への説明は分かれています。説明には他者の個人情報や報告者の身元を記載しないでください。",

            "description"
        )
    );

    const buttons = node("div", "", "actions");

    const submit = node(

        "button",

        "審査結果を確定",

        "button primary"
    );

    submit.type = "submit";

    buttons.append(submit);

    form.append(buttons);

    panel.append(form);

    content.append(panel);


    function sync() {

        const resolved =
            decision.value === "resolved";

        actionArea.hidden = !resolved;

        const usePrior =
            resolved &&
            !priorArea.hidden &&
            prior.value.trim() !== "";

        warning.disabled = usePrior;

        correction.disabled = usePrior;

        hide.disabled = usePrior || !canHide;

        restrict.disabled = usePrior;

        correctionArea.hidden =
            usePrior || !correction.checked;

        restrictionArea.hidden =
            usePrior || !restrict.checked;

        customArea.hidden =
            duration.value !== "custom";

        customExpiry.required =
            resolved &&
            !usePrior &&
            restrict.checked &&
            duration.value === "custom";

        explanationArea.hidden = usePrior;

        reason.required =
            resolved && !usePrior;

        detail.required =
            resolved && !usePrior;

        submit.disabled = !decision.value;
    }

    form.addEventListener("change", sync);

    form.addEventListener("input", sync);

    sync();


    form.addEventListener("submit", event => {

        event.preventDefault();

        const result = decision.value;

        const actions = [];

        const priorId =

            result === "resolved" &&
            !priorArea.hidden &&
            prior.value.trim()

            ? Number(prior.value)

            : null;

        const baseAction = {

            reason: reason.value.trim(),

            detail: detail.value.trim()
        };

        if (
            result === "resolved" &&
            priorId === null
        ) {

            if (warning.checked) {

                actions.push({

                    ...baseAction,

                    type: "warning"
                });
            }

            if (correction.checked) {

                actions.push({

                    ...baseAction,

                    type: "correction_required",

                    correction_due_at:

                        correctionDue.value

                        ? new Date(
                            correctionDue.value
                        ).getTime()

                        : null
                });
            }

            if (
                hide.checked &&
                canHide
            ) {

                actions.push({

                    ...baseAction,

                    type: "content_hidden"
                });
            }

            if (restrict.checked) {

                let expiry = null;

                if (duration.value === "custom") {

                    expiry = new Date(
                        customExpiry.value
                    ).getTime();

                } else if (
                    duration.value !== "permanent"
                ) {

                    expiry = Date.now() +

                        Number(duration.value) *
                        86400000;
                }

                if (
                    expiry !== null &&
                    (
                        !integer(expiry) ||
                        expiry <= Date.now()
                    )
                ) {

                    setStatus(

                        "#detail-status",

                        "将来の有効な制限期限を指定してください。",

                        true
                    );

                    return;
                }

                actions.push({

                    ...baseAction,

                    type: "restriction_applied",

                    scope: scope.value,

                    expires_at: expiry
                });
            }
        }

        if (
            result === "resolved" &&
            actions.length === 0 &&
            priorId === null
        ) {

            setStatus(

                "#detail-status",

                "処分内容を一つ以上選択してください。",

                true
            );

            return;
        }

        if (
            priorId !== null &&
            !integer(priorId)
        ) {

            setStatus(

                "#detail-status",

                "関連付ける報告IDが不正です。",

                true
            );

            return;
        }

        const summary = actions.map(

            action => ACTION_LABELS[action.type]
        ).join("・");

        if (!window.confirm(

            "審査結果：" + STATUS_LABELS[result] +

            "\n処分：" +
            (summary || (
                priorId !== null
                    ? "既存処分との関連付け"
                    : "なし"
            )) +

            "\n\n確定後、利用者に通知されます。よろしいですか？"
        )) return;

        mutate(form, async () => {

            await request(

                "/api/admin/reports/decision",

                {

                    report_id: report.id,

                    review_version:
                        report.review_version,

                    decision: result,

                    review_note: note.value.trim(),

                    actions,

                    prior_report_id: priorId
                }
            );

            await loadList();

            await openReport(report.id);

            setStatus(

                "#detail-status",

                "審査結果を確定しました。"
            );
        });
    });
}


// ========================================
// 投稿制限の表示・解除
// ========================================

function openRestriction(record) {

    ++state.detailVersion;

    selectRecord(record.id);

    const content = q("#detail-content");

    content.replaceChildren();

    setStatus("#detail-status", "");

    q("#detail-heading").textContent =
        "投稿制限 #" + record.id;

    content.append(

        statusBadge(record.status),

        facts([

            ["対象ユーザー", record.username],

            ["Scratch ID", record.scratch_id],

            ["制限範囲", SCOPE_LABELS[record.scope]],

            ["開始日時", date(record.starts_at)],

            [
                "終了日時",
                record.expires_at === null
                    ? "無期限"
                    : date(record.expires_at)
            ],

            ["理由", record.reason],

            ["詳細", record.detail],

            ["解除日時", date(record.revoked_at)]
        ])
    );

    if (
        record.status !== "active" ||
        record.scratch_id === state.user.id
    ) return;

    const panel = section("投稿制限を解除する");

    const form = document.createElement("form");

    const reason = addField(

        form,

        "revoke-reason",

        "解除理由",

        {

            required: true,

            maxLength: 200
        }
    );

    const detail = addField(

        form,

        "revoke-detail",

        "本人への説明",

        {

            required: true,

            multiline: true,

            maxLength: 2000
        }
    );

    const actions = node(
        "div",
        "",
        "actions"
    );

    const button = node(

        "button",

        "投稿制限を解除",

        "button primary"
    );

    button.type = "submit";

    actions.append(button);

    form.append(actions);

    panel.append(form);

    content.append(panel);

    form.addEventListener("submit", event => {

        event.preventDefault();

        if (!window.confirm(

            "この投稿制限を解除し、本人へ通知しますか？"
        )) return;

        mutate(form, async () => {

            await request(

                "/api/admin/restrictions/revoke",

                {

                    restriction_id: record.id,

                    reason: reason.value.trim(),

                    detail: detail.value.trim()
                }
            );

            await loadList();

            content.replaceChildren();

            setStatus(

                "#detail-status",

                "投稿制限を解除しました。"
            );
        });
    });
}


// ========================================
// 処分履歴
// ========================================

function openAction(record) {

    ++state.detailVersion;

    selectRecord(record.id);

    q("#detail-heading").textContent =
        "処分 #" + record.id;

    setStatus("#detail-status", "");

    q("#detail-content").replaceChildren(

        facts([

            [
                "処分",
                ACTION_LABELS[record.action_type]
                    || record.action_type
            ],

            ["対象ユーザーID", record.subject_user_id],

            [
                "対象の種類",
                TARGET_LABELS[record.target_type]
            ],

            ["対象ID", record.target_id],

            ["理由", record.reason],

            ["詳細", record.detail],

            ["担当者", record.moderator],

            ["日時", date(record.created_at)],

            ["訂正期限", date(record.correction_due_at)]
        ])
    );
}


// ========================================
// 管理タブ
// ========================================

function switchTab(tab) {

    if (state.mutating) return;

    state.tab = tab;

    state.selected = null;

    ++state.detailVersion;

    document.querySelectorAll(".tab")
        .forEach(button => {

            button.setAttribute(

                "aria-selected",

                String(button.dataset.tab === tab)
            );
        });

    q("#report-filter").hidden =
        tab !== "reports";

    q("#subject-filter").hidden =
        tab === "reports";

    q("#list-heading").textContent = {

        reports: "報告一覧",

        restrictions: "投稿制限一覧",

        actions: "処分履歴"

    }[tab];

    q("#detail-heading").textContent = {

        reports: "報告詳細",

        restrictions: "投稿制限詳細",

        actions: "処分詳細"

    }[tab];

    q("#detail-content").replaceChildren(

        node(

            "p",

            "一覧から確認する項目を選択してください。",

            "description"
        )
    );

    setStatus("#detail-status", "");

    loadList();
}


// ========================================
// 運営権限を確認して起動
// ========================================

async function start() {

    const allowedOrigins = [

        "https://reratch-news-dev.reratch.workers.dev",

        "https://reratch-news.reratch.workers.dev"
    ];

    if (!allowedOrigins.includes(location.origin)) {

        setStatus(

            "#page-status",

            "管理画面はCloudflare版のRe:Ratch Newsから利用してください。",

            true
        );

        return;
    }

    try {

        const user = await request("/api/admin/me");

        if (user.moderator !== true) {

            throw new Error("moderator_required");
        }

        state.user = user;

        q("#account").textContent =

            user.username + "（運営）";

        q("#page-status").hidden = true;

        q("#admin-app").hidden = false;

        document.querySelectorAll(".tab")
            .forEach(button => {

                button.addEventListener(

                    "click",

                    () => switchTab(button.dataset.tab)
                );
            });

        q("#report-filter").addEventListener(

            "change",

            () => switchTab("reports")
        );

        q("#reload-list").addEventListener(

            "click",

            () => {

                if (!state.mutating) loadList();
            }
        );

        q("#subject-filter").addEventListener(

            "keydown",

            event => {

                if (
                    event.key === "Enter" &&
                    !state.mutating
                ) {

                    loadList();
                }
            }
        );

        q("#list-more").addEventListener(

            "click",

            () => {

                if (!state.mutating) {

                    loadList(false);
                }
            }
        );

        await loadList();

    } catch (error) {

        setStatus(

            "#page-status",

            message(error),

            true
        );
    }
}

start();

const q = selector => document.querySelector(selector);

const STATUS_LABELS = {
    accepted: "認容済み",
    rejected: "棄却済み",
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
    content_hidden: "公開から削除",
    content_restored: "非表示解除",
    restriction_applied: "投稿制限",
    restriction_revoked: "投稿制限解除"
};

// プロフィール報告・処分箇所
const PROFILE_FIELD_LABELS = {
    display_name: "表示名",
    bio: "自己紹介",
    avatar: "プロフィール画像",
    other: "その他"
};

function profileFields(value) {
    if (typeof value === "string") {
        try {
            value = JSON.parse(value);
        } catch {
            value = value.split(",");
        }
    }

    return Array.isArray(value)
        ? value.filter(k => Object.hasOwn(PROFILE_FIELD_LABELS, k))
        : [];
}

function profileFieldText(value) {
    return profileFields(value)
        .map(k => PROFILE_FIELD_LABELS[k])
        .join("・") || "未指定";
}

function actionLabel(a) {
    if (
        a.target_type === "user" &&
        a.action_type === "content_hidden"
    ) {
        return "プロフィールの公開停止・修正";
    }

    if (
        a.target_type === "user" &&
        a.action_type === "content_restored"
    ) {
        return "プロフィール画像の非表示解除";
    }

    return ACTION_LABELS[a.action_type] || a.action_type;
}


// プロフィール画像の非表示解除
function avatarRestoreForm(
    parent,
    id,
    actionId,
    username,
    refresh
) {
    if (
        !integer(id) ||
        !integer(actionId) ||
        id === state.user?.id
    ) return;

    const panel = section("プロフィール画像の非表示解除");
    const form = document.createElement("form");

    form.append(
        node(
            "p",
            "現在のScratch画像が安全であることを確認してから解除してください。画像内のQRコードやURLは開かないでください。判断が難しい場合は非表示を維持し、信頼できる成人運営者に確認を依頼してください。",
            "description"
        )
    );

    if (/^[A-Za-z0-9_-]{1,20}$/.test(username || "")) {
        const link = node(
            "a",
            "Scratchプロフィールを別タブで確認"
        );

        link.href =
            "https://scratch.mit.edu/users/" +
            encodeURIComponent(username) + "/";

        link.target = "_blank";
        link.rel = "noopener noreferrer";

        form.append(link);
    }

    const reason = addField(
        form,
        "avatar-restore-reason",
        "解除理由",
        {
            maxLength: 200,
            required: true
        }
    );

    reason.value = "プロフィール画像の公開再開";

    const detail = addField(
        form,
        "avatar-restore-detail",
        "本人への説明",
        {
            multiline: true,
            maxLength: 2000,
            required: true
        }
    );

    detail.value =
        "確認の結果、プロフィール画像の非表示を解除しました。";

    const submit = node(
        "button",
        "非表示を解除する",
        "button primary"
    );

    submit.type = "submit";

    form.append(submit);
    panel.append(form);
    parent.append(panel);

    form.addEventListener("submit", event => {
        event.preventDefault();

        if (
            !reason.value.trim() ||
            !detail.value.trim() ||
            !window.confirm("現在の画像を確認し、公開を再開しますか？")
        ) return;

        mutate(form, async () => {
            await request(
                "/api/admin/profile/avatar/restore",
                {
                    user_id: id,
                    action_id: actionId,
                    reason: reason.value.trim(),
                    detail: detail.value.trim()
                }
            );

            await refresh();

            setStatus(
                "#detail-status",
                "プロフィール画像の非表示を解除しました。"
            );
        });
    });
}


const SCOPE_LABELS = {
    article_write: "記事の投稿・更新",
    comment_write: "コメントの投稿・返信",
    profile_edit: "プロフィール編集",
    all_writes: "投稿・編集・高評価／フォローの追加"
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
    invalid_profile_fields:
        "処分するプロフィール箇所を確認してください。",

    avatar_restore_unavailable:
        "画像の状態が変更されています。もう一度取得してください。",

    appeal_changed:
        "既に審査が確定したか、審査権限がありません。再取得してください。",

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
            headers["Content-Type"] = "application/json";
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


function addField(parent, name, label, options = {}) {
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


// 管理操作の二重実行を防止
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
        params.set("status", q("#report-filter").value);
        return "/api/admin/reports?" + params;
    }

    if (state.tab === "appeals") {
        params.set("status", q("#appeal-filter").value);
    }

    const subject = q("#subject-filter").value.trim();

    if (subject) {
        params.set("subject", subject);
    }

    return "/api/admin/" + state.tab + "?" + params;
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

    } else if (state.tab === "appeals") {

        button.append(
            statusBadge(record.status),

            node(
                "strong",
                record.username || String(record.appellant_id),
                "record-title"
            ),

            node(
                "p",
                actionLabel(record),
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
                openAppeal(record);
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
                actionLabel(record),
                "record-title"
            ),

            record.appeal_status
                ? node(
                    "p",
                    "異議申し立て：" +
                    (
                        STATUS_LABELS[record.appeal_status] ||
                        record.appeal_status
                    ),
                    "record-meta"
                )
                : document.createTextNode(""),

            node(
                "p",
                "対象：" +
                (
                    record.subject ||
                    String(record.subject_user_id)
                ),
                "record-meta"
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

            ...(
                report.target_type === "user"
                    ? [[
                        "報告箇所",
                        profileFieldText(report.profile_fields)
                    ]]
                    : []
            ),

            ["報告詳細", report.detail || "記載なし"]
        ])
    );

    const history = node(
        "details",
        "",
        "snapshot"
    );

    history.append(
        node(
            "summary",
            report.target_type === "user"
                ? "報告時のプロフィール情報"
                : "報告時の投稿内容"
        ),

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

    // ユーザー報告では現在のプロフィール情報を表示
    if (report.target_type === "user" && current) {

        currentSection.append(
            facts([
                ["Scratch ID", current.id],

                ["Scratchユーザー名", current.username],

                ["表示名", current.display_name || current.username],

                ["自己紹介", current.bio || "未設定"],

                [
                    "プロフィール画像",

                    current.avatar_hidden === 1
                        ? "運営による非表示"
                        : current.avatar_hidden === 0
                            ? "表示中"
                            : "状態不明"
                ]
            ])
        );
    }

    content.append(currentSection);

    // プロフィール画像の非表示状態と解除操作
    if (report.target_type === "user" && current) {
        if (current.avatar_hidden === 1) {

            avatarRestoreForm(
                content,
                current.id,
                current.avatar_hidden_action_id,
                current.username,

                async () => {
                    await loadList();
                    await openReport(report.id);
                }
            );

        } else {

            const link = node(
                "a",
                "Scratchプロフィールを別タブで確認"
            );

            link.href =
                "https://scratch.mit.edu/users/" +
                encodeURIComponent(current.username) + "/";

            link.target = "_blank";
            link.rel = "noopener noreferrer";

            currentSection.append(link);

            currentSection.append(
                node(
                    "p",
                    "現在の画像が報告時と同じとは限りません。画像内のQRコードやURLは開かないでください。",
                    "description"
                )
            );
        }
    }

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
                    actionLabel(action)
                ),

                facts([
                    [
                        "異議申し立て",
                        STATUS_LABELS[action.appeal_status] || "—"
                    ],

                    ...(
                        action.target_type === "user" &&
                        action.profile_fields

                            ? [[
                                "処分箇所",
                                profileFieldText(action.profile_fields)
                            ]]

                            : []
                    ),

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
        matchingVersion,
        data.prior_report_id,
        current
    );
}


// ========================================
// 審査結果・処分の登録
// ========================================

function renderDecisionForm(
    content,
    report,
    matchingVersion,
    previousId,
    current
) {

    const panel = section("審査結果を確定");
    const form = document.createElement("form");

    const userTarget = report.target_type === "user";

    const profileChecks = [];

    // 現在の状態から処分できるプロフィール情報を判断
    const profileAvailable = {
        display_name:
            typeof current?.raw_display_name === "string" &&
            current.raw_display_name.length > 0,

        bio:
            typeof current?.bio === "string" &&
            current.bio.length > 0,

        avatar:
            current?.avatar_hidden === 0
    };

    const priorId = integer(previousId)
        ? previousId
        : null;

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

    const area = node("div");

    area.append(
        node("h3", "実施する処分")
    );

    if (priorId !== null) {
        area.append(
            node(
                "p",
                "同じ投稿内容には既に対応済みです。新たな処分は行わず、この報告者へ審査結果を通知します。",
                "info-box"
            )
        );
    }

    // 処分ごとのテンプレート
    const defs = [
        [
            "warning",
            "警告",
            "利用ルールに関する警告",
            "対象の投稿について問題を確認しました。今後は利用ルールを確認し、同様の行為を繰り返さないようお願いします。"
        ],

        [
            "correction_required",
            "内容の訂正を要求する",
            "投稿内容の訂正が必要",
            "問題のある内容の訂正をお願いします。訂正の際は利用ルールに従ってください。"
        ],

        [
            "content_hidden",

            userTarget
                ? "プロフィールの公開停止・修正"
                : "公開サイトから削除",

            userTarget
                ? "プロフィールの利用ルール違反"
                : "問題のある投稿の公開停止",

            userTarget
                ? "問題のあるプロフィール情報を公開停止・修正しました。対象箇所を確認してください。"
                : "利用ルールに反する投稿を公開サイトから削除しました。運営上必要な記録は保管されます。"
        ],

        [
            "restriction_applied",
            "投稿・プロフィール等の利用を制限する",
            "利用ルールに反する行為による投稿制限",
            "選択された投稿機能の利用を制限しました。制限の対象と終了日時をご確認ください。"
        ]
    ];

    const rows = [];

    let correctionDue;
    let scope;
    let duration;
    let customExpiry;
    let customArea;

    const canHide =
        matchingVersion &&
        (
            !userTarget ||
            Object.values(profileAvailable).some(Boolean)
        );

    for (const [type, label, reasonText, detailText] of defs) {

        const box = node("div");

        const check = addCheckbox(
            box,
            type,
            label
        );

        const fields = node("div");

        const reason = addField(
            fields,
            type + "-reason",
            "処分理由",
            {
                maxLength: 200
            }
        );

        const detail = addField(
            fields,
            type + "-detail",
            "本人に通知する詳細",
            {
                multiline: true,
                maxLength: 2000
            }
        );

        reason.value = reasonText;
        detail.value = detailText;

        // プロフィールの公開停止・修正内容
        if (
            type === "content_hidden" &&
            userTarget
        ) {

            for (const key of [
                "display_name",
                "bio",
                "avatar"
            ]) {

                const available = profileAvailable[key];

                const label = {
                    display_name: "表示名を初期化",
                    bio: "自己紹介を削除",
                    avatar: "プロフィール画像を非表示"
                }[key];

                const check = addCheckbox(
                    fields,
                    "profile-field-" + key,
                    label + (
                        available
                            ? ""
                            : "（変更不可）"
                    )
                );

                profileChecks.push({
                    key,
                    check,
                    available
                });
            }

            fields.append(
                node(
                    "p",
                    "Scratchの画像そのものは変更しません。対象箇所を選択してください。",
                    "description"
                )
            );
        }

        if (type === "correction_required") {

            correctionDue = addField(
                fields,
                "correction-due",
                "訂正期限（任意）",
                {
                    type: "datetime-local"
                }
            );
        }

        if (type === "restriction_applied") {

            scope = addSelect(
                fields,
                "scope",
                "制限対象",
                [
                    ["article_write", "記事の投稿・更新"],
                    ["comment_write", "コメントの投稿・返信"],
                    ["profile_edit", "プロフィール編集"],
                    ["all_writes", "投稿・編集・高評価／フォローの追加"]
                ]
            );

            duration = addSelect(
                fields,
                "duration",
                "制限期間",
                [
                    ["5", "5時間"],
                    ["12", "12時間"],
                    ["24", "1日間"],
                    ["72", "3日間"],
                    ["168", "7日間"],
                    ["720", "30日間"],
                    ["custom", "期限を指定する"],
                    ["permanent", "無期限"]
                ]
            );

            duration.value = "24";

            customArea = node("div");

            customExpiry = addField(
                customArea,
                "restriction-expiry",
                "制限終了日時",
                {
                    type: "datetime-local"
                }
            );

            fields.append(customArea);
        }

        if (
            type === "content_hidden" &&
            !canHide
        ) {
            box.append(
                node(
                    "p",
                    report.target_type === "user"
                        ? "変更可能なプロフィール情報がないか、現在の状態を確認できません。"
                        : "対象の内容が変更されたか、既に公開されていないため削除できません。",
                    "description"
                )
            );
        }

        box.append(fields);

        if (priorId === null) {
            area.append(box);
        }

        rows.push({
            type,
            check,
            fields,
            reason,
            detail
        });
    }

    form.append(area);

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
            "テンプレートは編集できます。問題箇所や判断理由を具体的に追記してください。報告者の身元や個人情報は記載しないでください。",
            "description"
        )
    );

    const button = node(
        "button",
        "審査結果を確定",
        "button primary"
    );

    button.type = "submit";

    const buttons = node(
        "div",
        "",
        "actions"
    );

    buttons.append(button);

    form.append(buttons);
    panel.append(form);
    content.append(panel);

    let previousDecision = "";

    const noteDrafts = Object.create(null);

    const notes = {
        resolved:
            priorId !== null
                ? "ご報告ありがとうございます。同じ投稿について既に必要な対応を行っています。今回の報告も確認しました。"
                : "ご報告ありがとうございます。運営が内容を確認し、必要な対応を行いました。",

        dismissed:
            "ご報告ありがとうございます。審査の結果、今回は対応が必要な違反を確認できませんでした。",

        unavailable:
            "ご報告ありがとうございます。対象の内容を確認できなかったため、今回の審査を終了しました。"
    };


    // 選択した審査結果と処分に応じて入力欄を表示
    function sync() {

        const resolved = decision.value === "resolved";

        area.hidden = !resolved;

        for (const row of rows) {

            const allowed =
                resolved &&
                priorId === null &&
                (
                    row.type !== "content_hidden" ||
                    canHide
                );

            row.check.disabled = !allowed;

            const active =
                allowed &&
                row.check.checked;

            row.fields.hidden = !active;

            row.fields.querySelectorAll(
                "input,select,textarea"
            ).forEach(el => {

                el.disabled = !active;

            });

            if (
                row.type === "content_hidden" &&
                userTarget
            ) {

                for (const p of profileChecks) {

                    p.check.disabled =
                        !active ||
                        !p.available;
                }
            }

            row.reason.required = active;
            row.detail.required = active;
        }

        const restriction = rows.find(
            row => row.type === "restriction_applied"
        );

        const custom =
            !restriction.check.disabled &&
            restriction.check.checked &&
            duration.value === "custom";

        customArea.hidden = !custom;
        customExpiry.disabled = !custom;
        customExpiry.required = custom;

        button.disabled = !decision.value;
    }

    decision.addEventListener("change", () => {

        // 入力した審査結果を切り替え時に保持
        if (previousDecision) {
            noteDrafts[previousDecision] = note.value;
        }

        previousDecision = decision.value;

        note.value =
            noteDrafts[previousDecision] ??
            notes[previousDecision] ??
            "";

        sync();
    });

    form.addEventListener("change", sync);

    sync();


    // 審査結果と複数の処分を一括送信
    form.addEventListener("submit", event => {

        event.preventDefault();

        const result = decision.value;

        const linked = result === "resolved"
            ? priorId
            : null;

        const actions = [];

        for (const row of rows) {

            if (
                row.check.disabled ||
                !row.check.checked
            ) continue;

            const action = {
                type: row.type,
                reason: row.reason.value.trim(),
                detail: row.detail.value.trim()
            };

            if (!action.reason || !action.detail) {

                setStatus(
                    "#detail-status",
                    "処分理由と詳細を入力してください。",
                    true
                );

                return;
            }

            // 訂正期限
            if (row.type === "correction_required") {

                action.correction_due_at =
                    correctionDue.value
                        ? new Date(correctionDue.value).getTime()
                        : null;

                if (
                    action.correction_due_at !== null &&
                    (
                        !integer(action.correction_due_at) ||
                        action.correction_due_at <= Date.now()
                    )
                ) {

                    setStatus(
                        "#detail-status",
                        "訂正期限には将来の日時を指定してください。",
                        true
                    );

                    return;
                }
            }

            // 違反しているプロフィール箇所だけに処分を適用
            if (
                row.type === "content_hidden" &&
                userTarget
            ) {

                action.fields = profileChecks

                    .filter(
                        p =>
                            !p.check.disabled &&
                            p.check.checked
                    )

                    .map(p => p.key);

                if (!action.fields.length) {

                    setStatus(
                        "#detail-status",
                        "処分するプロフィール箇所を選んでください。",
                        true
                    );

                    return;
                }

                // 審査中にプロフィールが変わった場合の確認用
                if (action.fields.includes("display_name")) {

                    action.expected_display_name =
                        current.raw_display_name;
                }

                if (action.fields.includes("bio")) {

                    action.expected_bio =
                        current.bio;
                }

                if (action.fields.includes("avatar")) {

                    action.expected_avatar_hidden =
                        current.avatar_hidden;
                }
            }

            // 投稿制限の期限
            if (row.type === "restriction_applied") {

                action.scope = scope.value;

                action.expires_at =

                    duration.value === "permanent"

                        ? null

                        : duration.value === "custom"

                            ? new Date(customExpiry.value).getTime()

                            : Date.now() +
                              Number(duration.value) * 3600000;

                if (
                    action.expires_at !== null &&
                    (
                        !integer(action.expires_at) ||
                        action.expires_at <= Date.now()
                    )
                ) {

                    setStatus(
                        "#detail-status",
                        "将来の制限終了日時を指定してください。",
                        true
                    );

                    return;
                }
            }

            actions.push(action);
        }

        if (
            result === "resolved" &&
            !actions.length &&
            linked === null
        ) {

            setStatus(
                "#detail-status",
                "処分を一つ以上選んでください。",
                true
            );

            return;
        }

        if (!note.value.trim()) {

            setStatus(
                "#detail-status",
                "報告者への審査結果を入力してください。",
                true
            );

            return;
        }

        // 確定前に処分内容を確認
        const summary = linked !== null

            ? "既存の対応結果を報告者へ通知"

            : actions.map(a =>

                a.type === "content_hidden" && userTarget

                    ? "プロフィールの公開停止・修正（" +
                      profileFieldText(a.fields) + "）"

                    : ACTION_LABELS[a.type]

            ).join("・") || "なし";

        if (!window.confirm(
            "審査結果：" + STATUS_LABELS[result] +
            "\n処分：" + summary +
            "\n確定後、利用者に通知されます。よろしいですか？"
        )) return;

        mutate(form, async () => {

            await request(
                "/api/admin/reports/decision",
                {
                    report_id: report.id,

                    review_version:
                        report.review_version,

                    decision: result,

                    review_note:
                        note.value.trim(),

                    actions,

                    prior_report_id: linked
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

    if (record.status !== "active") return;

    if (record.scratch_id === state.user.id) {

        content.append(
            node(
                "p",
                "自身の投稿制限は解除できません。別の運営担当者に依頼してください。",
                "info-box"
            )
        );

        return;
    }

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

    reason.value =
        "投稿制限の解除";

    detail.value =
        "運営による再確認の結果、この投稿制限を解除しました。今後も利用ルールに従ってご利用ください。";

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

                    reason:
                        reason.value.trim(),

                    detail:
                        detail.value.trim()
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
                actionLabel(record)
            ],

            [
                "異議申し立て",
                STATUS_LABELS[record.appeal_status] || "—"
            ],

            [
                "対象ユーザー",
                record.subject ||
                String(record.subject_user_id)
            ],

            ["Scratch ID", record.subject_user_id],

            [
                "対象の種類",
                TARGET_LABELS[record.target_type]
            ],

            ["対象ID", record.target_id],

            ...(
                record.target_type === "user" &&
                record.profile_fields

                    ? [[
                        "処分箇所",
                        profileFieldText(record.profile_fields)
                    ]]

                    : []
            ),

            ...(
                record.current_avatar_hidden === 1

                    ? [[
                        "現在のプロフィール画像",
                        "運営による非表示"
                    ]]

                    : []
            ),

            ["理由", record.reason],

            ["詳細", record.detail],

            ["担当者", record.moderator],

            ["日時", date(record.created_at)],

            ["訂正期限", date(record.correction_due_at)]
        ])
    );

    // 過去の処分履歴からも画像の非表示を解除できる
    if (record.current_avatar_hidden === 1) {

        avatarRestoreForm(
            q("#detail-content"),

            record.subject_user_id,

            record.current_avatar_hidden_action_id,

            record.subject,

            async () => {

                await loadList();

                q("#detail-content").replaceChildren(
                    node(
                        "p",
                        "非表示を解除しました。一覧から詳細を選び直してください。",
                        "description"
                    )
                );
            }
        );
    }
}


// ========================================
// 異議申し立て
// ========================================

function appealEffect(record) {

    if (record.status !== "accepted") {
        return "—";
    }

    if (
        record.action_type === "content_hidden" &&
        record.target_type === "user"
    ) {
        return "認容しました。表示名・自己紹介は自動復元せず、画像は安全を確認した運営が別途解除します。";
    }

    if (record.appeal_effect === "restriction_revoked") {
        return "対象の投稿制限を解除しました。";
    }

    if (record.appeal_effect === "content_restored") {
        return "対象の投稿を復元しました。";
    }

    if (record.action_type === "content_hidden") {
        return "認容しましたが、対象の現在の状態から自動復元は行っていません。";
    }

    if (record.action_type === "restriction_applied") {
        return "対象の制限は既に終了・解除済み、または有効な制限がありません。";
    }

    return "原処分を取り消しました。";
}


function openAppeal(record) {

    ++state.detailVersion;

    selectRecord(record.id);

    q("#detail-heading").textContent =
        "異議申し立て #" + record.id;

    setStatus("#detail-status", "");

    const content = q("#detail-content");

    content.replaceChildren(
        statusBadge(record.status),

        facts([
            ["申立人", record.username],

            ["対象処分", actionLabel(record)],

            ...(
                record.target_type === "user" &&
                record.profile_fields

                    ? [[
                        "処分箇所",
                        profileFieldText(record.profile_fields)
                    ]]

                    : []
            ),

            ["処分理由", record.reason],

            ["処分詳細", record.action_detail],

            ["当初の担当者", record.moderator],

            ["申立日時", date(record.created_at)],

            ["申立内容", record.body],

            ["審査結果", record.review_detail],

            ["実際の対応", appealEffect(record)],

            ["審査担当者", record.reviewer],

            ["審査日時", date(record.reviewed_at)]
        ])
    );

    if (
        !["pending", "reviewing"].includes(record.status)
    ) return;

    if (record.can_review !== 1) {

        content.append(
            node(
                "p",
                "当事者であるため、この申し立ては審査できません。",
                "info-box"
            )
        );

        return;
    }

    if (record.moderator_id === state.user.id) {

        content.append(
            node(
                "p",
                "当初の処分担当者です。可能であれば別の運営担当者による審査を推奨します。",
                "info-box"
            )
        );
    }

    const panel = section("審査結果を確定");

    const form = document.createElement("form");

    const decision = addSelect(
        form,
        "appeal-decision",
        "審査結果",
        [
            ["", "選択してください"],
            ["accepted", "認容する（原処分を取り消す）"],
            ["rejected", "棄却する（原処分を維持）"]
        ]
    );

    decision.required = true;

    const detail = addField(
        form,
        "appeal-review-detail",
        "本人への回答・判断理由",
        {
            multiline: true,
            maxLength: 2000,
            required: true
        }
    );

    form.append(
        node(
            "p",

            record.action_type === "content_hidden" &&
            record.target_type === "user"

                ? "プロフィールは自動復元しません。画像は運営が安全を確認して別途解除します。"

                : "認容時は、対象の制限を解除し、条件を満たす非公開投稿を復元します。投稿の安全性を確認してから確定してください。個人情報は記載しないでください。",

            "description"
        )
    );

    const button = node(
        "button",
        "審査結果を確定",
        "button primary"
    );

    button.type = "submit";

    form.append(button);
    panel.append(form);
    content.append(panel);

    form.addEventListener("submit", event => {

        event.preventDefault();

        if (!detail.value.trim()) {

            setStatus(
                "#detail-status",
                "判断理由を入力してください。",
                true
            );

            return;
        }

        if (!window.confirm(
            "審査結果を確定し、本人に通知します。よろしいですか？"
        )) return;

        mutate(form, async () => {

            await request(
                "/api/admin/appeals/decision",
                {
                    appeal_id: record.id,
                    decision: decision.value,
                    review_detail: detail.value.trim()
                }
            );

            await loadList();

            content.replaceChildren(
                node(
                    "p",
                    "審査結果を確定しました。一覧から詳細を確認できます。",
                    "description"
                )
            );

            setStatus(
                "#detail-status",
                "審査結果を確定しました。"
            );
        });
    });
}


// ========================================
// 管理タブ
// ========================================

function switchTab(tab) {

    if (state.mutating) return;

    if (state.tab !== tab) {
        q("#subject-filter").value = "";
    }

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

    q("#appeal-filter").hidden =
        tab !== "appeals";

    q("#subject-filter").hidden =
        tab === "reports";

    q("#list-heading").textContent = {
        reports: "報告一覧",
        restrictions: "投稿制限一覧",
        actions: "処分履歴",
        appeals: "異議申し立て一覧"
    }[tab];

    q("#detail-heading").textContent = {
        reports: "報告詳細",
        restrictions: "投稿制限詳細",
        actions: "処分詳細",
        appeals: "異議申し立て詳細"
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

        q("#appeal-filter").addEventListener(
            "change",
            () => switchTab("appeals")
        );

        q("#report-filter").addEventListener(
            "change",
            () => switchTab("reports")
        );

        q("#reload-list").addEventListener(
            "click",
            () => {

                if (!state.mutating) {
                    loadList();
                }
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

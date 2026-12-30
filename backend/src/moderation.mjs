// 報告・モデレーションの共通処理

const REPORT_REASONS = {
    article: new Set([
        "harassment", "inappropriate", "privacy",
        "misinformation", "copyright", "spam",
        "insufficient_content", "dangerous_link",
        "category_mismatch", "other"
    ]),

    comment: new Set([
        "harassment", "inappropriate", "discrimination",
        "privacy", "spam", "misinformation",
        "dangerous_link", "other"
    ]),

    user: new Set([
        "impersonation", "inappropriate_profile",
        "harassment", "privacy", "spam",
        "manipulation", "fraud", "other"
    ])
};

const RESTRICTION_SCOPES = new Set([
    "article_write",
    "comment_write",
    "profile_edit",
    "all_writes"
]);

const REPORT_WINDOW_MS = 60 * 1000;
const REPORT_LIMIT = 5;


// 正の整数か確認する
function isPositiveInteger(value) {
    return Number.isSafeInteger(value) && value > 0;
}


// エラー応答を作る
function failure(error, status) {
    return { ok: false, error, status };
}


// 運営権限を持っているか確認する
export async function isModerator(db, scratchId) {

    if (!isPositiveInteger(scratchId)) return false;

    const row = await db.prepare(`
        SELECT scratch_id
        FROM moderators
        WHERE scratch_id = ?
    `).bind(scratchId).first();

    return row != null;
}


// 現在有効な投稿制限を取得する
export async function findActiveRestriction(
    db, scratchId, scope, now = Date.now()
) {

    if (
        !isPositiveInteger(scratchId) ||
        !RESTRICTION_SCOPES.has(scope) ||
        !isPositiveInteger(now)
    ) {
        throw new TypeError("invalid_restriction_lookup");
    }

    return await db.prepare(`
        SELECT
            id, scope, starts_at, expires_at, action_id
        FROM user_restrictions
        WHERE scratch_id = ?
          AND scope IN (?, 'all_writes')
          AND starts_at <= ?
          AND (expires_at IS NULL OR expires_at > ?)
          AND revoked_at IS NULL
        ORDER BY (expires_at IS NULL) DESC,
                 expires_at DESC,
                 id DESC
        LIMIT 1
    `).bind(scratchId, scope, now, now).first();
}


// 報告対象を種類ごとに取得する
const TARGET_QUERIES = {

    article: `
        SELECT
            a.author_id AS subject_user_id,
            a.id AS target_id,
            a.id AS article_id,
            a.updated_at AS target_version,
            substr(a.title, 1, 300) AS target_label,
            substr(
                '【タイトル】' || char(10) ||
                a.title || char(10) ||
                '【本文】' || char(10) ||
                a.body || char(10) ||
                '【クレジット】' || char(10) ||
                a.credits,
                1, 12000
            ) AS target_snapshot

        FROM articles AS a
        JOIN input AS i ON i.target_id = a.id

        WHERE a.status = 'public'
          AND a.author_id > 0
          AND a.updated_at > 0
    `,

    comment: `
        SELECT
            c.author_id AS subject_user_id,
            c.id AS target_id,
            c.article_id,
            c.created_at AS target_version,
            substr(
                u.username || ' のコメント', 1, 300
            ) AS target_label,
            substr(c.body, 1, 12000) AS target_snapshot

        FROM comments AS c
        JOIN input AS i ON i.target_id = c.id
        JOIN articles AS a ON a.id = c.article_id
        JOIN users AS u ON u.scratch_id = c.author_id

        WHERE c.status = 'public'
          AND a.status = 'public'
          AND c.author_id > 0
          AND c.created_at > 0
    `,

    user: `
        SELECT
            u.scratch_id AS subject_user_id,
            u.scratch_id AS target_id,
            NULL AS article_id,
            0 AS target_version,

            substr(u.username, 1, 300) AS target_label,

            substr(
                'Scratchユーザー名: ' ||
                u.username || char(10) ||

                '表示名: ' ||
                COALESCE(u.display_name, u.username) ||
                char(10) ||

                '自己紹介: ' ||
                COALESCE(u.bio, ''),

                1, 12000
            ) AS target_snapshot

        FROM users AS u
        JOIN input AS i ON i.target_id = u.scratch_id
    `
};


// SQLで使用する報告情報
const REPORT_INPUT = `
    input(
        reporter_id,
        target_type,
        target_id,
        reason,
        detail,
        now,
        cutoff,
        profile_fields
    ) AS (
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    )
`;


// 重複報告の条件
const DUPLICATE_REPORT = `
    EXISTS (
        SELECT 1
        FROM reports AS r
        WHERE r.reporter_id = i.reporter_id
          AND r.target_type = i.target_type
          AND r.target_id = t.target_id
          AND (
              (
                  i.target_type IN ('article', 'comment')
                  AND r.target_version = t.target_version
              )
              OR
              (
                  i.target_type = 'user'
                  AND r.status IN ('pending', 'reviewing')
              )
          )
    )
`;


// 直近60秒間の報告受理件数
const REPORT_RATE_LIMIT = `
    (
        SELECT COUNT(*)
        FROM reports AS r
        WHERE r.reporter_id = i.reporter_id
          AND r.created_at > i.cutoff
    ) >= ${REPORT_LIMIT}
`;


// 自分自身への報告などを拒否する条件
const VALID_REPORT_TARGET = `
    t.subject_user_id <> i.reporter_id
    AND EXISTS (
        SELECT 1
        FROM users
        WHERE scratch_id = i.reporter_id
    )
`;


// 報告を受け付ける
export async function submitReport(
    db, reporterId, input, now = Date.now()
) {

    if (!isPositiveInteger(reporterId)) {
        return failure("login_required", 401);
    }

    if (!isPositiveInteger(now)) {
        throw new TypeError("invalid_report_time");
    }

    if (
        input == null ||
        typeof input !== "object" ||
        Array.isArray(input)
    ) {
        return failure("invalid_report_target", 400);
    }

    const type = input.target_type;
    const targetId = input.target_id;

    // 報告対象の種類とIDを確認
    if (
        typeof type !== "string" ||
        !Object.hasOwn(REPORT_REASONS, type) ||
        !isPositiveInteger(targetId)
    ) {
        return failure("invalid_report_target", 400);
    }

    // 報告理由を確認
    if (
        typeof input.reason !== "string" ||
        !REPORT_REASONS[type].has(input.reason)
    ) {
        return failure("invalid_report_reason", 400);
    }


    // プロフィールの報告対象箇所を確認
    let profileFields = [];

    const rawFields = input.profile_fields;

    if (type === "user") {

        // 旧バージョンとの互換性を維持する
        profileFields = rawFields === undefined
            ? ["other"]
            : rawFields;

        const allowed = new Set([
            "display_name",
            "bio",
            "avatar",
            "other"
        ]);

        if (
            !Array.isArray(profileFields) ||
            profileFields.length < 1 ||
            profileFields.length > 4 ||
            profileFields.some(
                field => !allowed.has(field)
            ) ||
            new Set(profileFields).size !==
                profileFields.length
        ) {
            return failure(
                "invalid_profile_fields",
                400
            );
        }

    } else if (
        rawFields !== undefined &&
        (
            !Array.isArray(rawFields) ||
            rawFields.length !== 0
        )
    ) {
        return failure(
            "invalid_profile_fields",
            400
        );
    }


    // 詳細の形式を確認
    const rawDetail =
        input.detail === undefined ? "" : input.detail;

    if (typeof rawDetail !== "string") {
        return failure("invalid_report_detail", 400);
    }

    const detail = rawDetail.trim();

    // 詳細は1000文字以内
    // ユーザー報告の場合は必須
    if (
        detail.length > 2000 ||
        Array.from(detail).length > 1000 ||
        detail.includes("\0") ||
        (type === "user" && detail === "")
    ) {
        return failure("invalid_report_detail", 400);
    }

    const ctes = `
        WITH ${REPORT_INPUT},
        target AS (${TARGET_QUERIES[type]})
    `;

    const args = [
        reporterId,
        type,
        targetId,
        input.reason,
        detail,
        now,
        now - REPORT_WINDOW_MS,
        JSON.stringify(profileFields)
    ];

    // 条件を満たす場合だけ報告を保存する
    const result = await db.prepare(`
        ${ctes}

        INSERT INTO reports (
            reporter_id,
            subject_user_id,
            target_type,
            target_id,
            article_id,
            target_version,
            target_label,
            target_snapshot,
            reason,
            detail,
            created_at,
            profile_fields
        )

        SELECT
            i.reporter_id,
            t.subject_user_id,
            i.target_type,
            t.target_id,
            t.article_id,
            t.target_version,
            t.target_label,
            t.target_snapshot,
            i.reason,
            i.detail,
            i.now,
            i.profile_fields

        FROM input AS i
        CROSS JOIN target AS t

        WHERE ${VALID_REPORT_TARGET}
          AND NOT (${REPORT_RATE_LIMIT})
          AND NOT (${DUPLICATE_REPORT})

        ON CONFLICT DO NOTHING
        RETURNING id

    `).bind(...args).all();

    // 登録に成功
    if (result.results.length === 1) {

        return {
            ok: true,
            report_id: result.results[0].id
        };
    }

    // 登録されなかった理由を確認
    const reject = await db.prepare(`
        ${ctes}

        SELECT
            CASE
                WHEN ${DUPLICATE_REPORT}
                    THEN 'already_reported'
                WHEN ${REPORT_RATE_LIMIT}
                    THEN 'too_many_reports'
                ELSE 'report_target_unavailable'
            END AS error

        FROM input AS i
        CROSS JOIN target AS t

        WHERE ${VALID_REPORT_TARGET}

    `).bind(...args).first();

    if (reject?.error === "already_reported") {
        return failure("already_reported", 409);
    }

    if (reject?.error === "too_many_reports") {
        return failure("too_many_reports", 429);
    }

    return failure("report_target_unavailable", 404);
}

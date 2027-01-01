import originalWorker from "./index.mjs";
import { createAppealHandlers } from "./appeals.mjs";

import { getSession } from "./session.mjs";
import { readSessionCookie } from "./cookie.mjs";
import { isModerator } from "./moderation.mjs";

import {
    cleanupNativeThumbnails
} from "./native-images.mjs";

// ========================================
// 設定
// ========================================

const SITE_ORIGIN = "https://riki-kusa.github.io";

const COOKIE_ORIGINS = new Set([
    "https://reratch-news-dev.reratch.workers.dev",
    "https://reratch-news.reratch.workers.dev"
]);

const REPORT_STATUSES = new Set([
    "pending",
    "reviewing",
    "resolved",
    "dismissed",
    "unavailable",
    "all"
]);

const ACTION_TYPES = new Set([
    "warning",
    "correction_required",
    "content_hidden",
    "restriction_applied"
]);

const RESTRICTION_SCOPES = new Set([
    "article_write",
    "comment_write",
    "profile_edit",
    "all_writes"
]);


// ========================================
// 共通処理
// ========================================

class ApiError extends Error {

    constructor(code, status) {

        super(code);

        this.code = code;
        this.status = status;
    }
}


function json(data, status = 200) {

    return Response.json(data, {
        status,
        headers: {
            "Cache-Control": "no-store"
        }
    });
}


function positiveInteger(value) {

    return Number.isSafeInteger(value) && value > 0;
}


function requiredText(value, maxLength) {

    if (typeof value !== "string") {

        throw new ApiError("invalid_text", 400);
    }

    const text = value.trim();

    if (
        !text ||
        Array.from(text).length > maxLength ||
        text.includes("\0")
    ) {

        throw new ApiError("invalid_text", 400);
    }

    return text;
}


function getToken(request) {

    if (
        request.headers.get("X-RR-Session") === "cookie"
    ) {

        return readSessionCookie(request);
    }

    const authorization =
        request.headers.get("Authorization");

    if (authorization?.startsWith("Bearer ")) {

        return authorization.slice(7);
    }

    return null;
}


// 通信元を確認
function validateOrigin(request) {

    const origin = request.headers.get("Origin");

    const targetOrigin =
        new URL(request.url).origin;

    const cookieMode =
        request.headers.get("X-RR-Session") === "cookie";

    if (cookieMode) {

        if (
            !COOKIE_ORIGINS.has(targetOrigin) ||
            (
                origin !== null &&
                origin !== targetOrigin
            )
        ) {

            throw new ApiError("invalid_origin", 403);
        }
    }

    const allowed =
        origin === SITE_ORIGIN ||
        (
            origin === targetOrigin &&
            COOKIE_ORIGINS.has(origin)
        );

    if (
        origin !== null &&
        !allowed
    ) {

        throw new ApiError("invalid_origin", 403);
    }

    if (
        request.method !== "GET" &&
        !allowed
    ) {

        throw new ApiError("invalid_origin", 403);
    }
}


// CORS応答
function withCors(request, response) {

    const headers = new Headers(response.headers);

    headers.set("Vary", "Origin");

    if (
        request.headers.get("Origin") === SITE_ORIGIN
    ) {

        headers.set(
            "Access-Control-Allow-Origin",
            SITE_ORIGIN
        );

        headers.set(
            "Access-Control-Allow-Methods",
            "GET, POST, OPTIONS"
        );

        headers.set(
            "Access-Control-Allow-Headers",
            "Content-Type, Authorization"
        );
    }

    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
    });
}


// 容量を制限してJSONを読み取る
async function readJson(request) {

    if (
        !request.body ||
        !request.headers.get("Content-Type")
            ?.toLowerCase()
            .startsWith("application/json")
    ) {

        throw new ApiError("invalid_json", 400);
    }

    const reader = request.body.getReader();

    const decoder = new TextDecoder(
        "utf-8",
        { fatal: true }
    );

    let size = 0;
    let text = "";

    try {

        while (true) {

            const { done, value } =
                await reader.read();

            if (done) break;

            size += value.byteLength;

            if (size > 65536) {

                await reader.cancel();

                throw new ApiError(
                    "body_too_large",
                    413
                );
            }

            text += decoder.decode(value, {
                stream: true
            });
        }

        text += decoder.decode();

        const result = JSON.parse(text);

        if (
            !result ||
            typeof result !== "object" ||
            Array.isArray(result)
        ) {

            throw new ApiError("invalid_json", 400);
        }

        return result;

    } catch (error) {

        if (error instanceof ApiError) {

            throw error;
        }

        throw new ApiError("invalid_json", 400);

    } finally {

        reader.releaseLock();
    }
}


function requireMethod(request, method) {

    if (request.method !== method) {

        throw new ApiError(
            "method_not_allowed",
            405
        );
    }
}


function getBefore(params) {

    const before = Number(
        params.get("before") ??
        Number.MAX_SAFE_INTEGER
    );

    if (!positiveInteger(before)) {

        throw new ApiError("invalid_before", 400);
    }

    return before;
}


function paginate(rows) {

    const items = rows.slice(0, 30);

    return {

        items,

        has_more: rows.length > 30,

        next_before:
            rows.length > 30
                ? items[items.length - 1].id
                : null
    };
}


// ========================================
// 報告一覧
// ========================================

async function listReports(db, params) {

    const status =
        params.get("status") ?? "pending";

    if (!REPORT_STATUSES.has(status)) {

        throw new ApiError("invalid_status", 400);
    }

    const before = getBefore(params);

    const result = await db.prepare(`

        SELECT

            r.id,
            r.reporter_id,
            reporter.username AS reporter,

            r.subject_user_id,
            subject.username AS subject,

            r.target_type,
            r.target_id,
            r.article_id,
            r.target_label,
            r.target_version,

            r.reason,
            r.status,
            r.created_at,
            r.review_version

        FROM reports AS r

        JOIN users AS reporter
            ON reporter.scratch_id = r.reporter_id

        LEFT JOIN users AS subject
            ON subject.scratch_id = r.subject_user_id

        WHERE (
            ? = 'all'
            OR r.status = ?
        )

        AND r.id < ?

        ORDER BY r.id DESC

        LIMIT 31

    `).bind(
        status,
        status,
        before
    ).all();

    return json(paginate(result.results));
}


// ========================================
// 報告詳細
// ========================================

async function reportDetail(db, params) {

    const id = Number(params.get("id"));

    if (!positiveInteger(id)) {

        throw new ApiError("invalid_report_id", 400);
    }

    const report = await db.prepare(`

        SELECT

            r.*,

            reporter.username AS reporter,

            subject.username AS subject

        FROM reports AS r

        JOIN users AS reporter
            ON reporter.scratch_id = r.reporter_id

        LEFT JOIN users AS subject
            ON subject.scratch_id = r.subject_user_id

        WHERE r.id = ?

    `).bind(id).first();

    if (!report) {

        throw new ApiError("report_not_found", 404);
    }

    // 現在の投稿・プロフィール状態を取得する

    let currentTarget = null;

    if (report.target_type === "article") {

        currentTarget = await db.prepare(`

            SELECT
                id,
                author_id,
                title,
                status,
                updated_at AS version

            FROM articles

            WHERE id = ?

        `).bind(report.target_id).first();

    } else if (report.target_type === "comment") {

        currentTarget = await db.prepare(`

            SELECT

                c.id,
                c.author_id,
                c.article_id,
                c.status,
                c.created_at AS version,

                a.status AS article_status

            FROM comments AS c

            JOIN articles AS a
                ON a.id = c.article_id

            WHERE c.id = ?
              AND c.article_id = ?

        `).bind(
            report.target_id,
            report.article_id
        ).first();

    } else {

        // プロフィールの現在状態を取得
        currentTarget = await db.prepare(`

            SELECT
                scratch_id AS id,
                username,

                COALESCE(
                    NULLIF(display_name, ''),
                    username
                ) AS display_name,

                display_name AS raw_display_name,

                bio,

                avatar_hidden,

                avatar_hidden_action_id

            FROM users

            WHERE scratch_id = ?

        `).bind(report.target_id).first();
    }

    // この報告に関連する処分履歴
    const actions = await db.prepare(`

        SELECT

            m.*,

            (
                SELECT group_concat(field)
                FROM profile_moderation_effects
                WHERE action_id = m.id
            ) AS profile_fields,

            u.username AS moderator,

            (
                SELECT status
                FROM moderation_appeals ap
                WHERE ap.action_id = m.id
                  AND ap.appellant_id = m.subject_user_id
            ) AS appeal_status

        FROM moderation_action_reports AS link

        JOIN moderation_actions AS m
            ON m.id = link.action_id

        JOIN users AS u
            ON u.scratch_id = m.moderator_id

        WHERE link.report_id = ?

        ORDER BY m.id ASC

    `).bind(id).all();

    // 同一投稿・同一版への既存の処分を自動で探す
    const prior = report.target_type === "user"
        ? null
        : await db.prepare(

            "SELECT p.id FROM reports p " +
            "WHERE p.id <> ? AND p.status = 'resolved' " +
            "AND p.target_type = ? " +
            "AND p.target_id = ? " +
            "AND p.target_version = ? " +
            "AND p.subject_user_id = ? AND EXISTS " +

            "(SELECT 1 FROM moderation_action_reports l " +
            "WHERE l.report_id=p.id AND NOT EXISTS " +

            "(SELECT 1 FROM moderation_appeals ap " +
            "WHERE ap.action_id=l.action_id " +
            "AND ap.status='accepted')) " +

            "ORDER BY p.id DESC LIMIT 1"

        ).bind(
            report.id,
            report.target_type,
            report.target_id,
            report.target_version,
            report.subject_user_id
        ).first();

    return json({

        report,

        current_target: currentTarget,

        actions: actions.results,

        prior_report_id: prior?.id ?? null
    });
}


// ========================================
// 報告の審査開始
// ========================================

async function startReview(db, moderatorId, data) {

    if (
        !positiveInteger(data.report_id) ||
        !positiveInteger(data.review_version)
    ) {

        throw new ApiError("invalid_report", 400);
    }

    const result = await db.prepare(`

        UPDATE reports

        SET

            status = 'reviewing',

            reviewed_by = ?,

            review_version = review_version + 1

        WHERE id = ?

          AND review_version = ?

          AND status = 'pending'

          AND reporter_id <> ?

          AND subject_user_id <> ?

          AND EXISTS (

              SELECT 1
              FROM moderators

              WHERE scratch_id = ?
          )

    `).bind(
        moderatorId,
        data.report_id,
        data.review_version,
        moderatorId,
        moderatorId,
        moderatorId
    ).run();

    if (result.meta.changes !== 1) {

        throw new ApiError("report_changed", 409);
    }

    return json({

        ok: true,

        review_version:
            data.review_version + 1
    });
}


// ========================================
// 処分内容の検証
// ========================================

function validateActions(actions, now) {

    if (
        !Array.isArray(actions) ||
        actions.length > 4
    ) {

        throw new ApiError("invalid_actions", 400);
    }

    const seen = new Set();

    return actions.map(action => {

        if (
            !action ||
            !ACTION_TYPES.has(action.type) ||
            seen.has(action.type)
        ) {

            throw new ApiError("invalid_action", 400);
        }

        seen.add(action.type);

        const result = {

            type: action.type,

            reason: requiredText(
                action.reason,
                200
            ),

            detail: requiredText(
                action.detail,
                2000
            ),

            correction_due_at: null,

            scope: null,

            expires_at: null
        };


        // ========================================
        // プロフィール処分の検証
        // ========================================

        if (
            action.type === "content_hidden" &&
            action.fields !== undefined
        ) {

            const fields = action.fields;

            const allowed = [
                "display_name",
                "bio",
                "avatar"
            ];

            // 処分対象の項目が正しいか確認する
            if (
                !Array.isArray(fields) ||
                fields.length < 1 ||
                fields.length > 3 ||
                new Set(fields).size !== fields.length ||
                !fields.every(
                    field => allowed.includes(field)
                )
            ) {

                throw new ApiError(
                    "invalid_profile_fields",
                    400
                );
            }

            // 審査時に確認した表示名
            if (
                fields.includes("display_name") &&
                (
                    typeof action.expected_display_name
                        !== "string" ||

                    !action.expected_display_name.length ||

                    Array.from(
                        action.expected_display_name
                    ).length > 40
                )
            ) {

                throw new ApiError(
                    "invalid_profile_fields",
                    400
                );
            }

            // 審査時に確認した自己紹介
            if (
                fields.includes("bio") &&
                (
                    typeof action.expected_bio
                        !== "string" ||

                    !action.expected_bio.length ||

                    Array.from(
                        action.expected_bio
                    ).length > 200
                )
            ) {

                throw new ApiError(
                    "invalid_profile_fields",
                    400
                );
            }

            // 既に画像が非表示の場合は重複処分を禁止
            if (
                fields.includes("avatar") &&
                action.expected_avatar_hidden !== 0
            ) {

                throw new ApiError(
                    "invalid_profile_fields",
                    400
                );
            }

            result.fields = fields;

            result.expected_display_name =
                action.expected_display_name;

            result.expected_bio =
                action.expected_bio;
        }


        // 訂正要求
        if (
            action.type === "correction_required" &&
            action.correction_due_at != null
        ) {

            if (
                !positiveInteger(
                    action.correction_due_at
                ) ||
                action.correction_due_at <= now
            ) {

                throw new ApiError(
                    "invalid_correction_deadline",
                    400
                );
            }

            result.correction_due_at =
                action.correction_due_at;
        }

        // 投稿・プロフィール編集制限
        if (
            action.type === "restriction_applied"
        ) {

            if (
                !RESTRICTION_SCOPES.has(action.scope)
            ) {

                throw new ApiError(
                    "invalid_restriction_scope",
                    400
                );
            }

            result.scope = action.scope;

            // null は無期限の制限
            if (action.expires_at !== null) {

                if (
                    !positiveInteger(action.expires_at) ||
                    action.expires_at <= now
                ) {

                    throw new ApiError(
                        "invalid_restriction_expiry",
                        400
                    );
                }

                result.expires_at = action.expires_at;
            }
        }

        return result;
    });
}


// ========================================
// 非表示処分の対象バージョンを確認するSQL
// ========================================

const HIDE_GUARDS = {

    article: `

        AND EXISTS (

            SELECT 1

            FROM articles AS a

            WHERE a.id = reports.target_id

              AND a.author_id = reports.subject_user_id

              AND a.updated_at = reports.target_version

              AND a.status = 'public'
        )
    `,

    comment: `

        AND EXISTS (

            SELECT 1

            FROM comments AS c

            JOIN articles AS a
                ON a.id = c.article_id

            WHERE c.id = reports.target_id

              AND c.article_id = reports.article_id

              AND c.author_id = reports.subject_user_id

              AND c.created_at = reports.target_version

              AND c.status = 'public'

              AND a.status = 'public'
        )
    `
};


// 今回の審査処理によって確定された報告だけを取得する条件
const DECISION_GUARD = `

    r.id = ?

    AND r.decision_id = ?

    AND r.reviewed_by = ?
`;


// ========================================
// 報告の審査結果を確定
// ========================================

async function decideReport(db, moderatorId, data) {

    const now = Date.now();

    const reportId = data.report_id;

    const version = data.review_version;

    const decision = data.decision;

    if (
        !positiveInteger(reportId) ||
        !positiveInteger(version)
    ) {

        throw new ApiError("invalid_report", 400);
    }

    if (
        ![
            "resolved",
            "dismissed",
            "unavailable"
        ].includes(decision)
    ) {

        throw new ApiError("invalid_decision", 400);
    }

    // 報告者に通知する説明
    const reviewNote = requiredText(
        data.review_note,
        2000
    );

    const actions = validateActions(
        data.actions ?? [],
        now
    );

    // 同一内容への既存処分を関連付ける場合
    const priorReportId =
        data.prior_report_id ?? null;

    if (
        priorReportId !== null &&
        !positiveInteger(priorReportId)
    ) {

        throw new ApiError(
            "invalid_prior_report",
            400
        );
    }

    // 違反認定時には新規処分または既存処分が必要
    if (decision === "resolved") {

        if (
            actions.length === 0 &&
            priorReportId === null
        ) {

            throw new ApiError(
                "action_required",
                400
            );
        }

        if (
            actions.length > 0 &&
            priorReportId !== null
        ) {

            throw new ApiError(
                "conflicting_actions",
                400
            );
        }

    } else if (
        actions.length > 0 ||
        priorReportId !== null
    ) {

        throw new ApiError(
            "invalid_actions",
            400
        );
    }

    const report = await db.prepare(`

        SELECT *

        FROM reports

        WHERE id = ?

    `).bind(reportId).first();

    if (!report) {

        throw new ApiError("report_not_found", 404);
    }

    // 報告者・報告対象者本人による審査は禁止
    if (
        report.reporter_id === moderatorId ||
        report.subject_user_id === moderatorId
    ) {

        throw new ApiError(
            "conflict_of_interest",
            403
        );
    }

    if (
        report.review_version !== version ||
        !["pending", "reviewing"].includes(
            report.status
        )
    ) {

        throw new ApiError("report_changed", 409);
    }


    // 非表示処分の対象を判定
    const hideAction = actions.find(
        action => action.type === "content_hidden"
    );

    const hide = Boolean(hideAction);

    const profileHide =
        hide && report.target_type === "user";

    if (
        hide &&
        (
            profileHide
                ? !hideAction.fields
                : !Object.hasOwn(
                    HIDE_GUARDS,
                    report.target_type
                ) || hideAction.fields
        )
    ) {

        throw new ApiError(
            "invalid_hide_target",
            400
        );
    }


    const restriction = actions.some(
        action => action.type === "restriction_applied"
    );

    // 処理ごとに一意の識別番号を生成する
    const decisionId = crypto.randomUUID();

    let extraGuard = "";

    const extraArgs = [];


    // ========================================
    // プロフィールの状態変更を確認する
    // ========================================

    if (profileHide) {

        const checks = [];

        // 審査画面で確認した表示名と一致すること
        if (
            hideAction.fields.includes("display_name")
        ) {

            checks.push(
                "u.display_name IS ?"
            );

            extraArgs.push(
                hideAction.expected_display_name
            );
        }

        // 審査画面で確認した自己紹介と一致すること
        if (
            hideAction.fields.includes("bio")
        ) {

            checks.push(
                "u.bio = ?"
            );

            extraArgs.push(
                hideAction.expected_bio
            );
        }

        // 既に非表示処分が行われていないこと
        if (
            hideAction.fields.includes("avatar")
        ) {

            checks.push(
                "u.avatar_hidden = 0 " +
                "AND u.avatar_hidden_action_id IS NULL"
            );
        }

        extraGuard += `
            AND EXISTS (

                SELECT 1

                FROM users AS u

                WHERE u.scratch_id =
                    reports.subject_user_id

                  AND ${checks.join(" AND ")}
            )
        `;

    } else if (hide) {

        // 記事・コメントは報告時と現在の版を照合
        extraGuard += HIDE_GUARDS[report.target_type];
    }


    // 投稿制限には登録済みの会員が必要
    if (restriction) {

        extraGuard += `

            AND EXISTS (

                SELECT 1

                FROM users

                WHERE scratch_id = reports.subject_user_id
            )
        `;
    }


    // 同じ投稿内容に対する既存の処分との関連付け
    if (priorReportId !== null) {

        if (report.target_type === "user") {

            throw new ApiError(
                "invalid_prior_report",
                400
            );
        }

        extraGuard += `

            AND EXISTS (

                SELECT 1

                FROM reports AS previous

                JOIN moderation_action_reports AS link
                    ON link.report_id = previous.id

                WHERE previous.id = ?

                  AND NOT EXISTS (

                      SELECT 1

                      FROM moderation_appeals ap

                      WHERE ap.action_id = link.action_id

                        AND ap.status = 'accepted'
                  )

                  AND previous.status = 'resolved'

                  AND previous.target_type =
                      reports.target_type

                  AND previous.target_id =
                      reports.target_id

                  AND previous.target_version =
                      reports.target_version

                  AND previous.subject_user_id =
                      reports.subject_user_id
            )
        `;

        extraArgs.push(priorReportId);

    } else if (
        decision === "resolved" &&
        report.target_type !== "user"
    ) {

        // 同一投稿バージョンへの新規二重処分を防ぐ
        extraGuard += `

            AND NOT EXISTS (

                SELECT 1

                FROM reports AS previous

                WHERE previous.id <> reports.id

                  AND EXISTS (

                      SELECT 1

                      FROM moderation_action_reports l

                      WHERE l.report_id = previous.id

                        AND NOT EXISTS (

                            SELECT 1

                            FROM moderation_appeals ap

                            WHERE ap.action_id = l.action_id

                              AND ap.status = 'accepted'
                        )
                  )

                  AND previous.status = 'resolved'

                  AND previous.target_type =
                      reports.target_type

                  AND previous.target_id =
                      reports.target_id

                  AND previous.target_version =
                      reports.target_version

                  AND previous.subject_user_id =
                      reports.subject_user_id
            )
        `;
    }


    const statements = [];


    // ========================================
    // 1. 報告の審査結果を確定
    // ========================================

    statements.push(

        db.prepare(`

            UPDATE reports

            SET

                status = ?,

                reviewed_by = ?,

                reviewed_at = ?,

                review_version = review_version + 1,

                review_note = ?,

                decision_id = ?

            WHERE id = ?

              AND review_version = ?

              AND status IN (
                  'pending',
                  'reviewing'
              )

              AND reporter_id <> ?

              AND subject_user_id <> ?

              AND EXISTS (

                  SELECT 1

                  FROM moderators

                  WHERE scratch_id = ?
              )

              ${extraGuard}

        `).bind(

            decision,
            moderatorId,
            now,
            reviewNote,
            decisionId,

            reportId,
            version,

            moderatorId,
            moderatorId,
            moderatorId,

            ...extraArgs
        )
    );


    // ========================================
    // 2. 既存処分と関連付ける場合
    // ========================================

    if (priorReportId !== null) {

        statements.push(

            db.prepare(`

                INSERT INTO moderation_action_reports (
                    action_id,
                    report_id
                )

                SELECT

                    previous.action_id,
                    r.id

                FROM reports AS r

                JOIN moderation_action_reports AS previous
                    ON previous.report_id = ?

                WHERE ${DECISION_GUARD}

                  AND NOT EXISTS (

                      SELECT 1

                      FROM moderation_appeals ap

                      WHERE ap.action_id =
                          previous.action_id

                        AND ap.status = 'accepted'
                  )

            `).bind(

                priorReportId,

                reportId,
                decisionId,
                moderatorId
            )
        );
    }


    // ========================================
    // 3. 新規処分を作成
    // ========================================

    for (const action of actions) {

        const operationKey =
            decisionId + ":" + action.type;

        statements.push(

            db.prepare(`

                INSERT INTO moderation_actions (

                    moderator_id,
                    subject_user_id,

                    target_type,
                    target_id,

                    action_type,
                    reason,
                    detail,

                    created_at,
                    correction_due_at,

                    operation_key
                )

                SELECT

                    ?,

                    r.subject_user_id,

                    r.target_type,
                    r.target_id,

                    ?,
                    ?,
                    ?,

                    ?,
                    ?,

                    ?

                FROM reports AS r

                WHERE ${DECISION_GUARD}

            `).bind(

                moderatorId,

                action.type,
                action.reason,
                action.detail,

                now,
                action.correction_due_at,

                operationKey,

                reportId,
                decisionId,
                moderatorId
            )
        );


        // 報告と処分を関連付ける
        statements.push(

            db.prepare(`

                INSERT INTO moderation_action_reports (
                    action_id,
                    report_id
                )

                SELECT

                    m.id,

                    r.id

                FROM reports AS r

                JOIN moderation_actions AS m
                    ON m.operation_key = ?

                WHERE ${DECISION_GUARD}

            `).bind(

                operationKey,

                reportId,
                decisionId,
                moderatorId
            )
        );


        // 投稿・プロフィール編集制限を登録
        if (
            action.type === "restriction_applied"
        ) {

            statements.push(

                db.prepare(`

                    INSERT INTO user_restrictions (

                        scratch_id,
                        action_id,
                        scope,
                        starts_at,
                        expires_at
                    )

                    SELECT

                        m.subject_user_id,
                        m.id,
                        ?,
                        ?,
                        ?

                    FROM moderation_actions AS m

                    WHERE m.operation_key = ?

                `).bind(

                    action.scope,
                    now,
                    action.expires_at,
                    operationKey
                )
            );
        }


        // ========================================
        // プロフィールの公開停止・修正
        // ========================================

        if (
            action.type === "content_hidden" &&
            report.target_type === "user"
        ) {

            // 実際に処分したプロフィール項目を記録
            for (const field of action.fields) {

                statements.push(

                    db.prepare(`

                        INSERT INTO profile_moderation_effects (
                            action_id,
                            field
                        )

                        SELECT
                            id,
                            ?

                        FROM moderation_actions

                        WHERE operation_key = ?

                    `).bind(
                        field,
                        operationKey
                    )
                );
            }

            const resetName = Number(
                action.fields.includes("display_name")
            );

            const resetBio = Number(
                action.fields.includes("bio")
            );

            const hideAvatar = Number(
                action.fields.includes("avatar")
            );


            // 選択された項目のみ変更する
            statements.push(

                db.prepare(`

                    UPDATE users

                    SET

                        display_name = CASE

                            WHEN ?
                            THEN NULL

                            ELSE display_name
                        END,

                        bio = CASE

                            WHEN ?
                            THEN ''

                            ELSE bio
                        END,

                        avatar_hidden = CASE

                            WHEN ?
                            THEN 1

                            ELSE avatar_hidden
                        END,

                        avatar_hidden_action_id = CASE

                            WHEN ?
                            THEN (

                                SELECT id

                                FROM moderation_actions

                                WHERE operation_key = ?
                            )

                            ELSE avatar_hidden_action_id
                        END

                    WHERE EXISTS (

                        SELECT 1

                        FROM moderation_actions AS m

                        WHERE m.operation_key = ?

                          AND m.subject_user_id =
                              users.scratch_id

                          AND m.target_type = 'user'

                          AND m.action_type =
                              'content_hidden'
                    )

                `).bind(

                    resetName,
                    resetBio,
                    hideAvatar,
                    hideAvatar,
                    operationKey,
                    operationKey
                )
            );
        }


        // ========================================
        // 記事の非表示
        // ========================================

        if (
            action.type === "content_hidden" &&
            report.target_type === "article"
        ) {

            statements.push(

                db.prepare(`

                    UPDATE articles

                    SET status = 'hidden'

                    WHERE status = 'public'

                    AND EXISTS (

                        SELECT 1

                        FROM reports AS r

                        WHERE ${DECISION_GUARD}

                          AND r.target_type = 'article'

                          AND r.target_id = articles.id

                          AND r.subject_user_id =
                              articles.author_id

                          AND r.target_version =
                              articles.updated_at
                    )

                `).bind(

                    reportId,
                    decisionId,
                    moderatorId
                )
            );
        }


        // ========================================
        // コメントの非表示
        // ========================================

        if (
            action.type === "content_hidden" &&
            report.target_type === "comment"
        ) {

            statements.push(

                db.prepare(`

                    UPDATE comments

                    SET status = 'hidden'

                    WHERE status = 'public'

                    AND EXISTS (

                        SELECT 1

                        FROM reports AS r

                        WHERE ${DECISION_GUARD}

                          AND r.target_type = 'comment'

                          AND r.target_id = comments.id

                          AND r.article_id =
                              comments.article_id

                          AND r.subject_user_id =
                              comments.author_id

                          AND r.target_version =
                              comments.created_at
                    )

                `).bind(

                    reportId,
                    decisionId,
                    moderatorId
                )
            );
        }


        // 処分対象者へ通知を登録
        statements.push(

            db.prepare(`

                INSERT INTO notifications (

                    recipient_id,
                    type,
                    moderation_action_id,
                    created_at
                )

                SELECT

                    m.subject_user_id,

                    'moderation_action',

                    m.id,

                    ?

                FROM moderation_actions AS m

                JOIN users AS u
                    ON u.scratch_id = m.subject_user_id

                WHERE m.operation_key = ?

            `).bind(

                now,
                operationKey
            )
        );
    }


    // ========================================
    // 4. 報告者へ審査結果を通知
    // ========================================

    statements.push(

        db.prepare(`

            INSERT INTO notifications (

                recipient_id,
                type,
                report_id,
                created_at
            )

            SELECT

                r.reporter_id,

                'report_result',

                r.id,

                ?

            FROM reports AS r

            WHERE ${DECISION_GUARD}

        `).bind(

            now,

            reportId,
            decisionId,
            moderatorId
        )
    );


    // ========================================
    // 5. データベース処理を一括実行
    // ========================================

    const results = await db.batch(statements);

    if (results[0].meta.changes !== 1) {

        throw new ApiError(
            "report_or_target_changed",
            409
        );
    }

    return json({

        ok: true,

        report_id: reportId,

        decision_id: decisionId,

        status: decision,

        review_version: version + 1
    });
}


// ========================================
// 投稿制限一覧
// ========================================

// ユーザー名または数値IDで絞り込み
// 空欄なら全件を取得する

function subjectFilter(params) {

    const value = (
        params.get("subject") ??
        params.get("subject_user_id") ??
        ""
    ).trim();

    if (value.length > 64) {

        throw new ApiError(
            "invalid_subject_id",
            400
        );
    }

    return value || null;
}


async function listRestrictions(db, params) {

    const before = getBefore(params);

    const subject = subjectFilter(params);

    const now = Date.now();

    const result = await db.prepare(`

        SELECT

            ur.*,

            u.username,

            m.reason,

            m.detail,

            CASE

                WHEN ur.revoked_at IS NOT NULL
                    THEN 'revoked'

                WHEN ur.expires_at IS NOT NULL
                    AND ur.expires_at <= ?
                    THEN 'expired'

                WHEN ur.starts_at > ?
                    THEN 'scheduled'

                ELSE 'active'

            END AS status

        FROM user_restrictions ur

        JOIN users u
            ON u.scratch_id = ur.scratch_id

        JOIN moderation_actions m
            ON m.id = ur.action_id

        WHERE ur.id < ?

          AND (

              ? IS NULL

              OR u.username = ? COLLATE NOCASE

              OR CAST(ur.scratch_id AS TEXT) = ?
          )

        ORDER BY ur.id DESC

        LIMIT 31

    `).bind(

        now,
        now,
        before,
        subject,
        subject,
        subject

    ).all();

    return json(paginate(result.results));
}


// ========================================
// 投稿制限の解除
// ========================================

async function revokeRestriction(
    db,
    moderatorId,
    data
) {

    const id = data.restriction_id;

    if (!positiveInteger(id)) {

        throw new ApiError(
            "invalid_restriction_id",
            400
        );
    }

    const reason = requiredText(
        data.reason,
        200
    );

    const detail = requiredText(
        data.detail,
        2000
    );

    const now = Date.now();

    const operationKey = crypto.randomUUID();

    const statements = [

        // 解除という処分履歴を作る
        db.prepare(`

            INSERT INTO moderation_actions (

                moderator_id,
                subject_user_id,

                target_type,
                target_id,

                action_type,
                reason,
                detail,

                created_at,
                operation_key
            )

            SELECT

                ?,

                ur.scratch_id,

                'user',
                ur.scratch_id,

                'restriction_revoked',

                ?,
                ?,
                ?,
                ?

            FROM user_restrictions AS ur

            WHERE ur.id = ?

              AND ur.scratch_id <> ?

              AND ur.revoked_at IS NULL

              AND ur.starts_at <= ?

              AND (
                  ur.expires_at IS NULL
                  OR ur.expires_at > ?
              )

              AND EXISTS (

                  SELECT 1

                  FROM moderators

                  WHERE scratch_id = ?
              )

        `).bind(

            moderatorId,

            reason,
            detail,
            now,
            operationKey,

            id,
            moderatorId,
            now,
            now,
            moderatorId
        ),


        // 対象の利用制限を解除
        db.prepare(`

            UPDATE user_restrictions

            SET

                revoked_at = ?,

                revoked_by_action_id = (

                    SELECT id

                    FROM moderation_actions

                    WHERE operation_key = ?
                )

            WHERE id = ?

              AND revoked_at IS NULL

              AND EXISTS (

                  SELECT 1

                  FROM moderation_actions

                  WHERE operation_key = ?
              )

        `).bind(

            now,
            operationKey,
            id,
            operationKey
        ),


        // 解除結果を本人に通知する
        db.prepare(`

            INSERT INTO notifications (

                recipient_id,
                type,
                moderation_action_id,
                created_at
            )

            SELECT

                subject_user_id,

                'moderation_action',

                id,

                ?

            FROM moderation_actions

            WHERE operation_key = ?

        `).bind(

            now,
            operationKey
        )
    ];

    const results = await db.batch(statements);

    if (results[0].meta.changes !== 1) {

        throw new ApiError(
            "restriction_unavailable",
            409
        );
    }

    return json({

        ok: true,

        restriction_id: id
    });
}


// ========================================
// プロフィール画像の非表示解除
// ========================================

async function restoreProfileAvatar(
    db,
    moderatorId,
    data
) {

    const id = data.user_id;

    const actionId = data.action_id;

    if (
        !positiveInteger(id) ||
        !positiveInteger(actionId)
    ) {

        throw new ApiError(
            "invalid_action_id",
            400
        );
    }

    const reason = requiredText(
        data.reason,
        200
    );

    const detail = requiredText(
        data.detail,
        2000
    );

    const now = Date.now();

    const key =
        "avatar-restore:" + crypto.randomUUID();


    const statements = [

        // 現在適用されている非表示処分に対して
        // 解除の処分履歴を登録する

        db.prepare(`

            INSERT INTO moderation_actions (

                moderator_id,
                subject_user_id,

                target_type,
                target_id,

                action_type,
                reason,
                detail,

                created_at,
                operation_key
            )

            SELECT

                ?,

                u.scratch_id,

                'user',
                u.scratch_id,

                'content_restored',

                ?,
                ?,
                ?,
                ?

            FROM users u

            JOIN moderation_actions m
                ON m.id = u.avatar_hidden_action_id

            JOIN profile_moderation_effects e
                ON e.action_id = m.id
                AND e.field = 'avatar'

            WHERE u.scratch_id = ?

              AND u.scratch_id <> ?

              AND u.avatar_hidden = 1

              AND m.id = ?

              AND m.subject_user_id = u.scratch_id

              AND m.target_type = 'user'

              AND m.action_type = 'content_hidden'

              AND EXISTS (

                  SELECT 1

                  FROM moderators

                  WHERE scratch_id = ?
              )

        `).bind(

            moderatorId,

            reason,
            detail,
            now,
            key,

            id,
            moderatorId,
            actionId,
            moderatorId
        ),


        // プロフィール画像の非表示を解除する
        db.prepare(`

            UPDATE users

            SET

                avatar_hidden = 0,

                avatar_hidden_action_id = NULL

            WHERE scratch_id = ?

              AND avatar_hidden_action_id = ?

              AND avatar_hidden = 1

              AND EXISTS (

                  SELECT 1

                  FROM moderation_actions

                  WHERE operation_key = ?
              )

        `).bind(
            id,
            actionId,
            key
        ),


        // 解除したプロフィール項目を記録する
        db.prepare(`

            INSERT INTO profile_moderation_effects (
                action_id,
                field
            )

            SELECT

                id,

                'avatar'

            FROM moderation_actions

            WHERE operation_key = ?

        `).bind(key),


        // 画像の公開再開を本人に通知する
        db.prepare(`

            INSERT INTO notifications (

                recipient_id,
                type,
                moderation_action_id,
                created_at
            )

            SELECT

                subject_user_id,

                'moderation_action',

                id,

                ?

            FROM moderation_actions

            WHERE operation_key = ?

        `).bind(
            now,
            key
        )
    ];


    // 状態変更・処分履歴・通知を一括実行
    const results = await db.batch(statements);

    if (results[0].meta.changes !== 1) {

        throw new ApiError(
            "avatar_restore_unavailable",
            409
        );
    }

    return json({

        ok: true,

        user_id: id
    });
}


// ========================================
// 処分履歴の取得
// ========================================

async function listActions(db, params) {

    const before = getBefore(params);

    const subject = subjectFilter(params);

    const result = await db.prepare(`

        SELECT

            m.*,

            u.username AS moderator,

            s.username AS subject,

            s.avatar_hidden
                AS current_avatar_hidden,

            s.avatar_hidden_action_id
                AS current_avatar_hidden_action_id,

            (

                SELECT group_concat(field)

                FROM profile_moderation_effects

                WHERE action_id = m.id

            ) AS profile_fields,

            (

                SELECT status

                FROM moderation_appeals ap

                WHERE ap.action_id = m.id

                  AND ap.appellant_id = m.subject_user_id

            ) AS appeal_status

        FROM moderation_actions m

        JOIN users u
            ON u.scratch_id = m.moderator_id

        LEFT JOIN users s
            ON s.scratch_id = m.subject_user_id

        WHERE m.id < ?

          AND (

              ? IS NULL

              OR s.username = ? COLLATE NOCASE

              OR CAST(m.subject_user_id AS TEXT) = ?
          )

        ORDER BY m.id DESC

        LIMIT 31

    `).bind(
        before,
        subject,
        subject,
        subject
    ).all();

    return json(paginate(result.results));
}


// ========================================
// 通知取得API
// ========================================

// 既存のコメント通知と新しい運営通知を
// 同じ通知一覧から取得できるようにする

const NOTIFICATION_FROM = `

    FROM notifications AS n

    LEFT JOIN users AS u
        ON u.scratch_id = n.actor_id

    LEFT JOIN articles AS a
        ON a.id = n.article_id

    LEFT JOIN comments AS c
        ON c.id = n.comment_id
        AND c.article_id = n.article_id

    LEFT JOIN reports AS r

        ON r.id = n.report_id

        AND r.reporter_id = n.recipient_id

        AND n.type = 'report_result'

    LEFT JOIN moderation_actions AS m

        ON m.id = n.moderation_action_id

        AND m.subject_user_id = n.recipient_id

        AND n.type IN (
            'moderation_action',
            'appeal_result'
        )

    LEFT JOIN moderation_appeals AS ap

        ON ap.action_id = m.id

        AND ap.appellant_id = n.recipient_id

    LEFT JOIN moderation_actions AS rev

        ON rev.operation_key = 'appeal:' || ap.id

    LEFT JOIN user_restrictions AS ur

        ON ur.id = (

            SELECT id

            FROM user_restrictions

            WHERE action_id = m.id

               OR revoked_by_action_id = m.id

            ORDER BY id DESC

            LIMIT 1
        )
`;


const NOTIFICATION_VISIBLE = `

    AND (

        (

            n.type IN (
                'article_comment',
                'comment_reply'
            )

            AND a.status = 'public'

            AND c.status = 'public'

            AND u.scratch_id IS NOT NULL
        )

        OR (

            n.type = 'article_like'

            AND a.status = 'public'

            AND u.scratch_id IS NOT NULL
        )

        OR (

            n.type = 'follow'

            AND u.scratch_id IS NOT NULL
        )

        OR (

            n.type = 'report_result'

            AND r.id IS NOT NULL
        )

        OR (

            n.type IN (
                'moderation_action',
                'appeal_result'
            )

            AND m.id IS NOT NULL

            AND (

                n.type = 'moderation_action'

                OR ap.status IN (
                    'accepted',
                    'rejected'
                )
            )
        )
    )
`;


async function listNotifications(
    db,
    userId,
    params
) {

    const before = getBefore(params);

    // 未読通知数
    const unread = db.prepare(`

        SELECT COUNT(*) AS count

        FROM (

            SELECT n.id

            ${NOTIFICATION_FROM}

            WHERE n.recipient_id = ?

              AND n.read_at IS NULL

              ${NOTIFICATION_VISIBLE}

            LIMIT 100
        )

    `).bind(userId);


    // 未読件数のみの要求
    if (params.get("count_only") === "1") {

        const row = await unread.first();

        return json({

            unread_count: row.count
        });
    }


    // 通知一覧
    const list = db.prepare(`

        SELECT

            n.id,
            n.type,

            n.actor_id,

            CASE

                WHEN n.type IN (
                    'report_result',
                    'moderation_action',
                    'appeal_result'
                )

                    THEN '運営'

                ELSE u.username

            END AS actor,


            -- 運営通知は固定名
            -- 通常通知は現在の表示名を使用

            CASE

                WHEN n.type IN (
                    'report_result',
                    'moderation_action',
                    'appeal_result'
                )

                    THEN '運営'

                ELSE COALESCE(
                    NULLIF(u.display_name, ''),
                    u.username
                )

            END AS actor_display_name,


            n.article_id,

            a.title AS article_title,

            n.comment_id,

            n.created_at,
            n.read_at,


            -- 報告者にのみ返す情報

            r.id AS report_id,

            r.status AS report_status,

            r.target_type AS report_target_type,

            r.target_label AS report_target_label,

            r.review_note,


            -- 処分対象者にのみ返す情報

            m.id AS moderation_action_id,

            m.action_type,


            -- プロフィールの処分対象箇所

            (

                SELECT group_concat(field)

                FROM profile_moderation_effects

                WHERE action_id = m.id

            ) AS profile_fields,


            m.target_type AS moderation_target_type,

            m.target_id AS moderation_target_id,

            m.reason AS moderation_reason,

            m.detail AS moderation_detail,

            m.correction_due_at,

            ur.scope AS restriction_scope,

            ur.expires_at AS restriction_expires_at,

            ur.revoked_at AS restriction_revoked_at,


            -- 異議申し立ての情報

            ap.id AS appeal_id,

            ap.status AS appeal_status,

            ap.body AS appeal_body,

            ap.created_at AS appeal_created_at,

            ap.review_detail AS appeal_review_detail,

            rev.action_type AS appeal_effect

        ${NOTIFICATION_FROM}

        WHERE n.recipient_id = ?

          AND n.id < ?

          ${NOTIFICATION_VISIBLE}

        ORDER BY n.id DESC

        LIMIT 31

    `).bind(

        userId,
        before
    );


    const results = await db.batch([

        list,
        unread
    ]);

    const page = paginate(results[0].results);

    return json({

        notifications: page.items,

        unread_count:
            results[1].results[0].count,

        has_more: page.has_more,

        next_before: page.next_before
    });
}


// ========================================
// 運営用APIの振り分け
// ========================================

const appeals = createAppealHandlers({

    ApiError,
    json,
    positiveInteger,
    requiredText,
    getBefore,
    paginate,
    subjectFilter
});


async function handleAdmin(
    request,
    env,
    session,
    url
) {

    // 運営権限をデータベースで確認
    if (
        !await isModerator(env.DB, session.id)
    ) {

        throw new ApiError(
            "moderator_required",
            403
        );
    }

    // 管理画面の公開準備が完了するまで停止
    if (
        env.MODERATION_ADMIN_ENABLED !== "true"
    ) {

        throw new ApiError(
            "moderation_unavailable",
            503
        );
    }


    switch (url.pathname) {


        // 異議申し立て一覧
        case "/api/admin/appeals":

            requireMethod(request, "GET");

            return appeals.list(

                env.DB,

                session.id,

                url.searchParams
            );


        // 異議申し立ての審査結果
        case "/api/admin/appeals/decision":

            requireMethod(request, "POST");

            return appeals.decide(

                env.DB,

                session.id,

                await readJson(request)
            );


        // 運営権限確認
        case "/api/admin/me":

            requireMethod(request, "GET");

            return json({

                moderator: true,

                id: session.id,

                username: session.username
            });


        // 報告一覧
        case "/api/admin/reports":

            requireMethod(request, "GET");

            return listReports(

                env.DB,

                url.searchParams
            );


        // 報告詳細
        case "/api/admin/reports/detail":

            requireMethod(request, "GET");

            return reportDetail(

                env.DB,

                url.searchParams
            );


        // 報告審査開始
        case "/api/admin/reports/start":

            requireMethod(request, "POST");

            return startReview(

                env.DB,

                session.id,

                await readJson(request)
            );


        // 報告審査結果の確定
        case "/api/admin/reports/decision":

            requireMethod(request, "POST");

            return decideReport(

                env.DB,

                session.id,

                await readJson(request)
            );


        // 投稿制限一覧
        case "/api/admin/restrictions":

            requireMethod(request, "GET");

            return listRestrictions(

                env.DB,

                url.searchParams
            );


        // 投稿制限の解除
        case "/api/admin/restrictions/revoke":

            requireMethod(request, "POST");

            return revokeRestriction(

                env.DB,

                session.id,

                await readJson(request)
            );


        // プロフィール画像の非表示解除
        case "/api/admin/profile/avatar/restore":

            requireMethod(request, "POST");

            return restoreProfileAvatar(

                env.DB,

                session.id,

                await readJson(request)
            );


        // ユーザーの処分履歴
        case "/api/admin/actions":

            requireMethod(request, "GET");

            return listActions(

                env.DB,

                url.searchParams
            );


        default:

            return json({

                error: "not_found"

            }, 404);
    }
}


// 会員情報・運営権限・未読件数を一括取得する。
async function readHeaderSession(request, env) {

    requireMethod(request, "GET");

    const session = await getSession(
        env.DB,
        getToken(request)
    );

    if (!session) {
        return json({ user: null });
    }

    const [moderator, notifications] =
        await Promise.allSettled([

            env.MODERATION_ADMIN_ENABLED === "true"
                ? isModerator(env.DB, session.id)
                : Promise.resolve(false),

            listNotifications(
                env.DB,
                session.id,
                new URLSearchParams("count_only=1")
            ).then(response => response.json())

        ]);

    return json({
        user: {
            id: session.id,
            username: session.username,
            display_name: session.display_name,
            bio: session.bio
        },

        expires_at: session.expires_at,

        header: {
            moderator: moderator.status === "fulfilled"
                ? moderator.value
                : null,

            unread_count: notifications.status === "fulfilled"
                ? notifications.value.unread_count
                : null
        }
    });
}




// ========================================
// Workerの入口
// ========================================

export default {

    async scheduled(controller, env) {

        const dryRun =
            env.NATIVE_IMAGE_CLEANUP_ENABLED !== "true";

        const result = await cleanupNativeThumbnails(
            env,
            dryRun
        );

        console.log(
            "Native image cleanup:",
            JSON.stringify(result)
        );
    },

    async fetch(request, env) {

        const url = new URL(request.url);

        const headerRoute =
            url.pathname === "/api/session" &&
            url.searchParams.get("header") === "1";

        // 管理関連API
        const adminRoute =
            url.pathname.startsWith("/api/admin/");

        // 異議申し立てAPI
        const appealRoute =
            url.pathname === "/api/appeals";

        // 通知一覧API
        const notificationRoute =
            url.pathname === "/api/notifications/list";


        // その他の通信と事前確認は
        // 既存のWorkerに処理を任せる

        if (
            request.method === "OPTIONS" ||
            (
                !adminRoute &&
                !notificationRoute &&
                !appealRoute &&
                !headerRoute
            )
        ) {

            return originalWorker.fetch(

                request,

                env
            );
        }


        let response;

        try {

            validateOrigin(request);

            if (headerRoute) {
                response = await readHeaderSession(request, env);
                return withCors(request, response);
        }

            const session = await getSession(

                env.DB,

                getToken(request)
            );

            if (!session) {

                throw new ApiError(
                    "login_required",
                    401
                );
            }


            if (adminRoute) {

                response = await handleAdmin(

                    request,

                    env,

                    session,

                    url
                );

            } else if (appealRoute) {

                requireMethod(request, "POST");

                if (
                    env.MODERATION_ADMIN_ENABLED !== "true"
                ) {

                    throw new ApiError(
                        "moderation_unavailable",
                        503
                    );
                }

                response = await appeals.submit(

                    env.DB,

                    session.id,

                    await readJson(request)
                );

            } else {

                requireMethod(request, "GET");

                response = await listNotifications(

                    env.DB,

                    session.id,

                    url.searchParams
                );
            }

        } catch (error) {

            if (error instanceof ApiError) {

                response = json({

                    error: error.code

                }, error.status);

            } else {

                console.error(
                    "Moderation API error:",
                    error
                );

                response = json({

                    error: "internal_server_error"

                }, 500);
            }
        }

        return withCors(request, response);
    }
};

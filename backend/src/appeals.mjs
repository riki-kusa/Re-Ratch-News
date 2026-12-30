export function createAppealHandlers({
    ApiError,
    json,
    positiveInteger,
    requiredText,
    getBefore,
    paginate,
    subjectFilter
}) {
    const kinds =
        "('warning','correction_required','content_hidden','restriction_applied')";

    const pending =
        "('pending','reviewing')";

    // 異議申し立ての提出
    async function submit(db, userId, data) {

        const id = data.action_id;

        if (!positiveInteger(id)) {
            throw new ApiError("invalid_action_id", 400);
        }

        const body = requiredText(data.body, 1000);

        const result = await db.prepare(`
            INSERT INTO moderation_appeals (
                action_id,
                appellant_id,
                body,
                created_at
            )
            SELECT m.id, ?, ?, ?
            FROM moderation_actions m
            WHERE m.id = ?
              AND m.subject_user_id = ?
              AND m.action_type IN ${kinds}

            ON CONFLICT(action_id, appellant_id)
            DO NOTHING
        `).bind(
            userId,
            body,
            Date.now(),
            id,
            userId
        ).run();

        // 重複送信の場合も既存の申し立てを返す
        const item = await db.prepare(`
            SELECT
                ap.id,
                ap.status,
                ap.body,
                ap.created_at,
                ap.review_detail,
                rev.action_type AS appeal_effect

            FROM moderation_appeals ap

            JOIN moderation_actions m
                ON m.id = ap.action_id

            LEFT JOIN moderation_actions rev
                ON rev.operation_key = 'appeal:' || ap.id

            WHERE ap.action_id = ?
              AND ap.appellant_id = ?
              AND m.subject_user_id = ?
        `).bind(
            id,
            userId,
            userId
        ).first();

        if (!item) {
            throw new ApiError("appeal_unavailable", 404);
        }

        return json(
            { appeal: item },
            result.meta.changes === 1 ? 201 : 200
        );
    }


    // 運営用一覧
    async function list(db, reviewerId, params) {

        const before = getBefore(params);
        const subject = subjectFilter(params);
        const status = params.get("status") || "all";

        if (![
            "all",
            "pending",
            "reviewing",
            "accepted",
            "rejected"
        ].includes(status)) {
            throw new ApiError("invalid_status", 400);
        }

        const result = await db.prepare(`
            SELECT
                ap.*,
                u.username,

                m.action_type,

                (
                    SELECT group_concat(field)
                    FROM profile_moderation_effects
                    WHERE action_id = m.id
                ) AS profile_fields,

                m.target_type,
                m.target_id,
                m.reason,
                m.detail AS action_detail,
                m.moderator_id,

                issuer.username AS moderator,
                reviewer.username AS reviewer,

                rev.action_type AS appeal_effect,

                CASE
                    WHEN ap.appellant_id = ?
                    OR EXISTS (
                        SELECT 1
                        FROM moderation_action_reports l
                        JOIN reports r
                            ON r.id = l.report_id
                        WHERE l.action_id = m.id
                          AND r.reporter_id = ?
                    )
                    THEN 0
                    ELSE 1
                END AS can_review

            FROM moderation_appeals ap

            JOIN moderation_actions m
                ON m.id = ap.action_id

            JOIN users u
                ON u.scratch_id = ap.appellant_id

            LEFT JOIN users issuer
                ON issuer.scratch_id = m.moderator_id

            LEFT JOIN users reviewer
                ON reviewer.scratch_id = ap.reviewed_by

            LEFT JOIN moderation_actions rev
                ON rev.operation_key = 'appeal:' || ap.id

            WHERE m.subject_user_id = ap.appellant_id
              AND ap.id < ?
              AND (? = 'all' OR ap.status = ?)

              AND (
                  ? IS NULL
                  OR u.username = ? COLLATE NOCASE
                  OR CAST(u.scratch_id AS TEXT) = ?
              )

            ORDER BY ap.id DESC
            LIMIT 31
        `).bind(
            reviewerId,
            reviewerId,
            before,
            status,
            status,
            subject,
            subject,
            subject
        ).all();

        return json(paginate(result.results));
    }


    // 審査結果の確定
    async function decide(db, reviewerId, data) {

        const id = data.appeal_id;
        const decision = data.decision;

        if (
            !positiveInteger(id) ||
            !["accepted", "rejected"].includes(decision)
        ) {
            throw new ApiError(
                "invalid_appeal_decision",
                400
            );
        }

        const detail = requiredText(
            data.review_detail,
            2000
        );

        const now = Date.now();
        const key = "appeal:" + id;

        // 権限・利益相反・審査状態を確認する
        const guard = `
            ap.id = ?
            AND ap.status IN ${pending}
            AND m.subject_user_id = ap.appellant_id
            AND ap.appellant_id <> ?
            AND m.action_type IN ${kinds}

            AND EXISTS (
                SELECT 1
                FROM moderators
                WHERE scratch_id = ?
            )

            AND NOT EXISTS (
                SELECT 1
                FROM moderation_action_reports l
                JOIN reports r ON r.id = l.report_id
                WHERE l.action_id = m.id
                  AND r.reporter_id = ?
            )
        `;

        const args = [
            id,
            reviewerId,
            reviewerId,
            reviewerId
        ];

        const statements = [];

        if (decision === "accepted") {

            // 制限解除・公開復元の履歴を作成
            // プロフィール情報は自動的に復元しない
            statements.push(db.prepare(`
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
                    m.subject_user_id,

                    CASE
                        WHEN m.action_type =
                            'restriction_applied'
                        THEN 'user'
                        ELSE m.target_type
                    END,

                    CASE
                        WHEN m.action_type =
                            'restriction_applied'
                        THEN m.subject_user_id
                        ELSE m.target_id
                    END,

                    CASE
                        WHEN m.action_type =
                            'restriction_applied'
                        THEN 'restriction_revoked'
                        ELSE 'content_restored'
                    END,

                    '異議申し立ての認容',
                    ?,
                    ?,
                    ?

                FROM moderation_appeals ap

                JOIN moderation_actions m
                    ON m.id = ap.action_id

                WHERE ${guard}

                AND (
                    (
                        m.action_type =
                            'restriction_applied'

                        AND EXISTS (
                            SELECT 1
                            FROM user_restrictions ur
                            WHERE ur.action_id = m.id
                              AND ur.scratch_id =
                                  ap.appellant_id
                              AND ur.revoked_at IS NULL
                              AND ur.starts_at <= ?
                              AND (
                                  ur.expires_at IS NULL
                                  OR ur.expires_at > ?
                              )
                        )
                    )

                    OR

                    (
                        m.action_type = 'content_hidden'

                        AND NOT EXISTS (
                            SELECT 1
                            FROM moderation_actions later
                            WHERE later.target_type =
                                  m.target_type
                              AND later.target_id =
                                  m.target_id
                              AND later.id > m.id
                              AND later.action_type IN (
                                  'content_hidden',
                                  'content_restored'
                              )
                        )

                        AND EXISTS (
                            SELECT 1

                            FROM moderation_action_reports l

                            JOIN reports r
                                ON r.id = l.report_id

                            WHERE l.action_id = m.id
                              AND r.target_type =
                                  m.target_type
                              AND r.target_id = m.target_id
                              AND r.subject_user_id =
                                  m.subject_user_id

                              AND (
                                  (
                                      m.target_type =
                                          'article'

                                      AND EXISTS (
                                          SELECT 1
                                          FROM articles a
                                          WHERE a.id =
                                              m.target_id
                                            AND a.author_id =
                                              m.subject_user_id
                                            AND a.status =
                                              'hidden'
                                            AND a.updated_at =
                                              r.target_version
                                      )
                                  )

                                  OR

                                  (
                                      m.target_type =
                                          'comment'

                                      AND EXISTS (
                                          SELECT 1
                                          FROM comments c
                                          JOIN articles a
                                            ON a.id =
                                                c.article_id

                                          WHERE c.id =
                                              m.target_id
                                            AND c.article_id =
                                              r.article_id
                                            AND c.author_id =
                                              m.subject_user_id
                                            AND c.status =
                                              'hidden'
                                            AND c.created_at =
                                              r.target_version
                                            AND a.status =
                                              'public'
                                      )
                                  )
                              )
                        )
                    )
                )
            `).bind(
                reviewerId,
                detail,
                now,
                key,
                ...args,
                now,
                now
            ));

            // 対象となった投稿制限だけを解除
            statements.push(db.prepare(`
                UPDATE user_restrictions

                SET revoked_at = ?,

                    revoked_by_action_id = (
                        SELECT id
                        FROM moderation_actions
                        WHERE operation_key = ?
                    )

                WHERE revoked_at IS NULL
                  AND starts_at <= ?
                  AND (
                      expires_at IS NULL
                      OR expires_at > ?
                  )

                  AND EXISTS (
                      SELECT 1
                      FROM moderation_appeals ap

                      JOIN moderation_actions rev
                          ON rev.operation_key = ?

                      WHERE ap.id = ?
                        AND ap.status IN ${pending}
                        AND ap.action_id =
                            user_restrictions.action_id
                        AND ap.appellant_id =
                            user_restrictions.scratch_id
                        AND rev.action_type =
                            'restriction_revoked'
                  )
            `).bind(
                now,
                key,
                now,
                now,
                key,
                id
            ));

            // 記事・コメントの安全な復元
            for (const [table, type] of [
                ["articles", "article"],
                ["comments", "comment"]
            ]) {
                statements.push(db.prepare(`
                    UPDATE ${table}
                    SET status = 'public'

                    WHERE status = 'hidden'

                      AND EXISTS (
                          SELECT 1
                          FROM moderation_appeals ap

                          JOIN moderation_actions rev
                              ON rev.operation_key = ?

                          WHERE ap.id = ?
                            AND ap.status IN ${pending}
                            AND rev.action_type =
                                'content_restored'
                            AND rev.target_type = ?
                            AND rev.target_id =
                                ${table}.id
                            AND rev.subject_user_id =
                                ${table}.author_id
                      )
                `).bind(
                    key,
                    id,
                    type
                ));
            }
        }

        const decisionIndex = statements.length;

        // 審査状態を確定
        statements.push(db.prepare(`
            UPDATE moderation_appeals

            SET status = ?,
                reviewed_by = ?,
                reviewed_at = ?,
                review_detail = ?

            WHERE id IN (
                SELECT ap.id
                FROM moderation_appeals ap

                JOIN moderation_actions m
                    ON m.id = ap.action_id

                WHERE ${guard}
            )
        `).bind(
            decision,
            reviewerId,
            now,
            detail,
            ...args
        ));

        // 本人への結果通知
        statements.push(db.prepare(`
            INSERT INTO notifications (
                recipient_id,
                type,
                moderation_action_id,
                created_at
            )

            SELECT
                appellant_id,
                'appeal_result',
                action_id,
                ?

            FROM moderation_appeals

            WHERE id = ?
              AND status = ?
              AND reviewed_by = ?
              AND reviewed_at = ?
              AND review_detail = ?

            ON CONFLICT DO NOTHING
        `).bind(
            now,
            id,
            decision,
            reviewerId,
            now,
            detail
        ));

        // 審査・解除・復元・通知をまとめて確定
        const result = await db.batch(statements);

        if (
            result[decisionIndex].meta.changes !== 1
        ) {
            throw new ApiError("appeal_changed", 409);
        }

        const effect = await db.prepare(`
            SELECT action_type
            FROM moderation_actions
            WHERE operation_key = ?
        `).bind(key).first();

        return json({
            ok: true,
            appeal_effect: effect?.action_type ?? null
        });
    }

    return { submit, list, decide };
}

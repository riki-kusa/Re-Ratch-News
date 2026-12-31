import {
    DEFAULT_NATIVE_THUMBNAIL,
    decodeNativeThumbnail,
    saveNativeThumbnail,
    deleteNativeThumbnail
} from "./native-images.mjs";


import { getSession } from "./session.mjs";

import {
    findActiveRestriction
} from "./moderation.mjs";

import {
    getProjectId,
    loadProject,
    parseArticleSettings,
    NATIVE_ARTICLE_ID_START
} from "./articles.mjs";


// ========================================
// 投稿内容の制限
// ========================================

const MAX_TITLE = 150;
const MAX_BODY = 50000;
const MAX_CREDITS = 5000;
const MAX_SERIES = 100;

// 画像を送信しない段階での通信サイズ上限
const MAX_REQUEST_BYTES = 768 * 1024;


// ========================================
// 投稿内容を読み込む
// ========================================

async function readNativeJson(request) {

    if (!request.body) {
        return { error: "invalid_json", status: 400 };
    }

    const reader = request.body.getReader();

    const decoder = new TextDecoder(
        "utf-8", { fatal: true }
    );

    let text = "";
    let size = 0;

    try {

        while (true) {

            const { done, value } = await reader.read();

            if (done) break;

            size += value.byteLength;

            if (size > MAX_REQUEST_BYTES) {

                await reader.cancel();

                return {
                    error: "request_too_large",
                    status: 413
                };
            }

            text += decoder.decode(value, {
                stream: true
            });
        }

        text += decoder.decode();

        const data = JSON.parse(text);

        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
        ) {
            return {
                error: "invalid_json",
                status: 400
            };
        }

        return { data };

    } catch {

        return {
            error: "invalid_json",
            status: 400
        };

    } finally {

        reader.releaseLock();
    }
}


// ========================================
// 投稿情報の検証・変換
// ========================================

function validText(value, maxLength) {

    return (
        typeof value === "string" &&
        !value.includes("\0") &&
        Array.from(value).length <= maxLength
    );
}


function normalizeArticle(data) {

    const title = data.title;
    const body = data.body;
    const credits = data.credits ?? "";
    const series = data.series_name ?? "";
    const embedUrl = data.embed_url ?? "";

    if (
        !validText(title, MAX_TITLE) ||
        !title.trim()
    ) {
        return { error: "invalid_title" };
    }

    if (
        !validText(body, MAX_BODY) ||
        !body.trim()
    ) {
        return { error: "invalid_body" };
    }

    if (!validText(credits, MAX_CREDITS)) {

        return { error: "invalid_credits" };
    }

    if (
        !validText(series, MAX_SERIES) ||
        /[\]\r\n]/.test(series)
    ) {
        return { error: "invalid_series" };
    }

    if (!validText(embedUrl, 300)) {

        return { error: "invalid_embed_url" };
    }

    // 専用の設定欄を使用させる
    // 手動の設定記述との競合を防止
    if (
        /\[(SERIES:|RERATCH-EMBED:)/.test(credits)
    ) {
        return { error: "reserved_credit_tag" };
    }

    let embedId = null;

    if (embedUrl.trim()) {

        embedId = getProjectId(embedUrl.trim());

        if (embedId === null) {

            return { error: "invalid_embed_url" };
        }
    }

    // 設定された情報をクレジット形式へ変換
    let combinedCredits = credits;

    if (series.trim()) {

        combinedCredits +=
            "\n[SERIES: " + series.trim() + "]";
    }

    if (embedId !== null) {

        combinedCredits +=
            "\n[RERATCH-EMBED: " + embedId + "]";
    }

    // Scratchリンク投稿と共通の解析処理
    const settings = parseArticleSettings(
        combinedCredits
    );

    return {
        title: title.trim(),
        body,
        credits,
        seriesName: settings.seriesName,
        embedProjectId: settings.embedProjectId
    };
}

// 投稿内容に応じたサムネイルを決定する
async function resolveNativeThumbnail(
    env,
    id,
    article,
    data,
    existing = null
) {

    // 最優先：Scratchの埋め込み画像
    if (article.embedProjectId !== null) {

        return {
            image:
                "https://cdn2.scratch.mit.edu/get_image/project/" +
                article.embedProjectId +
                "_480x360.png",

            uploaded: false
        };
    }

    // 画像の変更指定がない場合
    if (!Object.hasOwn(data, "image_base64")) {

        // 更新前の独自画像を維持する
        if (
            existing &&
            existing.embed_project_id === null &&
            existing.image?.startsWith(
                "/Re-Ratch-News/native-thumbnails/" +
                id + "/"
            )
        ) {

            return {
                image: existing.image,
                uploaded: false
            };
        }

        return {
            image: DEFAULT_NATIVE_THUMBNAIL,
            uploaded: false
        };
    }

    // 画像なし、または画像の削除
    if (data.image_base64 === null) {

        return {
            image: DEFAULT_NATIVE_THUMBNAIL,
            uploaded: false
        };
    }

    // 投稿者が設定した画像を変換
    const bytes = decodeNativeThumbnail(
        data.image_base64
    );

    if (!bytes) {

        return {
            error: "invalid_image",
            status: 400
        };
    }

    // 画像専用のD1に保存
    const result = await saveNativeThumbnail(
        env,
        id,
        bytes
    );

    if (result.error) {

        return result;
    }

    return {
        image: result.image,
        uploaded: true
    };
}


// ========================================
// サイト内の記事投稿・更新
// ========================================

export async function handleNativeArticle(
    request,
    env,
    options
) {

    const {
        token,
        json,
        restrictionResponse,
        noActiveRestriction
    } = options;

    const path = new URL(request.url).pathname;

    const isUpdate =
        path === "/api/articles/native/update";

    if (request.method !== "POST") {

        return json({
            error: "method_not_allowed"
        }, 405);
    }

    // 全機能の完成まではサイト内投稿を停止
    if (env.NATIVE_ARTICLE_ENABLED !== "true") {

        return json({
            error: "native_unavailable"
        }, 503);
    }

    if (
        !isUpdate &&
        env.ARTICLE_SUBMIT_ENABLED !== "true"
    ) {

        return json({
            error: "submit_unavailable"
        }, 503);
    }

    // ログイン状態を確認
    const session = await getSession(
        env.DB,
        token
    );

    if (!session) {

        return json({
            error: "login_required"
        }, 401);
    }

    // 投稿制限を確認
    const restriction = await findActiveRestriction(
        env.DB,
        session.id,
        "article_write"
    );

    if (restriction) {

        return restrictionResponse(restriction);
    }

    // 既存の投稿回数制限を使用
    const limit = await env.ARTICLE_SUBMIT_LIMIT.limit({
        key: String(session.id)
    });

    if (!limit.success) {

        return json({
            error: "too_many_requests"
        }, 429);
    }

    const parsed = await readNativeJson(request);

    if (parsed.error) {

        return json({
            error: parsed.error
        }, parsed.status);
    }

    const data = parsed.data;

    // 投稿内容を確認・変換
    const article = normalizeArticle(data);

    if (article.error) {

        return json({
            error: article.error
        }, 400);
    }

    let existing = null;

    // 更新の場合は本人の記事か確認する
    if (isUpdate) {

        if (
            !Number.isSafeInteger(data.id) ||
            data.id < NATIVE_ARTICLE_ID_START
        ) {

            return json({
                error: "invalid_article_id"
            }, 400);
        }

        existing = await env.DB.prepare(`
            SELECT id, updated_at, embed_project_id, image
            FROM articles
            WHERE id = ?
              AND author_id = ?
              AND source_type = 'native'
              AND status = 'public'
        `).bind(
            data.id,
            session.id
        ).first();

        if (!existing) {

            return json({
                error: "article_not_found"
            }, 404);
        }

        // 古い内容で上書きすることを防止
        if (data.updated_at !== existing.updated_at) {

            return json({
                error: "article_changed"
            }, 409);
        }
    }

    // 新しく設定された埋め込み作品の公開状態を確認
    if (
        article.embedProjectId !== null &&
        article.embedProjectId !== existing?.embed_project_id
    ) {

        const project = await loadProject(
            article.embedProjectId
        );

        if (
            !project ||
            project.id !== article.embedProjectId ||
            project.public !== true
        ) {

            return json({
                error: "invalid_embed_project"
            }, 400);
        }
    }

    // ========================================
    // 記事更新
    // ========================================

    if (isUpdate) {

    const thumbnail = await resolveNativeThumbnail(
        env,
        existing.id,
        article,
        data,
        existing
    );

    if (thumbnail.error) {

        return json({
            error: thumbnail.error
        }, thumbnail.status);
    }

    const now = Math.max(
            Date.now(),
            existing.updated_at + 1
        );

        const result = await env.DB.prepare(`
            UPDATE articles

            SET title = ?,
                body = ?,
                credits = ?,
                series_name = ?,
                embed_project_id = ?,
                image = ?,
                updated_at = ?

            WHERE id = ?
              AND author_id = ?
              AND source_type = 'native'
              AND status = 'public'
              AND updated_at = ?
              AND ${noActiveRestriction}

        ).bind(
            article.title,
            article.body,
            article.credits,
            article.seriesName,
            article.embedProjectId,
            thumbnail.image,
            now,
            existing.id,
            session.id,
            existing.updated_at,
            session.id,
            "article_write"
        ).run();

        // 更新に成功した後に以前の画像を削除する
if (existing.image !== thumbnail.image) {

    await deleteNativeThumbnail(
        env,
        existing.id,
        existing.image
    );
}

        if (result.meta.changes !== 1) {

            const currentRestriction =
                await findActiveRestriction(
                    env.DB,
                    session.id,
                    "article_write"
                );

                if (result.meta.changes !== 1) {

    if (thumbnail.uploaded) {

        await deleteNativeThumbnail(
            env,
            existing.id,
            thumbnail.image
        );
    }

    // この下の既存の処分確認処理などは残す

            if (currentRestriction) {

                return restrictionResponse(
                    currentRestriction
                );
            }

            return json({
                error: "article_changed"
            }, 409);
        }

        return json({
            ok: true,
            id: existing.id,
            updated_at: now
        });
    }

    // ========================================
    // 新規記事投稿
    // ========================================

    // 重複しないサイト内記事IDを発行
    const sequence = await env.DB.prepare(`
        UPDATE article_native_sequence

        SET next_id = next_id + 1

        WHERE id = 1
          AND next_id < 9007199254740991

        RETURNING next_id - 1 AS id
    `).first();

    if (!sequence) {

        return json({
            error: "article_id_unavailable"
        }, 503);
    }

    const id = sequence.id;
    const now = Date.now();

    const thumbnail = await resolveNativeThumbnail(
    env,
    id,
    article,
    data
);

if (thumbnail.error) {

    return json({
        error: thumbnail.error
    }, thumbnail.status);
}

    const result = await env.DB.prepare(`
        INSERT INTO articles (
            id,
            author_id,
            author,
            title,
            body,
            credits,
            image,
            published_at,
            updated_at,
            series_name,
            source_type,
            embed_project_id
        )

        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
               'native', ?

        WHERE ${noActiveRestriction}

    `).bind(
        id,
        session.id,
        session.username,
        article.title,
        article.body,
        article.credits,

        thumbnail.image,

        now,
        now,
        article.seriesName,
        article.embedProjectId,
        session.id,
        "article_write"
    ).run();

    if (result.meta.changes !== 1) {

        const currentRestriction =
            await findActiveRestriction(
                env.DB,
                session.id,
                "article_write"
            );

        if (currentRestriction) {

            return restrictionResponse(
                currentRestriction
            );
        }

        if (thumbnail.uploaded) {

    await deleteNativeThumbnail(
        env,
        id,
        thumbnail.image
    );
}

        return json({
            error: "article_submit_failed"
        }, 409);

        
    }

    return json({
        ok: true,
        id
    }, 201);
}

import {
    NATIVE_ARTICLE_ID_START
} from "./articles.mjs";


// ========================================
// 設定
// ========================================

// 画像を設定しなかった記事に使用する画像
export const DEFAULT_NATIVE_THUMBNAIL =
    "/Re-Ratch-News/article/default-thumbnail.webp";

export const MAX_THUMBNAIL_BYTES = 300000;

const VERSION_PATTERN =
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;


// ========================================
// 画像URLの生成・解析
// ========================================

function nativeImagePath(id, version) {

    return (
        "/Re-Ratch-News/native-thumbnails/" +
        id + "/" +
        version + ".jpg"
    );
}


function parseNativeImagePath(path) {

    if (typeof path !== "string") return null;

    const match = path.match(
        /^\/Re-Ratch-News\/native-thumbnails\/(\d+)\/([a-f0-9-]+)\.jpg$/
    );

    if (!match) return null;

    const id = Number(match[1]);
    const version = match[2];

    if (
        !Number.isSafeInteger(id) ||
        id < NATIVE_ARTICLE_ID_START ||
        !VERSION_PATTERN.test(version)
    ) {

        return null;
    }

    return { id, version };
}


// ========================================
// Base64画像の変換
// ========================================

export function decodeNativeThumbnail(value) {

    if (
        typeof value !== "string" ||
        !value.length ||
        value.length > 400000 ||
        value.length % 4 !== 0 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(value)
    ) {

        return null;
    }

    try {

        const raw = atob(value);

        if (raw.length > MAX_THUMBNAIL_BYTES) {

            return null;
        }

        const bytes = new Uint8Array(raw.length);

        for (let i = 0; i < raw.length; i++) {

            bytes[i] = raw.charCodeAt(i);
        }

        return bytes;

    } catch {

        return null;
    }
}


// ========================================
// 画像形式・寸法の確認
// ========================================

function cleanNativeThumbnail(bytes) {

    if (
        !(bytes instanceof Uint8Array) ||
        bytes.length < 4 ||
        bytes.length > MAX_THUMBNAIL_BYTES ||
        bytes[0] !== 0xff ||
        bytes[1] !== 0xd8
    ) return null;

    const out = new Uint8Array(bytes.length);

    out.set(bytes.subarray(0, 2));

    let i = 2;
    let written = 2;
    let frame = null;
    let scans = 0;
    let restart = 0;

    const qt = new Set();
    const ht = new Set();
    const scanned = new Set();

    function add(start, end) {

        out.set(bytes.subarray(start, end), written);

        written += end - start;
    }

    while (i < bytes.length) {

        const start = i;

        if (bytes[i++] !== 0xff) return null;

        while (bytes[i] === 0xff) i++;

        const marker = bytes[i++];

        // JPEG終了位置の確認
        if (marker === 0xd9) {

            if (
                i !== bytes.length ||
                !frame ||
                !scans ||
                scanned.size !== frame.ids.size
            ) return null;

            add(start, i);

            return out.slice(0, written);
        }

        if (i + 1 >= bytes.length) return null;

        const len = (bytes[i] << 8) | bytes[i + 1];

        const p = i + 2;
        const end = i + len;

        if (
            len < 2 ||
            end > bytes.length - 2
        ) return null;

        // EXIF・位置情報・コメント等の除去
        if (
            (marker >= 0xe0 && marker <= 0xef) ||
            marker === 0xfe
        ) {

            // サムネイルなしの標準JFIFヘッダーのみ維持
            if (
                marker === 0xe0 &&
                len === 16 &&
                bytes[p] === 74 &&
                bytes[p + 1] === 70 &&
                bytes[p + 2] === 73 &&
                bytes[p + 3] === 70 &&
                bytes[p + 4] === 0 &&
                bytes[p + 12] === 0 &&
                bytes[p + 13] === 0
            ) {

                add(start, end);
            }

            i = end;

            continue;
        }

        if (marker === 0xdb) {

            // 量子化テーブルの検証
            let j = p;

            while (j < end) {

                const info = bytes[j++];

                const precision = info >> 4;
                const id = info & 15;

                if (
                    precision > 1 ||
                    id > 3 ||
                    j + 64 * (precision + 1) > end
                ) return null;

                qt.add(id);

                j += 64 * (precision + 1);
            }

            if (p === end || j !== end) return null;

        } else if (marker === 0xc4) {

            // ハフマンテーブルの検証
            let j = p;

            while (j < end) {

                const info = bytes[j++];

                const kind = info >> 4;
                const id = info & 15;

                if (
                    kind > 1 ||
                    id > 3 ||
                    j + 16 > end
                ) return null;

                let n = 0;
                let slots = 1;

                for (let k = 0; k < 16; k++) {

                    slots = slots * 2 - bytes[j + k];

                    if (slots < 0) return null;

                    n += bytes[j + k];
                }

                j += 16;

                if (
                    !n ||
                    n > 256 ||
                    j + n > end
                ) return null;

                ht.add(info);

                j += n;
            }

            if (p === end || j !== end) return null;

        } else if (marker === 0xc0 || marker === 0xc2) {

            // JPEGの寸法・構成を検証
            if (frame || len < 8) return null;

            const h =
                (bytes[p + 1] << 8) | bytes[p + 2];

            const w =
                (bytes[p + 3] << 8) | bytes[p + 4];

            const n = bytes[p + 5];

            if (
                bytes[p] !== 8 ||
                !h ||
                !w ||
                h > 1600 ||
                w > 1600 ||
                (n !== 1 && n !== 3) ||
                len !== 8 + 3 * n
            ) return null;

            frame = {
                progressive: marker === 0xc2,
                ids: new Map()
            };

            for (let j = p + 6; j < end; j += 3) {

                const id = bytes[j];
                const sampling = bytes[j + 1];
                const q = bytes[j + 2];

                const s1 = sampling >> 4;
                const s2 = sampling & 15;

                if (
                    frame.ids.has(id) ||
                    !s1 ||
                    !s2 ||
                    s1 > 4 ||
                    s2 > 4 ||
                    q > 3
                ) return null;

                frame.ids.set(id, q);
            }

        } else if (marker === 0xdd) {

            if (len !== 4) return null;

            restart = (bytes[p] << 8) | bytes[p + 1];

        } else if (marker === 0xda) {

            // 実際の画像スキャンデータを検証
            if (!frame || len < 6) return null;

            const n = bytes[p];

            const ss = bytes[end - 3];
            const se = bytes[end - 2];

            const ah = bytes[end - 1] >> 4;
            const al = bytes[end - 1] & 15;

            if (
                !n ||
                n > frame.ids.size ||
                len !== 6 + 2 * n
            ) return null;

            if (!frame.progressive) {

                if (
                    ss !== 0 ||
                    se !== 63 ||
                    ah !== 0 ||
                    al !== 0
                ) return null;

            } else if (
                ss > se ||
                se > 63 ||
                (ss === 0 && se !== 0) ||
                (ss > 0 && n !== 1) ||
                ah > 13 ||
                al > 13 ||
                (ah && ah !== al + 1)
            ) return null;

            const ids = new Set();

            for (let j = p + 1; j < end - 3; j += 2) {

                const id = bytes[j];
                const sel = bytes[j + 1];

                const dc = sel >> 4;
                const ac = sel & 15;

                if (
                    !frame.ids.has(id) ||
                    ids.has(id) ||
                    dc > 3 ||
                    ac > 3 ||
                    !qt.has(frame.ids.get(id))
                ) return null;

                if (
                    (!frame.progressive || (ss === 0 && !ah)) &&
                    !ht.has(dc)
                ) return null;

                if (
                    (!frame.progressive || ss > 0) &&
                    !ht.has(0x10 | ac)
                ) return null;

                if (ss === 0 && !ah) scanned.add(id);

                ids.add(id);
            }

            i = end;

            let entropy = 0;

            while (i < bytes.length) {

                if (bytes[i] !== 0xff) {

                    i++;
                    entropy++;

                    continue;
                }

                const next = i;

                while (bytes[i] === 0xff) i++;

                const m = bytes[i];

                if (m === 0) {

                    i++;
                    entropy++;

                    continue;
                }

                if (m >= 0xd0 && m <= 0xd7) {

                    if (!restart) return null;

                    i++;

                    continue;
                }

                i = next;

                break;
            }

            if (!entropy || i >= bytes.length) return null;

            scans++;

            add(start, i);

            continue;

        } else {

            return null;
        }

        add(start, end);

        i = end;
    }

    return null;
}


// ========================================
// 画像保存
// ========================================

export async function saveNativeThumbnail(
    env,
    articleId,
    bytes
) {

    if (
        env.NATIVE_IMAGE_ENABLED !== "true" ||
        !env.IMAGE_DB
    ) {

        return {
            error: "image_unavailable",
            status: 503
        };
    }

    if (
        !Number.isSafeInteger(articleId) ||
        articleId < NATIVE_ARTICLE_ID_START
    ) {

        return {
            error: "invalid_article_id",
            status: 400
        };
    }

    const cleaned = cleanNativeThumbnail(bytes);

    if (!cleaned) {

        return {
            error: "invalid_image",
            status: 400
        };
    }

    // 画像変更時にも重複しない識別子
    const version = crypto.randomUUID();

    try {

        const result = await env.IMAGE_DB.prepare(`

            INSERT INTO native_images (
                article_id,
                version,
                image,
                created_at
            )

                VALUES (?, ?, ?, ?)

        `).bind(
            articleId,
            version,
            cleaned,
            Date.now()
        ).run();
        if (result.meta.changes !== 1) {

            return {
                error: "image_upload_failed",
                status: 503
            };
        }

    } catch (error) {

        if (
            String(error.message).includes(
                "image_capacity_exceeded"
            )
        ) {

            return {
                error: "image_capacity_exceeded",
                status: 503
            };
        }

        console.error(
            "Image save failed:",
            error
        );

        return {
            error: "image_upload_failed",
            status: 503
        };
    }

    return {

        image: nativeImagePath(
            articleId,
            version
        )
    };
}


// ========================================
// 画像削除
// ========================================

export async function deleteNativeThumbnail(
    env,
    articleId,
    imageUrl
) {

    if (!env.IMAGE_DB) return false;

    const parsed = parseNativeImagePath(
        imageUrl
    );

    // デフォルト画像や他の記事の画像は削除しない
    if (
        !parsed ||
        parsed.id !== articleId
    ) {

        return false;
    }

    try {

        await env.IMAGE_DB.prepare(`

            DELETE FROM native_images

            WHERE article_id = ?
              AND version = ?

        `).bind(
            articleId,
            parsed.version
        ).run();

        return true;

    } catch (error) {

        console.error(
            "Image deletion failed:",
            error
        );

        return false;
    }
}


// ========================================
// 静的化されていない画像の配信
// ========================================

export async function serveNativeThumbnail(
    request,
    env
) {

    if (request.method !== "GET") {

        return new Response(null, {
            status: 405
        });
    }

    if (
        env.NATIVE_IMAGE_ENABLED !== "true" ||
        !env.IMAGE_DB
    ) {

        return new Response(null, {
            status: 503
        });
    }

    const imageUrl =
        new URL(request.url).pathname;

    const parsed = parseNativeImagePath(
        imageUrl
    );

    if (!parsed) {

        return new Response(null, {
            status: 404
        });
    }

    const { id, version } = parsed;

    // 公開中の記事の画像だけを取得
    const article = await env.DB.prepare(`

        SELECT id
        FROM articles

        WHERE id = ?
          AND source_type = 'native'
          AND status = 'public'
          AND image = ?

    `).bind(
        id,
        imageUrl
    ).first();

    if (!article) {

        return new Response(null, {
            status: 404
        });
    }

    // 画像専用データベースから取得
    const row = await env.IMAGE_DB.prepare(`

        SELECT image
        FROM native_images

        WHERE article_id = ?
          AND version = ?

    `).bind(
        id,
        version
    ).first();

    if (!row) {

        return new Response(null, {
            status: 404
        });
    }

    return new Response(
        new Uint8Array(row.image),
        {
            headers: {

                "Content-Type": "image/jpeg",

                "X-Content-Type-Options": "nosniff",

                "Cache-Control": "no-store"
            }
        }
    );
}

// ========================================
// 不要になった画像の定期削除
// ========================================

export async function cleanupNativeThumbnails(
    env,
    dryRun = true
) {

    if (!env.DB || !env.IMAGE_DB) {

        throw new Error("image_database_unavailable");
    }

    // 1回の処理件数と削除までの猶予期間
    const limit = 40;

    const cutoff =
        Date.now() - 48 * 60 * 60 * 1000;

    // 前回の確認位置
    const cursor = await env.IMAGE_DB.prepare(`
        SELECT last_article_id, last_version
        FROM native_image_cleanup_state
        WHERE id = 1
    `).first();

    if (!cursor) {

        throw new Error("cleanup_state_missing");
    }

    // 画像本体を取得せず、識別情報だけを取得
    const result = await env.IMAGE_DB.prepare(`
        SELECT article_id, version, created_at
        FROM native_images
        WHERE (article_id, version) > (?, ?)
        ORDER BY article_id, version
        LIMIT ?
    `).bind(
        cursor.last_article_id,
        cursor.last_version,
        limit
    ).all();

    if (
        !result.success ||
        !Array.isArray(result.results)
    ) {

        throw new Error("cleanup_image_query_failed");
    }

    const rows = result.results;

    // 新しく保存したばかりの画像は除外
    const candidates = rows.filter(row =>
        Number.isSafeInteger(row.created_at) &&
        row.created_at < cutoff
    );

    const stale = [];

    if (candidates.length) {

        const ids = [
            ...new Set(
                candidates.map(row => row.article_id)
            )
        ];

        // 最新の情報を保持するD1のプライマリに問い合わせる
        const db = env.DB.withSession("first-primary");

        const existing = await db.prepare(`
            SELECT id, image
            FROM articles
            WHERE id IN (${ids.map(() => "?").join(",")})
        `).bind(...ids).all();

        if (
            !existing.success ||
            !Array.isArray(existing.results)
        ) {

            throw new Error("cleanup_article_query_failed");
        }

        const images = new Map(
            existing.results.map(row => [
                row.id,
                row.image
            ])
        );

        // 現在の記事に使用されていない画像を判定
        for (const row of candidates) {

            const path = nativeImagePath(
                row.article_id,
                row.version
            );

            if (!parseNativeImagePath(path)) continue;

            if (images.get(row.article_id) !== path) {

                stale.push(row);
            }
        }
    }

    // 最後まで確認したら次回は先頭から再確認
    const next = rows.length === limit
        ? rows[rows.length - 1]
        : { article_id: 0, version: "" };

    // 実際の削除処理
    if (!dryRun) {

        const statements = stale.map(row =>
            env.IMAGE_DB.prepare(`
                DELETE FROM native_images
                WHERE article_id = ?
                  AND version = ?
                  AND created_at < ?
            `).bind(
                row.article_id,
                row.version,
                cutoff
            )
        );

        // 次回の確認位置を保存
        statements.push(
            env.IMAGE_DB.prepare(`
                UPDATE native_image_cleanup_state
                SET last_article_id = ?,
                    last_version = ?
                WHERE id = 1
                  AND last_article_id = ?
                  AND last_version = ?
            `).bind(
                next.article_id,
                next.version,
                cursor.last_article_id,
                cursor.last_version
            )
        );

        const results =
            await env.IMAGE_DB.batch(statements);

        if (!results.every(result => result.success)) {

            throw new Error("cleanup_batch_failed");
        }

        return {
            dryRun,
            scanned: rows.length,
            candidates: stale.length,
            deleted: results.slice(0, -1).reduce(
                (sum, result) =>
                    sum + (result.meta?.changes || 0),
                0
            )
        };
    }

    // 試験モードでは削除しない
    return {
        dryRun,
        scanned: rows.length,
        candidates: stale.length,
        deleted: 0
    };
}

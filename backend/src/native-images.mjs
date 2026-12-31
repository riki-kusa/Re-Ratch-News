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

function validThumbnail(bytes) {

    if (
        !(bytes instanceof Uint8Array) ||
        bytes.length < 4 ||
        bytes.length > MAX_THUMBNAIL_BYTES
    ) {

        return false;
    }

    // JPEGの開始・終了を確認
    if (
        bytes[0] !== 0xff ||
        bytes[1] !== 0xd8 ||
        bytes[bytes.length - 2] !== 0xff ||
        bytes[bytes.length - 1] !== 0xd9
    ) {

        return false;
    }

    let position = 2;

    while (position + 3 < bytes.length) {

        if (bytes[position++] !== 0xff) {

            return false;
        }

        while (bytes[position] === 0xff) {

            position++;
        }

        const marker = bytes[position++];

        if (
            marker === 0xda ||
            marker === 0xd9
        ) {

            return false;
        }

        if (position + 1 >= bytes.length) {

            return false;
        }

        const length =
            (bytes[position] << 8) |
            bytes[position + 1];

        if (
            length < 2 ||
            position + length > bytes.length
        ) {

            return false;
        }

        // JPEGの寸法情報
        if (marker === 0xc0 || marker === 0xc2) {

            if (length < 8) {

                return false;
            }

            const height =
                (bytes[position + 3] << 8) |
                bytes[position + 4];

            const width =
                (bytes[position + 5] << 8) |
                bytes[position + 6];

            return (
                bytes[position + 2] === 8 &&
                width > 0 &&
                height > 0 &&
                width <= 1600 &&
                height <= 1600
            );
        }

        position += length;
    }

    return false;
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

    if (!validThumbnail(bytes)) {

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
            bytes,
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

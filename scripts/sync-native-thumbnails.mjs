import {
    mkdir,
    rm,
    writeFile,
    appendFile
} from "node:fs/promises";

import { join } from "node:path";
import { createHash } from "node:crypto";

// Cloudflare接続設定
const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID;
const TOKEN = process.env.CLOUDFLARE_API_TOKEN;

const MAIN_DB =
    "0aa7f060-273b-4ca4-b0bc-04ecbe882df5";

const IMAGE_DB =
    "e6a8255b-c9b1-420a-a714-ec82e5ca3b8f";

const ORIGIN =
    "https://reratch-news.reratch.workers.dev";

const OUTPUT = "backend/dist/Re-Ratch-News";

const DIRECTORY =
    join(OUTPUT, "native-thumbnails");

const MANIFEST =
    join(OUTPUT, "native-thumbnail-manifest.json");

const MAX_FILES = 3000;
const BATCH_SIZE = 20;


// D1への問い合わせ
async function query(db, sql, params = []) {

    const response = await fetch(
        "https://api.cloudflare.com/client/v4/accounts/" +
        ACCOUNT + "/d1/database/" + db + "/query",
        {
            method: "POST",
            headers: {
                Authorization: "Bearer " + TOKEN,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ sql, params }),
            signal: AbortSignal.timeout(30000)
        }
    );

    if (!response.ok) {

        throw new Error("D1 HTTP " + response.status);
    }

    const data = await response.json();

    const result = data.result?.[0];

    if (
        !data.success ||
        !result?.success ||
        !Array.isArray(result.results)
    ) {

        throw new Error("D1 query failed");
    }

    return result.results;
}


// 公開中の独自画像一覧
async function publicImages() {

    const rows = await query(MAIN_DB, `
        SELECT id, image
        FROM articles
        WHERE source_type = 'native'
          AND status = 'public'
          AND image LIKE '/Re-Ratch-News/native-thumbnails/%'
        ORDER BY id DESC
        LIMIT ?
    `, [MAX_FILES]);

    const images = [];

    for (const row of rows) {

        if (
            !Number.isSafeInteger(row.id) ||
            row.id < 8000000000000000 ||
            typeof row.image !== "string"
        ) continue;

        const match = row.image.match(
            /^\/Re-Ratch-News\/native-thumbnails\/(\d+)\/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.jpg$/
        );

        if (match && match[1] === String(row.id)) {

            images.push({
                id: row.id,
                version: match[2]
            });
        }
    }

    return images;
}


// 前回の同期状態との比較用
function digest(images) {

    return createHash("sha256")
        .update(JSON.stringify([
            process.env.GIT_REVISION || "",
            images
        ]))
        .digest("hex");
}


// 静的画像生成
async function sync() {

    if (!ACCOUNT || !TOKEN) {

        throw new Error("Cloudflare credentials missing");
    }

    const images = await publicImages();

    const hash = digest(images);

    // 定期実行時、変更がなければデプロイを省略
    if (
        process.env.GITHUB_EVENT_NAME === "schedule" &&
        process.env.GITHUB_WORKFLOW === "Deploy Re-Ratch News" &&
        process.env.GIT_REVISION
    ) {

        try {

            const response = await fetch(
                ORIGIN +
                "/Re-Ratch-News/native-thumbnail-manifest.json",
                {
                    cache: "no-store",
                    redirect: "error",
                    signal: AbortSignal.timeout(10000)
                }
            );

            if (
                response.ok &&
                (await response.json()).hash === hash
            ) {

                return false;
            }

        } catch {}
    }

    await rm(DIRECTORY, {
        recursive: true,
        force: true
    });

    let count = 0;

    // 大容量の一括取得を避け、20件ずつ処理
    for (
        let offset = 0;
        offset < images.length;
        offset += BATCH_SIZE
    ) {

        const batch = images.slice(
            offset,
            offset + BATCH_SIZE
        );

        const conditions = batch.map(() =>
            "(article_id = ? AND version = ?)"
        ).join(" OR ");

        const rows = await query(IMAGE_DB, `
            SELECT article_id, version, hex(image) AS image_hex
            FROM native_images
            WHERE ${conditions}
        `, batch.flatMap(item => [
            item.id,
            item.version
        ]));

        const expected = new Map(
            batch.map(item => [
                item.id + "/" + item.version,
                item
            ])
        );

        for (const row of rows) {

            const key =
                row.article_id + "/" + row.version;

            if (!expected.has(key)) continue;

            const hex = row.image_hex;

            // 保存形式と容量の再確認
            if (
                typeof hex !== "string" ||
                hex.length < 8 ||
                hex.length > 600000 ||
                hex.length % 2 !== 0 ||
                !/^[a-f0-9]+$/i.test(hex) ||
                !/^ffd8/i.test(hex) ||
                !/ffd9$/i.test(hex)
            ) continue;

            const item = expected.get(key);

            const folder = join(
                DIRECTORY,
                String(item.id)
            );

            await mkdir(folder, {
                recursive: true
            });

            await writeFile(
                join(folder, item.version + ".jpg"),
                Buffer.from(hex, "hex")
            );

            expected.delete(key);

            count++;
        }
    }

    // 処理中に公開状態が変わっていないか再確認
    if (digest(await publicImages()) !== hash) {

        throw new Error(
            "Public image list changed during sync"
        );
    }

    // 欠損画像があれば、次回の同期を省略しない
    if (count === images.length) {

        await writeFile(
            MANIFEST,
            JSON.stringify({ hash, count }),
            "utf8"
        );
    }

    console.log(
        "Native thumbnails synced:",
        count,
        "/",
        images.length
    );

    return true;
}


let deploy = true;

try {

    deploy = await sync();

} catch (error) {

    // 同期に失敗した場合は従来の動的配信へ戻す
    await rm(DIRECTORY, {
        recursive: true,
        force: true
    });

    await rm(MANIFEST, {
        force: true
    });

    console.warn(
        "::warning::Native thumbnail sync failed. Falling back to dynamic delivery."
    );

    console.warn(error.message);
}


// GitHub Actionsにデプロイの必要性を通知
if (process.env.GITHUB_OUTPUT) {

    await appendFile(
        process.env.GITHUB_OUTPUT,
        "deploy=" + deploy + "\n"
    );
}

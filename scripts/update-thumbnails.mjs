import sharp from "sharp";
import {
    mkdir,
    access,
    writeFile
} from "node:fs/promises";

// 本番WorkerのURL
const API = "https://reratch-news.reratch.workers.dev";

// 一度の実行で加工を試みる上限
const MAX_IMAGES = 20;

// 画像保存先を作成する
await mkdir("./thumbnails", { recursive: true });

// 取得済み画像が存在するか確認する関数
async function imageExists(path) {
    try {
        await access(path);
        return true;
    } catch (error) {
        if (error.code === "ENOENT") {
            return false;
        }
        throw error;
    }
}

// 1記事分の画像を加工する関数
async function createThumbnail(article) {

    const id = article.id;
    const path = `./thumbnails/${id}.webp`;

    // 原本が現在も公開されているか確認する
    const projectResponse = await fetch(
        `https://api.scratch.mit.edu/projects/${id}`,
        { signal: AbortSignal.timeout(15000) }
    );

    if (!projectResponse.ok) {
        throw new Error("作品情報の取得失敗");
    }

    const project = await projectResponse.json();

    if (
        project.id !== id ||
        project.public !== true ||
        project.author?.id !== article.author_id
    ) {
        throw new Error("公開状態または作者情報を確認できません");
    }

    // Scratchから元画像を取得する
    const response = await fetch(
        `https://cdn2.scratch.mit.edu/get_image/project/${id}_480x360.png`,
        { signal: AbortSignal.timeout(15000) }
    );

    if (!response.ok) {
        throw new Error("画像取得失敗");
    }

    // 画像をSharpが処理できるデータに変換する
    const buffer = Buffer.from(await response.arrayBuffer());

    // 従来と同じ画質設定で加工する
    const output = await sharp(buffer, {
        limitInputPixels: 4000000
    })
        .resize({ width: 960 })
        .sharpen({ sigma: 0.5 })
        .webp({ lossless: true })
        .toBuffer();

    // 加工済み画像を保存する
    await writeFile(path, output);

    console.log("画像加工完了:", id);
}

// 取得開始位置
let after = 0;

// 今回加工を試みた件数
let attempted = 0;

while (attempted < MAX_IMAGES) {

    // D1の公開記事情報をWorker経由で取得する
    const response = await fetch(
        API + "/api/articles/thumbnail-candidates?after=" + after,
        { signal: AbortSignal.timeout(15000) }
    );

    if (!response.ok) {
        throw new Error("記事情報取得失敗");
    }

    const data = await response.json();

    for (const article of data.articles) {

        // 次回の取得開始位置を記録する
        after = article.id;

        const path = `./thumbnails/${article.id}.webp`;

        // 加工済みなら画像を再取得しない
        if (await imageExists(path)) {
            continue;
        }

        attempted++;

        try {
            await createThumbnail(article);
        } catch (error) {
            // 失敗した画像は次回実行時に再試行する
            console.warn("画像処理失敗:", article.id, error.message);
        }

        // 一度に処理する件数を制限する
        if (attempted >= MAX_IMAGES) {
            break;
        }
    }

    // 残りの記事がなければ終了する
    if (!data.has_more || data.articles.length === 0) {
        break;
    }
}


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

// 手動再加工が指定されている場合だけtrue
const REBUILD = process.env.REBUILD_THUMBNAILS === "true";

const FULL_SCAN =
    process.env.FULL_SCAN_THUMBNAILS === "true";

let recent = !REBUILD && !FULL_SCAN;

// 画像の保存先を作成する
await mkdir("./thumbnails", { recursive: true });

// 加工済み画像が存在するか確認する関数
// ファイルが存在すればtrue、存在しなければfalseを返す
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

// 1記事分の画像を取得・加工・保存する関数
async function createThumbnail(article) {

    const id = article.id;
    const path = `./thumbnails/${id}.webp`;

    // Scratchの原本情報を取得する
    const projectResponse = await fetch(
        `https://api.scratch.mit.edu/projects/${id}`,
        { signal: AbortSignal.timeout(15000) }
    );

    if (!projectResponse.ok) {
        throw new Error("作品情報の取得失敗");
    }

    const project = await projectResponse.json();

    // 作品が公開中であり、作者情報が一致しているか確認
    if (
        project.id !== id ||
        project.public !== true ||
        project.author?.id !== article.author_id
    ) {
        throw new Error("公開状態または作者情報を確認できません");
    }

    // Scratchから高解像度の原画像を取得する
    let response = await fetch(
        `https://cdn2.scratch.mit.edu/get_image/project/${id}_960x720.png`,
        { signal: AbortSignal.timeout(15000) }
    );

    // 高解像度画像の取得先が利用できない場合
    // 従来の480px画像を要求する
    if (response.status === 404 || response.status === 400) {

        response = await fetch(
            `https://cdn2.scratch.mit.edu/get_image/project/${id}_480x360.png`,
            { signal: AbortSignal.timeout(15000) }
        );
    }

    if (!response.ok) {
        throw new Error("画像取得失敗");
    }

    // 取得した画像をSharpで扱える形式に変換
    const buffer = Buffer.from(await response.arrayBuffer());

    // 巨大な画像の読み込みを制限する
    const image = sharp(buffer, {
        limitInputPixels: 4000000
    });

    // 原画像の解像度などの情報を取得する
    const metadata = await image.metadata();

    // 原画像の解像度によってシャープ化を調整
    const output = await image
        .resize({ width: 960 })
        .sharpen({
            sigma: metadata.width < 960 ? 1.0 : 0.5
        })
        .webp({ lossless: true })
        .toBuffer();

    // 加工済み画像を保存する
    await writeFile(path, output);

    console.log(
        "画像加工完了:",
        id,
        "原画像:",
        metadata.width,
        "x",
        metadata.height
    );
}

// 通常取得で使用する記事ID
let after = 0;

let afterTime =
    Date.now() - 48 * 60 * 60 * 1000;

// 手動再加工で使用する取得位置
let offset = 0;

// 今回加工を試みた件数
let attempted = 0;

while (attempted < MAX_IMAGES) {

    // 手動再加工では公開記事一覧APIを使用する
    // 通常実行では従来の画像加工用APIを使用する
    const endpoint = REBUILD
        ? "/api/articles/list?offset=" + offset
        : "/api/articles/thumbnail-candidates?after=" + after +
            (recent ? "&after_time=" + afterTime : "");

    const response = await fetch(
        API + endpoint,
        { signal: AbortSignal.timeout(15000) }
    );

    if (!response.ok) {
        throw new Error("記事情報取得失敗");
    }

    const data = await response.json();

    // 旧Workerとの互換性を維持する。
if (recent && data.cursor_mode !== "recent") {
    recent = false;
    after = 0;
    continue;
}

    for (const article of data.articles) {

        // 次回の取得開始位置を記録
        after = article.id;

        if (recent) {

    if (!Number.isSafeInteger(article.updated_at)) {
        throw new Error("不正な更新日時");
    }

    afterTime = article.updated_at;
}

        const path = `./thumbnails/${article.id}.webp`;

        // Web上で使用している画像の基本URL
        const imageURL =
            `/Re-Ratch-News/thumbnails/${article.id}.webp`;

        // 手動再加工の場合も、
        // Re:Ratch NewsのWebP画像だけを対象とする
        if (REBUILD) {

            if (
                typeof article.image !== "string" ||
                (
                    article.image !== imageURL &&
                    !article.image.startsWith(imageURL + "?v=")
                )
            ) {
                continue;
            }
        }

        // 通常実行では加工済み画像を飛ばす
        // 手動再加工では加工済み画像も処理する
        if (!REBUILD && await imageExists(path)) {
            continue;
        }

        attempted++;

        try {

            await createThumbnail(article);

        } catch (error) {

            console.warn(
                "画像処理失敗:",
                article.id,
                error.message
            );
        }

        // 一度に処理する件数を制限する
        if (attempted >= MAX_IMAGES) {
            break;
        }
    }

    // 記事一覧APIの次回取得位置を進める
    offset += data.articles.length;

    // 記事がこれ以上なければ終了する
    if (!data.has_more || data.articles.length === 0) {
        break;
    }
}

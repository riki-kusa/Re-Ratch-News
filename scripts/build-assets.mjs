import { mkdir, rm, cp, writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, "backend", "dist");
const output = join(dist, "Re-Ratch-News");

// 公開を許可するファイル
const files = [
    "index.html",
    "index.css",
    "index.js",
    "header.html",
    "maintenance.html",
    "News Link Preview.png",
    "Re.rogo.png",
    "Re_Ratch-News.png",
    "kari.png",
    "admin.html",
    "admin.js",
    "moderation-ui.js"
];

// 公開を許可するフォルダ
const folders = [
    "article",
    "articles",
    "series",
    "profile",
    "guide",
    "topics",
    "Lucide-icon",
    "lib",
    "thumbnails"
];

// 旧配信データを含めて初期化
await rm(dist, {
    recursive: true,
    force: true
});

await mkdir(output, {
    recursive: true
});

for (const file of files) {
    await cp(
        join(root, file),
        join(output, file)
    );
}

for (const folder of folders) {
    await cp(
        join(root, folder),
        join(output, folder),
        { recursive: true }
    );
}

await writeFile(
    join(dist, "_redirects"),

    "/ /Re-Ratch-News/ 302\n" +
    "/Re-Ratch-News /Re-Ratch-News/ 302\n" +
    "/Re-Ratch-News/ /Re-Ratch-News/index.html 200\n",

    "utf8"
);

console.log("静的ファイルの生成が完了しました。");

// 独自画像の古いブラウザキャッシュを残さない
await writeFile(
    join(dist, "_headers"),

    "/Re-Ratch-News/native-thumbnails/*\n" +
    "  Cache-Control: no-store\n" +
    "  X-Content-Type-Options: nosniff\n\n" +

    "/Re-Ratch-News/native-thumbnail-manifest.json\n" +
    "  Cache-Control: no-store\n",

    "utf8"
);

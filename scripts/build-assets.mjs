import { mkdir, rm, cp, writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";


// フォルダの場所を指定
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, "backend", "dist");
const output = join(dist, "Re-Ratch-News");


// 公開を許可するファイル
const files = [
    "index.html",
    "index.css",
    "index.js",
    "header.html",
    "articles.json",
    "maintenance.html",
    "News Link Preview.png",
    "Re.rogo.png",
    "Re_Ratch-News.png",
    "kari.png",

    // 報告・運営管理関連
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
    "tutorial",
    "Lucide-icon",
    "lib",
    "thumbnails"
];


// 配信用フォルダの初期化
await rm(dist, {
    recursive: true,
    force: true
});

await mkdir(output, {
    recursive: true
});


// ファイルをコピー
for (const file of files) {

    await cp(
        join(root, file),
        join(output, file)
    );
}


// フォルダをコピー
for (const folder of folders) {

    await cp(
        join(root, folder),
        join(output, folder),
        { recursive: true }
    );
}


// トップページのURLを維持する
await writeFile(

    join(dist, "_redirects"),

    "/ /Re-Ratch-News/ 302\n" +
    "/Re-Ratch-News /Re-Ratch-News/ 302\n" +
    "/Re-Ratch-News/ /Re-Ratch-News/index.html 200\n",

    "utf8"
);


console.log("静的ファイルの生成が完了しました。");

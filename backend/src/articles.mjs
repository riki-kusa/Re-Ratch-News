// サイト内投稿専用の記事IDの開始位置
export const NATIVE_ARTICLE_ID_START =
    8000000000000000;

export function getProjectId(input) {

    // 文字列以外は拒否
    if (typeof input !== "string") {
        return null;
    }

    try {

        const url = new URL(input);

        // 正規のScratchのURLか確認
        if (
            url.origin !== "https://scratch.mit.edu" ||
            url.username ||
            url.password
        ) {
            return null;
        }

        // 作品IDを取り出す
        const result = url.pathname.match(
            /^\/projects\/(\d+)\/?$/
        );

        if (result === null) {
            return null;
        }

        const id = Number(result[1]);

        // 正の安全な整数か確認
        if (
            !Number.isSafeInteger(id) ||
            id <= 0 ||
            id >= NATIVE_ARTICLE_ID_START
        ) {
            return null;
        }

        return id;

    } catch (error) {

        return null;

    }
}

export async function loadProject(id) {

    try {

        const response = await fetch(
            "https://api.scratch.mit.edu/projects/" + id,
            {
                signal: AbortSignal.timeout(10000),
                redirect: "manual",
                headers: {
                    Accept: "application/json"
                }
            }
        );

        if (response.status === 404) {
            return null;
        }

        if (!response.ok) {
            throw new Error("scratch_unavailable");
        }

        return await response.json();

    } catch (error) {

        throw new Error("scratch_unavailable");

    }
}

// クレジットに含まれる記事設定を取得する
export function parseArticleSettings(credits) {

    // シリーズ名を取得
    const seriesMatch = credits.match(
        /\[SERIES:\s*([^\]]+)\]/
    );

    // 埋め込み先のScratch作品IDを取得
    const embedMatch = credits.match(
        /\[RERATCH-EMBED:\s*(\d+)\]/
    );

    const embedId = embedMatch
        ? Number(embedMatch[1])
        : null;

    return {

        seriesName: seriesMatch
            ? seriesMatch[1].trim() || null
            : null,

        embedProjectId:
            Number.isSafeInteger(embedId) &&
            embedId > 0 &&
            embedId < NATIVE_ARTICLE_ID_START
                ? embedId
                : null
    };
}

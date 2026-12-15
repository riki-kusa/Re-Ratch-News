-- 記事の情報を管理するテーブル
CREATE TABLE articles (

    -- Scratch作品ID
    -- 同じ作品IDの記事は複数登録できない
    id INTEGER PRIMARY KEY,

    -- 記事の作者のScratch ID
    author_id INTEGER NOT NULL,

    -- 作者のユーザー名
    author TEXT NOT NULL,

    -- 記事タイトル
    title TEXT NOT NULL,

    -- 記事本文
    body TEXT NOT NULL,

    -- クレジット・シリーズ情報
    credits TEXT NOT NULL,

    -- サムネイルのURL
    image TEXT NOT NULL,

    -- 掲載状態
    -- 指定しなければpublicになる
    status TEXT NOT NULL DEFAULT 'public',

    -- Re:Ratch Newsでの公開日時
    published_at INTEGER NOT NULL,

    -- Re:Ratch Newsでの最終更新日時
    updated_at INTEGER NOT NULL,

    -- 掲載状態として許可する値を限定する
    CHECK (
        status IN (
            'public',
            'withdrawn',
            'hidden'
        )
    )
);

-- 作者IDからその作者の記事を
-- 効率的に検索するための索引を作成
CREATE INDEX articles_author_idx
ON articles(author_id);

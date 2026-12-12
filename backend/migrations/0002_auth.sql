-- 本人確認が完了するまでの認証情報
CREATE TABLE auth_challenges (

    -- 公開する認証コード
    code TEXT PRIMARY KEY NOT NULL,

    -- 認証を要求したユーザー名
    username TEXT NOT NULL COLLATE NOCASE,

    -- ブラウザが持つ秘密の照合情報
    verifier TEXT NOT NULL,

    -- 発行日時
    created_at INTEGER NOT NULL,

    -- 有効期限
    expires_at INTEGER NOT NULL,

    -- 使用日時（未使用ならNULL）
    consumed_at INTEGER,

    -- 有効期限は発行日時より後
    CHECK (expires_at > created_at)
);

-- ログイン状態を管理するテーブル
CREATE TABLE sessions (

    -- セッション用の秘密をハッシュ化した値
    token_hash TEXT PRIMARY KEY NOT NULL,

    -- 会員情報との関連付け
    scratch_id INTEGER NOT NULL
        REFERENCES users(scratch_id),

    -- ログイン日時
    created_at INTEGER NOT NULL,

    -- ログインの有効期限
    expires_at INTEGER NOT NULL,

    -- ログアウトなどによる失効日時
    -- 有効な状態ではNULL
    revoked_at INTEGER,

    -- 有効期限は作成日時より後
    CHECK (expires_at > created_at)
);

-- 認証情報をユーザー名・有効期限から検索する索引
CREATE INDEX auth_challenges_username_idx
ON auth_challenges(username, expires_at);

-- セッションを会員IDから検索する索引
CREATE INDEX sessions_user_idx
ON sessions(scratch_id);

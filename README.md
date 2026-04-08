# GitHub Actions 研修資料 -- API テスト自動化編

---

## はじめに

この研修では、GitHub Actions を使って「API テストをコードを push するだけで自動実行する」仕組みを、ゼロから体験する。

最終的に手に入るもの:

- push するたびに自動で API テストが走る CI パイプライン
- 正常系/異常系/パフォーマンスを網羅したテストスイート
- レスポンス内容と応答時間を記録したレポート (GitHub Artifact としてダウンロード可能)

前提知識はゼロで構わない。この資料の手順通りに進めれば、全て動く状態になる。

---

## 目次

1. GitHub Actions とは何か
2. このプロジェクトの全体像
3. 環境を作る (リポジトリ作成 ~ ファイル配置)
4. 各ファイルの解説
5. ワークフロー YAML の全フィールド解説
6. 動かしてみる
7. 結果の確認方法
8. うまくいかないときは
9. 次のステップ

---

## 1. GitHub Actions とは何か

GitHub Actions は、GitHub に組み込まれた「自動化の仕組み」のこと。

普段の開発で「コードを書く → push する → テストを手動で実行する → 結果を確認する」という流れがあるとしたら、push した瞬間にテストを自動で走らせてくれるのが GitHub Actions の役割になる。

覚えておくと良い用語をここで整理しておく。

| 用語 | 意味 |
|------|------|
| ワークフロー (Workflow) | 自動化の一連の流れ全体。`.github/workflows/` に YAML ファイルとして配置する |
| トリガー (Trigger) | ワークフローが起動するきっかけ。push、PR作成、手動実行、定時実行など |
| ジョブ (Job) | ワークフロー内の作業単位。1つのワークフローに複数ジョブを定義できる |
| ステップ (Step) | ジョブの中で順番に実行される個々の処理。コマンド実行や既成 Action の呼び出し |
| ランナー (Runner) | ジョブが実行される仮想マシン環境。GitHub が用意してくれる |
| Action | 再利用可能な処理のパッケージ。`actions/checkout@v4` などの形で呼び出す |
| Artifact | ワークフロー実行後に保存されるファイル。テスト結果やログのダウンロードに使う |

---

## 2. このプロジェクトの全体像

```
github-actions-api-test/
  .github/
    workflows/
      api-test.yml          ... ワークフロー定義（本体）
  mock-server/
    server.js               ... テスト対象のモック API サーバー
  tests/
    api.test.js             ... Jest で書いた API テスト
  package.json              ... 依存パッケージの定義
  jest.config.js            ... Jest の設定
  .gitignore
  README.md                 ... この資料
```

処理の流れ:

```
push → GitHub Actions 起動
         → Node.js セットアップ
         → npm ci (依存インストール)
         → モックサーバー起動
         → Jest テスト実行
         → レポートを Artifact として保存
```

---

## 3. 環境を作る

### 3-1. GitHub アカウントの準備

GitHub のアカウントを持っていない場合は https://github.com にアクセスして作成する。無料プランで問題ない。GitHub Actions は公開リポジトリなら無料、プライベートリポジトリでも月2,000分の無料枠がある。

### 3-2. リポジトリの作成

1. GitHub にログインし、右上の「+」 → 「New repository」を選択
2. Repository name に `github-actions-api-test` と入力
3. Public を選択 (無料で使い放題になる)
4. 「Add a README file」のチェックは **外す**
5. 「Create repository」をクリック

### 3-3. ローカルにクローンしてファイルを配置

ターミナル (コマンドプロンプト / PowerShell / Terminal) を開いて以下を実行する。`<あなたのユーザー名>` は自分の GitHub ユーザー名に置き換えること。

```bash
git clone https://github.com/<あなたのユーザー名>/github-actions-api-test.git
cd github-actions-api-test
```

次に、この研修に含まれる以下のファイルを全てコピーして配置する。ディレクトリ構造は「2. このプロジェクトの全体像」の通り。

```bash
mkdir -p .github/workflows
mkdir -p mock-server
mkdir -p tests
```

各ファイルの内容は次章で解説する。この資料と同じフォルダにあるファイル群をそのまま配置すればよい。

### 3-4. 依存パッケージのインストール (ローカル確認用)

```bash
npm install
```

### 3-5. ローカルで動作確認 (任意)

push 前にローカルで試したい場合:

```bash
# ターミナルを2つ開く

# ターミナル1: モックサーバーを起動
npm run start:mock

# ターミナル2: テスト実行
npx jest --verbose
```

全てのテストが PASS になれば準備完了。

### 3-6. push して GitHub Actions を動かす

```bash
git add .
git commit -m "feat: add API test with GitHub Actions"
git push origin main
```

push した瞬間に GitHub Actions が自動起動する。確認方法は「6. 動かしてみる」を参照。

---

## 4. 各ファイルの解説

### 4-1. mock-server/server.js -- モック API サーバー

テスト対象となる簡易的な REST API サーバー。Express を使って以下の4エンドポイントを提供する。

| メソッド | パス | 正常時ステータス | 説明 |
|----------|------|------------------|------|
| GET | /health | 200 | ヘルスチェック。`{ "status": "ok" }` を返す |
| GET | /users | 200 | ユーザー一覧を配列で返す |
| GET | /users/:id | 200 / 404 | 指定IDのユーザーを返す。存在しなければ404 |
| POST | /users | 201 / 400 | ユーザーを新規作成。name/email が必須 |

実際のプロジェクトではこのモックサーバーの部分が本物の API に置き換わるイメージになる。

### 4-2. tests/api.test.js -- テストコード

Jest を使った API テスト。3つの `describe` ブロックで構成されている。

**正常系 (5テスト)**:
各エンドポイントが期待通りのステータスコードとレスポンスボディを返すことを確認する。POST でユーザーを作成した後に GET で件数が増えていることも検証する。

**異常系 (4テスト)**:
存在しないユーザーへのアクセスで 404 が返ること、必須パラメータが欠落した場合に 400 が返ることを確認する。

**パフォーマンス (2テスト)**:
レスポンスが指定時間内に返ることを検証する。

全テスト共通で `loggedRequest` というヘルパー関数を通して API を呼んでおり、リクエストごとに以下が自動記録される:

- HTTP メソッドと URL
- ステータスコード
- 応答時間 (ミリ秒)
- レスポンスボディ

テスト終了後に `api-test-report.json` としてファイル出力される。

### 4-3. package.json -- プロジェクト定義

```json
{
  "scripts": {
    "start:mock": "node mock-server/server.js",
    "test": "jest --verbose ..."
  },
  "devDependencies": {
    "axios": "^1.7.0",    // HTTP クライアント (テストから API を叩くために使用)
    "jest": "^29.7.0"      // テストフレームワーク
  },
  "dependencies": {
    "express": "^4.21.0"   // モックサーバー用 Web フレームワーク
  }
}
```

### 4-4. jest.config.js -- Jest 設定

```js
module.exports = {
  testMatch: ["**/tests/**/*.test.js"],  // tests/ 配下の .test.js を対象
  testTimeout: 10000,                     // タイムアウトを10秒に設定
};
```

---

## 5. ワークフロー YAML の全フィールド解説

`.github/workflows/api-test.yml` が GitHub Actions の核となるファイル。以下にフィールドごとの意味を解説する。実際のファイル内にもコメントで同様の説明を記載してある。

### 5-1. name

```yaml
name: API Test
```

ワークフローの表示名。GitHub の Actions タブに表示される。自由に名前を付けてよい。日本語でも動作する。

### 5-2. on (トリガー)

```yaml
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  workflow_dispatch:
```

ワークフローが「いつ」実行されるかを定義する。

| キー | 意味 |
|------|------|
| push | 指定ブランチに push されたとき |
| pull_request | 指定ブランチへの PR が作成/更新されたとき |
| workflow_dispatch | Actions タブから手動で実行できるようにする |
| branches | 対象ブランチを絞る。`[main, develop]` のように複数指定可 |

他にも `schedule` (cron式で定期実行) や `release` (リリース作成時) などがある。

### 5-3. jobs

```yaml
jobs:
  api-test:          # ジョブID (自由な名前)
    runs-on: ubuntu-latest
    steps:
      - ...
```

| キー | 意味 |
|------|------|
| jobs | ジョブの定義ブロック。直下にジョブIDを並べる |
| api-test | ジョブID。ログや他ジョブからの参照に使う |
| runs-on | 実行環境。`ubuntu-latest` / `windows-latest` / `macos-latest` から選択 |
| steps | このジョブで実行するステップのリスト |

### 5-4. steps の各ステップ

各ステップは `name` (表示名) と、`uses` (既成Action) または `run` (コマンド) の組み合わせで定義する。

**Step 1: チェックアウト**

```yaml
- name: Checkout repository
  uses: actions/checkout@v4
```

`uses` は GitHub Marketplace にある既成の Action を呼び出す書き方。`actions/checkout@v4` はリポジトリのコードをランナーにダウンロードする公式 Action。`@v4` はバージョン指定で、メジャーバージョンを指定するのが一般的。

**Step 2: Node.js セットアップ**

```yaml
- name: Setup Node.js
  uses: actions/setup-node@v4
  with:
    node-version: "20"
```

`with` は Action に渡すパラメータ。ここでは Node.js 20 を使うよう指定している。

**Step 3: 依存インストール**

```yaml
- name: Install dependencies
  run: npm ci
```

`run` はシェルコマンドをそのまま実行する。`npm ci` は `npm install` より高速で、`package-lock.json` に完全に従ってインストールする。CI環境では `npm ci` を使うのが定石。

**Step 4: モックサーバー起動**

```yaml
- name: Start mock API server
  run: |
    npm run start:mock &
    sleep 3
    echo "Mock server started"
```

`run: |` は複数行のコマンドを書くための YAML 構文。`&` でバックグラウンド実行にし、`sleep 3` で起動完了を待っている。

**Step 5: テスト実行**

```yaml
- name: Run API tests
  run: npx jest --verbose 2>&1 | tee test-output.log
  env:
    API_BASE_URL: http://localhost:3000
```

`env` でステップに環境変数を渡す。テストコード内で `process.env.API_BASE_URL` として参照される。`tee` コマンドで出力をコンソールとファイルの両方に書き出している。

**Step 6: Artifact アップロード**

```yaml
- name: Upload test report
  if: always()
  uses: actions/upload-artifact@v4
  with:
    name: api-test-report
    path: |
      test-output.log
      api-test-report.json
    retention-days: 7
```

| キー | 意味 |
|------|------|
| if: always() | テストが失敗しても必ず実行する条件式 |
| name | Artifact の名前 (ダウンロード時に表示される) |
| path | アップロードするファイル。`\|` で複数指定可 |
| retention-days | 保存日数。デフォルト90日 |

---

## 6. 動かしてみる

### 6-1. push して起動

```bash
git add .
git commit -m "feat: add API test with GitHub Actions"
git push origin main
```

### 6-2. Actions タブで確認

1. GitHub のリポジトリページを開く
2. 上部メニューの「Actions」タブをクリック
3. 「API Test」というワークフローが表示されているはず
4. 実行中なら黄色い丸アイコン、完了すれば緑のチェックマーク

### 6-3. 手動実行する場合

1. Actions タブ → 左サイドバーの「API Test」を選択
2. 「Run workflow」ボタンをクリック
3. ブランチを選んで「Run workflow」

---

## 7. 結果の確認方法

### 7-1. ジョブログの見方

1. Actions タブでワークフローの実行をクリック
2. 「api-test」ジョブをクリック
3. 各ステップを展開すると、コンソール出力が見られる
4. 「Run API tests」ステップを開くと、Jest の実行結果が表示される

全テストが PASS なら以下のような出力になる:

```
 PASS  tests/api.test.js
  正常系: API が期待通りに動作する
    ✓ GET /health - ヘルスチェックが status:ok を返す
    ✓ GET /users - ユーザー一覧が配列で返る
    ✓ GET /users/1 - 存在するユーザーの情報が返る
    ✓ POST /users - 新しいユーザーを作成できる
    ✓ GET /users - 作成後にユーザー数が増えている
  異常系: エラーが適切に返る
    ✓ GET /users/999 - 存在しないユーザーで 404 が返る
    ✓ POST /users (name欠落) - バリデーションエラーで 400 が返る
    ✓ POST /users (email欠落) - バリデーションエラーで 400 が返る
    ✓ POST /users (空ボディ) - バリデーションエラーで 400 が返る
  パフォーマンス: 応答時間が許容範囲内
    ✓ GET /health - 500ms 以内に応答する
    ✓ GET /users - 1000ms 以内に応答する

Tests: 11 passed, 11 total
```

### 7-2. Artifact のダウンロード

1. ワークフロー実行結果の画面下部に「Artifacts」セクションがある
2. 「api-test-report」をクリックするとZIPでダウンロードできる
3. 中身:
   - `test-output.log` ... Jest のコンソール出力全文
   - `api-test-report.json` ... 各リクエストの詳細ログ (レスポンス内容・応答時間)

`api-test-report.json` の中身は以下のような構造になっている:

```json
{
  "summary": {
    "totalRequests": 11,
    "executedAt": "2026-04-07T10:30:00.000Z",
    "baseUrl": "http://localhost:3000"
  },
  "details": [
    {
      "timestamp": "2026-04-07T10:30:00.100Z",
      "method": "GET",
      "url": "http://localhost:3000/health",
      "status": 200,
      "responseTime_ms": 12,
      "responseBody": { "status": "ok" }
    }
  ]
}
```

---

## 8. うまくいかないときは

### ワークフローが実行されない

- `.github/workflows/api-test.yml` の配置場所が正しいか確認する。`.github` の前のドットを忘れやすい。
- `on` の `branches` が push 先のブランチ名と一致しているか確認する。

### npm ci で失敗する

- `package-lock.json` がリポジトリに含まれているか確認する。`npm install` をローカルで実行すると自動生成されるので、それを `git add` すること。

### テストがタイムアウトする

- Step 4 の `sleep 3` を `sleep 5` に伸ばしてみる。サーバーの起動に時間がかかっている可能性がある。

### Artifact が保存されていない

- `if: always()` が Step 6 に付いているか確認する。これがないとテスト失敗時に Artifact のアップロードがスキップされる。

---

## 9. 次のステップ

この研修で基本の流れを掴んだら、次のトピックに進むとよい。

**実践的な拡張**:
モックサーバーではなく実際の開発/ステージング環境の API に対してテストを実行する構成にする。その場合、API のベース URL は GitHub のリポジトリ設定画面から「Secrets」として登録し、`${{ secrets.API_URL }}` のように参照する。

**テストの充実**:
認証付きエンドポイントのテスト、ファイルアップロードのテスト、レスポンススキーマのバリデーション (JSON Schema) などを追加していく。

**通知連携**:
テスト失敗時に Slack や Teams に通知を飛ばす Action を追加すると、気づきが早くなる。

**マトリクスビルド**:
複数の Node.js バージョンで並列にテストを実行する `strategy.matrix` を使うと、互換性の確認が自動化できる。

---

以上で研修は完了。push するたびに全テストが自動で走り、結果がレポートとして残る環境が手に入った。

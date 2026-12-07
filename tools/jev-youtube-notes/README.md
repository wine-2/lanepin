# LanePin Jev YouTube Notes (`tools/jev-youtube-notes`)

YouTube チャンネル（例: `https://www.youtube.com/@evinmotv`）の最新動画群から **Gemini Decisions API (`gemini-decision-1` / Jev)** で「LanePin の対面・チャンプメモに使える動画」を自動厳選し、**LanePin 本体にそのままインポートできる JSON パック (`lanepin-pack.json`) とコピペしやすい Markdown (`lanepin-notes.md`)** を生成する完全独立・ゼロ外部依存 CLI ツールです。

> **設計方針**: LanePin 本体 (`src/`, `src-tauri/`) を複雑にせずシンプルなまま保つため、YouTube からの情報収集・厳選・メモ整形は別ツールとして分離しています。

## 前提条件

- **Node.js 20 以上**（外部 npm パッケージ不要、標準 ESM + `node:test` のみ）
- **環境変数 `GEMINI_API_KEY`**
  - Windows 環境では `process.env.GEMINI_API_KEY` 未設定時、自動的に Windows ユーザー環境変数へフォールバックします。
  - YouTube Data API キーは**不要**です（公開チャンネルページ + YouTube 公式 RSS を使用）。
  - ブラウザ起動・GUI 操作・環境変数の書き換えは一切行いません。

## クイックスタート

```powershell
cd tools/jev-youtube-notes
```

### 1. スクリーニングのみ確認（`--dry-run` / 超低コスト確認モード）

`gemini-decision-1` は出力 0 トークンで動画メタデータを一括判定します。ファイルの書き出しや動画生成 API の呼び出しは行いません。

```powershell
node src/cli.mjs --channel=@evinmotv --dry-run
# JSON 出力する場合
node src/cli.mjs --channel=https://www.youtube.com/@evinmotv --dry-run --json
```

### 2. 軽量ドラフト生成（デフォルト / 生成 API 呼び出しなし）

Jev で合格した動画のタイトル・説明欄・チャプター・チャンプ名検出から、LanePin インポート用 JSON とコピペ用 Markdown を生成します。

```powershell
node src/cli.mjs --channel=@evinmotv
# 出力先を指定する場合（既定は gitignore 対象の tools/jev-youtube-notes/out/<channel>-<date>）
node src/cli.mjs --channel=@evinmotv --out-dir=./out/evinmotv
```

### 3. Gemini 動画抽出モード（`--extract-with-gemini`）

Jev で厳選した上位動画（既定最大 5 本、`--max-extract` で変更可能）のみを `gemini-2.5-flash`（YouTube URL を `fileData` で渡す方式）へ送り、LanePin の 3 枠に収まる超簡潔な日本語対面メモを自動抽出します。

```powershell
node src/cli.mjs --channel=@evinmotv --extract-with-gemini --max-extract=3
```

### 4. ローカル候補 JSON からの実行

```powershell
node src/cli.mjs --candidates-file=./my-candidates.json --dry-run
```

## Jev 4軸判定基準 (`gemini-decision-1`)

1. `is_lanepin_usable` (`noul`): LanePin のチャンプ／対面メモの材料として実践的に使えるか（既定下限: `0.5`）
2. `content_kind` (`choice`):
   - `matchup_guide`: 特定対面の解説
   - `champion_guide`: 特定チャンプの立ち回り・ビルド解説
   - `macro_general`: レーン共通・マクロ解説
   - `entertainment_other`: ネタ・切り抜き・雑談・無関係（既定で除外）
3. `is_recent_meta` (`noul`): 現行〜近年の環境で参考にできる鮮度か（既定下限: `0.5`）
4. `memo_value_score` (`score`): 5 段階評価（API 返却の 0 始まり `0.0〜4.0` を `+1` して **`1.0〜5.0`** に正規化、既定下限: `3.0`）

応答の欠落・範囲外はすべて **fail-closed（除外）** として扱い、構造化された `rejectReasons` を出力します。

## 主な CLI オプション

| オプション | 説明 | 既定値 |
| --- | --- | --- |
| `--channel=<handle\|URL\|UC...>` | YouTube ハンドル / URL / チャンネル ID / RSS URL | — |
| `--candidates-file=<path>` | ローカル JSON ファイルから動画候補を読み込む | — |
| `--limit=<n>` | 判定対象の動画上限数 | 全件（RSS 最新最大 15 件） |
| `--no-shorts` | Shorts 動画を事前除外 | `false` |
| `--my-champion=<name>` | 自チャンプのデフォルトヒント（日英対応） | なし |
| `--patch=<patch>` | 対象パッチ表記（例: `25.24`） | `Current` |
| `--reference-date=<YYYY-MM-DD>` | 鮮度判定の基準日 | 当日 (JST) |
| `--allowed-kinds=<csv>` | 合格とする動画種別 | `matchup_guide,champion_guide,macro_general` |
| `--min-usable-prob=<0..1>` | `is_lanepin_usable` 下限 | `0.5` |
| `--min-recent-prob=<0..1>` | `is_recent_meta` 下限 | `0.5` |
| `--min-score=<1..5>` | `memo_value_score` 下限 | `3.0` |
| `--dry-run` | Jev スクリーニングのみ実行 | `false` |
| `--extract-with-gemini` | 合格動画から Gemini でメモ本文を自動抽出 | `false` |
| `--gemini-model=<model>` | 抽出モデル名 | `gemini-2.5-flash` |
| `--max-extract=<n>` | Gemini 動画抽出の上限本数 | `5` |
| `--out-dir=<path>` | 出力ディレクトリ | `tools/jev-youtube-notes/out/<slug>-<date>` |
| `--json` | 結果を JSON で標準出力 | `false` |

## 出力ファイルと LanePin への取り込み

出力先ディレクトリに以下が生成されます：

- **`lanepin-pack.json`**: LanePin v0.2 の `LanePinJsonPack`（`format: "lanepin-pack"`, `version: 2`, `notes` / `selfNotes` / `enemyNotes`, `lv1_3` キー完全準拠）に準拠した JSON。LanePin 本体のインポート欄へ貼り付けてそのまま取り込めます。
- **`lanepin-notes.md`**: 対面メモ・自チャンプ共通・敵チャンプ対策・マクロ参考に分類されたコピペ用 Markdown。
- **`screening-report.json`**: Jev 全件のスコア・除外理由・トークン消費量を含む詳細レポート。

## テスト

```powershell
cd tools/jev-youtube-notes
npm test
# または
node --test test/*.test.mjs
```

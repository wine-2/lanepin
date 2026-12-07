# LanePin Jev Match Coach

Riot Match-V5 の試合詳細とタイムラインを圧縮し、Gemini Decisions API の `gemini-decision-1` で診断します。診断結果と実測値から、LanePin の対面メモに貼れる短い日本語の提案を作ります。Node.js 20 以上で動作し、依存パッケージのインストールは不要です。

## 使い方

```powershell
cd tools/jev-match-coach
node src/cli.mjs --help
node --test test/*.test.mjs

# Riot ID から直近3試合を取得
node src/cli.mjs '--riot-id=wine#9021' --region=asia --count=3

# 保存済みの Match-V5 と Timeline を別々のファイルで指定
node src/cli.mjs --match-file=match.json --timeline-file=timeline.json --champion=Renekton

# { "match": ..., "timeline": ... } のバンドルを使う
node src/cli.mjs --bundle-file=bundle.json '--riot-id=Sample#JP1' --out-dir=out/sample

# Jev まで実行して結果を標準出力に出す
node src/cli.mjs --bundle-file=bundle.json --puuid=TARGET_PUUID --dry-run --json
```

すべてのモードで環境変数 `GEMINI_API_KEY` が必要です。オンライン取得では `RIOT_API_KEY` も使います。プロセスにキーがなければ Windows のユーザー環境変数を参照します。キーはリクエストヘッダーで送信します。

複数試合はオンラインの `--count`、オフラインのバンドル配列でも指定できます。試合ごとに対象が異なるバンドル配列では、各要素に `targetPuuid`、`riotId`、`champion` のいずれかを指定できます。

## 処理と出力

1. 試合メタデータ、5・10・15分の対面差と区間CS/分、全デス、レーンとチームの転換点を抽出します。死亡地点やガンク・集団戦の分類は、座標とキル関与からの推定です。対面を特定できない試合では対面差を空にします。
2. Jev に敗因候補、ガンク死、序盤トレード負け、メモ追記推奨、レーン評価を質問します。試合数と入力長で分割し、1回のリクエストを最大1,000問に制限します。レーン評価には返却値の 0〜4 に 1 を加えます。
3. 試合で観測した値と次回の助言をまとめます。既定は決定論的なテンプレートで、`--enhance-with-gemini` を指定すると `gemini-2.5-flash` が助言部分を整えます。呼び出しや検証に失敗した試合はテンプレートに戻ります。

既定の出力先は `out/<対象>-<日付>/` です。`--out-dir` で変更できます。

- `coach-digest.json` に圧縮結果、診断と圧縮率を保存します。圧縮率の分母には整形前のコンパクトな digest の UTF-8 バイト数を使います。バンドル入力の生データ量は試合・タイムライン部分を個別にシリアライズして測ります。
- `coach-review.md` に試合の振り返りとコピペ用のメモを出します。
- `lanepin-pack.json` は LanePin v2 のインポート用です。追記推奨確率が既定の 0.50 以上の試合を含めます。`--include-all-notes` ですべての試合を含められます。該当がなければ同じ出力先の古いパックを削除します。

既存の対面メモに追記する場合は `coach-review.md` から必要な行を貼り付けてください。LanePin の JSON インポートは同じ対面キーのメモを置き換えます。直接取り込む場合は、LanePin のインポート欄に `lanepin-pack.json` の内容を貼ります。

## 実 API の確認

合成した Renekton 対 Darius の試合で実行し、2,069,312 B から 4,086 B（1/506）への圧縮と、Jev の入力 1,612・出力 0 トークンを確認しました。主因は `early_trade_loss`、ガンク死 0.81、序盤トレード負け 0.96、追記推奨 0.88、レーン評価 1.86/5 でした。通常の追記採用条件でパックが生成され、3:15 の Lv3 ソロデス、6:12 のガンク死、10分CS差 −10 をメモで確認しました。実試合の取得は Riot API が HTTP 401 を返しました。

圧縮の設計は [試合JSON 1/480圧縮の記事](https://qiita.com/yasuharusmooth/items/d3c91720dac4a33d2565) の構成を参考にしています。

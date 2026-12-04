import type { Language } from '../types';

export function detectSystemLanguage(navLanguage?: string): Language {
  const raw =
    navLanguage ??
    (typeof navigator !== 'undefined' && typeof navigator.language === 'string'
      ? navigator.language
      : 'en');
  return raw.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}

export function resolveLanguage(
  setting?: Language | string | null,
  navLanguage?: string,
): Language {
  if (setting === 'ja' || setting === 'en') {
    return setting;
  }
  return detectSystemLanguage(navLanguage);
}

export interface Messages {
  // Brand & Topbar
  brandSubtitle: string;
  statusIdle: string;
  statusDemo: string;
  statusInGame: string;
  btnDemoStart: string;
  btnDemoEnd: string;
  btnPeek: string;
  btnUnlockOverlay: string;
  btnLockOverlay: string;
  langJaLabel: string;
  langEnLabel: string;
  langSwitchAria: string;

  // 30-Second Quick Start Bar
  quickStartBadge: string;
  quickStartStep1Title: string;
  quickStartStep1Action: string;
  quickStartStep1Done: string;
  quickStartStep2Title: string;
  quickStartStep2Lock: string;
  quickStartStep2Peek: string;
  quickStartStep3Title: string;
  quickStartStep3Action: string;
  quickStartHide: string;
  quickStartShow: string;

  // Onboarding / Borderless Tip
  bannerTipLabel: string;
  bannerTipBodyBefore: string;
  bannerTipBorderless: string;
  bannerTipBodyAfter: string;
  bannerGotIt: string;

  // Tabs
  tabMatchups: string;
  tabSheets: string;
  tabPack: string;
  tabSettings: string;

  // Live Enemy Swap Bar
  badgeDemoEnemies: string;
  badgeLiveEnemies: string;
  laneSwapHint: string;

  // Matchups Sidebar
  savedNotesTitle: string;
  btnClearFields: string;
  searchNotesPlaceholder: string;
  emptyNotesHint: string;
  emptyNoteSub: string;

  // Champion Picker
  myChampionLabel: string;
  enemyChampionLabel: string;
  swapChampionsTitle: string;
  pickerPlaceholder: string;
  pickerSearchPlaceholder: string;
  pickerEmpty: string;
  pickerClear: string;
  pickerHint: string;

  // Tier 1 Matchup Editor
  tier1Title: string;
  btnDelete: string;
  btnSaveNote: string;
  labelLv1_3: string;
  placeholderLv1_3: string;
  labelKeyThreat: string;
  placeholderKeyThreat: string;
  labelWinCon: string;
  placeholderWinCon: string;

  // Post-Game Quick Notes Card
  quickNotesTitle: string;
  btnTestPopup: string;
  quickNotePlaceholder: string;
  btnAddQuickNote: string;
  badgeNewest: string;
  emptyQuickNotesHint: string;

  // Tier 2 Sheet Reference Card
  tier2Title: string;
  badgeReadOnly: string;
  emptySheetRefHint: string;
  sheetMetaBy: string;
  sheetMetaPatch: string;
  sheetMetaSource: string;

  // Public Sheets Tab
  sheetImportTitle: string;
  badgeStrictHttps: string;
  sheetImportDesc: string;
  sheetUrlPlaceholder: string;
  btnFetching: string;
  btnFetchCsv: string;
  labelPasteCsv: string;
  placeholderPasteCsv: string;
  btnParseCsv: string;
  mappingTitle: string;
  labelEnemyCol: string;
  labelNotesCol: string;
  labelDifficultyCol: string;
  labelMyChampCol: string;
  optionNone: string;
  optionUseDefaultChamp: string;
  optionUnnamedCol: string;
  labelSheetTitle: string;
  placeholderSheetTitle: string;
  labelSheetAuthor: string;
  placeholderSheetAuthor: string;
  labelPatch: string;
  placeholderPatch: string;
  labelDefaultOtpChamp: string;
  placeholderDefaultOtpChamp: string;
  btnSaveSheet: string;
  importedSheetsTitle: string;
  emptyImportedSheets: string;
  matchupCountSuffix: string;
  btnRemove: string;
  defaultSheetName: string;
  defaultSheetAuthor: string;
  defaultPatchUnknown: string;

  // JSON Pack Tab
  packExportTitle: string;
  packNotesCount: string;
  packExportDesc: string;
  labelPackName: string;
  defaultPackName: string;
  labelPackAuthor: string;
  placeholderPackAuthor: string;
  btnDownloadJson: string;
  btnCopyJson: string;
  packImportTitle: string;
  packImportDesc: string;
  labelLoadJsonFile: string;
  labelPasteJson: string;
  btnImportMerge: string;

  // Settings Tab
  settingsModeTitle: string;
  labelOverlayMode: string;
  btnModePin: string;
  btnModePeek: string;
  modePinDesc: string;
  modePeekDesc: string;
  labelPeekDuration: string;
  peekOpt2000: string;
  peekOpt2500: string;
  peekOpt3500: string;
  peekOptManual: string;
  labelOpacity: string;
  labelPeekHotkey: string;
  labelLockHotkey: string;
  btnApplySettings: string;
  btnShowOverlay: string;
  btnHideOverlay: string;
  btnUnlockToMove: string;
  btnLockAndSave: string;
  savedBoundsLabel: string;

  // Demo Studio Card
  demoCardTitle: string;
  badgeOneClickTest: string;
  demoCardDesc: string;
  labelDemoMyChamp: string;
  labelDemoEnemyChamp: string;
  btnStartDemoFull: string;
  btnEndDemoFull: string;

  // Compliance Card
  complianceTitle: string;
  complianceBorderlessTitle: string;
  complianceBorderlessBody: string;
  complianceZeroHookTitle: string;
  complianceZeroHookBody: string;
  complianceApiTitle: string;
  complianceApiBody: string;
  complianceFairPlayTitle: string;
  complianceFairPlayBody: string;

  // Overlay Window
  overlayDragHint: string;
  overlayBtnLock: string;
  overlayBadgeDemo: string;
  overlayModePin: string;
  overlayModePeek: string;
  overlayLabelLv1_3: string;
  overlayLabelThreat: string;
  overlayLabelWin: string;
  overlayNoPersonalNote: string;
  overlayRefPrefix: string;

  // Post-Game 3s Popup
  postgameBadgeDemo: string;
  postgameBadgeLive: string;
  postgamePrompt: string;
  postgamePlaceholder: string;
  postgameFooterHint: string;
  postgameBtnSkip: string;
  postgameBtnSave: string;
  postgameBtnSaving: string;

  // Toasts & Errors
  toastLoadFailed: string;
  toastNeedBothChamps: string;
  toastNoteSaved: string;
  toastNoteDeleted: string;
  toastQuickNoteAdded: string;
  toastSwitchedOpponent: string;
  toastDemoStarted: string;
  toastDemoEnded: string;
  toastPopupOpened: string;
  toastOverlayLocked: string;
  toastOverlayUnlocked: string;
  toastOverlayPeeked: string;
  toastOverlayShown: string;
  toastOverlayHidden: string;
  toastCsvFetched: string;
  toastSheetImported: string;
  toastSheetRemoved: string;
  toastExportEmpty: string;
  toastExportDownloaded: string;
  toastExportCopied: string;
  toastPackImported: string;
  toastSettingsSaved: string;
  toastLanguageChanged: string;
  errCsvNeedRows: string;
  errCsvFetchBeforeSave: string;
  errCsvNoValidRows: string;
  errDesktopOnlyFetch: string;
  errInvalidUrl: string;
  errHttpsOnly: string;
  errNoLocalhost: string;
  errInvalidJson: string;
  errMissingNotesArray: string;
  errNoValidNotesInPack: string;
}

export const MESSAGES: Record<Language, Messages> = {
  ja: {
    brandSubtitle: 'Overwolf不要・FPS低下なし・完全ローカル・ログイン不要',
    statusIdle: '待機中・LoL試合を自動検出',
    statusDemo: 'デモ中: {my} vs {enemy}',
    statusInGame: '試合中: {my} vs {enemy}',
    btnDemoStart: 'LoLなしでテスト表示 (デモ開始)',
    btnDemoEnd: 'デモ終了 (試合後メモ体験)',
    btnPeek: '一瞬だけ表示 ({shortcut})',
    btnUnlockOverlay: '位置・サイズを動かす (ロック解除)',
    btnLockOverlay: '位置を固定 (ロック)',
    langJaLabel: '日本語',
    langEnLabel: 'EN',
    langSwitchAria: '表示言語を切り替え',

    quickStartBadge: 'まずは30秒お試し',
    quickStartStep1Title: '① LoLなしでテスト表示 (デモ開始)',
    quickStartStep1Action: 'テスト表示',
    quickStartStep1Done: '① デモ起動中',
    quickStartStep2Title: '② 位置調整 / 表示切替',
    quickStartStep2Lock: '② 位置・サイズを動かす ({shortcut})',
    quickStartStep2Peek: '一瞬だけ表示 ({shortcut})',
    quickStartStep3Title: '③ デモ終了で1行メモ体験',
    quickStartStep3Action: '1行メモを開く',
    quickStartHide: '閉じる',
    quickStartShow: '30秒ガイドを表示',

    bannerTipLabel: '表示のコツ:',
    bannerTipBodyBefore: 'LoLのビデオ設定は',
    bannerTipBorderless: 'ボーダーレス (Borderless)',
    bannerTipBodyAfter:
      'を推奨します（フルスクリーンではWindows仕様で透過オーバーレイが隠れます）。公式ローカル読み取りAPIのみ使用し、フック・敵CD計測は一切行いません。',
    bannerGotIt: '了解',

    tabMatchups: '対面メモ ({count})',
    tabSheets: '外部シート読込 ({count})',
    tabPack: 'メモ共有 (JSON)',
    tabSettings: '表示・設定',

    badgeDemoEnemies: 'デモ相手',
    badgeLiveEnemies: '試合中の敵',
    laneSwapHint: 'レーンスワップ時は1クリックで対面を切替:',

    savedNotesTitle: '保存済みメモ',
    btnClearFields: '入力クリア',
    searchNotesPlaceholder: 'チャンプ・メモ検索 (ひらがなOK)',
    emptyNotesHint: 'まだメモがありません。右でチャンプを選んで最初の3行メモを作りましょう。',
    emptyNoteSub: '（未記入）',

    myChampionLabel: '自分のチャンプ',
    enemyChampionLabel: '相手のチャンプ',
    swapChampionsTitle: '自分と相手を入れ替え',
    pickerPlaceholder: 'チャンプを選択...',
    pickerSearchPlaceholder: '検索: れねく / レネクトン / renek / ksante...',
    pickerEmpty: '該当するチャンプが見つかりません',
    pickerClear: '指定なしにする',
    pickerHint: 'ひらがな・カタカナ・英語どれでも検索OK',

    tier1Title: '自分の3行メモ（オーバーレイ最優先表示）',
    btnDelete: '削除',
    btnSaveNote: 'メモを保存',
    labelLv1_3: 'Lv1〜3の動き（1行）',
    placeholderLv1_3: '例: Lv1は無理せずプッシュを譲り、Lv3でフューリー50からショートトレード',
    labelKeyThreat: '要注意スキル・負け筋（1行）',
    placeholderKeyThreat: '例: Eスタンからの最大チャージWの確定ダメージに注意',
    labelWinCon: '勝ち筋・狙い（1行）',
    placeholderWinCon: '例: 強化Wをセトのシールド破壊まで温存し、E2で安全に離脱',

    quickNotesTitle: '試合後の1行メモ（最新がオーバーレイ最上段に表示）',
    btnTestPopup: '試合後ポップアップを試す',
    quickNotePlaceholder: '次こそ忘れない1行メモを追加...',
    btnAddQuickNote: '追加',
    badgeNewest: '最新',
    emptyQuickNotesHint:
      '試合後の1行メモはまだありません。試合終了時に3秒ポップアップが開き、1行だけサッと残せます。',

    tier2Title: '取り込んだ外部シート参照',
    badgeReadOnly: '参照専用',
    emptySheetRefHint:
      '{my} vs {enemy} に一致する外部シート行がありません。「外部シート読込」タブから公開Googleスプレッドシートを追加できます。',
    sheetMetaBy: '作成者: {author}',
    sheetMetaPatch: 'パッチ {patch}',
    sheetMetaSource: '引用元: {url}',

    sheetImportTitle: '公開Googleスプレッドシート読込 (CSV URL)',
    badgeStrictHttps: '安全なHTTPSのみ',
    sheetImportDesc:
      '外部OTPシートは同梱しません。公開Googleスプレッドシートの共有URL（例: https://docs.google.com/spreadsheets/d/.../edit）やCSVリンクを貼るだけで自動変換し、作成者・パッチ表記付きでローカル保存します。',
    sheetUrlPlaceholder: 'https://docs.google.com/spreadsheets/d/<シートID>/edit#gid=0',
    btnFetching: '取得中...',
    btnFetchCsv: 'URLから読込',
    labelPasteCsv: 'またはCSVテキストを直接貼り付け（日本語・英語UTF-8対応）',
    placeholderPasteCsv: '対面,難易度,対策メモ\nセト,互角,"強化Wをシールドまで温存して割る"',
    btnParseCsv: 'CSVを解析して列を設定',
    mappingTitle: '列の割り当てと出典情報（{count}件を検出）',
    labelEnemyCol: '相手チャンプ列',
    labelNotesCol: '対策メモ列',
    labelDifficultyCol: '難易度列（任意）',
    labelMyChampCol: '自分チャンプ列（任意）',
    optionNone: 'なし',
    optionUseDefaultChamp: '下のデフォルト使用チャンプを適用',
    optionUnnamedCol: '（列名なし）',
    labelSheetTitle: 'シート名',
    placeholderSheetTitle: '例: レネクトン対面対策シート',
    labelSheetAuthor: '作成者（出典表記）',
    placeholderSheetAuthor: '例: OTPプレイヤー名',
    labelPatch: 'パッチ',
    placeholderPatch: '例: 15.10',
    labelDefaultOtpChamp: 'このシートの使用チャンプ（任意）',
    placeholderDefaultOtpChamp: '指定なし（全チャンプ共通）',
    btnSaveSheet: 'このシートをローカル保存',
    importedSheetsTitle: '取り込み済みシート（{count}）',
    emptyImportedSheets: '取り込んだ外部シートはまだありません。',
    matchupCountSuffix: '{count}対面',
    btnRemove: '削除',
    defaultSheetName: '公開対面シート',
    defaultSheetAuthor: 'コミュニティ作成',
    defaultPatchUnknown: '不明',

    packExportTitle: '自分のメモを書き出す (JSONパック)',
    packNotesCount: '{count}件のメモ',
    packExportDesc:
      '自分の対面メモを軽量なUTF-8 JSONファイルとして書き出し、DiscordやSNSで仲間と共有できます。',
    labelPackName: 'パック名',
    defaultPackName: 'マイ LanePin メモパック',
    labelPackAuthor: '作成者名',
    placeholderPackAuthor: 'ハンドルネーム',
    btnDownloadJson: '.jsonをダウンロード',
    btnCopyJson: 'JSONをコピー',
    packImportTitle: 'JSONパックを取り込む',
    packImportDesc:
      'フレンドが共有したLanePin用JSONパックを読み込み、自分の対面メモにマージします。',
    labelLoadJsonFile: '.jsonファイルから読み込み',
    labelPasteJson: 'またはJSONテキストを貼り付け',
    btnImportMerge: '取り込んでマージ',

    settingsModeTitle: 'オーバーレイ表示モード・ショートカット',
    labelOverlayMode: '表示モード',
    btnModePin: '常時表示 (Pin)',
    btnModePeek: '一瞬だけ表示 (Peek)',
    modePinDesc: '試合中は常に最前面に表示され、マウス操作はすべて裏のゲームに透過します。',
    modePeekDesc: '普段は非表示。ショートカットキーを押した時だけ一瞬メモを確認できます。',
    labelPeekDuration: '一瞬表示の自動非表示時間',
    peekOpt2000: '2.0 秒',
    peekOpt2500: '2.5 秒（おすすめ）',
    peekOpt3500: '3.5 秒',
    peekOptManual: '手動切替のみ（もう一度押して閉じる）',
    labelOpacity: '背景の不透明度（{percent}%）',
    labelPeekHotkey: '表示切替ショートカット',
    labelLockHotkey: '位置ロック切替ショートカット',
    btnApplySettings: '設定を保存',
    btnShowOverlay: 'オーバーレイ表示',
    btnHideOverlay: 'オーバーレイ非表示',
    btnUnlockToMove: '位置・サイズを動かす (ロック解除)',
    btnLockAndSave: '位置を固定して保存 (ロック)',
    savedBoundsLabel: '保存済みの位置・サイズ: ({x}, {y}) · {width}×{height}px',

    demoCardTitle: 'デモモード（LoLを起動せずに動作確認）',
    badgeOneClickTest: '1クリック体験',
    demoCardDesc:
      '仮想の試合を再生し、オーバーレイの透過表示・常時/一瞬モード・位置移動・レーンスワップ・試合後3秒ポップアップを今すぐ試せます。',
    labelDemoMyChamp: 'デモ用 自分のチャンプ',
    labelDemoEnemyChamp: 'デモ用 相手のチャンプ',
    btnStartDemoFull: 'LoLなしでテスト表示 (デモ開始)',
    btnEndDemoFull: 'デモ終了（試合後1行メモを開く）',

    complianceTitle: 'Riot Games 規約遵守 & 画面表示ガイド',
    complianceBorderlessTitle: 'ボーダーレス推奨:',
    complianceBorderlessBody:
      'LoLのビデオ設定を「ボーダーレス」にするか、サブモニターに配置してください。',
    complianceZeroHookTitle: 'ゲーム非干渉・0 FPS低下:',
    complianceZeroHookBody:
      'OS標準の透過ウィンドウのみ使用。DirectXフックやメモリ読み取りは一切行いません。',
    complianceApiTitle: '公式ローカルAPI読み取り専用:',
    complianceApiBody:
      '参照先は https://127.0.0.1:2999/liveclientdata/allgamedata のみ。LCU APIや外部送信はありません。',
    complianceFairPlayTitle: 'フェアプレイ設計:',
    complianceFairPlayBody:
      '敵ウルト/サモナースペル計測やリアルタイム判断指示は一切なし。自分の静的メモと参照シートのみ表示します。',

    overlayDragHint: 'ドラッグで移動・{shortcut} で固定',
    overlayBtnLock: '固定',
    overlayBadgeDemo: 'デモ',
    overlayModePin: '常時表示',
    overlayModePeek: '一瞬表示',
    overlayLabelLv1_3: 'Lv1〜3',
    overlayLabelThreat: '警戒',
    overlayLabelWin: '勝ち筋',
    overlayNoPersonalNote: '{my} vs {enemy} のメモはまだありません。メイン画面で追加できます。',
    overlayRefPrefix: '参考:',

    postgameBadgeDemo: 'デモ試合後メモ',
    postgameBadgeLive: '3秒1行メモ',
    postgamePrompt: 'vs {enemy}：次の試合で絶対忘れない1行メモは？',
    postgamePlaceholder: '例: 強化Wはセトのシールドまで温存 / Lv1は無理しない...',
    postgameFooterHint: 'Enterで最上段に保存・Escでスキップ',
    postgameBtnSkip: 'スキップ (Esc)',
    postgameBtnSave: '保存',
    postgameBtnSaving: '保存中...',

    toastLoadFailed: 'データの読み込みに失敗しました: {error}',
    toastNeedBothChamps: '自分と相手のチャンプを両方選択してください。',
    toastNoteSaved: 'メモを保存しました（{my} vs {enemy}）',
    toastNoteDeleted: 'メモを削除しました（{my} vs {enemy}）',
    toastQuickNoteAdded: '1行メモを最上段に追加しました',
    toastSwitchedOpponent: '対面相手を {enemy} に切り替えました',
    toastDemoStarted: 'デモ試合を開始しました（{my} vs {enemy}）',
    toastDemoEnded: 'デモを終了しました — vs {enemy} の1行メモを開きます',
    toastPopupOpened: '{my} vs {enemy} の試合後ポップアップを開きました',
    toastOverlayLocked: 'オーバーレイをロックしました（クリック透過 ON）',
    toastOverlayUnlocked: 'ロック解除しました — オーバーレイをドラッグして位置調整できます',
    toastOverlayPeeked: 'オーバーレイ表示を切り替えました',
    toastOverlayShown: 'オーバーレイを表示しました',
    toastOverlayHidden: 'オーバーレイを非表示にしました',
    toastCsvFetched: '公開CSVを読み込みました',
    toastSheetImported: 'シート「{name}」から {count} 件を取り込みました',
    toastSheetRemoved: '外部シートを削除しました',
    toastExportEmpty: '書き出す前に1件以上メモを保存してください。',
    toastExportDownloaded: '{count} 件のメモをJSONパックで保存しました',
    toastExportCopied: '{count} 件のメモJSONをコピーしました',
    toastPackImported: 'パック「{name}」から {count} 件を取り込みました',
    toastSettingsSaved: 'オーバーレイ設定を保存しました',
    toastLanguageChanged: '表示言語を日本語に切り替えました',
    errCsvNeedRows: 'CSVにはヘッダー行と1行以上のデータが必要です。',
    errCsvFetchBeforeSave: '保存する前にCSVを取得または解析してください。',
    errCsvNoValidRows: '選択した列設定では有効な対面データが見つかりませんでした。',
    errDesktopOnlyFetch: 'URLからのCSV取得はデスクトップ版LanePinで動作します。ブラウザ確認では下のCSV貼り付けをご利用ください。',
    errInvalidUrl: 'URLの形式が正しくありません。',
    errHttpsOnly: '外部シート読込は HTTPS のURLのみ対応しています。',
    errNoLocalhost: 'ローカルアドレス（localhost / 127.0.0.1）は外部シートとして読み込めません。',
    errInvalidJson: 'JSONの構文が正しくありません。',
    errMissingNotesArray: 'JSONパックに "notes" 配列が見つかりません。',
    errNoValidNotesInPack: 'JSONパック内に有効な対面メモが見つかりませんでした。',
  },

  en: {
    brandSubtitle: 'No Overwolf · 0 FPS drop · Local-first · No login',
    statusIdle: 'Idle · Listening for LoL match',
    statusDemo: 'Demo: {my} vs {enemy}',
    statusInGame: 'In Game: {my} vs {enemy}',
    btnDemoStart: 'Demo Match',
    btnDemoEnd: 'End Demo (1-Line Popup)',
    btnPeek: 'Peek ({shortcut})',
    btnUnlockOverlay: 'Unlock Overlay',
    btnLockOverlay: 'Lock Overlay',
    langJaLabel: '日本語',
    langEnLabel: 'EN',
    langSwitchAria: 'Switch display language',

    quickStartBadge: '30-Sec Quick Try',
    quickStartStep1Title: '1. Start Demo Match',
    quickStartStep1Action: 'Try Demo',
    quickStartStep1Done: '1. Demo Active',
    quickStartStep2Title: '2. Move / Toggle',
    quickStartStep2Lock: '2. Unlock Overlay ({shortcut})',
    quickStartStep2Peek: 'Peek ({shortcut})',
    quickStartStep3Title: '3. End Demo (1-Line Popup)',
    quickStartStep3Action: 'Test Popup',
    quickStartHide: 'Hide',
    quickStartShow: 'Show 30s Guide',

    bannerTipLabel: 'Display Tip:',
    bannerTipBodyBefore: 'Set League of Legends Video Mode to',
    bannerTipBorderless: 'Borderless',
    bannerTipBodyAfter:
      '(or place the overlay on a 2nd monitor) — Windows hides transparent overlays over exclusive Fullscreen. LanePin only reads Riot’s official local Live Client Data API (no hooks, no timers).',
    bannerGotIt: 'Got it',

    tabMatchups: 'Matchups ({count})',
    tabSheets: 'Public Sheets ({count})',
    tabPack: 'JSON Pack',
    tabSettings: 'Overlay & Settings',

    badgeDemoEnemies: 'Demo Enemies',
    badgeLiveEnemies: 'Live Enemies',
    laneSwapHint: 'Lane swap? 1-click switch opponent:',

    savedNotesTitle: 'Saved Notes',
    btnClearFields: 'Clear',
    searchNotesPlaceholder: 'Search champ or note...',
    emptyNotesHint:
      'No matchup notes yet. Pick champions on the right to create your first 3-line note.',
    emptyNoteSub: 'Empty',

    myChampionLabel: 'My Champion',
    enemyChampionLabel: 'Enemy Champion',
    swapChampionsTitle: 'Swap My & Enemy Champion',
    pickerPlaceholder: 'Select champion...',
    pickerSearchPlaceholder: 'Type name: renek, sett, ksante, レネクトン...',
    pickerEmpty: 'No matching champion found',
    pickerClear: 'Clear selection',
    pickerHint: 'Search in English or Japanese',

    tier1Title: 'Tier 1 · My 3-Line Note (Always Top Priority)',
    btnDelete: 'Delete',
    btnSaveNote: 'Save Note',
    labelLv1_3: 'Lv 1–3 Plan (1 line)',
    placeholderLv1_3: 'e.g. Concede Lv1 push, short trade at Lv3 with 50 fury',
    labelKeyThreat: 'Key Threat / Lose Condition (1 line)',
    placeholderKeyThreat: 'e.g. E stun into full-grit W true damage',
    labelWinCon: 'Win Condition / Gameplan (1 line)',
    placeholderWinCon: 'e.g. Hold empowered W to break Sett shield, E2 out',

    quickNotesTitle: 'Post-Game Quick Notes (Newest shown first on overlay)',
    btnTestPopup: 'Test 3s Popup',
    quickNotePlaceholder: 'Add a 1-line lesson learned...',
    btnAddQuickNote: 'Add',
    badgeNewest: 'TOP',
    emptyQuickNotesHint:
      'No post-game quick notes yet. After a match ends, a tiny 1-line popup lets you jot one reminder in 3 seconds.',

    tier2Title: 'Tier 2 · Imported Public Sheet Reference',
    badgeReadOnly: 'Read-Only Reference',
    emptySheetRefHint:
      'No matching rows in your imported public sheets for {my} vs {enemy}. Import a Google Sheet URL in the Public Sheets tab.',
    sheetMetaBy: 'By {author}',
    sheetMetaPatch: 'Patch {patch}',
    sheetMetaSource: 'Source: {url}',

    sheetImportTitle: 'Import Public Google Sheet (CSV URL)',
    badgeStrictHttps: 'Strict HTTPS TLS',
    sheetImportDesc:
      'LanePin never bundles third-party OTP sheets. Paste any public Google Sheets share URL (e.g. https://docs.google.com/spreadsheets/d/.../edit) or direct CSV link — LanePin converts it to CSV automatically and records author/patch attribution locally.',
    sheetUrlPlaceholder: 'https://docs.google.com/spreadsheets/d/<SHEET_ID>/edit#gid=0',
    btnFetching: 'Fetching...',
    btnFetchCsv: 'Fetch CSV',
    labelPasteCsv: 'Or Paste CSV Directly (UTF-8 English / Japanese supported)',
    placeholderPasteCsv: 'Champion,Difficulty,Notes\nSett,Skill,"Hold empowered W for his shield"',
    btnParseCsv: 'Parse CSV & Map Columns',
    mappingTitle: 'Column Mapping & Attribution ({count} rows detected)',
    labelEnemyCol: 'Enemy Champion Column',
    labelNotesCol: 'Notes Column',
    labelDifficultyCol: 'Difficulty Column (Optional)',
    labelMyChampCol: 'My Champion Column (Optional)',
    optionNone: 'None',
    optionUseDefaultChamp: 'Use Default OTP Champion Below',
    optionUnnamedCol: '(unnamed)',
    labelSheetTitle: 'Sheet Title',
    placeholderSheetTitle: 'e.g. Renekton Matchup Guide',
    labelSheetAuthor: 'Author (Attribution)',
    placeholderSheetAuthor: 'e.g. CreatorName',
    labelPatch: 'Patch',
    placeholderPatch: 'e.g. 15.10',
    labelDefaultOtpChamp: 'Default OTP Champion (Optional)',
    placeholderDefaultOtpChamp: 'All champions (leave blank)',
    btnSaveSheet: 'Save Public Sheet Locally',
    importedSheetsTitle: 'Imported Public Sheets ({count})',
    emptyImportedSheets: 'No public sheets imported yet.',
    matchupCountSuffix: '{count} matchups',
    btnRemove: 'Remove',
    defaultSheetName: 'Public Matchup Sheet',
    defaultSheetAuthor: 'Community Author',
    defaultPatchUnknown: 'Unknown',

    packExportTitle: 'Export My Notes (JSON Pack)',
    packNotesCount: '{count} notes',
    packExportDesc:
      'Share your personal matchup notes on Reddit or Discord as a lightweight UTF-8 JSON pack.',
    labelPackName: 'Pack Name',
    defaultPackName: 'My LanePin Pack',
    labelPackAuthor: 'Author',
    placeholderPackAuthor: 'Your handle',
    btnDownloadJson: 'Download .json',
    btnCopyJson: 'Copy JSON',
    packImportTitle: 'Import JSON Pack',
    packImportDesc:
      'Load a friend’s LanePin JSON pack and merge it into your local matchup notes.',
    labelLoadJsonFile: 'Load from .json File',
    labelPasteJson: 'Or Paste JSON Pack',
    btnImportMerge: 'Import & Merge Notes',

    settingsModeTitle: 'Overlay Display Mode & Hotkeys',
    labelOverlayMode: 'Overlay Mode',
    btnModePin: 'Pin Mode (Always Pinned)',
    btnModePeek: 'Peek Mode (2s Glance)',
    modePinDesc: 'Stays pinned in-game, ultra-minimal and click-through.',
    modePeekDesc: 'Hidden by default. Press your Peek hotkey to glance at your notes.',
    labelPeekDuration: 'Peek Auto-Hide Duration',
    peekOpt2000: '2.0 seconds',
    peekOpt2500: '2.5 seconds (Recommended)',
    peekOpt3500: '3.5 seconds',
    peekOptManual: 'Manual toggle only (press hotkey again to hide)',
    labelOpacity: 'Background Opacity ({percent}%)',
    labelPeekHotkey: 'Peek / Toggle Hotkey',
    labelLockHotkey: 'Lock / Move Hotkey',
    btnApplySettings: 'Apply Settings',
    btnShowOverlay: 'Show Overlay',
    btnHideOverlay: 'Hide Overlay',
    btnUnlockToMove: 'Unlock to Move',
    btnLockAndSave: 'Lock & Save Position',
    savedBoundsLabel: 'Saved overlay bounds: ({x}, {y}) · {width}×{height}px',

    demoCardTitle: 'Demo Mode (Test Without Launching LoL)',
    badgeOneClickTest: '1-Click Test',
    demoCardDesc:
      'Simulate an active League of Legends match to test overlay transparency, Pin/Peek hotkeys, click-through lock, enemy lane swap, and the 3-second post-game popup.',
    labelDemoMyChamp: 'Demo My Champion',
    labelDemoEnemyChamp: 'Demo Enemy Champion',
    btnStartDemoFull: 'Start Demo Match',
    btnEndDemoFull: 'End Demo (Trigger 1-Line Popup)',

    complianceTitle: 'Riot Games Compliance & Display Guide',
    complianceBorderlessTitle: 'Borderless Recommended:',
    complianceBorderlessBody:
      'Set LoL Video Mode to Borderless (or put the overlay on your 2nd monitor).',
    complianceZeroHookTitle: 'Zero Injection:',
    complianceZeroHookBody:
      'Uses OS-level transparent window only (no DirectX/OpenGL hooks, no memory reading, 0 FPS drop).',
    complianceApiTitle: 'Official Read-Only Local API:',
    complianceApiBody:
      'Polls only https://127.0.0.1:2999/liveclientdata/allgamedata. No LCU API, no cloud API key.',
    complianceFairPlayTitle: 'Fair Play:',
    complianceFairPlayBody:
      'No enemy ult/summoner timers, no dynamic in-game coaching. Pure static personal notes & user-imported sheets.',

    overlayDragHint: 'Drag to move · Press {shortcut} to Lock',
    overlayBtnLock: 'Lock',
    overlayBadgeDemo: 'DEMO',
    overlayModePin: 'PIN',
    overlayModePeek: 'PEEK',
    overlayLabelLv1_3: 'Lv1–3',
    overlayLabelThreat: 'Threat',
    overlayLabelWin: 'Win',
    overlayNoPersonalNote: 'No personal note for {my} vs {enemy} yet.',
    overlayRefPrefix: 'REF:',

    postgameBadgeDemo: 'Demo Post-Game',
    postgameBadgeLive: '3s Quick Note',
    postgamePrompt: 'vs {enemy}: One line you won’t forget next time?',
    postgamePlaceholder: 'e.g. Hold empowered W for Sett shield / Respect Lv1...',
    postgameFooterHint: 'Enter to save to top · Esc to skip',
    postgameBtnSkip: 'Skip (Esc)',
    postgameBtnSave: 'Save',
    postgameBtnSaving: 'Saving...',

    toastLoadFailed: 'Failed to load data: {error}',
    toastNeedBothChamps: 'Please select both My Champion and Enemy Champion.',
    toastNoteSaved: 'Saved note ({my} vs {enemy})',
    toastNoteDeleted: 'Deleted note ({my} vs {enemy})',
    toastQuickNoteAdded: 'Added quick note to top',
    toastSwitchedOpponent: 'Switched lane opponent to {enemy}',
    toastDemoStarted: 'Demo Match started ({my} vs {enemy})',
    toastDemoEnded: 'Demo ended — Quick Note popup opened for vs {enemy}',
    toastPopupOpened: 'Opened Quick Note popup for {my} vs {enemy}',
    toastOverlayLocked: 'Overlay locked (click-through ON)',
    toastOverlayUnlocked: 'Overlay unlocked — drag to reposition',
    toastOverlayPeeked: 'Toggled overlay peek',
    toastOverlayShown: 'Overlay shown',
    toastOverlayHidden: 'Overlay hidden',
    toastCsvFetched: 'Fetched public CSV successfully',
    toastSheetImported: 'Imported {count} matchups from "{name}"',
    toastSheetRemoved: 'Removed imported sheet',
    toastExportEmpty: 'Save at least one matchup note before exporting.',
    toastExportDownloaded: 'Exported {count} notes as JSON pack',
    toastExportCopied: 'Copied {count} notes JSON to clipboard',
    toastPackImported: 'Imported {count} notes from "{name}"',
    toastSettingsSaved: 'Overlay settings saved',
    toastLanguageChanged: 'Switched language to English',
    errCsvNeedRows: 'CSV must contain a header row and at least one matchup row.',
    errCsvFetchBeforeSave: 'Fetch or parse CSV data before saving.',
    errCsvNoValidRows: 'No valid matchup rows found with the selected column mapping.',
    errDesktopOnlyFetch:
      'Remote CSV fetch runs via Rust TLS backend inside LanePin desktop app. Paste CSV directly when previewing in browser.',
    errInvalidUrl: 'Invalid URL format.',
    errHttpsOnly: 'Only HTTPS URLs are allowed for public sheet imports.',
    errNoLocalhost: 'Localhost URLs are not allowed for external sheet imports.',
    errInvalidJson: 'Invalid JSON syntax.',
    errMissingNotesArray: 'JSON pack must contain a "notes" array.',
    errNoValidNotesInPack: 'No valid matchup notes found in JSON pack.',
  },
};

export type MessageKey = keyof Messages;

export function getMessages(lang: Language): Messages {
  return MESSAGES[lang];
}

export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    vars[key] !== undefined ? String(vars[key]) : `{${key}}`,
  );
}

/**
 * Translates known parser/validation errors into the active UI language.
 */
export function localizeKnownError(err: unknown, lang: Language): string {
  const m = MESSAGES[lang];
  const raw = err instanceof Error ? err.message : String(err);
  if (/Invalid URL format/i.test(raw)) return m.errInvalidUrl;
  if (/Only HTTPS URLs/i.test(raw)) return m.errHttpsOnly;
  if (/Localhost URLs/i.test(raw)) return m.errNoLocalhost;
  if (/Remote CSV fetch runs via Rust/i.test(raw)) return m.errDesktopOnlyFetch;
  if (/Invalid JSON syntax/i.test(raw)) return m.errInvalidJson;
  if (/must contain a "notes" array/i.test(raw)) return m.errMissingNotesArray;
  if (/No valid matchup notes found/i.test(raw)) return m.errNoValidNotesInPack;
  return raw;
}

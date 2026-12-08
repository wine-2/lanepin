import type { Language, MemoScope } from '../types';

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
  // Navigation & Status
  statusIdle: string;
  statusChampSelect: string;
  statusDemo: string;
  statusInGame: string;
  btnDemoStart: string;
  btnDemoEnd: string;
  btnUnlockOverlay: string;
  btnLockOverlay: string;
  btnOverlayShow: string;
  btnOverlayHide: string;
  btnOverlayQuickEdit: string;
  btnOverlayQuickLock: string;
  btnOpenGuide: string;
  langJaLabel: string;
  langEnLabel: string;
  langSwitchAria: string;

  // Tabs
  tabMatchups: string;
  tabSheets: string;
  tabPack: string;
  tabSettings: string;

  // Enemy Selector Strip (Champ Select / In Game / Demo)
  badgeChampSelectEnemies: string;
  badgeDemoEnemies: string;
  badgeLiveEnemies: string;

  // Matchups Sidebar
  savedNotesTitle: string;
  sidebarCategoryTitle: string;
  sidebarNavMatchup: string;
  sidebarNavEnemy: string;
  sidebarNavSelf: string;
  btnNewMemo: string;
  btnClearFields: string;
  searchNotesPlaceholder: string;
  emptyNotesHint: string;
  emptyNoteSub: string;
  sidebarFilterAll: string;
  sidebarFilterSelf: string;
  sidebarFilterEnemy: string;
  emptySelfNotesHint: string;
  emptyEnemyNotesHint: string;

  // 3-Slot Scope & Editor
  btnInsertTemplate: string;
  matchupBodyPlaceholder: string;
  selfMemoPlaceholder: string;
  enemyMemoPlaceholder: string;
  autosaveSaving: string;
  autosaveSaved: string;
  autosaveFailed: string;
  toastAutoSaveFailed: string;
  deleteConfirmPrompt: string;
  btnConfirmDelete: string;
  btnCancel: string;
  btnUndo: string;
  faceoffSelfLabel: string;
  faceoffEnemyLabel: string;
  slotChipMatchup: string;
  slotChipEnemy: string;
  slotChipSelf: string;
  slotLinkOpenScope: string;
  enemyTargetPickerLabel: string;
  relatedMatchupsTitle: string;
  relatedMatchupsEmpty: string;
  btnCreateMatchupFromChamp: string;
  welcomeEmptyTitle: string;
  welcomeEmptyMatchupDesc: string;
  welcomeEmptyEnemyDesc: string;
  welcomeEmptySelfDesc: string;
  welcomeBorderlessTip: string;
  btnStartWriting: string;
  matchupPickBothHint: string;

  // Champion Picker
  myChampionLabel: string;
  enemyChampionLabel: string;
  swapChampionsTitle: string;
  pickerPlaceholder: string;
  pickerSearchPlaceholder: string;
  pickerEmpty: string;
  pickerClear: string;

  // Matchup Memo Actions
  matchupMemoTitle: string;
  btnDelete: string;
  btnSaveNote: string;

  // Post-Game Quick Notes
  quickNotesTitle: string;
  btnTestPopup: string;
  quickNotePlaceholder: string;
  btnAddQuickNote: string;
  badgeNewest: string;
  emptyQuickNotesHint: string;

  // Sheet References
  sheetRefTitle: string;
  emptySheetRefHint: string;
  sheetMetaBy: string;
  sheetMetaPatch: string;
  sheetMetaSource: string;

  // Public Sheets Tab
  sheetImportTitle: string;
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
  sheetTabUrl: string;
  sheetTabCsv: string;
  sheetPreviewTitle: string;
  sheetPreviewColTarget: string;
  sheetPreviewColEnemy: string;
  sheetPreviewColDiff: string;
  sheetPreviewColNotes: string;
  sheetPreviewAllChamps: string;
  importedSheetsTitle: string;
  emptyImportedSheets: string;
  matchupCountSuffix: string;
  btnRemove: string;
  defaultSheetName: string;
  defaultSheetAuthor: string;
  defaultPatchUnknown: string;

  // JSON Pack Tab
  packExportTitle: string;
  packAllNotesCount: string;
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
  presetsSectionTitle: string;
  presetRecommendedTitle: string;
  presetMinimalTitle: string;
  presetStudyTitle: string;
  settingsModeTitle: string;
  labelOverlayMode: string;
  btnModePin: string;
  btnModePeek: string;
  modePinDesc: string;
  modePeekDesc: string;
  labelOverlayLayout: string;
  layoutCompactStack: string;
  layoutMatchupOnly: string;
  layoutAllStack: string;
  layoutTabs: string;
  labelFontSize: string;
  labelPeekDuration: string;
  peekOpt2000: string;
  peekOpt2500: string;
  peekOpt3500: string;
  peekOptManual: string;
  labelOpacity: string;
  shortcutsSectionTitle: string;
  shortcutPresetLabel: string;
  shortcutPresetStandard: string;
  shortcutPresetConflictAvoid: string;
  shortcutConflictHint: string;
  toastShortcutPresetApplied: string;
  labelPeekHotkey: string;
  labelLockHotkey: string;
  labelCycleScopeHotkey: string;
  btnChangeShortcut: string;
  btnClearShortcut: string;
  btnResetShortcuts: string;
  shortcutRecordingPrompt: string;
  shortcutRecordingPreparing: string;
  shortcutStatusActive: string;
  shortcutStatusDuplicate: string;
  shortcutStatusConflict: string;
  shortcutStatusUnset: string;
  shortcutWarnF12: string;
  shortcutWarnWinKey: string;
  shortcutWarnNeedModifier: string;
  shortcutWarnUnsupported: string;
  enableChampSelectLabel: string;
  clickThroughLockLabel: string;
  clickThroughLockHint: string;
  clickThroughLockHintUnset: string;
  clickThroughLockHintUnavailable: string;
  enableChampSelectHint: string;
  borderlessTitle: string;
  borderlessNote: string;
  settingsAutoSavedNotice: string;
  btnResetBounds: string;
  btnApplySettings: string;
  btnShowOverlay: string;
  btnHideOverlay: string;
  savedBoundsLabel: string;

  // Demo Section
  demoCardTitle: string;
  demoCardDesc: string;
  labelDemoMyChamp: string;
  labelDemoEnemyChamp: string;

  // About & Updates Section
  aboutCardTitle: string;
  aboutVersionLabel: string;
  btnCheckUpdates: string;
  updateDownloadHint: string;
  updateStoreAutoNotice: string;

  // Overlay Window
  overlayWaiting: string;
  overlayBtnDone: string;
  overlayBtnSave: string;
  overlayEditKeyHint: string;
  overlayEmptyQuickHint: string;
  overlayEmptyHint: string;
  overlayEmptyHintUnset: string;
  overlayRefPrefix: string;
  overlaySectionMatchup: string;
  overlaySectionSelf: string;
  overlaySectionEnemy: string;
  overlayCycleHint: string;
  overlayInlinePlaceholder: string;
  overlayScopeSelfShort: string;
  overlayScopeEnemyShort: string;
  overlayTemplateShort: string;
  overlayShortMatchup: string;
  overlayShortEnemy: string;
  overlayShortSelf: string;
  overlayBtnLock: string;
  overlayOpacityAria: string;
  overlayEscHint: string;

  // Post-Game Quick Note Window
  postgameTitle: string;
  postgamePrompt: string;
  postgamePlaceholder: string;
  postgameFooterHint: string;
  postgameBtnSkip: string;
  postgameBtnSave: string;
  postgameBtnSaving: string;

  // Onboarding Guide Modal (Single Card, 3 Lines)
  tutorialDialogAria: string;
  tutorialTitle: string;
  tutorialStep1Label: string;
  tutorialStep1Text: string;
  tutorialStep2Label: string;
  tutorialStep2Text: string;
  tutorialStep3Label: string;
  tutorialStep3Text: string;
  tutorialBtnDemo: string;
  tutorialBtnStart: string;
  tutorialBtnCloseAria: string;

  // Error Boundary
  errorTitle: string;
  errorDescription: string;
  errorReload: string;

  // Toasts & Validation Errors
  toastLoadFailed: string;
  toastNeedBothChamps: string;
  toastNoteSaved: string;
  toastNoteDeleted: string;
  toastNoteRestored: string;
  toastBoundsReset: string;
  toastSelfMemoSaved: string;
  toastSelfMemoDeleted: string;
  toastEnemyMemoSaved: string;
  toastEnemyMemoDeleted: string;
  toastPresetApplied: string;
  toastQuickNoteAdded: string;
  toastSwitchedOpponent: string;
  toastDemoStarted: string;
  toastDemoEnded: string;
  toastPopupOpened: string;
  toastOverlayLocked: string;
  toastOverlayUnlocked: string;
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
  toastShortcutUpdated: string;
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
    statusIdle: '待機中',
    statusChampSelect: 'ピック画面',
    statusDemo: 'デモ',
    statusInGame: '試合中',
    btnDemoStart: 'デモ表示',
    btnDemoEnd: 'デモ終了',
    btnUnlockOverlay: 'オーバーレイ編集',
    btnLockOverlay: '編集を終了',
    btnOverlayShow: 'オーバーレイ表示',
    btnOverlayHide: 'オーバーレイ非表示',
    btnOverlayQuickEdit: '編集モード',
    btnOverlayQuickLock: 'ロック閲覧',
    btnOpenGuide: '使い方',
    langJaLabel: '日本語',
    langEnLabel: 'EN',
    langSwitchAria: '表示言語',

    tabMatchups: 'メモ',
    tabSheets: '外部シート',
    tabPack: '共有',
    tabSettings: '設定',

    badgeChampSelectEnemies: 'ピック画面の敵',
    badgeDemoEnemies: 'デモの敵',
    badgeLiveEnemies: '試合中の敵',

    savedNotesTitle: '保存済みメモ',
    sidebarCategoryTitle: 'カテゴリ',
    sidebarNavMatchup: 'マッチアップ',
    sidebarNavEnemy: '敵対策',
    sidebarNavSelf: '自分チャンプ',
    btnNewMemo: '+ 新規',
    btnClearFields: 'クリア',
    searchNotesPlaceholder: 'チャンプ名・メモを横断検索',
    emptyNotesHint: 'メモはまだありません。「+ 新規」から作成できます。',
    emptyNoteSub: '未記入',
    sidebarFilterAll: '対面',
    sidebarFilterSelf: '自分',
    sidebarFilterEnemy: '敵対策',
    emptySelfNotesHint: '自分チャンプの共通メモはまだありません。',
    emptyEnemyNotesHint: '敵対策の共通メモはまだありません。',

    btnInsertTemplate: 'テンプレ挿入',
    matchupBodyPlaceholder: 'Lv1〜3の動き、注意スキル、勝ち筋など',
    selfMemoPlaceholder: 'リソース管理・コンボ・パワースパイクなど',
    enemyMemoPlaceholder: '注意スキル・立ち回り・アイテム対策など',
    autosaveSaving: '保存中…',
    autosaveSaved: '自動保存済み',
    autosaveFailed: '保存失敗',
    toastAutoSaveFailed: 'メモの保存に失敗しました: {error}',
    deleteConfirmPrompt: '削除しますか？',
    btnConfirmDelete: '削除する',
    btnCancel: 'キャンセル',
    btnUndo: '元に戻す',
    faceoffSelfLabel: '自分',
    faceoffEnemyLabel: '対面',
    slotChipMatchup: 'マッチアップ',
    slotChipEnemy: '敵対策・共通',
    slotChipSelf: '自分チャンプ・共通',
    slotLinkOpenScope: '一覧で開く',
    enemyTargetPickerLabel: '対策する敵チャンプ',
    relatedMatchupsTitle: '関連するマッチアップ',
    relatedMatchupsEmpty: 'このチャンプを含むマッチアップメモはまだありません。',
    btnCreateMatchupFromChamp: 'マッチアップを作成',
    welcomeEmptyTitle: '対面メモを書く',
    welcomeEmptyMatchupDesc:
      '上のピッカーから自分と相手を選ぶと、試合中に自動表示されるメモを書けます。',
    welcomeEmptyEnemyDesc:
      '上のピッカーから敵チャンプを選ぶと、共通対策メモを書けます。',
    welcomeEmptySelfDesc:
      '上のピッカーから自分のチャンプを選ぶと、共通メモを書けます。',
    welcomeBorderlessTip:
      'LoL 試合中にオーバーレイを表示するには、ゲームの画面モードをボーダーレスにしてください。',
    btnStartWriting: 'チャンプを選ぶ',
    matchupPickBothHint: '自分と相手のチャンプを両方選ぶとメモを書けます。',

    myChampionLabel: '自分のチャンプ',
    enemyChampionLabel: '相手のチャンプ',
    swapChampionsTitle: '自分と相手を入れ替え',
    pickerPlaceholder: 'チャンプを選択',
    pickerSearchPlaceholder: 'チャンプ名で検索',
    pickerEmpty: '一致するチャンプがありません',
    pickerClear: '指定を解除',

    matchupMemoTitle: '対面メモ',
    btnDelete: '削除',
    btnSaveNote: '保存',

    quickNotesTitle: '試合後の1行メモ',
    btnTestPopup: '入力画面を開く',
    quickNotePlaceholder: '次の試合に向けた1行メモ',
    btnAddQuickNote: '追加',
    badgeNewest: '最新',
    emptyQuickNotesHint: '試合終了時に1行メモを残せます。',

    sheetRefTitle: '外部シート参照',
    emptySheetRefHint: '{my} vs {enemy} に一致するシート行はありません。',
    sheetMetaBy: '作成者: {author}',
    sheetMetaPatch: 'パッチ {patch}',
    sheetMetaSource: '引用元: {url}',

    sheetImportTitle: '公開スプレッドシート読込',
    sheetImportDesc:
      '公開 Google スプレッドシートの共有 URL または CSV リンクから対面メモを取り込みます。',
    sheetUrlPlaceholder: 'https://docs.google.com/spreadsheets/d/.../edit#gid=0',
    btnFetching: '取得中...',
    btnFetchCsv: '読込',
    labelPasteCsv: 'CSV テキストを直接貼り付け',
    placeholderPasteCsv: '対面,難易度,対策メモ\nセト,互角,"強化Wをシールドまで温存"',
    btnParseCsv: 'CSV を解析',
    mappingTitle: '列の割り当て・{count}件',
    labelEnemyCol: '相手チャンプ列',
    labelNotesCol: '対策メモ列',
    labelDifficultyCol: '難易度列',
    labelMyChampCol: '自分チャンプ列',
    optionNone: 'なし',
    optionUseDefaultChamp: '下の対象チャンプを適用',
    optionUnnamedCol: '無題列',
    labelSheetTitle: 'シート名',
    placeholderSheetTitle: 'レネクトン対面シート',
    labelSheetAuthor: '作成者',
    placeholderSheetAuthor: '作成者名',
    labelPatch: 'パッチ',
    placeholderPatch: '15.10',
    labelDefaultOtpChamp: '対象チャンプ',
    placeholderDefaultOtpChamp: '全チャンプ共通',
    btnSaveSheet: 'シートを保存',
    sheetTabUrl: 'Google シート URL',
    sheetTabCsv: 'CSV 貼り付け',
    sheetPreviewTitle: '取り込みプレビュー・先頭{count}件',
    sheetPreviewColTarget: '対象チャンプ',
    sheetPreviewColEnemy: '相手チャンプ',
    sheetPreviewColDiff: '難易度',
    sheetPreviewColNotes: '対策メモ',
    sheetPreviewAllChamps: '共通',
    importedSheetsTitle: '取り込み済みシート',
    emptyImportedSheets: '取り込み済みの外部シートはありません。',
    matchupCountSuffix: '{count}件',
    btnRemove: '削除',
    defaultSheetName: '公開対面シート',
    defaultSheetAuthor: '不明',
    defaultPatchUnknown: '不明',

    packExportTitle: 'メモを書き出す',
    packAllNotesCount: '対面 {matchup}・自分 {self}・敵対策 {enemy}',
    packExportDesc: '対面メモとチャンプ共通メモを JSON ファイルで書き出します。',
    labelPackName: 'パック名',
    defaultPackName: 'LanePin メモパック',
    labelPackAuthor: '作成者名',
    placeholderPackAuthor: '名前',
    btnDownloadJson: 'JSON を保存',
    btnCopyJson: 'JSON をコピー',
    packImportTitle: 'メモを取り込む',
    packImportDesc: 'JSON パックを読み込んで既存のメモに追加します。',
    labelLoadJsonFile: 'JSON ファイルを選択',
    labelPasteJson: 'JSON テキストを貼り付け',
    btnImportMerge: '取り込み',

    presetsSectionTitle: '表示プリセット',
    presetRecommendedTitle: '標準',
    presetMinimalTitle: '最小',
    presetStudyTitle: '詳細',
    settingsModeTitle: 'オーバーレイ設定',
    labelOverlayMode: '表示方式',
    btnModePin: '常時表示',
    btnModePeek: 'キー押下時のみ表示',
    modePinDesc: '試合中はオーバーレイを最前面に表示します。',
    modePeekDesc: '普段は非表示にし、ショートカットキーで一時表示します。',
    labelOverlayLayout: 'クリック透過中の表示内容',
    layoutCompactStack: '標準・3枠コンパクト',
    layoutMatchupOnly: '対面のみ',
    layoutAllStack: 'すべて表示',
    layoutTabs: 'タブ切替',
    labelFontSize: '文字サイズ {size}px',
    labelPeekDuration: '一時表示の時間',
    peekOpt2000: '2.0 秒',
    peekOpt2500: '2.5 秒',
    peekOpt3500: '3.5 秒',
    peekOptManual: '手動で閉じる',
    labelOpacity: '背景の不透明度 {percent}%',
    shortcutsSectionTitle: 'ショートカット',
    shortcutPresetLabel: 'キーセット切替',
    shortcutPresetStandard: '標準: Ctrl+Shift+1 / 2 / 3',
    shortcutPresetConflictAvoid: '競合回避: Ctrl+Alt+1 / 2 / 3',
    shortcutConflictHint:
      'プラクティスツールや他ソフトとキーが被る場合は「競合回避」へ切替、または各行のキー変更から変更できます。',
    toastShortcutPresetApplied: 'ショートカットを「{name}」に切り替えました',
    labelPeekHotkey: 'オーバーレイ表示切替',
    labelLockHotkey: 'オーバーレイ移動・編集',
    labelCycleScopeHotkey: 'メモ枠切替',
    btnChangeShortcut: 'キー変更',
    btnClearShortcut: '解除',
    btnResetShortcuts: '初期値に戻す',
    shortcutRecordingPrompt: 'キーを入力・Escで取消',
    shortcutRecordingPreparing: 'キー入力を準備中…',
    shortcutStatusActive: '有効',
    shortcutStatusDuplicate: '他のショートカットと重複しています',
    shortcutStatusConflict: '他アプリと競合中',
    shortcutStatusUnset: '未設定',
    shortcutWarnF12: 'F12 は Windows で予約されているため単独では割り当てできません。',
    shortcutWarnWinKey: 'Windows キーを含む組み合わせは割り当てできません。',
    shortcutWarnNeedModifier: '文字や数字キーは Ctrl・Alt・Shift と組み合わせてください。',
    shortcutWarnUnsupported: 'このキーはショートカットに割り当てできません。',
    enableChampSelectLabel: 'ピック画面の自動読み取り',
    clickThroughLockLabel: 'クリック透過ロック（試合中の誤クリック防止）',
    clickThroughLockHint: '{shortcut} で一時的に移動・編集できます。',
    clickThroughLockHintUnset: '下の「オーバーレイ移動・編集」でショートカットを設定すると一時的に移動・編集できます。',
    clickThroughLockHintUnavailable: '「オーバーレイ移動・編集」のショートカット {shortcut} が無効のため、下のショートカット設定を確認してください。',
    enableChampSelectHint: 'LoL クライアントのピック画面から自分と敵のチャンプを読み取ります。',
    borderlessTitle: '表示の前提条件',
    borderlessNote:
      'LoL の画面モードがボーダーレスまたはウィンドウのときにオーバーレイが表示されます。排他フルスクリーンでは最前面に出ません。',
    settingsAutoSavedNotice: '設定は変更と同時に自動保存されます',
    btnResetBounds: '位置・サイズをリセット',
    btnApplySettings: '設定を保存',
    btnShowOverlay: '表示',
    btnHideOverlay: '非表示',
    savedBoundsLabel: '位置 {x}, {y} / サイズ {width}×{height}px',

    demoCardTitle: 'デモ表示',
    demoCardDesc: 'LoL を起動せずにオーバーレイと試合後メモの動作を確認します。',
    labelDemoMyChamp: '自分のチャンプ',
    labelDemoEnemyChamp: '相手のチャンプ',

    aboutCardTitle: 'このアプリについて',
    aboutVersionLabel: 'バージョン',
    btnCheckUpdates: '最新版を確認',
    updateDownloadHint:
      'ダウンロードページを開きます。上書きインストールしてもメモはそのまま引き継がれます。',
    updateStoreAutoNotice: 'アップデートは Microsoft Store から自動で配信されます。',

    overlayWaiting: '試合待機中',
    overlayBtnDone: '完了',
    overlayBtnSave: '保存',
    overlayEditKeyHint: '{shortcut} 編集',
    overlayEmptyQuickHint: 'メモ未登録・{shortcut} で追記',
    overlayEmptyHint: 'メモ未登録・{shortcut} で追記',
    overlayEmptyHintUnset: 'メモ未登録・設定で編集キーを割り当て',
    overlayRefPrefix: '参照:',
    overlaySectionMatchup: 'このマッチアップ',
    overlaySectionSelf: '{champ}（自分）',
    overlaySectionEnemy: '{champ}対策',
    overlayCycleHint: '{shortcut} 切替',
    overlayInlinePlaceholder: 'メモを入力',
    overlayScopeSelfShort: '自分のチャンプ',
    overlayScopeEnemyShort: '相手チャンプ対策',
    overlayTemplateShort: 'テンプレ',
    overlayShortMatchup: '対面',
    overlayShortEnemy: '敵対策',
    overlayShortSelf: '自分',
    overlayBtnLock: 'ロック',
    overlayOpacityAria: '背景の不透明度',
    overlayEscHint: 'Esc で閲覧へ',

    postgameTitle: '試合後メモ',
    postgamePrompt: 'vs {enemy} のメモ',
    postgamePlaceholder: '次の試合に残す1行メモ',
    postgameFooterHint: 'Enter で保存・Esc で閉じる',
    postgameBtnSkip: '閉じる',
    postgameBtnSave: '保存',
    postgameBtnSaving: '保存中...',

    tutorialDialogAria: 'LanePin の使い方',
    tutorialTitle: 'LanePin の使い方',
    tutorialStep1Label: 'メモを書く',
    tutorialStep1Text: '左でチャンプを選んで書くだけで自動保存',
    tutorialStep2Label: 'LoL を「ボーダレス」にする',
    tutorialStep2Text: 'ビデオ設定をボーダレスにすると試合中に出ます',
    tutorialStep3Label: '試合が始まると自動表示',
    tutorialStep3Text: '{lock} で移動・その場編集、{peek} でON/OFF',
    tutorialBtnDemo: 'デモで試す',
    tutorialBtnStart: 'はじめる',
    tutorialBtnCloseAria: '使い方を閉じる',

    errorTitle: '画面の表示中にエラーが発生しました',
    errorDescription: 'エラー内容は lanepin.log に記録されます。',
    errorReload: '再読み込み',

    toastLoadFailed: 'データの読み込みに失敗しました: {error}',
    toastNeedBothChamps: '自分と相手のチャンプを選択してください。',
    toastNoteSaved: '{my} vs {enemy} を保存しました',
    toastNoteDeleted: '{my} vs {enemy} を削除しました',
    toastNoteRestored: 'メモを元に戻しました',
    toastBoundsReset: 'オーバーレイの位置とサイズを初期化しました',
    toastSelfMemoSaved: '{champ} の共通メモを保存しました',
    toastSelfMemoDeleted: '{champ} の共通メモを削除しました',
    toastEnemyMemoSaved: 'vs {champ} の対策メモを保存しました',
    toastEnemyMemoDeleted: 'vs {champ} の対策メモを削除しました',
    toastPresetApplied: 'プリセットを「{name}」に変更しました',
    toastQuickNoteAdded: '1行メモを追加しました',
    toastSwitchedOpponent: '対面を {enemy} に切り替えました',
    toastDemoStarted: 'デモを開始しました',
    toastDemoEnded: 'デモを終了しました',
    toastPopupOpened: '試合後メモを開きました',
    toastOverlayLocked: 'オーバーレイを固定しました',
    toastOverlayUnlocked: 'オーバーレイを編集モードにしました',
    toastOverlayShown: 'オーバーレイを表示しました',
    toastOverlayHidden: 'オーバーレイを非表示にしました',
    toastCsvFetched: 'CSV を読み込みました',
    toastSheetImported: '「{name}」から {count} 件を取り込みました',
    toastSheetRemoved: 'シートを削除しました',
    toastExportEmpty: '書き出すメモがありません。',
    toastExportDownloaded: '{count} 件のメモを保存しました',
    toastExportCopied: '{count} 件のメモをコピーしました',
    toastPackImported: '「{name}」から {count} 件を取り込みました',
    toastSettingsSaved: '設定を保存しました',
    toastShortcutUpdated: 'ショートカットを更新しました',
    toastLanguageChanged: '言語を日本語に変更しました',
    errCsvNeedRows: 'CSV にはヘッダー行と1行以上のデータが必要です。',
    errCsvFetchBeforeSave: '先に CSV を読み込むか解析してください。',
    errCsvNoValidRows: '有効な対面データが見つかりませんでした。',
    errDesktopOnlyFetch: 'URL からの取得はデスクトップ版で動作します。',
    errInvalidUrl: 'URL の形式が正しくありません。',
    errHttpsOnly: 'HTTPS の URL のみ読み込めます。',
    errNoLocalhost: 'ローカルアドレスは読み込めません。',
    errInvalidJson: 'JSON の形式が正しくありません。',
    errMissingNotesArray: 'JSON に notes 配列が見つかりません。',
    errNoValidNotesInPack: '有効なメモが見つかりませんでした。',
  },

  en: {
    statusIdle: 'Idle',
    statusChampSelect: 'Champ Select',
    statusDemo: 'Demo',
    statusInGame: 'In Game',
    btnDemoStart: 'Demo',
    btnDemoEnd: 'End Demo',
    btnUnlockOverlay: 'Edit Overlay',
    btnLockOverlay: 'Done Editing',
    btnOverlayShow: 'Show Overlay',
    btnOverlayHide: 'Hide Overlay',
    btnOverlayQuickEdit: 'Edit Mode',
    btnOverlayQuickLock: 'Lock View',
    btnOpenGuide: 'Guide',
    langJaLabel: '日本語',
    langEnLabel: 'EN',
    langSwitchAria: 'Language',

    tabMatchups: 'Notes',
    tabSheets: 'Sheets',
    tabPack: 'Share',
    tabSettings: 'Settings',

    badgeChampSelectEnemies: 'Champ Select',
    badgeDemoEnemies: 'Demo Enemies',
    badgeLiveEnemies: 'Enemies',

    savedNotesTitle: 'Saved Notes',
    sidebarCategoryTitle: 'Categories',
    sidebarNavMatchup: 'Matchups',
    sidebarNavEnemy: 'Enemy Counter',
    sidebarNavSelf: 'My Champion',
    btnNewMemo: '+ New',
    btnClearFields: 'Clear',
    searchNotesPlaceholder: 'Search all champions or notes',
    emptyNotesHint: 'No notes yet. Click "+ New" to start writing.',
    emptyNoteSub: 'Empty',
    sidebarFilterAll: 'Matchup',
    sidebarFilterSelf: 'Self',
    sidebarFilterEnemy: 'Enemy',
    emptySelfNotesHint: 'No self champion notes yet.',
    emptyEnemyNotesHint: 'No enemy counter notes yet.',

    btnInsertTemplate: 'Insert Template',
    matchupBodyPlaceholder: 'Lv1-3 plan, key threat, win condition',
    selfMemoPlaceholder: 'Resource management, combos, power spikes',
    enemyMemoPlaceholder: 'Key threats, spacing, itemization',
    autosaveSaving: 'Saving…',
    autosaveSaved: 'Auto-saved',
    autosaveFailed: 'Save failed',
    toastAutoSaveFailed: 'Failed to save note: {error}',
    deleteConfirmPrompt: 'Delete this note?',
    btnConfirmDelete: 'Delete',
    btnCancel: 'Cancel',
    btnUndo: 'Undo',
    faceoffSelfLabel: 'Self',
    faceoffEnemyLabel: 'Enemy',
    slotChipMatchup: 'Matchup',
    slotChipEnemy: 'Enemy Counter',
    slotChipSelf: 'Self Champion',
    slotLinkOpenScope: 'Open list',
    enemyTargetPickerLabel: 'Enemy Champion',
    relatedMatchupsTitle: 'Related Matchups',
    relatedMatchupsEmpty: 'No matchup notes include this champion yet.',
    btnCreateMatchupFromChamp: 'Create Matchup',
    welcomeEmptyTitle: 'Write a matchup note',
    welcomeEmptyMatchupDesc:
      'Pick your champion and opponent above to write notes that show during matches.',
    welcomeEmptyEnemyDesc:
      'Pick an enemy champion above to write counter notes.',
    welcomeEmptySelfDesc:
      'Pick your champion above to write champion notes.',
    welcomeBorderlessTip:
      'Set LoL Video Mode to Borderless so the overlay appears above the game.',
    btnStartWriting: 'Pick Champion',
    matchupPickBothHint: 'Pick both champions above to start writing notes.',

    myChampionLabel: 'My Champion',
    enemyChampionLabel: 'Enemy Champion',
    swapChampionsTitle: 'Swap champions',
    pickerPlaceholder: 'Select champion',
    pickerSearchPlaceholder: 'Search champion',
    pickerEmpty: 'No matching champion',
    pickerClear: 'Clear selection',

    matchupMemoTitle: 'Matchup Note',
    btnDelete: 'Delete',
    btnSaveNote: 'Save',

    quickNotesTitle: 'Post-Game Notes',
    btnTestPopup: 'Open Popup',
    quickNotePlaceholder: 'One-line reminder for next game',
    btnAddQuickNote: 'Add',
    badgeNewest: 'Latest',
    emptyQuickNotesHint: 'Add a quick note after a match ends.',

    sheetRefTitle: 'Sheet Reference',
    emptySheetRefHint: 'No sheet rows match {my} vs {enemy}.',
    sheetMetaBy: 'By {author}',
    sheetMetaPatch: 'Patch {patch}',
    sheetMetaSource: 'Source: {url}',

    sheetImportTitle: 'Import Public Sheet',
    sheetImportDesc: 'Import matchup references from a public Google Sheets URL or CSV link.',
    sheetUrlPlaceholder: 'https://docs.google.com/spreadsheets/d/.../edit#gid=0',
    btnFetching: 'Fetching...',
    btnFetchCsv: 'Fetch',
    labelPasteCsv: 'Paste CSV text',
    placeholderPasteCsv: 'Champion,Difficulty,Notes\nSett,Even,"Save empowered W for shield"',
    btnParseCsv: 'Parse CSV',
    mappingTitle: 'Column Mapping, {count} rows',
    labelEnemyCol: 'Enemy Champion Column',
    labelNotesCol: 'Notes Column',
    labelDifficultyCol: 'Difficulty Column',
    labelMyChampCol: 'My Champion Column',
    optionNone: 'None',
    optionUseDefaultChamp: 'Use target champion below',
    optionUnnamedCol: 'Unnamed',
    labelSheetTitle: 'Sheet Name',
    placeholderSheetTitle: 'Renekton Matchup Sheet',
    labelSheetAuthor: 'Author',
    placeholderSheetAuthor: 'Author name',
    labelPatch: 'Patch',
    placeholderPatch: '15.10',
    labelDefaultOtpChamp: 'Target Champion',
    placeholderDefaultOtpChamp: 'All champions',
    btnSaveSheet: 'Save Sheet',
    sheetTabUrl: 'Google Sheet URL',
    sheetTabCsv: 'Paste CSV',
    sheetPreviewTitle: 'Import Preview, first {count} rows',
    sheetPreviewColTarget: 'Target',
    sheetPreviewColEnemy: 'Enemy',
    sheetPreviewColDiff: 'Difficulty',
    sheetPreviewColNotes: 'Notes',
    sheetPreviewAllChamps: 'Any',
    importedSheetsTitle: 'Imported Sheets',
    emptyImportedSheets: 'No sheets imported yet.',
    matchupCountSuffix: '{count} rows',
    btnRemove: 'Remove',
    defaultSheetName: 'Public Matchup Sheet',
    defaultSheetAuthor: 'Unknown',
    defaultPatchUnknown: 'Unknown',

    packExportTitle: 'Export Notes',
    packAllNotesCount: '{matchup} matchup, {self} self, {enemy} enemy',
    packExportDesc: 'Export your matchup and champion notes as a JSON file.',
    labelPackName: 'Pack Name',
    defaultPackName: 'LanePin Note Pack',
    labelPackAuthor: 'Author',
    placeholderPackAuthor: 'Name',
    btnDownloadJson: 'Save JSON',
    btnCopyJson: 'Copy JSON',
    packImportTitle: 'Import Notes',
    packImportDesc: 'Load a JSON pack and merge it into your local notes.',
    labelLoadJsonFile: 'Choose JSON file',
    labelPasteJson: 'Paste JSON text',
    btnImportMerge: 'Import',

    presetsSectionTitle: 'Display Preset',
    presetRecommendedTitle: 'Standard',
    presetMinimalTitle: 'Minimal',
    presetStudyTitle: 'Detailed',
    settingsModeTitle: 'Overlay Settings',
    labelOverlayMode: 'Display Mode',
    btnModePin: 'Always On',
    btnModePeek: 'Show on Keypress',
    modePinDesc: 'Keeps the overlay visible above the game.',
    modePeekDesc: 'Hidden by default and shown briefly when you press the shortcut.',
    labelOverlayLayout: 'Click-through Layout',
    layoutCompactStack: 'Standard 3-Slot Compact',
    layoutMatchupOnly: 'Matchup Only',
    layoutAllStack: 'Show All',
    layoutTabs: 'Tabs',
    labelFontSize: 'Font Size {size}px',
    labelPeekDuration: 'Auto-Hide Delay',
    peekOpt2000: '2.0 seconds',
    peekOpt2500: '2.5 seconds',
    peekOpt3500: '3.5 seconds',
    peekOptManual: 'Manual toggle',
    labelOpacity: 'Background Opacity {percent}%',
    shortcutsSectionTitle: 'Shortcuts',
    shortcutPresetLabel: 'Key Preset',
    shortcutPresetStandard: 'Standard: Ctrl+Shift+1 / 2 / 3',
    shortcutPresetConflictAvoid: 'Avoid Conflicts: Ctrl+Alt+1 / 2 / 3',
    shortcutConflictHint:
      'If keys overlap with Practice Tool or another app, switch to Avoid Conflicts or click Change on any row.',
    toastShortcutPresetApplied: 'Switched shortcuts to "{name}"',
    labelPeekHotkey: 'Toggle Overlay',
    labelLockHotkey: 'Move & Edit Overlay',
    labelCycleScopeHotkey: 'Switch Note Scope',
    btnChangeShortcut: 'Change',
    btnClearShortcut: 'Clear',
    btnResetShortcuts: 'Restore defaults',
    shortcutRecordingPrompt: 'Press a key, Esc to cancel',
    shortcutRecordingPreparing: 'Preparing key capture…',
    shortcutStatusActive: 'Active',
    shortcutStatusDuplicate: 'Duplicate with another shortcut',
    shortcutStatusConflict: 'Conflict with another app',
    shortcutStatusUnset: 'Not set',
    shortcutWarnF12: 'F12 is reserved by Windows and cannot be assigned alone.',
    shortcutWarnWinKey: 'Shortcuts with the Windows key are not supported.',
    shortcutWarnNeedModifier: 'Combine letter or number keys with Ctrl, Alt, or Shift.',
    shortcutWarnUnsupported: 'This key cannot be assigned as a shortcut.',
    enableChampSelectLabel: 'Champ Select auto-detection',
    clickThroughLockLabel: 'Click-through lock (prevent accidental clicks in game)',
    clickThroughLockHint: 'Press {shortcut} to move or edit temporarily.',
    clickThroughLockHintUnset: 'Assign a key under Move & Edit Overlay below to move or edit temporarily.',
    clickThroughLockHintUnavailable: 'Move & Edit Overlay shortcut {shortcut} is inactive. Check the shortcut settings below.',
    enableChampSelectHint: 'Reads your pick and visible enemy picks from the LoL client.',
    borderlessTitle: 'Display Requirement',
    borderlessNote:
      'Overlay displays when LoL Video Mode is set to Borderless or Windowed. Exclusive Fullscreen hides overlays.',
    settingsAutoSavedNotice: 'Settings save automatically',
    btnResetBounds: 'Reset Position & Size',
    btnApplySettings: 'Save Settings',
    btnShowOverlay: 'Show',
    btnHideOverlay: 'Hide',
    savedBoundsLabel: 'Position {x}, {y} / Size {width}×{height}px',

    demoCardTitle: 'Demo',
    demoCardDesc: 'Preview the overlay and post-game popup without launching LoL.',
    labelDemoMyChamp: 'My Champion',
    labelDemoEnemyChamp: 'Enemy Champion',

    aboutCardTitle: 'About',
    aboutVersionLabel: 'Version',
    btnCheckUpdates: 'Check for Updates',
    updateDownloadHint:
      'Opens the download page. Your saved notes stay intact when installing an update.',
    updateStoreAutoNotice: 'Updates are delivered automatically through Microsoft Store.',

    overlayWaiting: 'Waiting for match',
    overlayBtnDone: 'Done',
    overlayBtnSave: 'Save',
    overlayEditKeyHint: '{shortcut} Edit',
    overlayEmptyQuickHint: 'No notes yet - {shortcut} to add',
    overlayEmptyHint: 'No notes yet - {shortcut} to add',
    overlayEmptyHintUnset: 'No notes yet - assign an edit key in Settings',
    overlayRefPrefix: 'Ref:',
    overlaySectionMatchup: 'This Matchup',
    overlaySectionSelf: '{champ} (Self)',
    overlaySectionEnemy: '{champ} Tips',
    overlayCycleHint: '{shortcut} Switch',
    overlayInlinePlaceholder: 'Write a note',
    overlayScopeSelfShort: 'Your Champion',
    overlayScopeEnemyShort: 'Enemy Champion Tips',
    overlayTemplateShort: 'Template',
    overlayShortMatchup: 'Matchup',
    overlayShortEnemy: 'Enemy',
    overlayShortSelf: 'Self',
    overlayBtnLock: 'Lock',
    overlayOpacityAria: 'Background opacity',
    overlayEscHint: 'Esc to view',

    postgameTitle: 'Post-Game Note',
    postgamePrompt: 'Note for vs {enemy}',
    postgamePlaceholder: 'One-line reminder for next game',
    postgameFooterHint: 'Enter to save, Esc to close',
    postgameBtnSkip: 'Close',
    postgameBtnSave: 'Save',
    postgameBtnSaving: 'Saving...',

    tutorialDialogAria: 'How to use LanePin',
    tutorialTitle: 'How to use LanePin',
    tutorialStep1Label: 'Write a note',
    tutorialStep1Text: 'Pick a champion on the left and type to auto-save',
    tutorialStep2Label: 'Set LoL to Borderless',
    tutorialStep2Text: 'Choose Borderless in LoL Video settings so notes show in game',
    tutorialStep3Label: 'Auto-shows in match',
    tutorialStep3Text: '{lock} to move or edit, {peek} to show or hide',
    tutorialBtnDemo: 'Try Demo',
    tutorialBtnStart: 'Get Started',
    tutorialBtnCloseAria: 'Close guide',

    errorTitle: 'Something went wrong',
    errorDescription: 'Error details have been written to lanepin.log.',
    errorReload: 'Reload',

    toastLoadFailed: 'Failed to load data: {error}',
    toastNeedBothChamps: 'Select both champions.',
    toastNoteSaved: 'Saved {my} vs {enemy}',
    toastNoteDeleted: 'Deleted {my} vs {enemy}',
    toastNoteRestored: 'Note restored',
    toastBoundsReset: 'Overlay position and size reset',
    toastSelfMemoSaved: 'Saved {champ} note',
    toastSelfMemoDeleted: 'Deleted {champ} note',
    toastEnemyMemoSaved: 'Saved vs {champ} note',
    toastEnemyMemoDeleted: 'Deleted vs {champ} note',
    toastPresetApplied: 'Applied "{name}" preset',
    toastQuickNoteAdded: 'Added quick note',
    toastSwitchedOpponent: 'Switched opponent to {enemy}',
    toastDemoStarted: 'Demo started',
    toastDemoEnded: 'Demo ended',
    toastPopupOpened: 'Opened post-game note',
    toastOverlayLocked: 'Overlay locked',
    toastOverlayUnlocked: 'Overlay edit mode enabled',
    toastOverlayShown: 'Overlay shown',
    toastOverlayHidden: 'Overlay hidden',
    toastCsvFetched: 'CSV loaded',
    toastSheetImported: 'Imported {count} rows from "{name}"',
    toastSheetRemoved: 'Sheet removed',
    toastExportEmpty: 'No notes to export.',
    toastExportDownloaded: 'Saved {count} notes',
    toastExportCopied: 'Copied {count} notes',
    toastPackImported: 'Imported {count} notes from "{name}"',
    toastSettingsSaved: 'Settings saved',
    toastShortcutUpdated: 'Shortcut updated',
    toastLanguageChanged: 'Language set to English',
    errCsvNeedRows: 'CSV must include a header row and at least one data row.',
    errCsvFetchBeforeSave: 'Fetch or parse CSV before saving.',
    errCsvNoValidRows: 'No valid rows found with the selected columns.',
    errDesktopOnlyFetch: 'Fetching from a URL requires the desktop app.',
    errInvalidUrl: 'Invalid URL format.',
    errHttpsOnly: 'Only HTTPS URLs are supported.',
    errNoLocalhost: 'Localhost URLs are not allowed.',
    errInvalidJson: 'Invalid JSON syntax.',
    errMissingNotesArray: 'JSON must contain a notes array.',
    errNoValidNotesInPack: 'No valid notes found in pack.',
  },
};

export type MessageKey = keyof Messages;

export function getMessages(lang: Language): Messages {
  return MESSAGES[lang];
}

export function getMemoScopeLabels(
  lang: Language,
  myChampion: string,
  enemyChampion: string,
): Record<MemoScope, string> {
  const m = getMessages(lang);
  return {
    matchup: enemyChampion
      ? [myChampion, 'vs', enemyChampion].filter(Boolean).join(' ')
      : m.overlaySectionMatchup,
    self: myChampion ? fmt(m.overlaySectionSelf, { champ: myChampion }) : m.overlayScopeSelfShort,
    enemy: enemyChampion ? fmt(m.overlaySectionEnemy, { champ: enemyChampion }) : m.overlayScopeEnemyShort,
  };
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

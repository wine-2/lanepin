// Mirrors LanePin core champion catalog (`src/lib/champions.ts`) and Rust normalization
// (`src-tauri/src/storage.rs`) so generated LanePinJsonPack entries match LanePin keys exactly.

export const CHAMPIONS = Object.freeze([
  { id: 'Aatrox', ja: 'エイトロックス', aliases: ['エイトロ', 'aatrox'] },
  { id: 'Ahri', ja: 'アーリ' },
  { id: 'Akali', ja: 'アカリ' },
  { id: 'Akshan', ja: 'アクシャン' },
  { id: 'Alistar', ja: 'アリスター' },
  { id: 'Ambessa', ja: 'アンベッサ' },
  { id: 'Amumu', ja: 'アムム' },
  { id: 'Anivia', ja: 'アニビア' },
  { id: 'Annie', ja: 'アニー' },
  { id: 'Aphelios', ja: 'アフェリオス', aliases: ['アフェ'] },
  { id: 'Ashe', ja: 'アッシュ' },
  { id: 'Aurelion Sol', ja: 'オレリオン・ソル', aliases: ['asol', 'オレリオン', 'ソル'] },
  { id: 'Aurora', ja: 'オーロラ' },
  { id: 'Azir', ja: 'アジール' },
  { id: 'Bard', ja: 'バード' },
  { id: "Bel'Veth", ja: 'ベル＝ヴェス', aliases: ['ベルベス', 'ベルヴェス', 'belveth'] },
  { id: 'Blitzcrank', ja: 'ブリッツクランク', aliases: ['ブリッツ'] },
  { id: 'Brand', ja: 'ブランド' },
  { id: 'Braum', ja: 'ブラウム' },
  { id: 'Briar', ja: 'ブライアー' },
  { id: 'Caitlyn', ja: 'ケイトリン', aliases: ['ケイト'] },
  { id: 'Camille', ja: 'カミール' },
  { id: 'Cassiopeia', ja: 'カシオペア', aliases: ['カシオ'] },
  { id: "Cho'Gath", ja: 'チョ＝ガス', aliases: ['チョガス', 'chogath'] },
  { id: 'Corki', ja: 'コーキ' },
  { id: 'Darius', ja: 'ダリウス' },
  { id: 'Diana', ja: 'ダイアナ' },
  { id: 'Dr. Mundo', ja: 'ドクター・ムンド', aliases: ['ムンド', 'ドクタームンド', 'mundo', 'drmundo'] },
  { id: 'Draven', ja: 'ドレイヴン', aliases: ['ドレイブン'] },
  { id: 'Ekko', ja: 'エコー' },
  { id: 'Elise', ja: 'エリス' },
  { id: 'Evelynn', ja: 'イブリン', aliases: ['イヴリン'] },
  { id: 'Ezreal', ja: 'エズリアル', aliases: ['エズ'] },
  { id: 'Fiddlesticks', ja: 'フィドルスティックス', aliases: ['フィドル'] },
  { id: 'Fiora', ja: 'フィオラ' },
  { id: 'Fizz', ja: 'フィズ' },
  { id: 'Galio', ja: 'ガリオ' },
  { id: 'Gangplank', ja: 'ガングプランク', aliases: ['gp', 'ガンプラ'] },
  { id: 'Garen', ja: 'ガレン' },
  { id: 'Gnar', ja: 'ナー' },
  { id: 'Gragas', ja: 'グラガス' },
  { id: 'Graves', ja: 'グレイブス', aliases: ['グレイヴス'] },
  { id: 'Gwen', ja: 'グウェン', aliases: ['グエン'] },
  { id: 'Hecarim', ja: 'ヘカリム' },
  { id: 'Heimerdinger', ja: 'ハイマーディンガー', aliases: ['ハイマー'] },
  { id: 'Hwei', ja: 'フェイ' },
  { id: 'Illaoi', ja: 'イラオイ' },
  { id: 'Irelia', ja: 'イレリア' },
  { id: 'Ivern', ja: 'アイバーン' },
  { id: 'Janna', ja: 'ジャンナ' },
  { id: 'Jarvan IV', ja: 'ジャーヴァンⅣ', aliases: ['j4', 'ジャーバン', 'ジャーヴァン', 'jarvan4'] },
  { id: 'Jax', ja: 'ジャックス' },
  { id: 'Jayce', ja: 'ジェイス' },
  { id: 'Jhin', ja: 'ジン' },
  { id: 'Jinx', ja: 'ジンクス' },
  { id: "K'Sante", ja: 'カ・サンテ', aliases: ['カサンテ', 'ksante'] },
  { id: "Kai'Sa", ja: 'カイ＝サ', aliases: ['カイサ', 'kaisa'] },
  { id: 'Kalista', ja: 'カリスタ' },
  { id: 'Karma', ja: 'カルマ' },
  { id: 'Karthus', ja: 'カーサス' },
  { id: 'Kassadin', ja: 'カサディン' },
  { id: 'Katarina', ja: 'カタリナ', aliases: ['カタ'] },
  { id: 'Kayle', ja: 'ケイル' },
  { id: 'Kayn', ja: 'ケイン' },
  { id: 'Kennen', ja: 'ケネン' },
  { id: "Kha'Zix", ja: 'カ＝ジックス', aliases: ['カジックス', 'khazix'] },
  { id: 'Kindred', ja: 'キンドレッド', aliases: ['キンド'] },
  { id: 'Kled', ja: 'クレッド' },
  { id: "Kog'Maw", ja: 'コグ＝マウ', aliases: ['コグマウ', 'コグ', 'kogmaw'] },
  { id: 'LeBlanc', ja: 'ルブラン', aliases: ['lb'] },
  { id: 'Lee Sin', ja: 'リー・シン', aliases: ['リーシン', 'leesin'] },
  { id: 'Leona', ja: 'レオナ' },
  { id: 'Lillia', ja: 'リリア' },
  { id: 'Lissandra', ja: 'リサンドラ' },
  { id: 'Lucian', ja: 'ルシアン' },
  { id: 'Lulu', ja: 'ルル' },
  { id: 'Lux', ja: 'ラックス' },
  { id: 'Malphite', ja: 'マルファイト', aliases: ['マルフ', '岩'] },
  { id: 'Malzahar', ja: 'マルザハール', aliases: ['マルザ'] },
  { id: 'Maokai', ja: 'マオカイ' },
  { id: 'Master Yi', ja: 'マスター・イー', aliases: ['マスターイー', 'イー', 'yi'] },
  { id: 'Mel', ja: 'メル' },
  { id: 'Milio', ja: 'ミリオ' },
  { id: 'Miss Fortune', ja: 'ミス・フォーチュン', aliases: ['mf', 'ミスフォーチュン', 'フォーチュン'] },
  { id: 'Mordekaiser', ja: 'モルデカイザー', aliases: ['モルデ', 'morde'] },
  { id: 'Morgana', ja: 'モルガナ' },
  { id: 'Naafiri', ja: 'ナフィーリ' },
  { id: 'Nami', ja: 'ナミ' },
  { id: 'Nasus', ja: 'ナサス' },
  { id: 'Nautilus', ja: 'ノーチラス', aliases: ['ノーチ'] },
  { id: 'Neeko', ja: 'ニーコ' },
  { id: 'Nidalee', ja: 'ニダリー' },
  { id: 'Nilah', ja: 'ニーラ' },
  { id: 'Nocturne', ja: 'ノクターン', aliases: ['ノク'] },
  { id: 'Nunu & Willump', ja: 'ヌヌ＆ウィルンプ', aliases: ['ヌヌ', 'nunu'] },
  { id: 'Olaf', ja: 'オラフ' },
  { id: 'Orianna', ja: 'オリアナ' },
  { id: 'Ornn', ja: 'オーン' },
  { id: 'Pantheon', ja: 'パンテオン', aliases: ['パンテ'] },
  { id: 'Poppy', ja: 'ポッピー' },
  { id: 'Pyke', ja: 'パイク' },
  { id: 'Qiyana', ja: 'キヤナ' },
  { id: 'Quinn', ja: 'クイン' },
  { id: 'Rakan', ja: 'ラカン' },
  { id: 'Rammus', ja: 'ラムス' },
  { id: "Rek'Sai", ja: 'レク＝サイ', aliases: ['レクサイ', 'reksai'] },
  { id: 'Rell', ja: 'レル' },
  { id: 'Renata Glasc', ja: 'レナータ・グラスク', aliases: ['レナータ', 'renata'] },
  { id: 'Renekton', ja: 'レネクトン', aliases: ['レネク', 'ワニ', 'renek'] },
  { id: 'Rengar', ja: 'レンガー' },
  { id: 'Riven', ja: 'リヴェン', aliases: ['リベン'] },
  { id: 'Rumble', ja: 'ランブル' },
  { id: 'Ryze', ja: 'ライズ' },
  { id: 'Samira', ja: 'サミーラ' },
  { id: 'Sejuani', ja: 'セジュアニ', aliases: ['セジュ'] },
  { id: 'Senna', ja: 'セナ' },
  { id: 'Seraphine', ja: 'セラフィーン', aliases: ['セラフィン'] },
  { id: 'Sett', ja: 'セト' },
  { id: 'Shaco', ja: 'シャコ' },
  { id: 'Shen', ja: 'シェン' },
  { id: 'Shyvana', ja: 'シヴァーナ', aliases: ['シバーナ'] },
  { id: 'Singed', ja: 'シンジド' },
  { id: 'Sion', ja: 'サイオン' },
  { id: 'Sivir', ja: 'シヴィア', aliases: ['シビア'] },
  { id: 'Skarner', ja: 'スカーナー' },
  { id: 'Smolder', ja: 'スモルダー' },
  { id: 'Sona', ja: 'ソナ' },
  { id: 'Soraka', ja: 'ソラカ' },
  { id: 'Swain', ja: 'スウェイン' },
  { id: 'Sylas', ja: 'サイラス' },
  { id: 'Syndra', ja: 'シンドラ' },
  { id: 'Tahm Kench', ja: 'タム・ケンチ', aliases: ['タムケンチ', 'タム', 'tk'] },
  { id: 'Taliyah', ja: 'タリヤ' },
  { id: 'Talon', ja: 'タロン' },
  { id: 'Taric', ja: 'タリック' },
  { id: 'Teemo', ja: 'ティーモ' },
  { id: 'Thresh', ja: 'スレッシュ' },
  { id: 'Tristana', ja: 'トリスターナ', aliases: ['トリス'] },
  { id: 'Trundle', ja: 'トランドル' },
  { id: 'Tryndamere', ja: 'トリンダメア', aliases: ['トリン'] },
  { id: 'Twisted Fate', ja: 'ツイステッド・フェイト', aliases: ['tf', 'フェイト'] },
  { id: 'Twitch', ja: 'トゥイッチ' },
  { id: 'Udyr', ja: 'ウディア' },
  { id: 'Urgot', ja: 'アーゴット' },
  { id: 'Varus', ja: 'ヴァルス', aliases: ['バルス'] },
  { id: 'Vayne', ja: 'ヴェイン', aliases: ['ベイン'] },
  { id: 'Veigar', ja: 'ベイガー', aliases: ['ヴェイガー'] },
  { id: "Vel'Koz", ja: 'ヴェル＝コズ', aliases: ['ベルコズ', 'ヴェルコズ', 'velkoz'] },
  { id: 'Vex', ja: 'ヴェックス', aliases: ['ベックス'] },
  { id: 'Vi', ja: 'ヴァイ', aliases: ['バイ'] },
  { id: 'Viego', ja: 'ヴィエゴ', aliases: ['ビエゴ'] },
  { id: 'Viktor', ja: 'ビクター', aliases: ['ヴィクター'] },
  { id: 'Vladimir', ja: 'ブラッドミア', aliases: ['ブラッド', 'vlad'] },
  { id: 'Volibear', ja: 'ボリベア', aliases: ['ボリ', 'voli'] },
  { id: 'Warwick', ja: 'ワーウィック', aliases: ['ww'] },
  { id: 'Wukong', ja: 'ウーコン', aliases: ['MonkeyKing'] },
  { id: 'Xayah', ja: 'ザヤ' },
  { id: 'Xerath', ja: 'ゼラス' },
  { id: 'Xin Zhao', ja: 'シン・ジャオ', aliases: ['シンジャオ', 'xinzhao'] },
  { id: 'Yasuo', ja: 'ヤスオ' },
  { id: 'Yone', ja: 'ヨネ' },
  { id: 'Yorick', ja: 'ヨリック' },
  { id: 'Yuumi', ja: 'ユーミ' },
  { id: 'Zac', ja: 'ザック' },
  { id: 'Zed', ja: 'ゼド' },
  { id: 'Zeri', ja: 'ゼリ' },
  { id: 'Ziggs', ja: 'ジグス' },
  { id: 'Zilean', ja: 'ジリアン' },
  { id: 'Zoe', ja: 'ゾーイ' },
  { id: 'Zyra', ja: 'ザイラ' },
]);

export function normalizeChampionName(name) {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s'’.\-_]+/g, '');
}

export function makeMatchupKey(myChampion, enemyChampion) {
  return `${normalizeChampionName(myChampion)}::${normalizeChampionName(enemyChampion)}`;
}

export function normalizeSearchToken(input) {
  const halfWidth = String(input ?? '')
    .trim()
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .toLowerCase();

  let katakana = '';
  for (let i = 0; i < halfWidth.length; i += 1) {
    const code = halfWidth.charCodeAt(i);
    if (code >= 0x3041 && code <= 0x3096) {
      katakana += String.fromCharCode(code + 0x60);
    } else {
      katakana += halfWidth[i];
    }
  }

  return katakana.replace(/[\s　'’.\-_・＝=&]+/g, '');
}

const EXACT_LOOKUP = new Map();
for (const info of CHAMPIONS) {
  EXACT_LOOKUP.set(normalizeSearchToken(info.id), info);
  EXACT_LOOKUP.set(normalizeSearchToken(info.ja), info);
  for (const alias of info.aliases ?? []) {
    const norm = normalizeSearchToken(alias);
    if (norm && !EXACT_LOOKUP.has(norm)) {
      EXACT_LOOKUP.set(norm, info);
    }
  }
}

export function findChampionByName(input) {
  const token = normalizeSearchToken(input);
  if (!token) return null;
  return EXACT_LOOKUP.get(token) ?? null;
}

export function toCanonicalChampionName(input) {
  const trimmed = String(input ?? '').trim();
  if (!trimmed) return '';
  const exact = findChampionByName(trimmed);
  return exact ? exact.id : trimmed;
}

export function formatChampionJa(championId) {
  const info = findChampionByName(championId);
  if (!info) return String(championId ?? '').trim();
  return `${info.ja} (${info.id})`;
}

// Build regex matchers for free-form Japanese/English video titles.
// Avoid overly short/ambiguous aliases (e.g. 1-2 char words that appear in regular text).
const AMBIGUOUS_FREE_TEXT_TERMS = new Set([
  '岩',
  'バイ',
  'イー',
  'カタ',
  'エズ',
  'コグ',
  'タム',
  'ノク',
  'ボリ',
  'セジュ',
  'ワニ',
  'ナー',
  'セト',
  'ジン',
  'メル',
  'ナミ',
  'ルル',
  'セナ',
  'ザヤ',
  'レル',
  'ゾーイ',
  'vi',
  'yi',
  'mf',
  'tf',
  'tk',
  'gp',
  'lb',
  'ww',
  'j4',
  'mel',
]);

// Short katakana champion names like セト / ナー / ジン / メル / ナミ / ルル / セナ / ザヤ / レル
// are valid when explicitly inside a "A vs B" pattern or bracketed token, so we allow them in
// vs-pair parsing while guarding them in broad text scanning.
const SHORT_JA_EXACT_SAFE = new Set(['セト', 'ナー', 'ジン', 'メル', 'ナミ', 'ルル', 'セナ', 'ザヤ', 'レル', 'ゼド', 'ゼリ', 'ザック', 'シェン', 'ヨネ', 'クイン', 'アニー', 'アーリ']);

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const FREE_TEXT_PATTERNS = [];
for (const info of CHAMPIONS) {
  const terms = [info.id, info.ja, ...(info.aliases ?? [])];
  for (const term of terms) {
    const trimmed = term.trim();
    if (!trimmed) continue;
    const isAscii = /^[A-Za-z0-9'’.\- &]+$/.test(trimmed);
    const lower = trimmed.toLowerCase();
    if (isAscii) {
      if (trimmed.length < 3 || AMBIGUOUS_FREE_TEXT_TERMS.has(lower)) continue;
      FREE_TEXT_PATTERNS.push({
        info,
        term: trimmed,
        length: trimmed.length,
        regex: new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(trimmed)}(?![A-Za-z0-9])`, 'gi'),
      });
    } else {
      // Allow official Japanese names >= 2 chars if not highly ambiguous in ordinary prose.
      if (AMBIGUOUS_FREE_TEXT_TERMS.has(trimmed) && !SHORT_JA_EXACT_SAFE.has(trimmed)) continue;
      if (trimmed.length < 2) continue;
      if (trimmed.length === 2 && !SHORT_JA_EXACT_SAFE.has(trimmed)) continue;
      // For 2-char katakana official names (e.g. セト, ナー), require katakana boundaries so they don't match inside longer katakana words (e.g. "コンセプト" or "マネージャー").
      const pattern =
        trimmed.length <= 2
          ? new RegExp(`(?<![ァ-ヶー])${escapeRegExp(trimmed)}(?![ァ-ヶー])`, 'g')
          : new RegExp(escapeRegExp(trimmed), 'g');
      FREE_TEXT_PATTERNS.push({
        info,
        term: trimmed,
        length: trimmed.length,
        regex: pattern,
      });
    }
  }
}
FREE_TEXT_PATTERNS.sort((a, b) => b.length - a.length);

/**
 * Finds champion mentions in order of first appearance within text (deduplicated by canonical ID).
 */
export function extractChampionsFromText(text) {
  const src = String(text ?? '');
  if (!src.trim()) return [];

  const matches = [];
  for (const entry of FREE_TEXT_PATTERNS) {
    entry.regex.lastIndex = 0;
    let m;
    while ((m = entry.regex.exec(src)) !== null) {
      matches.push({
        index: m.index,
        end: m.index + m[0].length,
        length: m[0].length,
        id: entry.info.id,
      });
    }
  }

  // Prefer earlier index, then longer match; avoid overlapping spans.
  matches.sort((a, b) => a.index - b.index || b.length - a.length);
  const chosenSpans = [];
  const orderedIds = [];
  const seen = new Set();

  for (const m of matches) {
    const overlaps = chosenSpans.some((s) => m.index < s.end && m.end > s.index);
    if (overlaps) continue;
    chosenSpans.push(m);
    if (!seen.has(m.id)) {
      seen.add(m.id);
      orderedIds.push(m.id);
    }
  }

  return orderedIds;
}

const VS_REGEX = /([^\s【】\[\]()（）/|｜,、。！？!?:：]{1,24})\s*(?:vs\.?|VS\.?|ＶＳ|対)\s*([^\s【】\[\]()（）/|｜,、。！？!?:：]{1,24})/g;

/**
 * Extracts `{ myChampion, enemyChampion, mentions }` from a video's title (and optional fallback myChampion).
 * Prioritizes explicit `A vs B` patterns before general mention order.
 */
export function extractMatchupFromText(title, { defaultMyChampion = null } = {}) {
  const src = String(title ?? '');
  const fallbackMy = defaultMyChampion ? toCanonicalChampionName(defaultMyChampion) : null;

  VS_REGEX.lastIndex = 0;
  let m;
  while ((m = VS_REGEX.exec(src)) !== null) {
    const left = findChampionByName(m[1]);
    const right = findChampionByName(m[2]);
    if (left && right && left.id !== right.id) {
      return {
        myChampion: left.id,
        enemyChampion: right.id,
        explicitMatchup: true,
        mentions: [left.id, right.id],
      };
    }
  }

  const mentions = extractChampionsFromText(src);
  if (mentions.length >= 2) {
    if (fallbackMy && mentions.includes(fallbackMy)) {
      const enemy = mentions.find((c) => c !== fallbackMy) ?? null;
      return { myChampion: fallbackMy, enemyChampion: enemy, explicitMatchup: false, mentions };
    }
    return {
      myChampion: mentions[0],
      enemyChampion: mentions[1],
      explicitMatchup: false,
      mentions,
    };
  }

  if (mentions.length === 1) {
    if (fallbackMy && mentions[0] !== fallbackMy) {
      return {
        myChampion: fallbackMy,
        enemyChampion: mentions[0],
        explicitMatchup: false,
        mentions,
      };
    }
    return {
      myChampion: mentions[0],
      enemyChampion: null,
      explicitMatchup: false,
      mentions,
    };
  }

  return {
    myChampion: fallbackMy || null,
    enemyChampion: null,
    explicitMatchup: false,
    mentions: [],
  };
}

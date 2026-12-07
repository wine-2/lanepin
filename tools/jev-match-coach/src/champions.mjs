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
  { id: 'Aurelion Sol', ja: 'オレリオン・ソル', aliases: ['asol', 'オレリオン', 'ソル', 'AurelionSol'] },
  { id: 'Aurora', ja: 'オーロラ' },
  { id: 'Azir', ja: 'アジール' },
  { id: 'Bard', ja: 'バード' },
  { id: "Bel'Veth", ja: 'ベル＝ヴェス', aliases: ['ベルベス', 'ベルヴェス', 'belveth', 'Belveth'] },
  { id: 'Blitzcrank', ja: 'ブリッツクランク', aliases: ['ブリッツ'] },
  { id: 'Brand', ja: 'ブランド' },
  { id: 'Braum', ja: 'ブラウム' },
  { id: 'Briar', ja: 'ブライアー' },
  { id: 'Caitlyn', ja: 'ケイトリン', aliases: ['ケイト'] },
  { id: 'Camille', ja: 'カミール' },
  { id: 'Cassiopeia', ja: 'カシオペア', aliases: ['カシオ'] },
  { id: "Cho'Gath", ja: 'チョ＝ガス', aliases: ['チョガス', 'chogath', 'Chogath'] },
  { id: 'Corki', ja: 'コーキ' },
  { id: 'Darius', ja: 'ダリウス' },
  { id: 'Diana', ja: 'ダイアナ' },
  { id: 'Dr. Mundo', ja: 'ドクター・ムンド', aliases: ['ムンド', 'ドクタームンド', 'mundo', 'drmundo', 'DrMundo'] },
  { id: 'Draven', ja: 'ドレイヴン', aliases: ['ドレイブン'] },
  { id: 'Ekko', ja: 'エコー' },
  { id: 'Elise', ja: 'エリス' },
  { id: 'Evelynn', ja: 'イブリン', aliases: ['イヴリン'] },
  { id: 'Ezreal', ja: 'エズリアル', aliases: ['エズ'] },
  { id: 'Fiddlesticks', ja: 'フィドルスティックス', aliases: ['フィドル', 'FiddleSticks'] },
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
  { id: 'Jarvan IV', ja: 'ジャーヴァンⅣ', aliases: ['j4', 'ジャーバン', 'ジャーヴァン', 'jarvan4', 'JarvanIV'] },
  { id: 'Jax', ja: 'ジャックス' },
  { id: 'Jayce', ja: 'ジェイス' },
  { id: 'Jhin', ja: 'ジン' },
  { id: 'Jinx', ja: 'ジンクス' },
  { id: "K'Sante", ja: 'カ・サンテ', aliases: ['カサンテ', 'ksante', 'KSante'] },
  { id: "Kai'Sa", ja: 'カイ＝サ', aliases: ['カイサ', 'kaisa', 'Kaisa'] },
  { id: 'Kalista', ja: 'カリスタ' },
  { id: 'Karma', ja: 'カルマ' },
  { id: 'Karthus', ja: 'カーサス' },
  { id: 'Kassadin', ja: 'カサディン' },
  { id: 'Katarina', ja: 'カタリナ', aliases: ['カタ'] },
  { id: 'Kayle', ja: 'ケイル' },
  { id: 'Kayn', ja: 'ケイン' },
  { id: 'Kennen', ja: 'ケネン' },
  { id: "Kha'Zix", ja: 'カ＝ジックス', aliases: ['カジックス', 'khazix', 'Khazix'] },
  { id: 'Kindred', ja: 'キンドレッド', aliases: ['キンド'] },
  { id: 'Kled', ja: 'クレッド' },
  { id: "Kog'Maw", ja: 'コグ＝マウ', aliases: ['コグマウ', 'コグ', 'kogmaw', 'KogMaw'] },
  { id: 'LeBlanc', ja: 'ルブラン', aliases: ['lb', 'Leblanc'] },
  { id: 'Lee Sin', ja: 'リー・シン', aliases: ['リーシン', 'leesin', 'LeeSin'] },
  { id: 'Leona', ja: 'レオナ' },
  { id: 'Lillia', ja: 'リリア' },
  { id: 'Lissandra', ja: 'リサンドラ' },
  { id: 'Lucian', ja: 'ルシアン' },
  { id: 'Lulu', ja: 'ルル' },
  { id: 'Lux', ja: 'ラックス' },
  { id: 'Malphite', ja: 'マルファイト', aliases: ['マルフ', '岩'] },
  { id: 'Malzahar', ja: 'マルザハール', aliases: ['マルザ'] },
  { id: 'Maokai', ja: 'マオカイ' },
  { id: 'Master Yi', ja: 'マスター・イー', aliases: ['マスターイー', 'イー', 'yi', 'MasterYi'] },
  { id: 'Mel', ja: 'メル' },
  { id: 'Milio', ja: 'ミリオ' },
  { id: 'Miss Fortune', ja: 'ミス・フォーチュン', aliases: ['mf', 'ミスフォーチュン', 'フォーチュン', 'MissFortune'] },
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
  { id: 'Nunu & Willump', ja: 'ヌヌ＆ウィルンプ', aliases: ['ヌヌ', 'nunu', 'Nunu'] },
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
  { id: "Rek'Sai", ja: 'レク＝サイ', aliases: ['レクサイ', 'reksai', 'RekSai'] },
  { id: 'Rell', ja: 'レル' },
  { id: 'Renata Glasc', ja: 'レナータ・グラスク', aliases: ['レナータ', 'renata', 'Renata'] },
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
  { id: 'Tahm Kench', ja: 'タム・ケンチ', aliases: ['タムケンチ', 'タム', 'tk', 'TahmKench'] },
  { id: 'Taliyah', ja: 'タリヤ' },
  { id: 'Talon', ja: 'タロン' },
  { id: 'Taric', ja: 'タリック' },
  { id: 'Teemo', ja: 'ティーモ' },
  { id: 'Thresh', ja: 'スレッシュ' },
  { id: 'Tristana', ja: 'トリスターナ', aliases: ['トリス'] },
  { id: 'Trundle', ja: 'トランドル' },
  { id: 'Tryndamere', ja: 'トリンダメア', aliases: ['トリン'] },
  { id: 'Twisted Fate', ja: 'ツイステッド・フェイト', aliases: ['tf', 'フェイト', 'TwistedFate'] },
  { id: 'Twitch', ja: 'トゥイッチ' },
  { id: 'Udyr', ja: 'ウディア' },
  { id: 'Urgot', ja: 'アーゴット' },
  { id: 'Varus', ja: 'ヴァルス', aliases: ['バルス'] },
  { id: 'Vayne', ja: 'ヴェイン', aliases: ['ベイン'] },
  { id: 'Veigar', ja: 'ベイガー', aliases: ['ヴェイガー'] },
  { id: "Vel'Koz", ja: 'ヴェル＝コズ', aliases: ['ベルコズ', 'ヴェルコズ', 'velkoz', 'Velkoz'] },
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
  { id: 'Xin Zhao', ja: 'シン・ジャオ', aliases: ['シンジャオ', 'xinzhao', 'XinZhao'] },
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

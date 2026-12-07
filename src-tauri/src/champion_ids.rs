/// Static mapping from Riot Data Dragon numeric `championId` to LanePin canonical
/// English champion names (matching `src/lib/champions.ts` `id` values).
pub fn champion_name_from_id(id: i64) -> Option<&'static str> {
    match id {
        1 => Some("Annie"),
        2 => Some("Olaf"),
        3 => Some("Galio"),
        4 => Some("Twisted Fate"),
        5 => Some("Xin Zhao"),
        6 => Some("Urgot"),
        7 => Some("LeBlanc"),
        8 => Some("Vladimir"),
        9 => Some("Fiddlesticks"),
        10 => Some("Kayle"),
        11 => Some("Master Yi"),
        12 => Some("Alistar"),
        13 => Some("Ryze"),
        14 => Some("Sion"),
        15 => Some("Sivir"),
        16 => Some("Soraka"),
        17 => Some("Teemo"),
        18 => Some("Tristana"),
        19 => Some("Warwick"),
        20 => Some("Nunu & Willump"),
        21 => Some("Miss Fortune"),
        22 => Some("Ashe"),
        23 => Some("Tryndamere"),
        24 => Some("Jax"),
        25 => Some("Morgana"),
        26 => Some("Zilean"),
        27 => Some("Singed"),
        28 => Some("Evelynn"),
        29 => Some("Twitch"),
        30 => Some("Karthus"),
        31 => Some("Cho'Gath"),
        32 => Some("Amumu"),
        33 => Some("Rammus"),
        34 => Some("Anivia"),
        35 => Some("Shaco"),
        36 => Some("Dr. Mundo"),
        37 => Some("Sona"),
        38 => Some("Kassadin"),
        39 => Some("Irelia"),
        40 => Some("Janna"),
        41 => Some("Gangplank"),
        42 => Some("Corki"),
        43 => Some("Karma"),
        44 => Some("Taric"),
        45 => Some("Veigar"),
        48 => Some("Trundle"),
        50 => Some("Swain"),
        51 => Some("Caitlyn"),
        53 => Some("Blitzcrank"),
        54 => Some("Malphite"),
        55 => Some("Katarina"),
        56 => Some("Nocturne"),
        57 => Some("Maokai"),
        58 => Some("Renekton"),
        59 => Some("Jarvan IV"),
        60 => Some("Elise"),
        61 => Some("Orianna"),
        62 => Some("Wukong"),
        63 => Some("Brand"),
        64 => Some("Lee Sin"),
        67 => Some("Vayne"),
        68 => Some("Rumble"),
        69 => Some("Cassiopeia"),
        72 => Some("Skarner"),
        74 => Some("Heimerdinger"),
        75 => Some("Nasus"),
        76 => Some("Nidalee"),
        77 => Some("Udyr"),
        78 => Some("Poppy"),
        79 => Some("Gragas"),
        80 => Some("Pantheon"),
        81 => Some("Ezreal"),
        82 => Some("Mordekaiser"),
        83 => Some("Yorick"),
        84 => Some("Akali"),
        85 => Some("Kennen"),
        86 => Some("Garen"),
        89 => Some("Leona"),
        90 => Some("Malzahar"),
        91 => Some("Talon"),
        92 => Some("Riven"),
        96 => Some("Kog'Maw"),
        98 => Some("Shen"),
        99 => Some("Lux"),
        101 => Some("Xerath"),
        102 => Some("Shyvana"),
        103 => Some("Ahri"),
        104 => Some("Graves"),
        105 => Some("Fizz"),
        106 => Some("Volibear"),
        107 => Some("Rengar"),
        110 => Some("Varus"),
        111 => Some("Nautilus"),
        112 => Some("Viktor"),
        113 => Some("Sejuani"),
        114 => Some("Fiora"),
        115 => Some("Ziggs"),
        117 => Some("Lulu"),
        119 => Some("Draven"),
        120 => Some("Hecarim"),
        121 => Some("Kha'Zix"),
        122 => Some("Darius"),
        126 => Some("Jayce"),
        127 => Some("Lissandra"),
        131 => Some("Diana"),
        133 => Some("Quinn"),
        134 => Some("Syndra"),
        136 => Some("Aurelion Sol"),
        141 => Some("Kayn"),
        142 => Some("Zoe"),
        143 => Some("Zyra"),
        145 => Some("Kai'Sa"),
        147 => Some("Seraphine"),
        150 => Some("Gnar"),
        154 => Some("Zac"),
        157 => Some("Yasuo"),
        161 => Some("Vel'Koz"),
        163 => Some("Taliyah"),
        164 => Some("Camille"),
        166 => Some("Akshan"),
        200 => Some("Bel'Veth"),
        201 => Some("Braum"),
        202 => Some("Jhin"),
        203 => Some("Kindred"),
        221 => Some("Zeri"),
        222 => Some("Jinx"),
        223 => Some("Tahm Kench"),
        233 => Some("Briar"),
        234 => Some("Viego"),
        235 => Some("Senna"),
        236 => Some("Lucian"),
        238 => Some("Zed"),
        240 => Some("Kled"),
        245 => Some("Ekko"),
        246 => Some("Qiyana"),
        254 => Some("Vi"),
        266 => Some("Aatrox"),
        267 => Some("Nami"),
        268 => Some("Azir"),
        350 => Some("Yuumi"),
        360 => Some("Samira"),
        412 => Some("Thresh"),
        420 => Some("Illaoi"),
        421 => Some("Rek'Sai"),
        427 => Some("Ivern"),
        429 => Some("Kalista"),
        432 => Some("Bard"),
        497 => Some("Rakan"),
        498 => Some("Xayah"),
        516 => Some("Ornn"),
        517 => Some("Sylas"),
        518 => Some("Neeko"),
        523 => Some("Aphelios"),
        526 => Some("Rell"),
        555 => Some("Pyke"),
        711 => Some("Vex"),
        777 => Some("Yone"),
        799 => Some("Ambessa"),
        800 => Some("Mel"),
        804 => Some("Yunara"),
        805 => Some("Locke"),
        875 => Some("Sett"),
        876 => Some("Lillia"),
        887 => Some("Gwen"),
        888 => Some("Renata Glasc"),
        893 => Some("Aurora"),
        895 => Some("Nilah"),
        897 => Some("K'Sante"),
        901 => Some("Smolder"),
        902 => Some("Milio"),
        904 => Some("Zaahen"),
        910 => Some("Hwei"),
        950 => Some("Naafiri"),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_core_and_special_champion_ids() {
        assert_eq!(champion_name_from_id(58), Some("Renekton"));
        assert_eq!(champion_name_from_id(875), Some("Sett"));
        assert_eq!(champion_name_from_id(14), Some("Sion"));
        assert_eq!(champion_name_from_id(83), Some("Yorick"));
        assert_eq!(champion_name_from_id(54), Some("Malphite"));
        assert_eq!(champion_name_from_id(36), Some("Dr. Mundo"));
        assert_eq!(champion_name_from_id(266), Some("Aatrox"));
        assert_eq!(champion_name_from_id(122), Some("Darius"));
        assert_eq!(champion_name_from_id(82), Some("Mordekaiser"));
        assert_eq!(champion_name_from_id(897), Some("K'Sante"));
        assert_eq!(champion_name_from_id(64), Some("Lee Sin"));
        assert_eq!(champion_name_from_id(62), Some("Wukong"));
        assert_eq!(champion_name_from_id(145), Some("Kai'Sa"));
        assert_eq!(champion_name_from_id(799), Some("Ambessa"));
        assert_eq!(champion_name_from_id(800), Some("Mel"));
        assert_eq!(champion_name_from_id(0), None);
        assert_eq!(champion_name_from_id(-1), None);
        assert_eq!(champion_name_from_id(999_999), None);
    }

    #[test]
    fn covers_at_least_170_champions() {
        let count = (1..=1000)
            .filter(|&id| champion_name_from_id(id).is_some())
            .count();
        assert!(
            count >= 170,
            "expected at least 170 mapped champions, got {}",
            count
        );
    }
}

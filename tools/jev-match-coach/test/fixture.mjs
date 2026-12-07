const positions = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
const champions = ['Renekton', 'Vi', 'Ahri', 'Jinx', 'Leona', 'Darius', 'LeeSin', 'Syndra', 'Ashe', 'Thresh'];

export function makeBundle({ large = false } = {}) {
  const matchId = 'JP1_10001';
  const participants = champions.map((championName, index) => ({
    participantId: index + 1,
    puuid: `fixture-${index + 1}`,
    riotIdGameName: index ? `Player${index + 1}` : 'Sample',
    riotIdTagline: 'JP1',
    teamId: index < 5 ? 100 : 200,
    teamPosition: positions[index % 5],
    championName,
    kills: 2,
    deaths: index ? 2 : 4,
    assists: 3,
    win: index >= 5,
    totalMinionsKilled: 165,
    neutralMinionsKilled: 8,
    visionScore: 19,
    visionWardsBoughtInGame: 1,
    wardsPlaced: 8,
    wardsKilled: 2,
  }));
  const kill = (timestamp, killerId, victimId, assistingParticipantIds = []) => ({
    type: 'CHAMPION_KILL', timestamp, killerId, victimId, assistingParticipantIds,
    position: { x: 2320, y: 12000 },
  });
  const frames = Array.from({ length: 31 }, (_, minute) => ({
    timestamp: minute * 60_000,
    participantFrames: Object.fromEntries(participants.map(({ participantId }) => [
      participantId, {
        participantId,
        minionsKilled: minute * (participantId === 1 ? 6 : 7),
        jungleMinionsKilled: 0,
        totalGold: 500 + minute * (participantId === 1 ? 280 : 350),
        currentGold: 300 + minute * 10,
        xp: minute * (participantId === 1 ? 490 : 550),
        level: Math.max(1, Math.min(18, minute)),
        position: { x: 2320, y: 12000 },
      },
    ])),
    events: [],
  }));
  frames[4].events.push(kill(195_000, 6, 1));
  frames[7].events.push(kill(372_000, 7, 1, [6]));
  frames[9].events.push({ type: 'TURRET_PLATE_DESTROYED', timestamp: 510_000, killerId: 6, teamId: 100, laneType: 'TOP_LANE' });
  frames[12].events.push({ type: 'ELITE_MONSTER_KILL', timestamp: 685_000, killerId: 7, killerTeamId: 200, monsterType: 'DRAGON', monsterSubType: 'INFERNAL_DRAGON' });
  frames[20].events.push(kill(1180_000, 6, 1, [7, 8, 9]), kill(1183_000, 8, 2, [6, 7]), kill(1186_000, 9, 3, [6, 8]));
  frames[24].events.push({ type: 'ELITE_MONSTER_KILL', timestamp: 1430_000, killerId: 7, killerTeamId: 200, monsterType: 'BARON_NASHOR' });
  frames[27].events.push(kill(1595_000, 8, 1));
  if (large) {
    // Match-V5 kills can carry long victimDamageReceived / victimDamageDealt arrays.
    // Simulate the payload of extended fights on lanes that do not involve the target.
    for (let i = 8; i <= 29; i += 1) {
      const event = kill(i * 60_000 - 4000, i % 2 ? 3 : 8, i % 2 ? 8 : 3, i % 2 ? [2, 4] : [7, 9]);
      for (const field of ['victimDamageReceived', 'victimDamageDealt']) {
        event[field] = Array.from({ length: 300 }, (_, tick) => ({
          basic: tick % 2 === 0, magicDamage: tick % 110, name: 'Syndra', participantId: 8,
          physicalDamage: tick % 90, spellName: 'syndraq', spellSlot: 0, trueDamage: 0, type: 'OTHER',
        }));
      }
      frames[i].events.push(event);
    }
  }
  return {
    match: {
      metadata: { matchId },
      info: { gameDuration: 1800, gameVersion: '16.23.123.456', gameEndTimestamp: 1796551200000, queueId: 420, participants },
    },
    timeline: { metadata: { matchId }, info: { frameInterval: 60_000, frames } },
  };
}

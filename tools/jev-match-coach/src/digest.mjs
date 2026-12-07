import { toCanonicalChampionName } from './champions.mjs';

const POSITION_ALIASES = Object.freeze({
  TOP: 'TOP',
  JUNGLE: 'JUNGLE',
  JG: 'JUNGLE',
  MIDDLE: 'MIDDLE',
  MID: 'MIDDLE',
  BOTTOM: 'BOTTOM',
  BOT: 'BOTTOM',
  ADC: 'BOTTOM',
  UTILITY: 'UTILITY',
  SUPPORT: 'UTILITY',
  SUP: 'UTILITY',
});

export const SNAPSHOT_MINUTES = Object.freeze([5, 10, 15]);
export const LANE_PHASE_END_SEC = 900; // 15:00
export const EARLY_LANE_END_SEC = 420; // 7:00 (approx Lv1-6)

function round1(n) {
  return Number(Number(n || 0).toFixed(1));
}

function round2(n) {
  return Number(Number(n || 0).toFixed(2));
}

export function formatClock(seconds) {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function extractPatchVersion(gameVersion) {
  const m = String(gameVersion ?? '').match(/^(\d+\.\d+)/);
  return m ? m[1] : 'Current';
}

export function normalizePosition(raw) {
  const key = String(raw ?? '').trim().toUpperCase();
  return POSITION_ALIASES[key] || null;
}

export function participantPosition(p) {
  return (
    normalizePosition(p?.teamPosition) ||
    normalizePosition(p?.individualPosition) ||
    normalizePosition(p?.lane) ||
    'UNKNOWN'
  );
}

export function participantRiotId(p) {
  const gameName = String(p?.riotIdGameName || '').trim();
  const tagLine = String(p?.riotIdTagline || '').trim();
  if (gameName && tagLine) return `${gameName}#${tagLine}`;
  return String(p?.summonerName || '').trim() || null;
}

/**
 * Resolves the target player from Match-V5 `info.participants` using puuid, riotId, or champion.
 */
export function resolveTargetParticipant(participants, { puuid = null, riotId = null, champion = null } = {}) {
  if (!Array.isArray(participants) || participants.length === 0) {
    throw new Error('試合データに参加者一覧が含まれていません');
  }

  if (puuid) {
    const cleanPuuid = String(puuid).trim();
    const found = participants.find((p) => String(p?.puuid || '').trim() === cleanPuuid);
    if (found) return found;
    throw new Error(`指定された PUUID (${cleanPuuid.slice(0, 12)}…) のプレイヤーがこの試合に見つかりません`);
  }

  if (riotId) {
    const targetLower = String(riotId).trim().toLowerCase();
    const found = participants.find((p) => {
      const full = participantRiotId(p);
      if (full && full.toLowerCase() === targetLower) return true;
      const summoner = String(p?.summonerName || '').trim().toLowerCase();
      return summoner && summoner === targetLower;
    });
    if (found) return found;
    throw new Error(`指定された Riot ID (${riotId}) のプレイヤーがこの試合に見つかりません`);
  }

  if (champion) {
    const canonical = toCanonicalChampionName(champion);
    const matches = participants.filter(
      (p) => toCanonicalChampionName(p?.championName || '') === canonical,
    );
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
      throw new Error(
        `チャンプ "${canonical}" が両チームに存在するため特定できません。--puuid または --riot-id を指定してください`,
      );
    }
    throw new Error(`指定されたチャンプ (${canonical}) がこの試合に見つかりません`);
  }

  throw new Error(
    '対象プレイヤーを特定できません。--puuid / --riot-id / --champion のいずれかを指定してください',
  );
}

/**
 * Finds the lane opponent on the opposite team matching position/lane.
 */
export function resolveLaneOpponent(participants, me) {
  const enemies = participants.filter((p) => p && p.teamId !== me.teamId);
  if (enemies.length === 0) return null;

  const myPos = participantPosition(me);
  if (myPos !== 'UNKNOWN') {
    const byTeamPos = enemies.find((e) => normalizePosition(e?.teamPosition) === myPos);
    if (byTeamPos) return byTeamPos;
    const byIndivPos = enemies.find((e) => normalizePosition(e?.individualPosition) === myPos);
    if (byIndivPos) return byIndivPos;
    const byLane = enemies.find((e) => participantPosition(e) === myPos);
    if (byLane) return byLane;
  }

  return null;
}

/**
 * Estimates Summoner's Rift map region from Match-V5 timeline (x, y) coordinates (0..14800).
 */
export function classifyMapArea(position, myTeamId = 100) {
  const x = position?.x;
  const y = position?.y;
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    return { area: 'unknown', areaLabel: '位置不明' };
  }

  const isBlue = myTeamId === 100;
  if (x < 3400 && y < 3400) {
    return { area: 'blue_base', areaLabel: isBlue ? '自陣ベース' : '敵陣ベース' };
  }
  if (x > 11400 && y > 11400) {
    return { area: 'red_base', areaLabel: isBlue ? '敵陣ベース' : '自陣ベース' };
  }

  // Baron / Voidgrub / Herald pit & top river
  if (x >= 3500 && x <= 6800 && y >= 8600 && y <= 11600) {
    return { area: 'top_river_baron', areaLabel: 'バロン側リバー' };
  }
  // Dragon pit & bot river
  if (x >= 8000 && x <= 11300 && y >= 3200 && y <= 6200) {
    return { area: 'bot_river_dragon', areaLabel: 'ドラゴン側リバー' };
  }

  // Top lane (outer L-shape along left & top edge)
  if ((x < 3900 && y >= 3400) || (y > 11000 && x <= 11400)) {
    return { area: 'top_lane', areaLabel: 'Topレーン' };
  }
  // Bot lane (outer L-shape along bottom & right edge)
  if ((y < 3900 && x >= 3400) || (x > 11000 && y <= 11400)) {
    return { area: 'bot_lane', areaLabel: 'Botレーン' };
  }

  // Mid lane diagonal (x ~= y)
  if (Math.abs(x - y) < 1750 && x >= 3400 && x <= 11400) {
    return { area: 'mid_lane', areaLabel: 'Midレーン' };
  }

  // River anti-diagonal (x + y ~= 14800)
  if (Math.abs(x + y - 14800) < 1700) {
    return { area: 'river', areaLabel: 'リバー' };
  }

  if (x + y < 14800) {
    return { area: 'blue_jungle', areaLabel: isBlue ? '自陣ジャングル' : '敵陣ジャングル' };
  }
  return { area: 'red_jungle', areaLabel: isBlue ? '敵陣ジャングル' : '自陣ジャングル' };
}

function getParticipantFrame(frame, participantId) {
  if (!frame?.participantFrames || typeof frame.participantFrames !== 'object') return null;
  return frame.participantFrames[String(participantId)] || frame.participantFrames[participantId] || null;
}

function frameCs(pf) {
  if (!pf) return 0;
  return Number(pf.minionsKilled || 0) + Number(pf.jungleMinionsKilled || 0);
}

function findClosestFrame(frames, targetMs, toleranceMs = 35_000) {
  let best = null;
  let bestDelta = Infinity;
  for (const frame of frames) {
    const ts = Number(frame?.timestamp);
    if (!Number.isFinite(ts)) continue;
    const delta = Math.abs(ts - targetMs);
    if (delta < bestDelta) {
      bestDelta = delta;
      best = frame;
    }
  }
  return best && bestDelta <= toleranceMs ? best : null;
}

function findLatestFrameAtOrBefore(frames, timestampMs) {
  let best = frames[0] || null;
  for (const frame of frames) {
    const ts = Number(frame?.timestamp);
    if (!Number.isFinite(ts)) continue;
    if (ts <= timestampMs) {
      best = frame;
    } else {
      break;
    }
  }
  return best;
}

function buildSnapshots(frames, myId, enemyId, gameDurationSec) {
  const snapshots = [];
  let prevMinute = 0;
  let prevMyCs = 0;
  let prevEnemyCs = 0;

  for (const minute of SNAPSHOT_MINUTES) {
    if (gameDurationSec > 0 && gameDurationSec < minute * 60 - 20) continue;
    const frame = findClosestFrame(frames, minute * 60_000, 35_000);
    if (!frame) continue;

    const myPf = getParticipantFrame(frame, myId);
    if (!myPf) continue;
    const enemyPf = enemyId ? getParticipantFrame(frame, enemyId) : null;

    const tsSec = Math.round(Number(frame.timestamp || minute * 60_000) / 1000);
    const elapsedMin = Math.max(1, tsSec / 60);
    const phaseMin = Math.max(1, minute - prevMinute);

    const myCs = frameCs(myPf);
    const myPhaseCsPerMin = round1((myCs - prevMyCs) / phaseMin);
    const myStats = {
      cs: myCs,
      gold: Number(myPf.totalGold || 0),
      xp: Number(myPf.xp || 0),
      level: Number(myPf.level || 1),
      csPerMin: round1(myCs / elapsedMin),
      phaseCsPerMin: myPhaseCsPerMin,
    };

    let enemyStats = null;
    let diff = null;
    if (enemyPf) {
      const enemyCs = frameCs(enemyPf);
      const enemyPhaseCsPerMin = round1((enemyCs - prevEnemyCs) / phaseMin);
      enemyStats = {
        cs: enemyCs,
        gold: Number(enemyPf.totalGold || 0),
        xp: Number(enemyPf.xp || 0),
        level: Number(enemyPf.level || 1),
        csPerMin: round1(enemyCs / elapsedMin),
        phaseCsPerMin: enemyPhaseCsPerMin,
      };
      diff = {
        cs: myStats.cs - enemyStats.cs,
        gold: myStats.gold - enemyStats.gold,
        xp: myStats.xp - enemyStats.xp,
        level: myStats.level - enemyStats.level,
        phaseCsPerMin: round1(myPhaseCsPerMin - enemyPhaseCsPerMin),
      };
      prevEnemyCs = enemyCs;
    }

    snapshots.push({
      minute,
      phaseLabel: `${prevMinute}-${minute}m`,
      timestampSec: tsSec,
      my: myStats,
      enemy: enemyStats,
      diff,
    });

    prevMinute = minute;
    prevMyCs = myCs;
  }

  return snapshots;
}

function classifyDeath({
  timeSec,
  myPos,
  myLevel,
  killerId,
  involvedIds,
  enemyParticipantMap,
  laneOpponentId,
  botEnemyIds,
}) {
  if (!killerId || killerId === 0) {
    return {
      category: 'executed',
      categoryLabel: 'タワー/ミニオン処刑',
      isLanePhase: timeSec <= LANE_PHASE_END_SEC,
      isEarlyLane: timeSec <= EARLY_LANE_END_SEC || myLevel <= 6,
      isGank: false,
      isSoloLaneDeath: false,
      isTeamfight: false,
    };
  }

  const isLanePhase = timeSec <= LANE_PHASE_END_SEC;
  const isEarlyLane = timeSec <= EARLY_LANE_END_SEC || myLevel <= 6;
  const enemyCount = involvedIds.length;
  const isBotSide = myPos === 'BOTTOM' || myPos === 'UTILITY';
  const laneSet = isBotSide ? botEnemyIds : new Set(laneOpponentId ? [laneOpponentId] : []);

  const hasNonLaneEnemy = involvedIds.some((id) => !laneSet.has(id));
  const hasEnemyJungler = involvedIds.some((id) => enemyParticipantMap.get(id)?.role === 'JUNGLE');

  if (isLanePhase) {
    if (enemyCount >= 4) {
      return {
        category: 'teamfight_death',
        categoryLabel: '序盤集団戦死',
        isLanePhase,
        isEarlyLane,
        isGank: false,
        isSoloLaneDeath: false,
        isTeamfight: true,
      };
    }
    if (!isBotSide && enemyCount === 1 && laneOpponentId && involvedIds[0] === laneOpponentId) {
      return {
        category: 'solo_kill',
        categoryLabel: '対面ソロデス',
        isLanePhase,
        isEarlyLane,
        isGank: false,
        isSoloLaneDeath: true,
        isTeamfight: false,
      };
    }
    if (isBotSide && !hasNonLaneEnemy && enemyCount <= 2) {
      return {
        category: enemyCount === 1 ? 'solo_kill' : 'lane_2v2_death',
        categoryLabel: enemyCount === 1 ? '対面ソロデス' : 'Bot 2v2デス',
        isLanePhase,
        isEarlyLane,
        isGank: false,
        isSoloLaneDeath: enemyCount === 1,
        isTeamfight: false,
      };
    }
    if (hasEnemyJungler || hasNonLaneEnemy) {
      return {
        category: 'gank_death',
        categoryLabel: hasEnemyJungler ? 'ガンク死(JG関与)' : 'ローム/ガンク死',
        isLanePhase,
        isEarlyLane,
        isGank: true,
        isSoloLaneDeath: false,
        isTeamfight: false,
      };
    }
    return {
      category: enemyCount === 1 ? 'solo_kill' : 'teamfight_death',
      categoryLabel: enemyCount === 1 ? '1v1デス' : '少数戦デス',
      isLanePhase,
      isEarlyLane,
      isGank: false,
      isSoloLaneDeath: enemyCount === 1,
      isTeamfight: enemyCount > 1,
    };
  }

  // Mid/Late phase (> 15m)
  if (enemyCount >= 3) {
    return {
      category: 'teamfight_death',
      categoryLabel: '中終盤集団戦死',
      isLanePhase: false,
      isEarlyLane: false,
      isGank: false,
      isSoloLaneDeath: false,
      isTeamfight: true,
    };
  }
  if (enemyCount === 1) {
    return {
      category: 'solo_kill',
      categoryLabel: '中終盤1v1デス',
      isLanePhase: false,
      isEarlyLane: false,
      isGank: false,
      isSoloLaneDeath: false,
      isTeamfight: false,
    };
  }
  return {
    category: 'caught_out',
    categoryLabel: '中終盤キャッチ死',
    isLanePhase: false,
    isEarlyLane: false,
    isGank: false,
    isSoloLaneDeath: false,
    isTeamfight: false,
  };
}

function laneTypeMatchesPosition(laneType, myPos) {
  const lt = String(laneType || '').toUpperCase();
  if (myPos === 'TOP') return lt === 'TOP_LANE';
  if (myPos === 'MIDDLE') return lt === 'MID_LANE';
  if (myPos === 'BOTTOM' || myPos === 'UTILITY') return lt === 'BOT_LANE';
  return false;
}

function monsterJapaneseLabel(monsterType, monsterSubType) {
  const type = String(monsterType || '').toUpperCase();
  const sub = String(monsterSubType || '').toUpperCase();
  if (type === 'BARON_NASHOR') return 'バロン';
  if (type === 'ATAKHAN') return 'アタカン';
  if (type === 'RIFTHERALD') return 'リフトヘラルド';
  if (type === 'HORDE') return 'ヴォイドグラブ';
  if (type === 'DRAGON') {
    if (sub === 'ELDER_DRAGON') return 'エルダードラゴン';
    return 'ドラゴン';
  }
  return type || 'オブジェクト';
}

function dedupeAndPickTop(candidates, limit, minGapSec = 25) {
  const sortedByImpact = [...candidates].sort((a, b) => b.impact - a.impact || a.timeSec - b.timeSec);
  const picked = [];
  for (const item of sortedByImpact) {
    if (picked.length >= limit) break;
    const tooClose = picked.some(
      (p) => Math.abs(p.timeSec - item.timeSec) <= minGapSec && (p.kind === item.kind || item.kind === 'gold_swing'),
    );
    if (tooClose) continue;
    picked.push(item);
  }
  return picked
    .sort((a, b) => a.timeSec - b.timeSec)
    .map(({ impact: _impact, ...rest }) => rest);
}

function extractKeyMoments({
  frames,
  allEvents,
  me,
  enemy,
  myPos,
  participantMap,
  deaths,
}) {
  const laneCandidates = [];
  const teamCandidates = [];
  const myTeamId = me.teamId;

  // 1. Lane kills & deaths involving me (<= 15m)
  const laneKillEventTimes = [];
  for (const ev of allEvents) {
    const timeSec = Math.round(Number(ev.timestamp || 0) / 1000);
    if (ev.type === 'CHAMPION_KILL' && timeSec <= LANE_PHASE_END_SEC) {
      const killerId = Number(ev.killerId || 0);
      const victimId = Number(ev.victimId || 0);
      const assists = Array.isArray(ev.assistingParticipantIds) ? ev.assistingParticipantIds.map(Number) : [];
      const meInvolved = killerId === me.participantId || victimId === me.participantId || assists.includes(me.participantId);
      if (!meInvolved) continue;

      laneKillEventTimes.push(timeSec);
      const area = classifyMapArea(ev.position, myTeamId);

      if (victimId === me.participantId) {
        const deathRec = deaths.find((d) => Math.abs(d.timeSec - timeSec) <= 2);
        const enemyNames = (deathRec?.involvedEnemies || []).map((e) => e.champion).join('+') || '敵';
        const impact = deathRec?.isEarlyLane ? 96 : deathRec?.isGank ? 92 : 85;
        laneCandidates.push({
          timeSec,
          timeLabel: formatClock(timeSec),
          kind: deathRec?.isGank ? 'gank_death' : 'lane_death',
          summary: `${deathRec?.categoryLabel || 'デス'} (${enemyNames} / ${area.areaLabel})`,
          impact,
        });
      } else if (killerId === me.participantId) {
        const victim = participantMap.get(victimId);
        const isEnemyLaner = enemy && victimId === enemy.participantId;
        const solo = assists.length === 0;
        const impact = isEnemyLaner && solo ? 94 : isEnemyLaner ? 84 : 72;
        laneCandidates.push({
          timeSec,
          timeLabel: formatClock(timeSec),
          kind: 'lane_kill',
          summary: `${solo ? 'ソロキル獲得' : 'キル獲得'}: ${victim?.champion || '敵'} (${area.areaLabel})`,
          impact,
        });
      } else if (enemy && victimId === enemy.participantId) {
        laneCandidates.push({
          timeSec,
          timeLabel: formatClock(timeSec),
          kind: 'lane_assist',
          summary: `対面撃破アシスト: ${enemy.canonicalChampion} (${area.areaLabel})`,
          impact: 68,
        });
      }
    }

    // 2. Turret plates in my lane (<= 15m)
    if (ev.type === 'TURRET_PLATE_DESTROYED' && timeSec <= LANE_PHASE_END_SEC) {
      if (!laneTypeMatchesPosition(ev.laneType, myPos)) continue;
      // In Match-V5, ev.teamId is the team that OWNS the destroyed turret plate.
      const lostMyPlate = Number(ev.teamId) === myTeamId;
      laneCandidates.push({
        timeSec,
        timeLabel: formatClock(timeSec),
        kind: 'turret_plate',
        summary: lostMyPlate ? '自タワープレート被破壊' : '敵タワープレート獲得',
        impact: 55,
      });
    }

    // 3. Lane turret kill (<= 15m)
    if (ev.type === 'BUILDING_KILL' && ev.buildingType === 'TOWER_BUILDING') {
      const lostMyTower = Number(ev.teamId) === myTeamId;
      if (timeSec <= LANE_PHASE_END_SEC && laneTypeMatchesPosition(ev.laneType, myPos)) {
        laneCandidates.push({
          timeSec,
          timeLabel: formatClock(timeSec),
          kind: 'lane_turret',
          summary: lostMyTower ? '序盤レーンタワー折られる' : '序盤レーンタワー破壊',
          impact: 88,
        });
      }
      if (ev.towerType === 'NEXUS_TURRET' || ev.towerType === 'INHIBITOR_TURRET') {
        teamCandidates.push({
          timeSec,
          timeLabel: formatClock(timeSec),
          kind: 'base_turret',
          summary: lostMyTower ? '自陣インヒビ/ネクサスタワー喪失' : '敵陣インヒビ/ネクサスタワー破壊',
          impact: 78,
        });
      }
    }

    if (ev.type === 'BUILDING_KILL' && ev.buildingType === 'INHIBITOR_BUILDING') {
      const lostMine = Number(ev.teamId) === myTeamId;
      teamCandidates.push({
        timeSec,
        timeLabel: formatClock(timeSec),
        kind: 'inhibitor',
        summary: lostMine ? '自陣インヒビター喪失' : '敵陣インヒビター破壊',
        impact: 86,
      });
    }
  }

  // 4. Large 1-min lane gold/XP swings (<= 15m)
  if (enemy) {
    let prevDiffGold = null;
    let prevDiffXp = null;
    for (const frame of frames) {
      const timeSec = Math.round(Number(frame?.timestamp || 0) / 1000);
      if (timeSec > LANE_PHASE_END_SEC) break;
      const myPf = getParticipantFrame(frame, me.participantId);
      const enPf = getParticipantFrame(frame, enemy.participantId);
      if (!myPf || !enPf) continue;
      const diffGold = Number(myPf.totalGold || 0) - Number(enPf.totalGold || 0);
      const diffXp = Number(myPf.xp || 0) - Number(enPf.xp || 0);
      if (prevDiffGold !== null) {
        const deltaGold = diffGold - prevDiffGold;
        const deltaXp = diffXp - prevDiffXp;
        const coveredByKill = laneKillEventTimes.some((t) => Math.abs(t - timeSec) <= 35);
        if (!coveredByKill && (Math.abs(deltaGold) >= 450 || Math.abs(deltaXp) >= 350)) {
          const signG = deltaGold >= 0 ? `+${deltaGold}` : `${deltaGold}`;
          const signX = deltaXp >= 0 ? `+${deltaXp}` : `${deltaXp}`;
          laneCandidates.push({
            timeSec,
            timeLabel: formatClock(timeSec),
            kind: 'gold_swing',
            summary: `レーン差変動 (Gold ${signG} / XP ${signX})`,
            impact: Math.min(82, 52 + Math.round(Math.abs(deltaGold) / 25)),
          });
        }
      }
      prevDiffGold = diffGold;
      prevDiffXp = diffXp;
    }
  }

  // 5. Elite monsters (group Voidgrubs within 50s)
  const grubEvents = [];
  const otherMonsters = [];
  for (const ev of allEvents) {
    if (ev.type !== 'ELITE_MONSTER_KILL') continue;
    if (String(ev.monsterType || '').toUpperCase() === 'HORDE') {
      grubEvents.push(ev);
    } else {
      otherMonsters.push(ev);
    }
  }

  // Group grub clusters
  let grubCluster = [];
  const flushGrubs = () => {
    if (grubCluster.length === 0) return;
    const first = grubCluster[0];
    const timeSec = Math.round(Number(first.timestamp || 0) / 1000);
    let myCount = 0;
    let enemyCount = 0;
    for (const g of grubCluster) {
      const killerTeam =
        Number(g.killerTeamId || 0) || participantMap.get(Number(g.killerId || 0))?.teamId || 0;
      if (killerTeam === myTeamId) myCount += 1;
      else if (killerTeam) enemyCount += 1;
    }
    const summary =
      myCount > 0 && enemyCount > 0
        ? `ヴォイドグラブ分け合い (自${myCount}-敵${enemyCount})`
        : myCount > 0
          ? `ヴォイドグラブ獲得 (${myCount}体)`
          : `ヴォイドグラブ喪失 (${enemyCount}体)`;
    teamCandidates.push({
      timeSec,
      timeLabel: formatClock(timeSec),
      kind: 'objective',
      summary,
      impact: 64 + grubCluster.length * 4,
    });
    grubCluster = [];
  };
  for (const g of grubEvents) {
    if (
      grubCluster.length > 0 &&
      Number(g.timestamp || 0) - Number(grubCluster[grubCluster.length - 1].timestamp || 0) > 50_000
    ) {
      flushGrubs();
    }
    grubCluster.push(g);
  }
  flushGrubs();

  for (const ev of otherMonsters) {
    const timeSec = Math.round(Number(ev.timestamp || 0) / 1000);
    const killerTeam =
      Number(ev.killerTeamId || 0) || participantMap.get(Number(ev.killerId || 0))?.teamId || 0;
    const mine = killerTeam === myTeamId;
    const label = monsterJapaneseLabel(ev.monsterType, ev.monsterSubType);
    const upperType = String(ev.monsterType || '').toUpperCase();
    const isElder = String(ev.monsterSubType || '').toUpperCase() === 'ELDER_DRAGON';
    let impact = 68;
    if (isElder) impact = 98;
    else if (upperType === 'BARON_NASHOR') impact = 95;
    else if (upperType === 'ATAKHAN') impact = 88;
    else if (upperType === 'RIFTHERALD') impact = 74;
    else if (upperType === 'DRAGON') impact = 72;

    teamCandidates.push({
      timeSec,
      timeLabel: formatClock(timeSec),
      kind: 'objective',
      summary: `${label}${mine ? '獲得' : '喪失'}`,
      impact,
    });
  }

  // 6. Teamfights (cluster CHAMPION_KILL within 25s with >= 3 kills)
  const killEvents = allEvents
    .filter((ev) => ev.type === 'CHAMPION_KILL')
    .sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0));

  let tfCluster = [];
  const flushTeamfight = () => {
    if (tfCluster.length < 3) {
      tfCluster = [];
      return;
    }
    const first = tfCluster[0];
    const timeSec = Math.round(Number(first.timestamp || 0) / 1000);
    let myTeamKills = 0;
    let enemyTeamKills = 0;
    let iDied = false;
    let iParticipated = false;

    for (const k of tfCluster) {
      const killerId = Number(k.killerId || 0);
      const victimId = Number(k.victimId || 0);
      const assists = Array.isArray(k.assistingParticipantIds) ? k.assistingParticipantIds.map(Number) : [];
      const victimTeam = participantMap.get(victimId)?.teamId;
      if (victimTeam && victimTeam !== myTeamId) myTeamKills += 1;
      else if (victimTeam === myTeamId) enemyTeamKills += 1;

      if (victimId === me.participantId) iDied = true;
      if (killerId === me.participantId || victimId === me.participantId || assists.includes(me.participantId)) {
        iParticipated = true;
      }
    }

    const area = classifyMapArea(first.position, myTeamId);
    const outcome =
      myTeamKills > enemyTeamKills ? '勝ち' : myTeamKills < enemyTeamKills ? '負け' : '互角';
    const selfTag = iDied ? '・自デス' : iParticipated ? '・関与' : '・不参加';
    teamCandidates.push({
      timeSec,
      timeLabel: formatClock(timeSec),
      kind: 'teamfight',
      summary: `集団戦 ${myTeamKills}-${enemyTeamKills} ${outcome} (${area.areaLabel}${selfTag})`,
      impact: Math.min(96, 74 + tfCluster.length * 4 + (iDied ? 4 : 0)),
    });
    tfCluster = [];
  };

  for (const k of killEvents) {
    if (
      tfCluster.length > 0 &&
      Number(k.timestamp || 0) - Number(tfCluster[tfCluster.length - 1].timestamp || 0) > 25_000
    ) {
      flushTeamfight();
    }
    tfCluster.push(k);
  }
  flushTeamfight();

  // 7. Large team gold swings
  let prevTeamDiff = null;
  for (const frame of frames) {
    const timeSec = Math.round(Number(frame?.timestamp || 0) / 1000);
    if (!frame?.participantFrames) continue;
    let myTeamGold = 0;
    let enemyTeamGold = 0;
    for (const [pid, info] of participantMap.entries()) {
      const pf = getParticipantFrame(frame, pid);
      if (!pf) continue;
      if (info.teamId === myTeamId) myTeamGold += Number(pf.totalGold || 0);
      else enemyTeamGold += Number(pf.totalGold || 0);
    }
    const diff = myTeamGold - enemyTeamGold;
    if (prevTeamDiff !== null) {
      const delta = diff - prevTeamDiff;
      if (Math.abs(delta) >= 1800) {
        const sign = delta >= 0 ? `+${delta}` : `${delta}`;
        teamCandidates.push({
          timeSec,
          timeLabel: formatClock(timeSec),
          kind: 'gold_swing',
          summary: `チームGold大幅変動 (${sign}G / 累計差 ${diff >= 0 ? `+${diff}` : diff}G)`,
          impact: Math.min(90, 62 + Math.round(Math.abs(delta) / 150)),
        });
      }
    }
    prevTeamDiff = diff;
  }

  return {
    lane: dedupeAndPickTop(laneCandidates, 3, 25),
    team: dedupeAndPickTop(teamCandidates, 5, 30),
  };
}

/**
 * Stage 1: Compresses raw Riot Match-V5 + Timeline (~2-4MB) into a compact `coach_digest` (~4-9KB JSON).
 */
export function buildCoachDigest({
  match,
  timeline,
  puuid = null,
  riotId = null,
  champion = null,
  rawBytes = null,
}) {
  if (!match?.info?.participants || !Array.isArray(match.info.participants)) {
    throw new Error('Match-V5 JSON に info.participants がありません');
  }
  if (!timeline?.info?.frames || !Array.isArray(timeline.info.frames)) {
    throw new Error('Match-V5 Timeline JSON に info.frames がありません');
  }
  if (match.metadata?.matchId && timeline.metadata?.matchId &&
      match.metadata.matchId !== timeline.metadata.matchId) {
    throw new Error('Match-V5 と Timeline の試合 ID が一致しません');
  }

  const participants = match.info.participants;
  const me = resolveTargetParticipant(participants, { puuid, riotId, champion });
  const enemy = resolveLaneOpponent(participants, me);

  const myChampion = toCanonicalChampionName(me.championName || '');
  const enemyChampion = enemy ? toCanonicalChampionName(enemy.championName || '') : null;
  const myPos = participantPosition(me);

  const participantMap = new Map();
  const enemyParticipantMap = new Map();
  const botEnemyIds = new Set();
  let myTeamTotalKills = 0;

  for (const p of participants) {
    const pid = Number(p.participantId);
    const canonical = toCanonicalChampionName(p.championName || '');
    const role = participantPosition(p);
    const rec = {
      participantId: pid,
      teamId: Number(p.teamId),
      champion: canonical,
      role,
    };
    participantMap.set(pid, rec);
    if (rec.teamId === me.teamId) {
      myTeamTotalKills += Number(p.kills || 0);
    } else {
      enemyParticipantMap.set(pid, rec);
      if (role === 'BOTTOM' || role === 'UTILITY') {
        botEnemyIds.add(pid);
      }
    }
  }

  let gameDurationSec = Number(match.info.gameDuration || 0);
  if (gameDurationSec > 100_000) {
    // Legacy Match-V5 responses without gameEndTimestamp encoded duration in ms.
    gameDurationSec = Math.round(gameDurationSec / 1000);
  }
  const durationMinutes = Math.max(1, gameDurationSec / 60);

  const kills = Number(me.kills || 0);
  const deathsCount = Number(me.deaths || 0);
  const assists = Number(me.assists || 0);
  const kdaRatio = deathsCount === 0 ? round2(kills + assists) : round2((kills + assists) / deathsCount);

  const rawKp =
    typeof me?.challenges?.killParticipation === 'number' && Number.isFinite(me.challenges.killParticipation)
      ? me.challenges.killParticipation * 100
      : myTeamTotalKills > 0
        ? ((kills + assists) / myTeamTotalKills) * 100
        : 0;
  const kpPercent = round1(Math.max(0, Math.min(100, rawKp)));

  const totalCs = Number(me.totalMinionsKilled || 0) + Number(me.neutralMinionsKilled || 0);
  const csPerMin = round1(totalCs / durationMinutes);

  const frames = [...timeline.info.frames].sort((a, b) => Number(a?.timestamp || 0) - Number(b?.timestamp || 0));
  const allEvents = [];
  for (const frame of frames) {
    if (Array.isArray(frame?.events)) {
      for (const ev of frame.events) {
        if (ev && typeof ev === 'object') allEvents.push(ev);
      }
    }
  }
  allEvents.sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0));

  const snapshots = buildSnapshots(frames, me.participantId, enemy?.participantId || null, gameDurationSec);

  // Extract structured log of ALL deaths
  const deaths = [];
  const latestLevelUps = new Map();
  for (const ev of allEvents) {
    if (ev.type === 'LEVEL_UP' && Number.isInteger(ev.level) && ev.level > 0) {
      latestLevelUps.set(Number(ev.participantId), ev);
    }
    if (ev.type !== 'CHAMPION_KILL' || Number(ev.victimId) !== Number(me.participantId)) continue;
    const tsMs = Number(ev.timestamp || 0);
    const timeSec = Math.round(tsMs / 1000);
    const frameAtDeath = findLatestFrameAtOrBefore(frames, tsMs);
    const levelAtDeath = (id) => {
      const participantFrame = getParticipantFrame(frameAtDeath, id);
      const levelUp = latestLevelUps.get(Number(id));
      if (levelUp && (!participantFrame || levelUp.timestamp >= frameAtDeath.timestamp)) {
        return levelUp.level;
      }
      return participantFrame ? Number(participantFrame.level || 1) : null;
    };
    const myLevel = levelAtDeath(me.participantId) ?? 1;
    const enemyLevel = enemy ? levelAtDeath(enemy.participantId) : null;

    const killerId = Number(ev.killerId || 0);
    const assistIds = Array.isArray(ev.assistingParticipantIds) ? ev.assistingParticipantIds.map(Number) : [];
    const involvedIds = [...new Set([killerId, ...assistIds].filter((id) => id > 0 && enemyParticipantMap.has(id)))];

    const classification = classifyDeath({
      timeSec,
      myPos,
      myLevel,
      killerId,
      involvedIds,
      enemyParticipantMap,
      laneOpponentId: enemy?.participantId || null,
      botEnemyIds,
    });

    const killerInfo =
      killerId > 0 && participantMap.has(killerId)
        ? {
            champion: participantMap.get(killerId).champion,
            role: participantMap.get(killerId).role,
          }
        : { champion: 'Turret/Minion', role: 'ENV' };

    const involvedEnemies = involvedIds.map((id) => ({
      champion: enemyParticipantMap.get(id).champion,
      role: enemyParticipantMap.get(id).role,
    }));

    const areaInfo = classifyMapArea(ev.position, me.teamId);

    deaths.push({
      index: deaths.length + 1,
      timeSec,
      timeLabel: formatClock(timeSec),
      phase:
        timeSec <= EARLY_LANE_END_SEC
          ? 'early_lane'
          : timeSec <= LANE_PHASE_END_SEC
            ? 'lane'
            : timeSec <= 1500
              ? 'mid'
              : 'late',
      myLevel,
      enemyLevel,
      area: areaInfo.area,
      areaLabel: areaInfo.areaLabel,
      killer: killerInfo,
      involvedEnemies,
      enemyCount: involvedEnemies.length,
      ...classification,
    });
  }

  const deathSummary = {
    total: deaths.length,
    earlyLane: deaths.filter((d) => d.isEarlyLane).length,
    lanePhase: deaths.filter((d) => d.isLanePhase).length,
    soloLaneDeaths: deaths.filter((d) => d.isSoloLaneDeath).length,
    gankDeaths: deaths.filter((d) => d.isGank).length,
    lane2v2Deaths: deaths.filter((d) => d.category === 'lane_2v2_death').length,
    teamfightDeaths: deaths.filter((d) => d.isTeamfight).length,
    caughtOutDeaths: deaths.filter((d) => d.category === 'caught_out').length,
  };

  const enemyWithCanonical = enemy ? { ...enemy, canonicalChampion: enemyChampion } : null;
  const keyMoments = extractKeyMoments({
    frames,
    allEvents,
    me,
    enemy: enemyWithCanonical,
    myPos,
    participantMap,
    deaths,
  });

  const playedTs = Number(match.info.gameEndTimestamp || match.info.gameStartTimestamp || match.info.gameCreation || 0);
  const playedAt = playedTs > 0 ? new Date(playedTs).toISOString() : null;

  const computedRawBytes =
    typeof rawBytes === 'number' && Number.isFinite(rawBytes) && rawBytes > 0
      ? Math.round(rawBytes)
      : Buffer.byteLength(JSON.stringify(match), 'utf8') + Buffer.byteLength(JSON.stringify(timeline), 'utf8');

  const digest = {
    schema: 'lanepin-coach-digest/v1',
    meta: {
      matchId: match?.metadata?.matchId || 'unknown_match',
      patch: extractPatchVersion(match.info.gameVersion),
      queueId: Number(match.info.queueId || 0),
      playedAt,
      gameDurationSec,
      durationLabel: formatClock(gameDurationSec),
      win: Boolean(me.win),
      teamSide: me.teamId === 100 ? 'blue' : 'red',
      lane: myPos,
      role: me.role || myPos,
      riotId: participantRiotId(me),
      myChampion,
      enemyChampion,
      kda: { kills, deaths: deathsCount, assists, ratio: kdaRatio },
      kpPercent,
      totalCs,
      csPerMin,
      goldEarned: Number(me.goldEarned || 0),
      vision: {
        score: Number(me.visionScore || 0),
        controlWards: Number(me.visionWardsBoughtInGame || 0),
        wardsPlaced: Number(me.wardsPlaced || 0),
        wardsKilled: Number(me.wardsKilled || 0),
      },
    },
    snapshots,
    deathSummary,
    deaths,
    keyMoments,
    compression: {
      rawBytes: computedRawBytes,
      digestBytes: 0,
      ratio: 1,
      ratioLabel: '1/1',
      savedPercent: 0,
    },
  };

  // The compression metadata itself changes the serialized byte count.
  let bytes = Buffer.byteLength(JSON.stringify(digest));
  for (let attempt = 0; attempt < 16; attempt += 1) {
    digest.compression = {
      rawBytes: computedRawBytes,
      digestBytes: bytes,
      ratio: round1(computedRawBytes / bytes),
      ratioLabel: `1/${Math.max(1, Math.round(computedRawBytes / bytes))}`,
      savedPercent: round2((1 - bytes / computedRawBytes) * 100),
    };
    const measured = Buffer.byteLength(JSON.stringify(digest));
    if (measured === bytes) break;
    bytes = measured;
  }
  digest.compression.digestBytes = bytes;

  return digest;
}

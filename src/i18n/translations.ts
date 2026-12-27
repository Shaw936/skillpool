import { GAME_CONFIG } from '../config/gameConfig';
import type { AssignedGroup, CharacterId, FoulReason } from '../types/game';

export type Locale = 'zh' | 'en';

export const DEFAULT_PLAYER_NAMES: Record<Locale, { 1: string; 2: string }> = {
  zh: { 1: '玩家 1', 2: '玩家 2' },
  en: { 1: 'Player 1', 2: 'Player 2' },
};

export interface Translations {
  documentTitle: string;
  select: {
    badge: string;
    title: string;
    subtitle: string;
    breaksFirst: string;
    secondTurn: string;
    playerNameAria: (pid: 1 | 2) => string;
    controlsPower: string;
    controlsSkill: string;
    controlsFine: string;
    touchControlsAim: string;
    touchControlsSkill: string;
    touchControlsMenu: string;
    touchCharacterText?: Partial<
      Record<
        CharacterId,
        { summary?: string; bulletOverrides?: Partial<Record<number, string>> }
      >
    >;
    startMatch: (p1Char: string, p2Char: string) => string;
    ruleEightBall: string;
    ruleSnooker: string;
    lawrence: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
      stats: Array<{ label: string; value: number }>;
    };
    jebson: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
      stats: Array<{ label: string; value: number }>;
    };
    yun: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
      stats: Array<{ label: string; value: number }>;
    };
    rudeus: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
      stats: Array<{ label: string; value: number }>;
    };
    esdeath: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
      stats: Array<{ label: string; value: number }>;
    };
    reze: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
      stats: Array<{ label: string; value: number }>;
    };
    mikasa: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
      stats: Array<{ label: string; value: number }>;
    };
    celeste: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
      stats: Array<{ label: string; value: number }>;
    };
  };
  hud: {
    turnTitle: (turn: number) => string;
    breakShot: string;
    ballInHand: string;
    openTable: string;
    groupsLocked: string;
    activeTurn: string;
    placeCueBall: string;
    clearedTargetEight: string;
    groupPrefix: string;
    shotsLabel: (n: number) => string;
    foulsLabel: (n: number) => string;
    streakBadge: (n: number) => string;
    openTableHint: string;
    pocketEightToWin: string;
    ballTooltip: (id: number) => string;
    lawrenceSkillHeader: string;
    lawrenceReady: string;
    toastDominantStreak: string;
    toastSmashRefreshed: string;
    jebsonSkillHeader: string;
    jebsonReady: (cd: number) => string;
    yunSkillHeader: string;
    yunReady: (cd: number) => string;
    yunOpenTableLocked: string;
    yunOpenTableBtn: string;
    yunActiveBtn: string;
    yunActivateBtn: string;
    rudeusSkillHeader: string;
    rudeusReady: (cd: number) => string;
    rudeusActiveBtn: string;
    rudeusActivateBtn: string;
    toastRudeusRefreshed: string;
    rudeusPickCuePrompt: string;
    esdeathSkillHeader: string;
    esdeathReady: (cd: number) => string;
    esdeathActiveBtn: string;
    esdeathActivateBtn: string;
    esdeathPickPocketPrompt: string;
    esdeathPocketSelectedHint: string;
    toastEsdeathRefreshed: string;
    rezeSkillHeader: string;
    rezeReady: (cd: number) => string;
    rezeActiveBtn: string;
    rezeActivateBtn: string;
    mikasaSkillHeader: string;
    mikasaReady: (cd: number) => string;
    mikasaActiveBtn: string;
    mikasaActivateBtn: string;
    toastMikasaRefreshed: string;
    celesteSkillHeader: string;
    celesteReady: (cd: number) => string;
    celesteActivateBtn: string;
    celesteCancelBtn: string;
    celesteCommittedBtn: string;
    celestePickPositionPrompt: string;
    celestePickDirectionPrompt: string;
    snookerTitle: (turn: number) => string;
    snookerScore: (pts: number) => string;
    snookerBreak: (pts: number) => string;
    snookerRedsLeft: (n: number) => string;
    snookerTargetRed: string;
    snookerTargetColor: string;
    snookerEndgameTarget: (colorName: string) => string;
    cooldownLeft: (n: number) => string;
    armedCancel: string;
    activateSkill: string;
    insightActive: string;
    activateInsight: string;
    cdShort: (n: number) => string;
    muteTitle: string;
    unmuteTitle: string;
    rosterBtn: string;
    restartBtn: string;
    powerBoosted: string;
    powerNormal: string;
    lastShotSpeed: string;
    driftLabel: string;
    fineAimBadge: string;
    footerBallInHand: string;
    footerShooting: string;
    footerAiming: string;
    keySkill: string;
    keyJump: string;
    keyCurve: string;
    keyFine: string;
    keyAngle: string;
    keyCancel: string;
    rightClick: string;
    shotNormalLabel: string;
    shotJumpLabel: string;
    shotCurveOff: string;
    shotCurveLeft: string;
    shotCurveRight: string;
    jumpLowPowerHint: string;
    jebsonSynergyHint: string;
  };
  modal: {
    overline: string;
    winnerTitle: (name: string, charName: string) => string;
    groupLabel: (groupText: string) => string;
    statsLine: (shots: number, fouls: number) => string;
    changeRoster: string;
    rematch: string;
  };
  settings: {
    buttonLabel: string;
    title: string;
    sensitivityLabel: string;
    sensitivityDesc: string;
    presetSlow: string;
    presetNormal: string;
    presetFast: string;
    soundLabel: string;
    soundOn: string;
    soundOff: string;
    languageLabel: string;
    switchUiTitle: string;
    switchToDesktop: string;
    switchToMobile: string;
    resetDefault: string;
    done: string;
  };
  online: {
    modeLocal: string;
    modeOnline: string;
    notConfiguredTitle: string;
    notConfiguredDesc: string;
    notConfiguredSteps: string[];
    backToLocal: string;
    yourNickname: string;
    nicknamePlaceholder: string;
    createRoomTitle: string;
    createRoomDesc: string;
    createRoomBtn: string;
    creatingBtn: string;
    joinRoomTitle: string;
    joinRoomDesc: string;
    roomCodePlaceholder: string;
    joinRoomBtn: string;
    joiningBtn: string;
    spectateBtn: string;
    spectatorsCount: (n: number, max: number) => string;
    spectatorBenchTitle: (n: number, max: number) => string;
    spectatorEmptySeat: string;
    spectatorWaitingMatch: string;
    moveToSpectator: string;
    takePlayerSeat: string;
    spectatingLiveBadge: (n: number, max: number) => string;
    urlInviteDetected: (code: string) => string;
    roomCodeLabel: string;
    copyCode: string;
    copyLink: string;
    copied: string;
    leaveRoom: string;
    playersCount: (n: number) => string;
    hostTag: string;
    guestTag: string;
    youTag: string;
    onlineTag: string;
    waitingOpponent: string;
    waitingOpponentHint: string;
    opponentLeftWarn: string;
    readyBadge: string;
    notReadyBadge: string;
    clickReady: string;
    cancelReady: string;
    startOnlineMatch: string;
    waitingBothReady: string;
    waitingHostStart: string;
    stage1SyncConfirmed: (p1: string, p2: string) => string;
    waitingOpponentShot: string;
    waitingOpponentBallInHand: string;
    syncingTurnResult: string;
    onlineRoomBadge: (code: string) => string;
    disconnectTitle: string;
    disconnectDesc: string;
    retryReconnect: string;
    dismissDisconnect: string;
    backToLobby: string;
    returnToRoom: string;
    surrenderBtn: string;
    surrenderConfirmTitle: string;
    surrenderConfirmDesc: string;
    surrenderConfirmBtn: string;
    surrenderCancelBtn: string;
    rematchRequested: string;
    opponentWantsRematch: string;
    acceptRematch: string;
    waitingRematchConfirm: string;
    errors: {
      not_configured: string;
      invalid_code: string;
      room_full: string;
      room_not_found: string;
      connection_failed: string;
    };
  };
  mobile: {
    rotateTitle: string;
    rotateDesc: string;
    continuePortrait: string;
    pullLabel: string;
    pullLabelHorizontal: string;
    cancelLabel: string;
    fineAimBtn: string;
    touchAimHint: string;
    touchBihHint: string;
    touchBihConfirm: string;
    closeMenu: string;
    turnLabel: string;
    settingsSensitivityDesc: string;
    initialBreakHint: (p1Name: string) => string;
    mikasaAnchorHint: (name: string) => string;
    celestePickPositionPrompt: string;
    celestePickDirectionPrompt: string;
    celesteCancelShort: string;
    celesteDeployedShort: string;
  };
  banners: {
    initialBreak: (p1Name: string) => string;
    cueBallPlaced: (name: string) => string;
    lawrenceFired: (speed: number) => string;
    lawrenceDominantStreak: (name: string, count: number) => string;
    lawrenceCooldownRefreshed: string;
    jebsonFired: string;
    yunFired: string;
    rudeusFired: string;
    rudeusCooldownRefreshed: string;
    rudeusCooldownReduced: (n: number) => string;
    rudeusCueSelected: (name: string) => string;
    esdeathFired: string;
    esdeathCooldownRefreshed: string;
    rezeFired: string;
    mikasaFired: string;
    mikasaAnchorPlanted: (name: string) => string;
    mikasaGrappleDone: (name: string) => string;
    mikasaCooldownRefreshed: string;
    celestePlaced: (name: string) => string;
    celesteFired: string;
    celesteCancelled: string;
    rezeBurnNoStreak: (shooterName: string, oppName: string) => string;
    snookerRezeBurnNoStreak: (shooterName: string, pts: number, oppName: string) => string;
    breakEightRespot: (name: string) => string;
    breakFoul: (reason: string, oppName: string) => string;
    breakPocketContinue: (name: string, count: number) => string;
    breakNoPocket: (oppName: string) => string;
    earlyEightLoss: (name: string) => string;
    eightFoulLoss: (name: string, reason: string) => string;
    cleanEightWin: (name: string) => string;
    surrenderWinReason: (surrendererName: string, winnerName: string) => string;
    winnerBanner: (winnerName: string, reason: string) => string;
    congratsWinner: (winnerName: string) => string;
    foulBallInHand: (shooterName: string, reason: string, oppName: string) => string;
    openLockCleared: (name: string, groupName: string) => string;
    openLockContinue: (name: string, groupName: string) => string;
    openNoPocket: (oppName: string) => string;
    assignedCleared: (name: string, groupName: string) => string;
    assignedStreak: (name: string, count: number) => string;
    switchTurnTargetEight: (oppName: string) => string;
    switchTurnTargetGroup: (oppName: string, groupName: string) => string;
    snookerInitialBreak: (p1Name: string) => string;
    snookerFoul: (
      shooterName: string,
      reason: string,
      oppName: string,
      penalty: number,
      scratched: boolean
    ) => string;
    snookerPotRed: (name: string, count: number, currentBreak: number) => string;
    snookerPotColor: (
      name: string,
      colorName: string,
      pts: number,
      currentBreak: number,
      toEndgame: boolean
    ) => string;
    snookerEndgamePot: (
      name: string,
      pottedColorName: string,
      nextColorName: string,
      currentBreak: number
    ) => string;
    snookerRespottedBlack: (tiedScore: number) => string;
    snookerFrameWin: (winnerName: string, p1Score: number, p2Score: number) => string;
    snookerSwitchTurn: (oppName: string, targetLabel: string) => string;
  };
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  zh: {
    documentTitle: '技能美式八球 · 2D 8-Ball Skill Pool',
    select: {
      badge: '本地双人技能台球 · Standard 8-Ball Pool',
      title: '技能美式八球',
      subtitle:
        '两位玩家各自选择出战角色（支持互选或镜像对局）。采用标准美式八球规则：开放球台锁定全色/花色、犯规授予全场自由球、清台后合法打进 8 号黑八获胜。',
      breaksFirst: '先手开球',
      secondTurn: '后手迎战',
      playerNameAria: (pid) => `玩家 ${pid} 名称`,
      controlsPower: '左键拖拽 / 按住 Space 蓄力',
      controlsSkill: '按 Q 开关专属技能',
      controlsFine: 'Shift 微调 · 右键 / Esc 取消',
      touchControlsAim: '台面滑动瞄准 · 右侧蓄力杆下拉后松手击球',
      touchControlsSkill: '左侧悬浮按钮：技能、微调与杆法',
      touchControlsMenu: '轻点台面显示菜单 · 点空白处收起',
      startMatch: (p1Char, p2Char) => `开始双人对战（${p1Char} VS ${p2Char}）`,
      ruleEightBall: '美式八球',
      ruleSnooker: '斯诺克',
      lawrence: {
        roleTag: '力量型 · 震撼冲击波与袋口扩张',
        shortTag: '重击·扩袋',
        skillName: '狂暴重击',
        summary: '200% 精准重击并随蓄力扩大球袋，首撞释放冲击波，技能期间母球洗袋免犯规并原地袋口旁重生。',
        bullets: [
          `出杆力度提升至 200%（最高速度 ×${GAME_CONFIG.skills.lawrence.powerMultiplier}），并随蓄力程度扩大 6 个球袋（满蓄力最大 ×${GAME_CONFIG.skills.lawrence.pocketScaleMax}）`,
          '首撞目标球时释放「震撼冲击波」，将周围贴球与死球强行震散',
          '技能期间母球进袋不判洗袋犯规，停球后自动在进袋球袋旁重新生成；斯诺克误进非目标球将自动复位且无罚分',
          `冷却 ${GAME_CONFIG.skills.lawrence.cooldownShots} 次己方出杆；打进己方目标球立即刷新冷却`,
        ],
        stats: [
          { label: '爆发力度', value: 99 },
          { label: '控球精度', value: 84 },
          { label: '战术推演', value: 72 },
        ],
      },
      jebson: {
        roleTag: '策略型 · 精准翻袋与走位',
        shortTag: '轨迹·零偏差',
        skillName: '轨迹洞察',
        summary: '精准推演多段碰库反弹与目标球分离走位，掌控球局节奏。',
        bullets: [
          `预演母球最多 ${GAME_CONFIG.skills.jebson.maxCueBounces} 次碰库 + 目标球（含 ${GAME_CONFIG.skills.jebson.maxTargetBounces} 次碰库）完整路线与分离方向`,
          `开启技能后本杆碰库零偏差（普通击球碰库含 ±${GAME_CONFIG.physics.normalCushionDeviationDeg}° 偏差），100% 精准贴合预演轨迹`,
          `开启后本回合锁定生效（不可取消），出杆后进入 ${GAME_CONFIG.skills.jebson.cooldownShots} 次己方正常出杆冷却`,
        ],
        stats: [
          { label: '爆发力度', value: 65 },
          { label: '控球精度', value: 96 },
          { label: '战术推演', value: 98 },
        ],
      },
      yun: {
        roleTag: '幻影型 · 穿透障碍与穿库折跃',
        shortTag: '穿球·穿库',
        skillName: '幽灵母球 · 穿库折跃',
        summary: '化母球为幽灵虚影，穿透对手球与黑八，并首次撞库从正对面库边瞬间折跃穿出。',
        bullets: [
          '穿透对手球与 8 号黑八（清台前），仍正常撞击己方目标球（清台后可正常击打黑八）',
          '幽灵传导：母球首次撞击的目标球本杆内也进入幽灵状态，可穿透对手球与黑八（清台前），正常碰库进袋',
          '穿库折跃（每杆 1 次）：母球首次撞库时不反弹，从正对面库边同坐标穿出并保持方向与速度',
          `开放球台可用；使用后冷却 ${GAME_CONFIG.skills.yun.cooldownShots} 次己方正常出杆（进袋仍正常判洗袋）`,
        ],
        stats: [
          { label: '爆发力度', value: 74 },
          { label: '控球精度', value: 90 },
          { label: '战术推演', value: 96 },
        ],
      },
      rudeus: {
        roleTag: '分身型 · 三重分身与母球切换',
        shortTag: '分身·切本体',
        skillName: '三重分身',
        summary: '母球两侧分出等速双分身并保留至己方下回合，下回合可任选三颗母球之一作为本体！',
        bullets: [
          '开启后下一次击球，在母球左右两侧各分出 1 颗分身母球，与本体保持完全相同的速度与方向',
          '未进袋的分身母球会保留至己方下一回合：下回合开始时可点击三颗母球中的任意一颗成为本体母球，其余两颗随即消失',
          '分身母球与本体互不碰撞，落袋不计洗袋犯规',
          `开局就绪，基础冷却 ${GAME_CONFIG.skills.rudeus.cooldownShots} 回合；每合法打进 1 颗己方目标球减少 1 回合冷却（未出杆可按 Q 免费取消）`,
        ],
        stats: [
          { label: '爆发力度', value: 86 },
          { label: '控球精度', value: 82 },
          { label: '战术推演', value: 94 },
        ],
      },
      esdeath: {
        roleTag: '防守控场型 · 霜封袋口与寒冰路径',
        shortTag: '封袋·冰路',
        skillName: '冰霜领域',
        summary: '标记指定袋口在对手回合升起弹性冰墙，并沿母球路线凝结寒冰路径，释放后进球立刻刷新冷却。',
        bullets: [
          '激活后在 6 个袋口中点选 1 个标记：己方回合冰墙不会升起（正常进袋），轮到对手回合时冰墙立刻升起，任意球（含黑八、母球）撞上都会弹性反弹回台面（计为合法碰库）',
          '本杆母球走过的地方会凝结出寒冰路径，对手回合任意球滑入冰带时摩擦力大幅降低，并会产生明显的打滑偏移（艾斯德斯免疫己方寒冰路径）。',
          '冰封袋口与寒冰路径持续至对手下一回合结束（切回己方时融化清除）',
          `开局就绪，基础冷却 ${GAME_CONFIG.skills.esdeath.cooldownShots} 回合；释放技能本杆合法打进己方目标球立刻刷新冷却（未出杆可免费取消）`,
        ],
        stats: [
          { label: '爆发力度', value: 74 },
          { label: '控球精度', value: 88 },
          { label: '战术推演', value: 97 },
        ],
      },
      reze: {
        roleTag: '爆破型 · 炸弹导弹与定时炸弹',
        shortTag: '导弹·炸弹',
        skillName: '炸弹导弹',
        summary: '化身炸弹导弹直接烧毁首撞球并引发巨大冲击波，被动得分在球台埋下多功能炸弹。',
        bullets: [
          '主动【炸弹导弹】：母球化身导弹，首撞目标球直接烧毁（八球模式无法烧毁黑八；仅导弹烧毁得分不触发连击），并以其为中心引爆巨大冲击波弹开周围球',
          '被动【定时炸弹】：己方合法得分后在球台随机空位生成 1 颗炸弹（己方同时最多存在 3 颗），触碰后销毁',
          '炸弹触发效果：母球触碰速度 +20%（方向不变）；己方球（含清台后黑八）触碰直接烧毁得分且可连击；对手球触碰引发小范围冲击波',
          `开局就绪，主动技能冷却 ${GAME_CONFIG.skills.reze.cooldownShots} 次己方出杆（未出杆可按 Q 免费取消）`,
        ],
        stats: [
          { label: '爆发力度', value: 98 },
          { label: '控球精度', value: 80 },
          { label: '战术推演', value: 92 },
        ],
      },
      mikasa: {
        roleTag: '机动型 · 双态钩索锚点与进球刷新',
        shortTag: '锚点·双态拉回',
        skillName: '立体机动钩索',
        summary: '发射钢索在库边钉下锚点：再按一次 Q 凌空拉回（免出杆），或直接正常击球在首撞后沿平面拉向锚点撞开路径球！',
        bullets: [
          '一段【钉入锚点】：按 Q 朝瞄准方向的库边发射钢索标记锚点',
          '二段分支 A【空中拉回】：再按一次 Q 将母球从空中飞越全桌落在库边（不碰球、不计出杆，落地后可立即出杆）',
          '二段分支 B【首撞平面拉回】：标记锚点后直接正常击球，母球撞击首颗目标球后立刻沿台面平面拉向锚点并击退路径上的球',
          `基础冷却 ${GAME_CONFIG.skills.mikasa.cooldownShots} 回合；任意时刻合法打进己方目标球立即刷新技能冷却！`,
        ],
        stats: [
          { label: '爆发力度', value: 82 },
          { label: '控球精度', value: 95 },
          { label: '战术推演', value: 96 },
        ],
      },
      celeste: {
        roleTag: '控场型 · 定向加速与中轴吸附',
        shortTag: '导流·加速',
        skillName: '定向加速导流带',
        summary:
          '在台面布下可旋转的导流带：带上的球都被吸向中轴，母球和它本杆击中的球还会沿箭头加速，持续到玛德琳的下一回合开始。',
        bullets: [
          '按 Q 分两步布置：先选落点，再定箭头方向（落点可越过台边，超出部分自动裁掉；滚轮 / R 可微调方向，确认前可免费取消）',
          `母球沿箭头加速至最高 ${GAME_CONFIG.skills.celeste.drive.cue.maxSpeed} px/s，本杆被母球击中的球最高 ${GAME_CONFIG.skills.celeste.drive.cueHit.maxSpeed} px/s；首次上带还会额外提速一次（分别 +${GAME_CONFIG.skills.celeste.drive.cue.entryBoost} / +${GAME_CONFIG.skills.celeste.drive.cueHit.entryBoost} px/s），若上带后才被母球击中则当场获得`,
          '未被母球击中的球（含分身球）只受中轴吸附，不会沿箭头加速，也没有上带提速；离带后按当时速度自由滚动，跳球不受影响',
          `己方本杆与对手整个回合持续生效，切回玛德琳的下一回合立即收回；开局就绪，冷却 ${GAME_CONFIG.skills.celeste.cooldownShots} 次己方出杆（合法进球不刷新冷却）`,
          `每次有被母球击中的球经过导流带并成功落袋，导流带的长和宽会缩至当前的 ${Math.round(GAME_CONFIG.skills.celeste.potShrinkFactor * 100)}%（每轮回充后最多缩小 ${GAME_CONFIG.skills.celeste.maxShrinkCount} 次）；每次换到新玩家回合开始时，场上的导流带会自动回充至初始大小（约 ${((GAME_CONFIG.skills.celeste.restoreWakeMs + GAME_CONFIG.skills.celeste.restoreExtendMs + GAME_CONFIG.skills.celeste.restoreSettleMs) / 1000).toFixed(1)} 秒的延展光效，不阻塞操作）`,
        ],
        stats: [
          { label: '爆发力度', value: 68 },
          { label: '控球精度', value: 96 },
          { label: '战术推演', value: 96 },
        ],
      },
      touchCharacterText: {
        rudeus: {
          bulletOverrides: {
            3: `开局就绪，基础冷却 ${GAME_CONFIG.skills.rudeus.cooldownShots} 回合；每合法打进 1 颗己方目标球减少 1 回合冷却（未出杆可再次点按技能按钮免费取消）`,
          },
        },
        reze: {
          bulletOverrides: {
            3: `开局就绪，主动技能冷却 ${GAME_CONFIG.skills.reze.cooldownShots} 次己方出杆（未出杆可再次点按技能按钮免费取消）`,
          },
        },
        mikasa: {
          summary:
            '发射钢索在库边钉下锚点：再次点按技能按钮凌空拉回（免出杆），或直接正常击球在首撞后沿平面拉向锚点撞开路径球！',
          bulletOverrides: {
            0: '一段【钉入锚点】：点按技能按钮朝瞄准方向的库边发射钢索标记锚点',
            1: '二段分支 A【空中拉回】：再次点按技能按钮将母球从空中飞越全桌落在库边（不碰球、不计出杆，落地后可立即出杆）',
          },
        },
        celeste: {
          bulletOverrides: {
            0: '点按技能按钮分两步布置：先拖动触屏选落点，再滑动调整箭头方向（落点可越过台边，超出部分自动裁掉；确认前再次点按技能按钮可免费取消）',
          },
        },
      },
    },
    hud: {
      turnTitle: (turn) => `美式八球 · 第 ${turn} 回合`,
      breakShot: '开球回合',
      ballInHand: '全场自由球',
      openTable: '开放球台',
      groupsLocked: '已锁定花色',
      activeTurn: '当前回合',
      placeCueBall: '自由球摆放',
      clearedTargetEight: '已清台 · 目标：8 号黑八',
      groupPrefix: '花色：',
      shotsLabel: (n) => `出杆 ${n}`,
      foulsLabel: (n) => `犯规 ${n}`,
      streakBadge: (n) => `${n} 连击`,
      openTableHint: '开放球台（合法进袋后自动锁定花色）',
      pocketEightToWin: '击进 8 号黑八即获胜',
      ballTooltip: (id) => `${id}号球`,
      lawrenceSkillHeader: '狂暴重击 (200% · 扩袋 + 冲击波)',
      lawrenceReady: '就绪 · 扩袋 + 冲击波 + 免洗袋',
      toastDominantStreak: '狂暴连杆！',
      toastSmashRefreshed: '重击刷新！',
      jebsonSkillHeader: '轨迹洞察 (多段零偏差)',
      jebsonReady: (cd) => `就绪 · 冷却 ${cd} 回合`,
      yunSkillHeader: '幽灵母球 (穿透 + 穿库折跃)',
      yunReady: (cd) => `就绪 · 穿库折跃 · 冷却 ${cd} 回合`,
      yunOpenTableLocked: '开放球台不可用（锁定花色后解锁）',
      yunOpenTableBtn: '需锁定花色',
      yunActiveBtn: '幽灵态 (Q取消)',
      yunActivateBtn: '激活幽灵球 (Q)',
      rudeusSkillHeader: '三重分身 (保留分身 · 下回合切本体)',
      rudeusReady: (cd) => `就绪 · 进球减1冷却 · 冷却 ${cd} 回合`,
      rudeusActiveBtn: '分身就绪 (Q取消)',
      rudeusActivateBtn: '激活分身 (Q)',
      toastRudeusRefreshed: '分身就绪！',
      rudeusPickCuePrompt: '点击任意一颗母球作为本体（其余两颗将消失）',
      esdeathSkillHeader: '冰霜领域 (对手回合封袋 + 冰路)',
      esdeathReady: (cd) => `就绪 · 进己方球刷新 · 冷却 ${cd} 回合`,
      esdeathActiveBtn: '取消冰霜 (Q)',
      esdeathActivateBtn: '冰霜领域 (Q)',
      esdeathPickPocketPrompt: '请点击要封锁的袋口',
      esdeathPocketSelectedHint: '已标记冰墙袋口（仅对手回合升起；可点其他袋口切换）',
      toastEsdeathRefreshed: '冰霜刷新！',
      rezeSkillHeader: '炸弹导弹 (烧毁首球 + 巨型冲击波)',
      rezeReady: (cd) => `就绪 · 被动埋雷 · 冷却 ${cd} 回合`,
      rezeActiveBtn: '导弹就绪 (Q取消)',
      rezeActivateBtn: '炸弹导弹 (Q)',
      mikasaSkillHeader: '立体机动钩索 (锚点 · 空中/平面双态拉回)',
      mikasaReady: (cd) => `就绪 · 进球即刷新 · 冷却 ${cd} 回合`,
      mikasaActiveBtn: '空中拉回 (Q)',
      mikasaActivateBtn: '发射锚点 (Q)',
      toastMikasaRefreshed: '钩索刷新！',
      celesteSkillHeader: '定向加速导流带 (中轴吸附 · 持续到己方下回合)',
      celesteReady: (cd) => `就绪 · 吸附与加速 · 冷却 ${cd} 回合`,
      celesteActivateBtn: '布置导流带 (Q)',
      celesteCancelBtn: '取消布置 (Q)',
      celesteCommittedBtn: '已布置 · 出杆启动',
      celestePickPositionPrompt:
        '第 1 步 / 选位置：移动鼠标或拖动触屏选择落点（可越过台边，超出部分自动裁掉），点击或松手锁定；右键 / Esc / Q 取消',
      celestePickDirectionPrompt:
        '第 2 步 / 选方向：围绕落点移动鼠标或拖动触屏调整箭头，点击或松手释放（滚轮 / R 微调，Shift 反向；右键 / Esc / Q 取消）',
      snookerTitle: (turn) => `斯诺克 · 第 ${turn} 回合`,
      snookerScore: (pts) => `得分 ${pts}`,
      snookerBreak: (pts) => `单杆 +${pts}`,
      snookerRedsLeft: (n) => `剩余红球 ${n}`,
      snookerTargetRed: '目标：红球 (1分)',
      snookerTargetColor: '目标：任意彩球 (2–7分)',
      snookerEndgameTarget: (colorName) => `清彩阶段 · 目标：${colorName}`,
      cooldownLeft: (n) => `冷却中：还需 ${n} 次出杆`,
      armedCancel: '已激活 (Q取消)',
      activateSkill: '激活技能 (Q)',
      insightActive: '已激活 (已锁定)',
      activateInsight: '激活洞察 (Q)',
      cdShort: (n) => `冷却 ${n}`,
      muteTitle: '静音',
      unmuteTitle: '开启音效',
      rosterBtn: '选人',
      restartBtn: '重开',
      powerBoosted: '狂暴蓄力 (×2.0)',
      powerNormal: '蓄力力度',
      lastShotSpeed: '上杆初速:',
      driftLabel: '偏移:',
      fineAimBadge: '微调瞄准中 (Shift)',
      footerBallInHand: '自由球状态：移动鼠标寻找绿色合法位置，点击左键放置母球',
      footerShooting: '球体运动中，等待全部球静止后判定回合结果…',
      footerAiming: '操作：鼠标瞄准 · 按住左键拖拽或按住 Space 蓄力（蓄满停在 100%）· 按 Q 开关专属技能',
      keySkill: '技能',
      keyJump: '跳球',
      keyCurve: '弧线',
      keyFine: '微调',
      keyAngle: '角度',
      keyCancel: '取消',
      rightClick: '右键/',
      shotNormalLabel: '普通',
      shotJumpLabel: '跳球 (W)',
      shotCurveOff: '弧线 (E)',
      shotCurveLeft: '左弧 ↺ (E)',
      shotCurveRight: '右弧 ↻ (E)',
      jumpLowPowerHint: '力度不足（蓄力 ≥32% 才能有效越过障碍球）',
      jebsonSynergyHint: '轨迹洞察联动：已解锁完整跳球/弧线精准轨迹',
    },
    modal: {
      overline: '本局结束 · MATCH RESULT',
      winnerTitle: (name, charName) => `${name}（${charName}）获胜！`,
      groupLabel: (g) => `花色：${g}`,
      statsLine: (s, f) => `出杆 ${s} · 犯规 ${f}`,
      changeRoster: '重新选人',
      rematch: '再来一局',
    },
    settings: {
      buttonLabel: '设置',
      title: '游戏设置',
      sensitivityLabel: '球杆灵敏度',
      sensitivityDesc: '同时调节方向键/微调瞄准转速、拖拽拉杆距离与 Space 蓄力响应速度。',
      presetSlow: '精细 0.6×',
      presetNormal: '标准 1.0×',
      presetFast: '灵敏 1.5×',
      soundLabel: '碰撞音效',
      soundOn: '已开启',
      soundOff: '已静音',
      languageLabel: '界面语言',
      switchUiTitle: '切换界面版本',
      switchToDesktop: '电脑版',
      switchToMobile: '手机版',
      resetDefault: '恢复默认',
      done: '完成',
    },
    online: {
      modeLocal: '本地双人',
      modeOnline: '在线联机',
      notConfiguredTitle: '尚未配置 Supabase 环境变量',
      notConfiguredDesc:
        '在线联机模式基于 Supabase Realtime（纯前端 Broadcast + Presence，无需建表）。请先在项目根目录配置 .env 文件后重启预览；本地双人模式不受影响，可随时游玩。',
      notConfiguredSteps: [
        '复制项目根目录下的 .env.example 并重命名为 .env',
        '填入你的 VITE_SUPABASE_URL 与 VITE_SUPABASE_ANON_KEY',
        '保存后重启 Vite 开发服务器（npm run dev）即可开启房间联机',
      ],
      backToLocal: '切换到本地双人模式',
      yourNickname: '我的昵称',
      nicknamePlaceholder: '输入昵称',
      createRoomTitle: '创建联机房间',
      createRoomDesc: '自动生成 6 位易读房间号并成为房主（P1 · 先手开球），支持一键复制邀请链接。',
      createRoomBtn: '创建房间',
      creatingBtn: '正在创建…',
      joinRoomTitle: '加入好友房间',
      joinRoomDesc: '输入好友分享的 6 位房间号加入对战（2 名对战位 + 最多 3 个观战席，对战满员时自动进入观战）。',
      roomCodePlaceholder: '例如：A7K9M2',
      joinRoomBtn: '加入房间',
      joiningBtn: '正在加入…',
      spectateBtn: '观战',
      spectatorsCount: (n, max) => `观战 ${n}/${max}`,
      spectatorBenchTitle: (n, max) => `观战席 (${n}/${max})`,
      spectatorEmptySeat: '空观战位',
      spectatorWaitingMatch: '你当前在观战席，等待双方玩家准备就绪并开局（开局后将自动进入实时观战）…',
      moveToSpectator: '移至观战席',
      takePlayerSeat: '上座对战',
      spectatingLiveBadge: (n, max) => `实时观战中 · ${n}/${max}`,
      urlInviteDetected: (code) => `已从邀请链接自动识别房间号：${code}，点击「加入房间」即可进入！`,
      roomCodeLabel: '房间号',
      copyCode: '复制房间号',
      copyLink: '复制邀请链接',
      copied: '已复制',
      leaveRoom: '离开房间',
      playersCount: (n) => `在线 ${n}/2`,
      hostTag: '房主 · 先手开球',
      guestTag: '加入者 · 后手',
      youTag: '你',
      onlineTag: '在线',
      waitingOpponent: '等待好友加入…',
      waitingOpponentHint: '复制上方房间号或邀请链接发给好友，打开链接即可自动填入房间号。',
      opponentLeftWarn: '对手已离开或断开连接，正在等待重新加入…',
      readyBadge: '已准备',
      notReadyBadge: '未准备',
      clickReady: '准备就绪',
      cancelReady: '取消准备',
      startOnlineMatch: '开始联机对战',
      waitingBothReady: '等待双方都点击「准备就绪」…',
      waitingHostStart: '双方已就绪，等待房主点击「开始联机对战」…',
      stage1SyncConfirmed: (p1, p2) =>
        `联机房间同步成功！双方已收到开局广播（${p1} VS ${p2}）— 阶段 2 将正式接入在线台球对局同步。`,
      waitingOpponentShot: '观战中：等待对手瞄准并出杆…',
      waitingOpponentBallInHand: '观战中：等待对手摆放全场自由球…',
      syncingTurnResult: '正在同步回合校准结果…',
      onlineRoomBadge: (code) => `联机房间 ${code}`,
      disconnectTitle: '对手已断开连接',
      disconnectDesc: '检测到对手暂时离线或信号波动。可点击「尝试重连」重新同步在线状态，或关闭弹窗继续对局。',
      retryReconnect: '尝试重连',
      dismissDisconnect: '关闭继续',
      backToLobby: '返回联机大厅',
      returnToRoom: '返回房间',
      surrenderBtn: '投降',
      surrenderConfirmTitle: '确认投降？',
      surrenderConfirmDesc:
        '投降后将立即判对手赢得本局比赛。结算后双方仍留在房间内，可直接点击「再来一局」或「返回房间」更换角色。',
      surrenderConfirmBtn: '确认投降',
      surrenderCancelBtn: '取消',
      rematchRequested: '已发送再来一局请求，等待对手确认…',
      opponentWantsRematch: '对手请求再来一局！点击下方按钮立即重新开局。',
      acceptRematch: '同意再来一局',
      waitingRematchConfirm: '等待对手确认…',
      errors: {
        not_configured: '未检测到有效的 Supabase 配置，请检查 .env 文件。',
        invalid_code: '请输入有效的 6 位房间号。',
        room_full: '房间已满（2 名对战玩家与 3 个观战席均已满员），已自动退出频道。',
        room_not_found: '未找到该房间或房主已离开，请核对房间号后重试。',
        connection_failed: '连接 Supabase Realtime 失败，请检查网络或项目配置。',
      },
    },
    mobile: {
      rotateTitle: '建议横屏游玩',
      rotateDesc: '横屏模式下球台视野更大、单指滑动瞄准更精准，右侧提供独立竖向蓄力拉杆。',
      continuePortrait: '仍要竖屏继续',
      pullLabel: '下拉蓄力',
      pullLabelHorizontal: '向右拉蓄力',
      cancelLabel: '松手取消',
      fineAimBtn: '微调',
      touchAimHint: '单指在球台任意处滑动瞄准 · 右侧下拉蓄力出杆',
      touchBihHint: '在球台上拖动母球预览 · 松手后点确认放置',
      touchBihConfirm: '确认放置',
      closeMenu: '收起导航栏',
      turnLabel: '回合',
      settingsSensitivityDesc: '调节触屏瞄准、微调按钮和蓄力拉杆的响应速度。',
      initialBreakHint: (p1) =>
        `${p1} 开球！单指在台面滑动瞄准，拖动蓄力条后松手击球。`,
      mikasaAnchorHint: (name) =>
        `${name} 已在库边钉入钩索锚点！再次点按技能按钮可空中免费拉回，或直接正常击球（首撞后平面拉向锚点）。`,
      celestePickPositionPrompt:
        '第 1 步 / 选落点：拖动触屏选择位置（落点可越过台边），松手锁定；点技能按钮可取消',
      celestePickDirectionPrompt:
        '第 2 步 / 选方向：围绕落点滑动调整箭头，松手释放；点技能按钮可取消',
      celesteCancelShort: '取消布置',
      celesteDeployedShort: '已布置',
    },
    banners: {
      initialBreak: (p1) => `${p1} 开球！按住左键向后拖拽或按住 Space 蓄力击球。`,
      cueBallPlaced: (name) => `${name} 已放置自由球，瞄准后蓄力出杆！`,
      lawrenceFired: (speed) =>
        `劳伦斯发动【狂暴重击】！200% 爆发力度（${speed} px/s），首撞将释放震撼冲击波！`,
      lawrenceDominantStreak: (name, count) =>
        `狂暴连杆！${name} 通过【狂暴重击】击进 ${count} 颗对手彩球且无犯规，保留出杆权继续进攻！`,
      lawrenceCooldownRefreshed: '重击刷新！【狂暴重击】冷却已立即归零！',
      jebsonFired: '杰布森发动【轨迹洞察】！本杆碰库零偏差精准出杆！',
      yunFired: '云发动【幽灵母球 · 穿库折跃】！白球穿透阻碍并在首次撞库时折跃穿出！',
      rudeusFired: '鲁迪乌斯发动【三重分身】！左右双分身母球与本体等速齐发，存活分身将保留至下回合！',
      rudeusCooldownRefreshed: '分身就绪！【三重分身】冷却已归零！',
      rudeusCooldownReduced: (n) => `【三重分身】冷却 -${n}！`,
      rudeusCueSelected: (name) => `${name} 已选定本体母球，其余分身消散！请瞄准出杆。`,
      esdeathFired: '艾斯德斯展开【冰霜领域】！寒冰路径凝结中，选定袋口将在对手回合升起冰墙！',
      esdeathCooldownRefreshed: '冰霜刷新！【冰霜领域】冷却已立即归零！',
      rezeFired: '蕾塞发动【炸弹导弹】！母球化身爆裂导弹，首撞将直接烧毁目标并引爆巨型冲击波！',
      mikasaFired: '三笠发动【立体机动钩索】！钢索钉入库边，母球凌空飞跃落至库边！',
      mikasaAnchorPlanted: (name) =>
        `${name} 已在库边钉入钩索锚点！再按 Q 空中免费拉回，或直接正常击球（首撞后平面拉向锚点）。`,
      mikasaGrappleDone: (name) =>
        `${name} 完成【立体机动钩索】机动位移（不计出杆），请继续瞄准出杆！`,
      mikasaCooldownRefreshed: '钩索刷新！【立体机动钩索】冷却已立即归零！',
      celestePlaced: (name) =>
        `${name} 展开了【定向加速导流带】！带上的球都被吸向中轴，母球和它本杆击中的球还会沿箭头加速，直到 ${name} 的下回合开始才收回！`,
      celesteFired: '玛德琳的【定向加速导流带】开始运转！带上的球都被吸向中轴，母球和它本杆击中的球还会沿箭头加速！',
      celesteCancelled: '已取消导流带布置（不消耗冷却）。',
      rezeBurnNoStreak: (name, opp) =>
        `${name} 通过【炸弹导弹】烧毁得分（导弹烧毁不触发连击），轮换至 ${opp} 出杆。`,
      snookerRezeBurnNoStreak: (name, pts, opp) =>
        `${name} 通过【炸弹导弹】烧毁获得 +${pts} 分（导弹烧毁不触发连击），轮换至 ${opp} 出杆。`,
      breakEightRespot: (name) =>
        `${name} 开球直接打进 8 号黑八且无犯规！黑八已重置回置球点，${name} 继续击球（开放球台）。`,
      breakFoul: (reason, opp) =>
        `开球犯规（${reason}）！${opp} 获得全场自由球，请点击球台合法位置摆放母球。`,
      breakPocketContinue: (name, count) =>
        `${name} 开球合法进袋 ${count} 颗球！进入开放球台，${name} 继续击球以锁定花色。`,
      breakNoPocket: (opp) =>
        `开球未进袋，进入开放球台，轮换至 ${opp} 出杆（击打任意非黑八球均合法）。`,
      earlyEightLoss: (name) =>
        `${name} 在清光己方花色球前提前打进 8 号黑八，直接判负！`,
      eightFoulLoss: (name, reason) =>
        `${name} 击打黑八进袋的同时发生犯规（${reason}），直接判负！`,
      cleanEightWin: (name) =>
        `${name} 清光己方目标球后合法打进 8 号黑八，赢得比赛！`,
      surrenderWinReason: (surrenderer, winner) =>
        `${surrenderer} 选择投降，${winner} 直接赢得本局比赛！`,
      winnerBanner: (winner, reason) => `${winner} 获胜！${reason}`,
      congratsWinner: (winner) => `恭喜 ${winner} 获胜！`,
      foulBallInHand: (shooter, reason, opp) =>
        `${shooter} 犯规（${reason}）！${opp} 获得全场自由球，点击球台合法区域摆放母球。`,
      openLockCleared: (name, group) =>
        `${name} 锁定 ${group} 并已清台！下一杆可直接击打 8 号黑八！`,
      openLockContinue: (name, group) =>
        `${name} 合法进袋，锁定 ${group}！获得连击机会，继续出杆。`,
      openNoPocket: (opp) => `开放球台未进球，轮换至 ${opp} 出杆。`,
      assignedCleared: (name, group) =>
        `${name} 已清光全部 ${group}！继续出杆击打 8 号黑八决胜！`,
      assignedStreak: (name, count) =>
        `${name} 合法打进 ${count} 颗己方目标球，获得连击机会！`,
      switchTurnTargetEight: (opp) =>
        `未打进己方目标球，换边至 ${opp} 出杆（目标：8 号黑八）。`,
      switchTurnTargetGroup: (opp, group) =>
        `未打进己方目标球，换边至 ${opp} 出杆（目标：${group}）。`,
      snookerInitialBreak: (p1) =>
        `斯诺克开局！由 ${p1} 先手开球（目标：红球 1 分，红彩交替得分）。`,
      snookerFoul: (shooter, reason, opp, penalty, scratched) =>
        scratched
          ? `${shooter} 犯规（${reason}），罚 ${penalty} 分给 ${opp}！${opp} 获得自由球摆放母球。`
          : `${shooter} 犯规（${reason}），罚 ${penalty} 分给 ${opp}！轮换至 ${opp} 出杆。`,
      snookerPotRed: (name, count, currentBreak) =>
        `${name} 击进 ${count} 颗红球（+${count} 分，单杆 ${currentBreak}）！下一杆击打任意彩球。`,
      snookerPotColor: (name, colorName, pts, currentBreak, toEndgame) =>
        toEndgame
          ? `${name} 击进${colorName}（+${pts} 分，单杆 ${currentBreak}）！红球已清完，进入黄→黑清彩阶段！`
          : `${name} 击进${colorName}（+${pts} 分，单杆 ${currentBreak}）！彩球已复位，继续击打红球。`,
      snookerEndgamePot: (name, pottedColorName, nextColorName, currentBreak) =>
        `${name} 清彩击进${pottedColorName}（单杆 ${currentBreak}）！继续击打${nextColorName}。`,
      snookerRespottedBlack: (tiedScore) =>
        `双方 ${tiedScore} : ${tiedScore} 战平！触发争黑加赛（黑球已复位，打进黑球即绝杀）。`,
      snookerFrameWin: (winner, p1Score, p2Score) =>
        `${winner} 以 ${p1Score} : ${p2Score} 赢得本局斯诺克！`,
      snookerSwitchTurn: (opp, targetLabel) =>
        `未进球，换边至 ${opp} 出杆（目标：${targetLabel}）。`,
    },
  },

  en: {
    documentTitle: '8-Ball Skill Pool · Local 2P Billiards',
    select: {
      badge: 'Local 2-Player Skill Billiards · Standard 8-Ball Pool',
      title: '8-Ball Skill Pool',
      subtitle:
        'Pick your characters for a local 2-player duel (mirror matchups supported). Standard 8-Ball rules: open table after break, group locking, full-table Ball-in-Hand on fouls, and clear your group to sink the 8-ball.',
      breaksFirst: 'Breaks First',
      secondTurn: 'Second Turn',
      playerNameAria: (pid) => `Player ${pid} Name`,
      controlsPower: 'Drag Back / Hold Space to Charge',
      controlsSkill: 'Press Q to Toggle Skill',
      controlsFine: 'Shift Fine Aim · Right-Click / Esc Cancel',
      touchControlsAim: 'Drag on the table to aim · Pull down the right power bar to shoot',
      touchControlsSkill: 'Left-side buttons: Skill, Fine Aim & shot modes',
      touchControlsMenu: 'Tap the table for the menu · Tap outside to close',
      startMatch: (p1Char, p2Char) => `Start Match (${p1Char} VS ${p2Char})`,
      ruleEightBall: '8-Ball Pool',
      ruleSnooker: 'Snooker',
      lawrence: {
        roleTag: 'Power · Shockwave & Pocket Expansion',
        shortTag: '200% · Blast',
        skillName: 'Power Smash',
        summary: 'Pinpoint 200% power strike that widens all 6 pockets as you charge, unleashes a shockwave, and grants scratch immunity.',
        bullets: [
          `200% shot power (max cue speed ×${GAME_CONFIG.skills.lawrence.powerMultiplier}) & dynamically widens all 6 pockets as you charge (up to ×${GAME_CONFIG.skills.lawrence.pocketScaleMax} at full power)`,
          'Detonates a First-Contact Shockwave on the first ball hit, scattering tight nearby clusters',
          'Scratch Immunity: cue ball scratches during Power Smash do not foul (cue respawns beside that pocket); Snooker non-target pots respot with no penalty',
          `Base ${GAME_CONFIG.skills.lawrence.cooldownShots}-shot cooldown; pocketing your own target ball immediately refreshes cooldown`,
        ],
        stats: [
          { label: 'Power', value: 99 },
          { label: 'Accuracy', value: 84 },
          { label: 'Tactics', value: 72 },
        ],
      },
      jebson: {
        roleTag: 'Tactical · Precision Banks & Position',
        shortTag: '0° · Insight',
        skillName: 'Trajectory Insight',
        summary: 'Predict multi-cushion banks and cue-ball separation with pinpoint precision.',
        bullets: [
          `Previews up to ${GAME_CONFIG.skills.jebson.maxCueBounces} cue-ball bounces + target-ball path (${GAME_CONFIG.skills.jebson.maxTargetBounces} bounce) & separation`,
          `Zero cushion drift on this shot (normal shots have ±${GAME_CONFIG.physics.normalCushionDeviationDeg}° rail drift) — 100% exact path`,
          `Locks for the turn once activated (cannot cancel); enters ${GAME_CONFIG.skills.jebson.cooldownShots}-shot cooldown after shooting`,
        ],
        stats: [
          { label: 'Power', value: 65 },
          { label: 'Accuracy', value: 96 },
          { label: 'Tactics', value: 98 },
        ],
      },
      yun: {
        roleTag: 'Phantom · Phase & Rail Warp',
        shortTag: 'Phase · Warp',
        skillName: 'Ghost Cue · Rail Warp',
        summary: 'Phase straight through blockers and warp across opposite rails on first cushion contact.',
        bullets: [
          'Phases through opponent balls and the 8-ball (before clearing); hits own balls normally',
          'Ghost Conduction: the first object ball struck also enters Ghost state for this shot, phasing through opponent balls & pre-clear 8-ball',
          'Rail Warp (1 per shot): cue ball teleports across opposite rails on first cushion hit, keeping direction & speed',
          `Usable on Open Table · ${GAME_CONFIG.skills.yun.cooldownShots}-shot cooldown (pocket scratches still foul normally)`,
        ],
        stats: [
          { label: 'Power', value: 74 },
          { label: 'Accuracy', value: 90 },
          { label: 'Tactics', value: 96 },
        ],
      },
      rudeus: {
        roleTag: 'Clone · Triple Split & Cue Swap',
        shortTag: 'Split · Swap',
        skillName: 'Triple Split',
        summary: 'Spawn two matching-speed clone cue balls that persist to your next turn — pick any of the 3 cue balls as the real cue ball!',
        bullets: [
          'Next shot spawns 2 phantom clone cue balls to the left and right, firing at the exact same speed & direction',
          'Surviving clones remain until your next turn: tap any of the 3 cue balls to become the real cue ball while the other 2 vanish',
          'Main & clone cue balls never collide with each other; clone scratches never foul',
          `Ready at start · ${GAME_CONFIG.skills.rudeus.cooldownShots}-shot cooldown; each legally pocketed own ball reduces cooldown by 1 turn`,
        ],
        stats: [
          { label: 'Power', value: 86 },
          { label: 'Accuracy', value: 82 },
          { label: 'Tactics', value: 94 },
        ],
      },
      esdeath: {
        roleTag: 'Control · Sealed Pocket & Ice Path',
        shortTag: 'Seal · Ice',
        skillName: 'Frost Domain',
        summary: 'Mark a pocket to raise an elastic ice wall on the opponent’s turn and freeze an ice lane; pocketing an own ball refreshes cooldown.',
        bullets: [
          'Pick 1 of the 6 pockets before shooting: the pocket stays open on your turn, and rises into an elastic ice barrier on the opponent’s turn (blocks all balls incl. 8-ball & cue, counts as rail)',
          'Cue ball freezes an ice trail behind it; on the opponent’s turn, balls entering the ice path experience drastically lower friction and a slip deflection (Esdeath is immune to her own ice path).',
          'Both the sealed pocket and ice path persist until the opponent’s next turn ends (melting when play returns to you)',
          `Ready at start · ${GAME_CONFIG.skills.esdeath.cooldownShots}-shot cooldown; legally pocketing an own ball on this shot immediately refreshes cooldown (free to cancel before shooting)`,
        ],
        stats: [
          { label: 'Power', value: 74 },
          { label: 'Accuracy', value: 88 },
          { label: 'Tactics', value: 97 },
        ],
      },
      reze: {
        roleTag: 'Demolition · Bomb Missile & Table Bomb',
        shortTag: 'Missile · Bomb',
        skillName: 'Bomb Missile',
        summary: 'Transform the cue ball into a Bomb-Devil Missile that incinerates its first hit with a massive blast, plus passive table bombs.',
        bullets: [
          'Active [Bomb Missile]: cue ball turns into a missile — incinerates its first hit (cannot burn the 8-ball; missile burn alone does not grant a streak) and triggers a massive shockwave',
          'Passive [Table Bomb]: scoring legally spawns 1 bomb at a random clear spot on the table (max 3 active per Reze), destroyed on contact',
          'Bomb effects: Cue ball gets +20% speed (same direction); Own ball (incl. 8-ball after clearing) burns to score & keeps streak; Opponent ball triggers a small shockwave',
          `Ready at start · ${GAME_CONFIG.skills.reze.cooldownShots}-shot active cooldown (free to toggle with Q before shooting)`,
        ],
        stats: [
          { label: 'Power', value: 98 },
          { label: 'Accuracy', value: 80 },
          { label: 'Tactics', value: 92 },
        ],
      },
      mikasa: {
        roleTag: 'Mobility · Dual-Mode ODM Anchor',
        shortTag: 'Anchor · Pull',
        skillName: 'ODM Grapple',
        summary: 'Plant a steel anchor on the rail: press Q again to fly airborne there (free maneuver), or shoot normally to zip across the felt to the anchor after first hit!',
        bullets: [
          'Stage 1 [Plant Anchor]: press Q to fire a steel rope and mark an anchor point on the aimed cushion',
          'Option A [Airborne Pull]: press Q again to soar airborne over all balls to land cleanly at the anchor (free maneuver — shoot immediately after)',
          'Option B [Post-Hit Surface Pull]: shoot normally with the anchor planted — after striking the first ball, cue ball zips across the felt to the anchor, knocking path balls aside',
          `Base ${GAME_CONFIG.skills.mikasa.cooldownShots}-shot cooldown; legally pocketing ANY own ball at any time immediately refreshes cooldown!`,
        ],
        stats: [
          { label: 'Power', value: 82 },
          { label: 'Accuracy', value: 95 },
          { label: 'Tactics', value: 96 },
        ],
      },
      celeste: {
        roleTag: 'Control · Directional Boost & Center Pull',
        shortTag: 'Pull · Boost',
        skillName: 'Acceleration Guide Belt',
        summary:
          'Deploy a rotatable guide belt on the felt: every ball on it is pulled toward the centerline, while the cue ball and balls it strikes this shot accelerate along the arrow until Madeline’s next turn begins.',
        bullets: [
          'Press Q for two-step placement: pick a spot, then aim the arrow (the belt may overhang any table edge; the overflow is clipped; wheel / R fine-tunes; free to cancel before deploy)',
          `Cue ball accelerates along the arrow up to ${GAME_CONFIG.skills.celeste.drive.cue.maxSpeed} px/s; balls struck by the cue ball this shot accelerate up to ${GAME_CONFIG.skills.celeste.drive.cueHit.maxSpeed} px/s. First belt contact each shot adds a one-time boost (+${GAME_CONFIG.skills.celeste.drive.cue.entryBoost} / +${GAME_CONFIG.skills.celeste.drive.cueHit.entryBoost} px/s), granted immediately if hit while already on the belt`,
          'Untouched balls (clones included) are only pulled toward the centerline: no along-arrow acceleration and no entry boost; once off the belt they roll freely at their current speed; jump shots are unaffected',
          `Active through your stroke and the opponent’s entire turn, and removed when control returns to Madeline; ready at start with a ${GAME_CONFIG.skills.celeste.cooldownShots}-shot cooldown — legal pots do not refresh it`,
          `Whenever a ball struck by the cue ball passes through the belt and is successfully potted, the belt's length and width shrink to ${Math.round(GAME_CONFIG.skills.celeste.potShrinkFactor * 100)}% of their current size (up to ${GAME_CONFIG.skills.celeste.maxShrinkCount} times between recharges). At the start of each new player's turn, surviving belts recharge to full size with a non-blocking ~${((GAME_CONFIG.skills.celeste.restoreWakeMs + GAME_CONFIG.skills.celeste.restoreExtendMs + GAME_CONFIG.skills.celeste.restoreSettleMs) / 1000).toFixed(1)} s extension glow`,
        ],
        stats: [
          { label: 'Power', value: 68 },
          { label: 'Accuracy', value: 96 },
          { label: 'Tactics', value: 96 },
        ],
      },
      touchCharacterText: {
        rudeus: {
          bulletOverrides: {
            3: `Ready at start · ${GAME_CONFIG.skills.rudeus.cooldownShots}-shot cooldown; each legally pocketed own ball reduces cooldown by 1 turn (tap the Skill button again to cancel for free before shooting)`,
          },
        },
        reze: {
          bulletOverrides: {
            3: `Ready at start · ${GAME_CONFIG.skills.reze.cooldownShots}-shot active cooldown (tap the Skill button again to cancel for free before shooting)`,
          },
        },
        mikasa: {
          summary:
            'Plant a steel anchor on the rail: tap the Skill button again to fly airborne there (free maneuver), or shoot normally to zip across the felt to the anchor after first hit!',
          bulletOverrides: {
            0: 'Stage 1 [Plant Anchor]: tap the Skill button to fire a steel rope and mark an anchor on the aimed cushion',
            1: 'Option A [Airborne Pull]: tap the Skill button again to soar airborne over all balls and land cleanly at the anchor (free maneuver — shoot immediately after)',
          },
        },
        celeste: {
          bulletOverrides: {
            0: 'Tap the Skill button for two-step placement: drag on touch to pick a spot, then slide to aim the arrow (the belt may overhang any table edge; the overflow is clipped; tap the Skill button again to cancel for free before deploying)',
          },
        },
      },
    },
    hud: {
      turnTitle: (turn) => `8-Ball · Turn ${turn}`,
      breakShot: 'Break Shot',
      ballInHand: 'Ball in Hand',
      openTable: 'Open Table',
      groupsLocked: 'Groups Locked',
      activeTurn: 'Your Turn',
      placeCueBall: 'Place Cue Ball',
      clearedTargetEight: 'Cleared · Target: 8-Ball',
      groupPrefix: 'Group: ',
      shotsLabel: (n) => `Shots ${n}`,
      foulsLabel: (n) => `Fouls ${n}`,
      streakBadge: (n) => `${n}x STREAK`,
      openTableHint: 'Open table (first legal pot assigns Solids / Stripes)',
      pocketEightToWin: 'Legally pocket the 8-ball to win',
      ballTooltip: (id) => `Ball #${id}`,
      lawrenceSkillHeader: 'Power Smash (200% · Wide Pockets)',
      lawrenceReady: 'Ready · Wide Pockets & No Scratch',
      toastDominantStreak: 'DOMINANT STREAK!',
      toastSmashRefreshed: 'SMASH REFRESHED!',
      jebsonSkillHeader: 'Trajectory Insight (0° Drift)',
      jebsonReady: (cd) => `Ready · ${cd}-Shot Cooldown`,
      yunSkillHeader: 'Ghost Cue (Phase + Rail Warp)',
      yunReady: (cd) => `Ready · Rail Warp · ${cd}-Shot CD`,
      yunOpenTableLocked: 'Locked on Open Table (assign group first)',
      yunOpenTableBtn: 'Open Table',
      yunActiveBtn: 'Ghost On (Q)',
      yunActivateBtn: 'Ghost Cue (Q)',
      rudeusSkillHeader: 'Triple Split (Keep Clones · Cue Swap)',
      rudeusReady: (cd) => `Ready · -1 CD/Pot · ${cd}-Shot CD`,
      rudeusActiveBtn: 'Split On (Q)',
      rudeusActivateBtn: 'Triple Split (Q)',
      toastRudeusRefreshed: 'SPLIT READY!',
      rudeusPickCuePrompt: 'Tap any cue ball to make it the real cue ball (others vanish)',
      esdeathSkillHeader: 'Frost Domain (Opp-Turn Wall + Ice)',
      esdeathReady: (cd) => `Ready · Resets on Pot · ${cd}-Shot CD`,
      esdeathActiveBtn: 'Cancel Frost (Q)',
      esdeathActivateBtn: 'Frost Domain (Q)',
      esdeathPickPocketPrompt: 'Tap a pocket to seal',
      esdeathPocketSelectedHint: 'Pocket marked (wall rises on opponent’s turn; tap another to switch).',
      toastEsdeathRefreshed: 'FROST REFRESHED!',
      rezeSkillHeader: 'Bomb Missile (Incinerate + Mega Blast)',
      rezeReady: (cd) => `Ready · Passive Bomb · ${cd}-Shot CD`,
      rezeActiveBtn: 'Missile Armed (Q)',
      rezeActivateBtn: 'Bomb Missile (Q)',
      mikasaSkillHeader: 'ODM Grapple (Anchor · Air / Felt Pull)',
      mikasaReady: (cd) => `Ready · Resets on Pot · ${cd}-Shot CD`,
      mikasaActiveBtn: 'Pull Airborne (Q)',
      mikasaActivateBtn: 'Plant Anchor (Q)',
      toastMikasaRefreshed: 'GRAPPLE REFRESHED!',
      celesteSkillHeader: 'Acceleration Guide Belt (Center Pull · Lasts Until Your Next Turn)',
      celesteReady: (cd) => `Ready · Center Pull & Boost · ${cd}-Shot CD`,
      celesteActivateBtn: 'Deploy Guide Belt (Q)',
      celesteCancelBtn: 'Cancel Placement (Q)',
      celesteCommittedBtn: 'Deployed · Shoot to Start',
      celestePickPositionPrompt:
        'Step 1 / Position: move the mouse or drag on touch to choose where the belt sits (it may overhang any table edge; the overflow is clipped), then click or release to lock it; right-click / Esc / Q cancels',
      celestePickDirectionPrompt:
        'Step 2 / Direction: move the mouse or drag on touch around the pivot to aim the arrow, then click or release to deploy (wheel / R fine-tunes, Shift reverses; right-click / Esc / Q cancels)',
      snookerTitle: (turn) => `Snooker · Turn ${turn}`,
      snookerScore: (pts) => `Score ${pts}`,
      snookerBreak: (pts) => `Break +${pts}`,
      snookerRedsLeft: (n) => `${n} Reds Left`,
      snookerTargetRed: 'Target: Red (1 pt)',
      snookerTargetColor: 'Target: Any Color (2–7 pts)',
      snookerEndgameTarget: (colorName) => `Endgame · Target: ${colorName}`,
      cooldownLeft: (n) => `Cooldown: ${n} shot${n > 1 ? 's' : ''} left`,
      armedCancel: 'Armed (Q Cancel)',
      activateSkill: 'Activate (Q)',
      insightActive: 'Active (Locked)',
      activateInsight: 'Insight (Q)',
      cdShort: (n) => `CD ${n}`,
      muteTitle: 'Mute SFX',
      unmuteTitle: 'Unmute SFX',
      rosterBtn: 'Roster',
      restartBtn: 'Restart',
      powerBoosted: 'Smash Power (×2.0)',
      powerNormal: 'Shot Power',
      lastShotSpeed: 'Speed:',
      driftLabel: 'Drift:',
      fineAimBadge: 'Fine Aim (Shift)',
      footerBallInHand: 'Ball-in-Hand: move cursor to a green legal spot and left-click to place the cue ball',
      footerShooting: 'Balls in motion — resolving turn once all balls come to rest…',
      footerAiming: 'Aim with mouse · Drag back or hold Space to charge (stops at 100%) · Press Q for skill',
      keySkill: 'Skill',
      keyJump: 'Jump',
      keyCurve: 'Curve',
      keyFine: 'Fine Aim',
      keyAngle: 'Nudge',
      keyCancel: 'Cancel',
      rightClick: 'R-Click/',
      shotNormalLabel: 'Normal',
      shotJumpLabel: 'Jump (W)',
      shotCurveOff: 'Curve (E)',
      shotCurveLeft: 'Curve L ↺ (E)',
      shotCurveRight: 'Curve R ↻ (E)',
      jumpLowPowerHint: 'Power too low (≥32% required to clear blocking balls)',
      jebsonSynergyHint: 'Insight Synergy: Full Jump/Curve trajectory unlocked',
    },
    modal: {
      overline: 'MATCH RESULT',
      winnerTitle: (name, charName) => `${name} (${charName}) Wins!`,
      groupLabel: (g) => `Group: ${g}`,
      statsLine: (s, f) => `Shots ${s} · Fouls ${f}`,
      changeRoster: 'Change Roster',
      rematch: 'Rematch',
    },
    settings: {
      buttonLabel: 'Settings',
      title: 'Game Settings',
      sensitivityLabel: 'Cue Sensitivity',
      sensitivityDesc: 'Adjusts keyboard/fine-aim rotation speed, drag-back distance, and Spacebar charge speed.',
      presetSlow: 'Fine 0.6×',
      presetNormal: 'Normal 1.0×',
      presetFast: 'Fast 1.5×',
      soundLabel: 'Sound Effects',
      soundOn: 'On',
      soundOff: 'Muted',
      languageLabel: 'Language',
      switchUiTitle: 'Switch interface mode',
      switchToDesktop: 'Desktop',
      switchToMobile: 'Mobile',
      resetDefault: 'Reset Default',
      done: 'Done',
    },
    online: {
      modeLocal: 'Local 2P',
      modeOnline: 'Online Room',
      notConfiguredTitle: 'Supabase Environment Not Configured',
      notConfiguredDesc:
        'Online multiplayer uses pure frontend Supabase Realtime (Broadcast + Presence, no DB tables needed). Add your credentials in .env and restart the dev server. Local 2P remains fully playable.',
      notConfiguredSteps: [
        'Copy .env.example in the project root to .env',
        'Fill in your VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY',
        'Restart the Vite dev server (npm run dev) to enable online rooms',
      ],
      backToLocal: 'Switch to Local 2P',
      yourNickname: 'Your Nickname',
      nicknamePlaceholder: 'Enter name',
      createRoomTitle: 'Create Room',
      createRoomDesc: 'Generate a 6-char room code as Host (P1 · Breaks First) and share an invite link.',
      createRoomBtn: 'Create Room',
      creatingBtn: 'Creating…',
      joinRoomTitle: 'Join Room',
      joinRoomDesc: 'Enter a friend’s 6-char room code to play (2 player seats + up to 3 spectators; auto-spectates when seats are full).',
      roomCodePlaceholder: 'e.g. A7K9M2',
      joinRoomBtn: 'Join Room',
      joiningBtn: 'Joining…',
      spectateBtn: 'Spectate',
      spectatorsCount: (n, max) => `Spectators ${n}/${max}`,
      spectatorBenchTitle: (n, max) => `Spectator Bench (${n}/${max})`,
      spectatorEmptySeat: 'Empty Seat',
      spectatorWaitingMatch: 'You are in the Spectator Bench — live view will start automatically once both players start…',
      moveToSpectator: 'Move to Spectate',
      takePlayerSeat: 'Take Player Seat',
      spectatingLiveBadge: (n, max) => `Spectating · ${n}/${max}`,
      urlInviteDetected: (code) => `Invite link detected! Room code ${code} is pre-filled — click Join Room.`,
      roomCodeLabel: 'ROOM CODE',
      copyCode: 'Copy Code',
      copyLink: 'Copy Invite Link',
      copied: 'Copied',
      leaveRoom: 'Leave Room',
      playersCount: (n) => `Online ${n}/2`,
      hostTag: 'Host · Breaks First',
      guestTag: 'Guest · Second Turn',
      youTag: 'You',
      onlineTag: 'Online',
      waitingOpponent: 'Waiting for opponent…',
      waitingOpponentHint: 'Share the room code or invite link above with a friend to join this table.',
      opponentLeftWarn: 'Opponent left or disconnected. Waiting for reconnection…',
      readyBadge: 'Ready',
      notReadyBadge: 'Not Ready',
      clickReady: 'Ready Up',
      cancelReady: 'Cancel Ready',
      startOnlineMatch: 'Start Online Match',
      waitingBothReady: 'Waiting for both players to ready up…',
      waitingHostStart: 'Both ready! Waiting for Host to start the match…',
      stage1SyncConfirmed: (p1, p2) =>
        `Room sync confirmed! Both tabs received match_start (${p1} VS ${p2}) — Stage 2 will connect live table gameplay.`,
      waitingOpponentShot: "Spectating: waiting for opponent's shot…",
      waitingOpponentBallInHand: 'Spectating: waiting for opponent to place cue ball…',
      syncingTurnResult: 'Syncing authoritative turn state…',
      onlineRoomBadge: (code) => `Room ${code}`,
      disconnectTitle: 'Opponent Disconnected',
      disconnectDesc: 'Opponent presence dropped briefly or left the room. Click Retry Sync to re-establish presence, or dismiss to continue.',
      retryReconnect: 'Retry Sync',
      dismissDisconnect: 'Dismiss',
      backToLobby: 'Return to Lobby',
      returnToRoom: 'Return to Room',
      surrenderBtn: 'Surrender',
      surrenderConfirmTitle: 'Confirm Surrender?',
      surrenderConfirmDesc:
        'Surrendering immediately awards this match to your opponent. Both players stay in the room to rematch or change characters.',
      surrenderConfirmBtn: 'Confirm Surrender',
      surrenderCancelBtn: 'Cancel',
      rematchRequested: 'Rematch requested — waiting for opponent to confirm…',
      opponentWantsRematch: 'Opponent wants a rematch! Click below to start immediately.',
      acceptRematch: 'Accept Rematch',
      waitingRematchConfirm: 'Waiting for opponent…',
      errors: {
        not_configured: 'Supabase credentials are missing. Check your .env file.',
        invalid_code: 'Please enter a valid 6-character room code.',
        room_full: 'Room is full (2 players and all 3 spectator seats are occupied). Left channel automatically.',
        room_not_found: 'Room not found or host has left. Please check the code.',
        connection_failed: 'Failed to connect to Supabase Realtime. Check your network or config.',
      },
    },
    mobile: {
      rotateTitle: 'Rotate to Landscape',
      rotateDesc: 'Landscape view maximizes the pool table, enables smooth swipe aiming, and places the Power Slider on the right.',
      continuePortrait: 'Continue in Portrait',
      pullLabel: 'PULL',
      pullLabelHorizontal: 'Pull right to charge',
      cancelLabel: 'CANCEL',
      fineAimBtn: 'Fine',
      touchAimHint: 'Swipe anywhere on table to aim · Pull right slider to shoot',
      touchBihHint: 'Drag cue ball on table to preview · Tap Place to confirm',
      touchBihConfirm: 'Place Ball',
      closeMenu: 'Hide menu',
      turnLabel: 'TURN',
      settingsSensitivityDesc:
        'Adjusts touch aiming, Fine Aim button speed, and power-bar pull response.',
      initialBreakHint: (p1) =>
        `${p1} to break! Swipe on the table to aim, then pull the power bar and release to shoot.`,
      mikasaAnchorHint: (name) =>
        `${name} planted an ODM rail anchor! Tap the Skill button again to fly airborne there, or shoot normally (cue zips across felt to anchor after first hit).`,
      celestePickPositionPrompt:
        'Step 1 / Position: drag on the table to place the belt (it may overhang any edge), then release to lock it; tap the Skill button to cancel',
      celestePickDirectionPrompt:
        'Step 2 / Direction: drag around the pivot to aim the arrow, then release to deploy; tap the Skill button to cancel',
      celesteCancelShort: 'Cancel',
      celesteDeployedShort: 'Placed',
    },
    banners: {
      initialBreak: (p1) => `${p1} to break! Drag back with left-click or hold Space to shoot.`,
      cueBallPlaced: (name) => `${name} placed the cue ball — aim and shoot!`,
      lawrenceFired: (speed) =>
        `Lawrence unleashed [Power Smash]! 200% speed (${speed} px/s) — First-Contact Shockwave armed!`,
      lawrenceDominantStreak: (name, count) =>
        `Dominant Streak! ${name} pocketed ${count} opponent ball${count > 1 ? 's' : ''} cleanly with Power Smash and keeps the turn!`,
      lawrenceCooldownRefreshed: 'Smash Refreshed! Power Smash cooldown reset to 0!',
      jebsonFired: 'Jebson activated [Trajectory Insight]! Zero cushion drift on this shot.',
      yunFired: 'Yun activated [Ghost Cue · Rail Warp]! Phasing blockers & warping on first rail hit.',
      rudeusFired: 'Rudeus unleashed [Triple Split]! Twin clones launch alongside — surviving clones stay for your next turn!',
      rudeusCooldownRefreshed: 'Split Ready! Triple Split cooldown is now 0!',
      rudeusCooldownReduced: (n) => `Triple Split cooldown -${n}!`,
      rudeusCueSelected: (name) => `${name} chose the real cue ball — other clones vanished! Aim and shoot.`,
      esdeathFired: 'Esdeath unleashed [Frost Domain]! Ice path freezing — sealed pocket wall will rise on opponent’s turn!',
      esdeathCooldownRefreshed: 'Frost Refreshed! Frost Domain cooldown reset to 0!',
      rezeFired: 'Reze launched [Bomb Missile]! First ball hit will be incinerated in a massive explosion!',
      mikasaFired: 'Mikasa fired [ODM Grapple]! Launching airborne over the table to land cleanly at the rail!',
      mikasaAnchorPlanted: (name) =>
        `${name} planted an ODM rail anchor! Press Q again to fly airborne there, or shoot normally (cue zips across felt to anchor after first hit).`,
      mikasaGrappleDone: (name) =>
        `${name} finished [ODM Grapple] repositioning (free maneuver) — aim and take your shot!`,
      mikasaCooldownRefreshed: 'Grapple Refreshed! ODM Grapple cooldown reset to 0!',
      celestePlaced: (name) =>
        `${name} deployed an [Acceleration Guide Belt]! Balls on it are pulled toward the centerline, and the cue ball plus balls it strikes this shot accelerate along the arrow until ${name}’s next turn begins!`,
      celesteFired: 'Madeline’s [Acceleration Guide Belt] is live! The cue ball and balls it strikes this shot accelerate along the arrow, while untouched balls are pulled toward the centerline!',
      celesteCancelled: 'Guide belt placement cancelled (no cooldown spent).',
      rezeBurnNoStreak: (name, opp) =>
        `${name} scored via [Bomb Missile] incineration (missile burn does not grant a streak). Turn passes to ${opp}.`,
      snookerRezeBurnNoStreak: (name, pts, opp) =>
        `${name} scored +${pts} via [Bomb Missile] incineration (missile burn does not grant a streak). Turn passes to ${opp}.`,
      breakEightRespot: (name) =>
        `${name} pocketed the 8-ball cleanly on the break! 8-ball respotted on Foot Spot — ${name} continues (Open Table).`,
      breakFoul: (reason, opp) =>
        `Break foul (${reason})! ${opp} gets Ball-in-Hand — click any legal spot on the table.`,
      breakPocketContinue: (name, count) =>
        `${name} legally pocketed ${count} ball${count > 1 ? 's' : ''} on the break! Table remains Open — ${name} shoots again.`,
      breakNoPocket: (opp) =>
        `No balls pocketed on the break. Open table — turn passes to ${opp}.`,
      earlyEightLoss: (name) =>
        `${name} pocketed the 8-ball before clearing their group — instant loss!`,
      eightFoulLoss: (name, reason) =>
        `${name} committed a foul (${reason}) while pocketing the 8-ball — instant loss!`,
      cleanEightWin: (name) =>
        `${name} cleared their group and legally sank the 8-ball to win the match!`,
      surrenderWinReason: (surrenderer, winner) =>
        `${surrenderer} surrendered — ${winner} wins the match!`,
      winnerBanner: (winner, reason) => `${winner} wins! ${reason}`,
      congratsWinner: (winner) => `Congratulations, ${winner} wins!`,
      foulBallInHand: (shooter, reason, opp) =>
        `${shooter} fouled (${reason})! ${opp} receives Ball-in-Hand — click a legal spot to place the cue ball.`,
      openLockCleared: (name, group) =>
        `${name} locked ${group} and cleared the group! Shoot the 8-ball next to win!`,
      openLockContinue: (name, group) =>
        `${name} locked ${group}! Streak continues — shoot again.`,
      openNoPocket: (opp) => `No balls pocketed on Open Table. Turn passes to ${opp}.`,
      assignedCleared: (name, group) =>
        `${name} cleared all ${group}! Keep shooting for the 8-ball victory!`,
      assignedStreak: (name, count) =>
        `${name} legally pocketed ${count} target ball${count > 1 ? 's' : ''} — streak continues!`,
      switchTurnTargetEight: (opp) =>
        `No target ball pocketed. Turn passes to ${opp} (Target: 8-Ball).`,
      switchTurnTargetGroup: (opp, group) =>
        `No target ball pocketed. Turn passes to ${opp} (Target: ${group}).`,
      snookerInitialBreak: (p1) =>
        `Snooker frame! ${p1} breaks first (Target: Red 1 pt, then alternate Red & Color).`,
      snookerFoul: (shooter, reason, opp, penalty, scratched) =>
        scratched
          ? `${shooter} fouled (${reason}) — +${penalty} pts to ${opp}! ${opp} gets Ball-in-Hand.`
          : `${shooter} fouled (${reason}) — +${penalty} pts to ${opp}! Turn passes to ${opp}.`,
      snookerPotRed: (name, count, currentBreak) =>
        `${name} potted ${count} Red${count > 1 ? 's' : ''} (+${count}, Break ${currentBreak})! Shoot any Color next.`,
      snookerPotColor: (name, colorName, pts, currentBreak, toEndgame) =>
        toEndgame
          ? `${name} potted ${colorName} (+${pts}, Break ${currentBreak})! All Reds cleared — clear Colors Yellow → Black!`
          : `${name} potted ${colorName} (+${pts}, Break ${currentBreak})! Color respotted — shoot Red next.`,
      snookerEndgamePot: (name, pottedColorName, nextColorName, currentBreak) =>
        `${name} cleared ${pottedColorName} (Break ${currentBreak})! Shoot ${nextColorName} next.`,
      snookerRespottedBlack: (tiedScore) =>
        `Tied at ${tiedScore}–${tiedScore}! Re-spotted Black sudden death!`,
      snookerFrameWin: (winner, p1Score, p2Score) =>
        `${winner} wins the Snooker frame ${p1Score}–${p2Score}!`,
      snookerSwitchTurn: (opp, targetLabel) =>
        `No pot. Turn passes to ${opp} (Target: ${targetLabel}).`,
    },
  },
};

export function formatGroupNameLocalized(
  group: AssignedGroup,
  locale: Locale
): string {
  if (locale === 'en') {
    if (group === 'solid') return 'Solids (1–7)';
    if (group === 'stripe') return 'Stripes (9–15)';
    return 'Open Table';
  }
  if (group === 'solid') return '全色球 (1–7)';
  if (group === 'stripe') return '花色球 (9–15)';
  return '开放球台';
}

export function formatFoulReasonLocalized(
  reason: FoulReason,
  locale: Locale
): string {
  if (locale === 'en') {
    switch (reason) {
      case 'scratch':
        return 'Cue ball scratch';
      case 'no_hit':
        return 'Missed all balls';
      case 'wrong_first_contact':
        return 'Wrong first contact';
      case 'no_rail_after_contact':
        return 'No pocket & no rail after contact';
    }
  }
  switch (reason) {
    case 'scratch':
      return '母球洗袋';
    case 'no_hit':
      return '空杆未撞击任何球';
    case 'wrong_first_contact':
      return '首撞非目标球';
    case 'no_rail_after_contact':
      return '撞击后无进袋且无球碰库';
  }
}

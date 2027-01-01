import type {
  AssignedGroup,
  CharacterId,
  FoulReason,
  RuleMode,
} from '../types/game';

export type Locale = 'zh' | 'en';

/** Text shown on the character select cards. Bullets may contain "## " subheading rows. */
export interface CharacterSelectCopy {
  roleTag: string;
  skillName: string;
  summary: string;
  bullets: string[];
  /** Cooldown note shown in its own fixed row (label comes from select.cooldownLabel). */
  cooldown: string;
  /** Cooldown note override for Snooker mode. */
  snookerCooldown?: string;
  /** Snooker-only extra bullet appended by getCharacterSelectCopy. */
  snookerNote?: string;
}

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
    startMatch: (p1Char: string, p2Char: string) => string;
    ruleEightBall: string;
    ruleSnooker: string;
    cooldownLabel: string;
    lawrence: CharacterSelectCopy;
    jebson: CharacterSelectCopy;
    yun: CharacterSelectCopy;
    rudeus: CharacterSelectCopy;
    esdeath: CharacterSelectCopy;
    reze: CharacterSelectCopy;
    mikasa: CharacterSelectCopy;
    celeste: CharacterSelectCopy;
    weaver: CharacterSelectCopy;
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
    weaverSkillHeader: string;
    weaverReady: (cd: number) => string;
    weaverActivateBtn: string;
    weaverSelectingBtn: string;
    weaverCancelBtn: string;
    weaverPickFirstPrompt: string;
    weaverPickSecondPrompt: string;
    toastWeaverRefreshed: string;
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
    musicLabel: string;
    musicOn: string;
    musicOff: string;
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
    teamLabel: (team: 1 | 2) => string;
    teamModeBadge: (t1: number, t2: number) => string;
    joinSeatBtn: string;
    emptySeatLabel: string;
    teammateTakenTag: string;
    needBothTeams: string;
    waitingTeammateShot: (name: string) => string;
    shootingNowTag: string;
    nextUpTag: string;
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
    statsButton: string;
    statsTitle: string;
    statsSubtitle: string;
    statsClose: string;
    statsRefresh: string;
    statsModeLabel: string;
    statsModeAll: string;
    statsModeEightBall: string;
    statsModeSnooker: string;
    statsVersionLabel: string;
    statsVersionAll: string;
    statsLoading: string;
    statsNoData: string;
    statsNotConfigured: string;
    statsNotInitialized: string;
    statsLoadError: string;
    statsMatches: (n: number) => string;
    statsSamples: (n: number) => string;
    statsCharacter: string;
    statsUsage: string;
    statsPickRate: string;
    statsWinRate: string;
    statsTotalPots: string;
    statsAvgPots: string;
    statsAvgGrade: string;
    statsGradeHint: string;
    statsEmptyHint: string;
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
    weaverSelectingShort: string;
    weaverLinkedShort: string;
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
    rudeusCueSelected: (name: string, choseClone?: boolean) => string;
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
    weaverFirstPick: string;
    weaverSecondPick: string;
    weaverLinked: (name: string, firstBall: number, secondBall: number) => string;
    weaverCancelled: string;
    weaverFired: string;
    weaverCooldownRefreshed: string;
    weaverNoTargets: string;
    rezeBurnNoStreak: (shooterName: string, oppName: string) => string;
    snookerRezeBurnNoStreak: (
      shooterName: string,
      pts: number,
      oppName: string,
      nextTargetLabel: string
    ) => string;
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
      scratched: boolean,
      nextTargetLabel: string
    ) => string;
    snookerPotRed: (
      name: string,
      count: number,
      currentBreak: number,
      nextTargetLabel: string
    ) => string;
    snookerPotColor: (
      name: string,
      colorName: string,
      pts: number,
      currentBreak: number,
      toEndgame: boolean,
      nextTargetLabel: string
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
    documentTitle: '超能台球 · 2D 8-Ball & Snooker Skill Pool',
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
      cooldownLabel: '冷却',
      lawrence: {
        roleTag: '力量型',
        skillName: '狂暴重击',
        summary: '大力出奇迹！这一杆，连袋口都会变大。',
        bullets: [
          '开启技能后，本杆球速翻倍，蓄力越满，袋口越大。',
          '首次撞球时释放冲击波，震开周围的球，打散密集球群。',
          '本杆母球进袋不算犯规，若无其他犯规，停球后会在袋口旁重新出现。',
        ],
        cooldown: '2 杆。技能杆合法打进己方球，立即刷新冷却。',
        snookerNote: '斯诺克：技能杆误进非目标球时，这些球会被重新摆回台面，不因此罚分。',
      },
      jebson: {
        roleTag: '策略型',
        skillName: '轨迹洞察',
        summary: '出杆之前，就知道球会怎么走。',
        bullets: [
          '开启技能后，获得更完整的击球轨迹预览，本杆碰库不再产生偏差。',
          '普通杆法下，可预览母球最多 2 次碰库、目标球最多 1 次碰库，以及撞球后的分离路线。',
          '技能开启后不可取消。',
        ],
        cooldown: '4 杆。',
      },
      yun: {
        roleTag: '幻影型',
        skillName: '幽灵母球',
        summary: '无视对手的阻挡，打出意想不到的路线。',
        bullets: [
          '开启技能后，母球和它撞到的第一颗球可以穿过对手花色的球。',
          '清台前还可以穿过黑八；开放球台时只能穿过黑八。',
          '母球首次撞到平直库边时，会从对面对应的位置穿出，保持原有速度和方向。',
          '母球进袋仍算犯规。',
        ],
        cooldown: '2 杆。',
        snookerNote: '斯诺克：穿透规则改为打红球时穿过彩球，打彩球时穿过红球。',
      },
      rudeus: {
        roleTag: '分身型',
        skillName: '三重分身',
        summary: '一颗母球不够用？那就来三颗。',
        bullets: [
          '开启技能后，母球左右各生成一个分身，以相同的速度和方向一起击出。位置被挡住时，可能少生成分身。',
          '本体与分身彼此不碰撞，分身进袋不算犯规。',
          '施放分身球的这一杆，母球进袋或首次撞错球不判犯规、不扣分；若无其他犯规，进袋的母球会在袋口旁重新出现。',
          '下次出杆前，可以从本体和剩余分身中任选一颗作为母球；选择分身时只替换原母球，其余分身保留原位，选择本体则其余分身消失。',
        ],
        cooldown: '2 杆。每合法打进一颗己方球，额外减少 1 杆冷却。',
      },
      esdeath: {
        roleTag: '控场型',
        skillName: '冰霜领域',
        summary: '给对手留下一张结冰的球桌。',
        bullets: [
          '开启技能后，选择一个袋口再出杆。自己可以正常进袋，对手回合时冰墙会将所有撞上的球弹回。',
          '本杆母球经过的地方会留下冰路，对手回合中，经过冰路的球会打滑、偏转，滚得更远。',
          '冰墙与冰路可以叠加，对自己无效，在对手回合结束后统一消失。',
        ],
        cooldown: '3 杆。技能杆合法打进己方球，立即刷新冷却。',
      },
      reze: {
        roleTag: '爆破型',
        skillName: '炸弹导弹',
        summary: '有些球，不一定非要打进袋里。',
        bullets: [
          '主动：本杆母球化为导弹，消除首次撞到的球（黑八除外），并震开周围的球。导弹消除的球不计入连击，也不会带来续杆。',
          '被动：合法得分后在台面留下一颗炸弹，每杆最多生成一颗，同时最多存在 2 颗；用被动炸弹进球或导弹烧毁得分时，不生成新炸弹。',
          '母球碰到炸弹时速度提升 20%；自己回合中，己方球碰到炸弹会被消除并正常得分，可计入连击。',
          '其他球碰到炸弹不会改变方向，只会沿原方向加速 20%；对手也可以主动利用。',
        ],
        cooldown: '4 杆。',
        snookerNote: '斯诺克：导弹可以消除任何目标球。自己回合中，任意非母球碰到炸弹都会被消除；对手回合中，母球或受击球碰到炸弹只会沿原方向加速 20%。',
      },
      mikasa: {
        roleTag: '机动型',
        skillName: '立体机动钩索',
        summary: '不必拘泥于母球的位置，用钩索创造新的击球机会。',
        bullets: [
          '开启技能，在瞄准方向的库边放置一个钩索锚点。',
          '空中拉回：再次使用技能，母球越过其他球飞向锚点，不消耗出杆机会。',
          '击球后拉回：直接出杆，首次撞球后母球沿台面拉向锚点，撞开沿途的球。',
          '两种用法均消耗技能；库边球会让落点避让范围更大。',
        ],
        cooldown: '2 杆；空中拉回穿过其他球时为 3 杆。',
      },
      celeste: {
        roleTag: '控场型',
        skillName: '定向加速导流带',
        summary: '铺下一条加速带，让球顺着你想要的方向走。',
        bullets: [
          '开启技能，在台面放置导流带并选择箭头方向，然后出杆。',
          '母球和它直接撞到的球在导流带上会沿箭头加速，并向中线靠拢。其他球只会被拉向中线。离开导流带后恢复正常滚动。',
          '本杆每颗被母球撞到、经过导流带并合法落袋的球，都会让导流带缩至当前尺寸的 90%，最多缩小 3 次。',
          '对手回合开始时，导流带回充一档。双方都能利用它，直到再次轮到自己时消失。',
        ],
        cooldown: '2 杆。施放当回合不减少冷却。',
      },
      weaver: {
        roleTag: '编织型',
        skillName: '逆流织线',
        summary: '牵起两颗球，让一次撞击变成两次。',
        bullets: [
          '开启技能，依次点击两颗不同的非母球，在它们之间建立连接。',
          '任一连接球受到撞击时，保留自身的碰撞冲量，另一颗球还会获得方向相反的等量冲量。',
          '连接在首次触发后解除；本杆未触发时，也会在本杆结束时解除。',
          '被动：同一杆合法打进至少两颗目标球，立即刷新主动技能。',
        ],
        cooldown: '2 杆。',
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
      lawrenceSkillHeader: '狂暴重击',
      lawrenceReady: '已就绪',
      toastDominantStreak: '狂暴连杆！',
      toastSmashRefreshed: '重击刷新！',
      jebsonSkillHeader: '轨迹洞察',
      jebsonReady: () => '已就绪',
      yunSkillHeader: '幽灵母球',
      yunReady: () => '已就绪',
      yunOpenTableLocked: '开放球台不可用（锁定花色后解锁）',
      yunOpenTableBtn: '需锁定花色',
      yunActiveBtn: '幽灵态 (Q取消)',
      yunActivateBtn: '激活幽灵球 (Q)',
      rudeusSkillHeader: '三重分身',
      rudeusReady: () => '已就绪',
      rudeusActiveBtn: '分身就绪 (Q取消)',
      rudeusActivateBtn: '激活分身 (Q)',
      toastRudeusRefreshed: '分身就绪！',
      rudeusPickCuePrompt: '点击选择母球：选分身只替换母球并保留其余分身',
      esdeathSkillHeader: '冰霜领域',
      esdeathReady: () => '已就绪',
      esdeathActiveBtn: '取消冰霜 (Q)',
      esdeathActivateBtn: '冰霜领域 (Q)',
      esdeathPickPocketPrompt: '请点击要封锁的袋口',
      esdeathPocketSelectedHint: '已标记冰墙袋口（仅对手回合升起；可点其他袋口切换）',
      toastEsdeathRefreshed: '冰霜刷新！',
      rezeSkillHeader: '炸弹导弹',
      rezeReady: () => '已就绪',
      rezeActiveBtn: '导弹就绪 (Q取消)',
      rezeActivateBtn: '炸弹导弹 (Q)',
      mikasaSkillHeader: '立体机动钩索',
      mikasaReady: () => '已就绪',
      mikasaActiveBtn: '空中拉回 (Q)',
      mikasaActivateBtn: '发射锚点 (Q)',
      toastMikasaRefreshed: '钩索刷新！',
      celesteSkillHeader: '定向加速导流带',
      celesteReady: () => '已就绪',
      celesteActivateBtn: '布置导流带 (Q)',
      celesteCancelBtn: '取消布置 (Q)',
      celesteCommittedBtn: '已布置 · 出杆启动',
      celestePickPositionPrompt:
        '第 1 步 / 选位置：移动鼠标或拖动触屏选择落点（可越过台边，超出部分自动裁掉），点击或松手锁定；右键 / Esc / Q 取消',
      celestePickDirectionPrompt:
        '第 2 步 / 选方向：围绕落点移动鼠标或拖动触屏调整箭头，点击或松手释放（滚轮 / R 微调，Shift 反向；右键 / Esc / Q 取消）',
      weaverSkillHeader: '逆流织线',
      weaverReady: () => '已就绪',
      weaverActivateBtn: '连接两球 (Q)',
      weaverSelectingBtn: '选择连接球 (Q取消)',
      weaverCancelBtn: '取消连接 (Q)',
      weaverPickFirstPrompt: '点击第一颗要连接的非母球',
      weaverPickSecondPrompt: '点击第二颗要连接的非母球',
      toastWeaverRefreshed: '织线刷新！',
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
      unmuteTitle: '取消静音',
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
      soundLabel: '音效',
      soundOn: '已开启',
      soundOff: '已静音',
      musicLabel: '背景音乐',
      musicOn: '已开启',
      musicOff: '已关闭',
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
      playersCount: (n) => `玩家 ${n}/4`,
      teamLabel: (team) => (team === 1 ? '队伍 1 · 先手' : '队伍 2 · 后手'),
      teamModeBadge: (t1, t2) => `${t1}v${t2} 组队战`,
      joinSeatBtn: '入座',
      emptySeatLabel: '空位（可点击入座）',
      teammateTakenTag: '队友已选',
      needBothTeams: '每支队伍至少需要 1 名玩家（支持 1v1 / 1v2 / 2v2）',
      waitingTeammateShot: (name) => `等待队友 ${name} 出杆…`,
      shootingNowTag: '出杆中',
      nextUpTag: '下一棒',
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
      statsButton: '对战统计',
      statsTitle: '联机对战数据统计',
      statsSubtitle: '了解各角色在联机对局中的选用与表现，辅助平衡调整。只统计已完成的联机对局。',
      statsClose: '关闭',
      statsRefresh: '刷新',
      statsModeLabel: '游戏模式',
      statsModeAll: '全部模式',
      statsModeEightBall: '美式八球',
      statsModeSnooker: '斯诺克',
      statsVersionLabel: '游戏版本',
      statsVersionAll: '全部版本',
      statsLoading: '正在加载统计…',
      statsNoData: '暂无符合条件的联机对局记录',
      statsNotConfigured: '尚未配置 Supabase 环境变量，暂时无法读取联机统计。',
      statsNotInitialized:
        '统计数据库尚未初始化：请先在 Supabase Dashboard → SQL Editor 执行 supabase/online_stats.sql。',
      statsLoadError: '统计加载失败，请检查网络后重试。',
      statsMatches: (n) => `${n} 场对局`,
      statsSamples: (n) => `${n} 人次`,
      statsCharacter: '角色',
      statsUsage: '使用次数',
      statsPickRate: '选用率',
      statsWinRate: '胜率',
      statsTotalPots: '总进球',
      statsAvgPots: '场均进球',
      statsAvgGrade: '平均评分',
      statsGradeHint: '平均评分按 C=0、B=1、A=2、S=3、S+=4 折算；选用率按全部角色出场人次计算。',
      statsEmptyHint: '对局结束后会自动上传结果，同一场对局只会保存一次。',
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
      initialBreakHint: (p1) => `${p1} 开球！滑动瞄准，下拉蓄力`,
      mikasaAnchorHint: (name) => `${name} 已钉入锚点！再点技能键拉回`,
      celestePickPositionPrompt:
        '第 1 步 / 选落点：拖动触屏选择位置（落点可越过台边），松手锁定；点技能按钮可取消',
      celestePickDirectionPrompt:
        '第 2 步 / 选方向：围绕落点滑动调整箭头，松手释放；点技能按钮可取消',
      celesteCancelShort: '取消布置',
      celesteDeployedShort: '已布置',
      weaverSelectingShort: '选球',
      weaverLinkedShort: '已连线',
    },
    banners: {
      initialBreak: (p1) => `${p1} 开球`,
      cueBallPlaced: (name) => `${name} 已放置自由球`,
      lawrenceFired: () => '狂暴重击！球速翻倍',
      lawrenceDominantStreak: (name, count) => `狂暴连杆！${name} 连进 ${count} 球`,
      lawrenceCooldownRefreshed: '重击就绪',
      jebsonFired: '轨迹洞察！本杆零偏移',
      yunFired: '幽灵母球！穿球折跃',
      rudeusFired: '三重分身！双分身齐发',
      rudeusCooldownRefreshed: '分身就绪',
      rudeusCooldownReduced: (n) => `分身冷却 -${n}`,
      rudeusCueSelected: (name, choseClone = false) =>
        choseClone ? `${name} 已选分身` : `${name} 已选本体`,
      esdeathFired: '冰霜领域！寒冰路径',
      esdeathCooldownRefreshed: '冰霜就绪',
      rezeFired: '炸弹导弹！首撞烧毁',
      mikasaFired: '立体机动！凌空拉回',
      mikasaAnchorPlanted: (name) => `${name} 已钉入锚点！按 Q 凌空拉回`,
      mikasaGrappleDone: (name) => `${name} 机动完成`,
      mikasaCooldownRefreshed: '钩索就绪',
      celestePlaced: (name) => `${name} 布置导流带`,
      celesteFired: '导流带启动',
      celesteCancelled: '已取消布置',
      weaverFirstPick: '选择第一颗连接球',
      weaverSecondPick: '选择第二颗连接球',
      weaverLinked: (name, firstBall, secondBall) =>
        `${name} 已连接两球！${firstBall} 号 ↔ ${secondBall} 号`,
      weaverCancelled: '已取消连接',
      weaverFired: '逆流织线！反向冲量',
      weaverCooldownRefreshed: '双球入袋！主动就绪',
      weaverNoTargets: '无法连接！台面不足两颗非母球',
      rezeBurnNoStreak: (_name, opp) => `轮换至 ${opp} 出杆！导弹烧毁`,
      snookerRezeBurnNoStreak: (_name, pts, opp, nextTargetLabel) =>
        `轮换至 ${opp} 出杆！烧毁 +${pts} 分 · 下一球：${nextTargetLabel}`,
      breakEightRespot: (name) => `黑八复位！${name} 继续`,
      breakFoul: (reason, opp) => `开球犯规 · ${reason}！${opp} 自由球`,
      breakPocketContinue: () => '开球进球！获得连击',
      breakNoPocket: (opp) => `轮换至 ${opp} 出杆`,
      earlyEightLoss: (name) => `${name} 提前打进黑八`,
      eightFoulLoss: (name) => `${name} 黑八进袋犯规`,
      cleanEightWin: (name) => `${name} 清台并打进黑八`,
      surrenderWinReason: (surrenderer) => `${surrenderer} 认输`,
      winnerBanner: (winner, reason) => `${winner} 获胜！${reason}`,
      congratsWinner: (winner) => `${winner} 获胜`,
      foulBallInHand: (shooter, reason, opp) => `${shooter} 犯规！${reason} · ${opp} 自由球`,
      openLockCleared: (_name, group) =>
        `锁定${group.split(' ')[0]}！已清台，下一杆黑八`,
      openLockContinue: (_name, group) => `获得连击！锁定${group.split(' ')[0]}`,
      openNoPocket: (opp) => `轮换至 ${opp} 出杆`,
      assignedCleared: () => '清台成功！下一杆：黑八',
      assignedStreak: () => '获得连击',
      switchTurnTargetEight: (opp) => `轮换至 ${opp} 出杆`,
      switchTurnTargetGroup: (opp) => `轮换至 ${opp} 出杆`,
      snookerInitialBreak: (p1) => `${p1} 开球！下一球：红球`,
      snookerFoul: (shooter, _reason, _opp, penalty, _scratched, nextTargetLabel) =>
        `${shooter} 犯规！罚 ${penalty} 分 · 下一球：${nextTargetLabel}`,
      snookerPotRed: (_name, _count, _break, nextTargetLabel) =>
        `获得连击！下一球：${nextTargetLabel}`,
      snookerPotColor: (_name, _color, _pts, _break, _toEndgame, nextTargetLabel) =>
        `获得连击！下一球：${nextTargetLabel}`,
      snookerEndgamePot: (_name, _potted, nextColorName) =>
        `获得连击！下一球：${nextColorName}`,
      snookerRespottedBlack: () => '争黑加赛！下一球：黑球',
      snookerFrameWin: (winner, p1Score, p2Score) =>
        `${winner} 以 ${p1Score} : ${p2Score} 赢得本局`,
      snookerSwitchTurn: (opp, targetLabel) =>
        `轮换至 ${opp} 出杆！下一球：${targetLabel}`,
    },
  },

  en: {
    documentTitle: 'Skill Pool · 2D 8-Ball & Snooker',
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
      cooldownLabel: 'Cooldown',
      lawrence: {
        roleTag: 'Power',
        skillName: 'Power Smash',
        summary: 'Hit harder. Even the pockets get bigger.',
        bullets: [
          'Activate the skill to double your shot speed. The more you charge, the bigger the pockets become.',
          'Your first hit releases a shockwave, scattering nearby balls and breaking up clusters.',
          'Scratching isn\'t a foul on this shot. If no other foul occurs, the cue ball respawns beside the pocket once the balls stop moving.',
        ],
        cooldown: '2 shots. Legally potting one of your own balls on the skill shot instantly refreshes the skill.',
        snookerNote: 'Snooker: Accidentally potted non-target balls are respotted without a penalty.',
      },
      jebson: {
        roleTag: 'Tactical',
        skillName: 'Trajectory Insight',
        summary: 'See where the balls will go before you even shoot.',
        bullets: [
          'Activate the skill for extended aiming guides and perfectly accurate cushion rebounds on this shot.',
          'In standard shot mode, preview up to 2 cue ball rebounds, 1 object ball rebound, and the cue ball\'s path after contact.',
          'Once activated, the skill cannot be cancelled.',
        ],
        cooldown: '4 shots.',
      },
      yun: {
        roleTag: 'Phantom',
        skillName: 'Ghost Cue',
        summary: 'Blocked by your opponent? Go straight through.',
        bullets: [
          'Activate the skill to let the cue ball and the first ball it hits pass through your opponent\'s group.',
          'You can also pass through the 8-ball until it becomes your target. On an open table, only the 8-ball can be passed through.',
          'On its first hit against a straight cushion, the cue ball warps to the matching spot on the opposite side, keeping its speed and direction.',
          'Scratching still counts as a foul.',
        ],
        cooldown: '2 shots.',
        snookerNote: 'Snooker: Phase through colours when targeting reds, or reds when targeting colours.',
      },
      rudeus: {
        roleTag: 'Cloning',
        skillName: 'Triple Split',
        summary: 'Why shoot one cue ball when you can shoot three?',
        bullets: [
          'Activate the skill to spawn a clone on each side of the cue ball, launching all three at the same speed and direction. Blocked spots may prevent clones from spawning.',
          'The original cue ball and its clones never collide with one another. Pocketing a clone isn\'t a foul.',
          'On the shot where you activate Triple Split, scratching or striking the wrong ball first is not a foul and gives no penalty; with no other foul, a pocketed original cue ball reappears beside the pocket.',
          'Before your next shot, choose the original or a surviving clone as your cue ball. Choosing a clone replaces only the original and keeps the other clones in place; choosing the original removes all clones.',
        ],
        cooldown: '2 shots. Each legally potted ball from your group reduces the cooldown by 1 additional shot.',
      },
      esdeath: {
        roleTag: 'Control',
        skillName: 'Frost Domain',
        summary: 'Leave your opponent a frozen table.',
        bullets: [
          'Activate the skill, choose a pocket, then shoot. The pocket stays open for you but becomes an ice wall that bounces all balls back on your opponent\'s turn.',
          'Your cue ball leaves an ice trail. On your opponent\'s turn, balls crossing it skid, change direction and travel farther.',
          'Ice walls and trails can stack. They never affect you and melt when your opponent\'s turn ends.',
        ],
        cooldown: '3 shots. Legally potting one of your own balls on the skill shot instantly refreshes the skill.',
      },
      reze: {
        roleTag: 'Demolition',
        skillName: 'Bomb Missile',
        summary: 'Not every ball needs to go into a pocket.',
        bullets: [
          'Active: Turn the cue ball into a missile for this shot. It destroys the first ball it hits, except the 8-ball, and blasts nearby balls away. Missile eliminations do not count toward your streak or grant another shot.',
          'Passive: Legal scoring leaves one bomb per shot, with up to 2 bombs on the table at once. Scoring with a passive bomb or a missile burn does not plant a new bomb.',
          'The cue ball gains 20% speed when touching a bomb. On your turn, your own balls touching a bomb are incinerated for points and count toward your streak as normal.',
          'Other balls touching a bomb keep their direction and only speed up by 20%, so opponents can use bombs too.',
        ],
        cooldown: '4 shots.',
        snookerNote: 'Snooker: The missile can destroy any object ball. On your turn, any non-cue object ball touching a bomb is incinerated. On your opponent\'s turn, their cue ball or struck ball only speeds up by 20% in the same direction.',
      },
      mikasa: {
        roleTag: 'Mobility',
        skillName: 'ODM Grapple',
        summary: 'Reposition the cue ball and open up new shots.',
        bullets: [
          'Activate the skill to place a grapple anchor on the cushion you\'re aiming at.',
          'Airborne Pull: Activate the skill again to fly over other balls toward the anchor without using up your shot.',
          'Shoot and Pull: Shoot normally. After the first hit, the cue ball is pulled toward the anchor, knocking aside balls in its path.',
          'Both options consume the skill. Balls near the cushion push the landing spot farther away.',
        ],
        cooldown: '2 shots; 3 if an airborne pull passes over another ball.',
      },
      celeste: {
        roleTag: 'Control',
        skillName: 'Acceleration Guide Belt',
        summary: 'Lay down a boost strip and send balls in the direction you choose.',
        bullets: [
          'Activate the skill to place the belt on the table and choose its direction before you shoot.',
          'On the belt, the cue ball and the balls it directly hits this shot accelerate along the arrow and are pulled toward the centreline. Other balls are only pulled toward the centreline. Balls roll normally after leaving the belt.',
          'Each legally pocketed ball that was hit by the cue ball on this shot and crossed the belt shrinks the belt to 90% of its current size, up to 3 times.',
          'At the start of your opponent\'s turn, the belt recovers one size step. Both players can use it until your next turn begins, when it disappears.',
        ],
        cooldown: '2 shots. Cooldown does not decrease on the turn you activate it.',
      },
      weaver: {
        roleTag: 'Weaving',
        skillName: 'Counterweave',
        summary: 'Link two balls and turn one impact into two.',
        bullets: [
          'Activate the skill, then select two different non-cue balls to link them.',
          'When either linked ball is struck, it keeps its own collision impulse; the other ball also receives an equal impulse in the opposite direction.',
          'The link breaks on its first trigger. If it never triggers, it breaks at the end of the shot.',
          'Passive: legally pocket at least two target balls in the same shot to instantly refresh the active skill.',
        ],
        cooldown: '2 shots.',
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
      lawrenceSkillHeader: 'Power Smash',
      lawrenceReady: 'Ready',
      toastDominantStreak: 'DOMINANT STREAK!',
      toastSmashRefreshed: 'SMASH REFRESHED!',
      jebsonSkillHeader: 'Trajectory Insight',
      jebsonReady: () => 'Ready',
      yunSkillHeader: 'Ghost Cue',
      yunReady: () => 'Ready',
      yunOpenTableLocked: 'Locked on Open Table (assign group first)',
      yunOpenTableBtn: 'Open Table',
      yunActiveBtn: 'Ghost On (Q)',
      yunActivateBtn: 'Ghost Cue (Q)',
      rudeusSkillHeader: 'Triple Split',
      rudeusReady: () => 'Ready',
      rudeusActiveBtn: 'Split On (Q)',
      rudeusActivateBtn: 'Triple Split (Q)',
      toastRudeusRefreshed: 'SPLIT READY!',
      rudeusPickCuePrompt: 'Tap a cue ball: choosing a clone keeps the other clones',
      esdeathSkillHeader: 'Frost Domain',
      esdeathReady: () => 'Ready',
      esdeathActiveBtn: 'Cancel Frost (Q)',
      esdeathActivateBtn: 'Frost Domain (Q)',
      esdeathPickPocketPrompt: 'Tap a pocket to seal',
      esdeathPocketSelectedHint: 'Pocket marked (wall rises on opponent’s turn; tap another to switch).',
      toastEsdeathRefreshed: 'FROST REFRESHED!',
      rezeSkillHeader: 'Bomb Missile',
      rezeReady: () => 'Ready',
      rezeActiveBtn: 'Missile Armed (Q)',
      rezeActivateBtn: 'Bomb Missile (Q)',
      mikasaSkillHeader: 'ODM Grapple',
      mikasaReady: () => 'Ready',
      mikasaActiveBtn: 'Pull Airborne (Q)',
      mikasaActivateBtn: 'Plant Anchor (Q)',
      toastMikasaRefreshed: 'GRAPPLE REFRESHED!',
      celesteSkillHeader: 'Acceleration Guide Belt',
      celesteReady: () => 'Ready',
      celesteActivateBtn: 'Deploy Guide Belt (Q)',
      celesteCancelBtn: 'Cancel Placement (Q)',
      celesteCommittedBtn: 'Deployed · Shoot to Start',
      celestePickPositionPrompt:
        'Step 1 / Position: move the mouse or drag on touch to choose where the belt sits (it may overhang any table edge; the overflow is clipped), then click or release to lock it; right-click / Esc / Q cancels',
      celestePickDirectionPrompt:
        'Step 2 / Direction: move the mouse or drag on touch around the pivot to aim the arrow, then click or release to deploy (wheel / R fine-tunes, Shift reverses; right-click / Esc / Q cancels)',
      weaverSkillHeader: 'Counterweave',
      weaverReady: () => 'Ready',
      weaverActivateBtn: 'Link Two Balls (Q)',
      weaverSelectingBtn: 'Select Balls (Q Cancel)',
      weaverCancelBtn: 'Cancel Link (Q)',
      weaverPickFirstPrompt: 'Click the first non-cue ball to link',
      weaverPickSecondPrompt: 'Click the second non-cue ball to link',
      toastWeaverRefreshed: 'WEAVE READY!',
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
      muteTitle: 'Mute audio',
      unmuteTitle: 'Unmute audio',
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
      musicLabel: 'Music',
      musicOn: 'On',
      musicOff: 'Off',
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
      playersCount: (n) => `Players ${n}/4`,
      teamLabel: (team) => (team === 1 ? 'Team 1 · Breaks' : 'Team 2 · Second'),
      teamModeBadge: (t1, t2) => `${t1}v${t2} Team Match`,
      joinSeatBtn: 'Take Seat',
      emptySeatLabel: 'Open Seat (Click to join)',
      teammateTakenTag: 'Taken by teammate',
      needBothTeams: 'Need at least 1 player on each team (supports 1v1 / 1v2 / 2v2)',
      waitingTeammateShot: (name) => `Waiting for teammate ${name}'s shot…`,
      shootingNowTag: 'Shooting',
      nextUpTag: 'Next Up',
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
      statsButton: 'Match Stats',
      statsTitle: 'Online Match Statistics',
      statsSubtitle: 'See how each character is picked and performs in online matches. Finished online matches only.',
      statsClose: 'Close',
      statsRefresh: 'Refresh',
      statsModeLabel: 'Game Mode',
      statsModeAll: 'All Modes',
      statsModeEightBall: '8-Ball',
      statsModeSnooker: 'Snooker',
      statsVersionLabel: 'Game Version',
      statsVersionAll: 'All Versions',
      statsLoading: 'Loading stats…',
      statsNoData: 'No finished online matches match these filters yet',
      statsNotConfigured: 'Supabase credentials are not configured, so online stats cannot be loaded.',
      statsNotInitialized:
        'Stats database is not initialized. Run supabase/online_stats.sql in Supabase Dashboard → SQL Editor first.',
      statsLoadError: 'Failed to load stats. Check your connection and try again.',
      statsMatches: (n) => `${n} ${n === 1 ? 'match' : 'matches'}`,
      statsSamples: (n) => `${n} picks`,
      statsCharacter: 'Character',
      statsUsage: 'Picks',
      statsPickRate: 'Pick Rate',
      statsWinRate: 'Win Rate',
      statsTotalPots: 'Total Pots',
      statsAvgPots: 'Avg Pots',
      statsAvgGrade: 'Avg Rating',
      statsGradeHint: 'Average rating uses C=0, B=1, A=2, S=3, S+=4. Pick rate is based on all character picks.',
      statsEmptyHint: 'Finished matches upload automatically; duplicate submissions are ignored.',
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
      initialBreakHint: (p1) => `${p1} to break! Swipe to aim, pull to shoot`,
      mikasaAnchorHint: (name) => `${name} planted an anchor! Tap Skill to fly`,
      celestePickPositionPrompt:
        'Step 1 / Position: drag on the table to place the belt (it may overhang any edge), then release to lock it; tap the Skill button to cancel',
      celestePickDirectionPrompt:
        'Step 2 / Direction: drag around the pivot to aim the arrow, then release to deploy; tap the Skill button to cancel',
      celesteCancelShort: 'Cancel',
      celesteDeployedShort: 'Placed',
      weaverSelectingShort: 'Pick Balls',
      weaverLinkedShort: 'Linked',
    },
    banners: {
      initialBreak: (p1) => `${p1} breaks`,
      cueBallPlaced: (name) => `${name} placed the cue ball`,
      lawrenceFired: () => 'Power Smash! Double speed',
      lawrenceDominantStreak: (name, count) => `Dominant Streak! ${name} pots ${count}`,
      lawrenceCooldownRefreshed: 'Smash ready',
      jebsonFired: 'Trajectory Insight! No cushion drift',
      yunFired: 'Ghost Cue! Pass through, warp rails',
      rudeusFired: 'Triple Split! Two clones launch',
      rudeusCooldownRefreshed: 'Split ready',
      rudeusCooldownReduced: (n) => `Split cooldown -${n}`,
      rudeusCueSelected: (name, choseClone = false) =>
        choseClone ? `${name} chose the clone` : `${name} chose the real cue`,
      esdeathFired: 'Frost Domain! Ice path set',
      esdeathCooldownRefreshed: 'Frost ready',
      rezeFired: 'Bomb Missile! First hit burns',
      mikasaFired: 'ODM Grapple! Leap to the rail',
      mikasaAnchorPlanted: (name) => `${name} planted an anchor! Press Q to fly`,
      mikasaGrappleDone: (name) => `${name} repositioned`,
      mikasaCooldownRefreshed: 'Grapple ready',
      celestePlaced: (name) => `${name} placed a Guide Belt`,
      celesteFired: 'Guide Belt live',
      celesteCancelled: 'Placement cancelled',
      weaverFirstPick: 'Select the first ball',
      weaverSecondPick: 'Select the second ball',
      weaverLinked: (name, firstBall, secondBall) =>
        `${name} linked two balls! ${firstBall} ↔ ${secondBall}`,
      weaverCancelled: 'Link cancelled',
      weaverFired: 'Counterweave! Reverse impulse',
      weaverCooldownRefreshed: 'Double pot! Skill ready',
      weaverNoTargets: 'Cannot link! Need two non-cue balls',
      rezeBurnNoStreak: (_name, opp) => `Turn to ${opp}! Missile burn`,
      snookerRezeBurnNoStreak: (_name, pts, opp, nextTargetLabel) =>
        `Turn to ${opp}! Burn +${pts} · Next: ${nextTargetLabel}`,
      breakEightRespot: (name) => `8-ball respotted! ${name} shoots again`,
      breakFoul: (reason, opp) => `Break foul! ${reason} · ${opp} ball-in-hand`,
      breakPocketContinue: () => 'Break pot! Extra shot',
      breakNoPocket: (opp) => `Turn to ${opp}`,
      earlyEightLoss: (name) => `${name} potted the 8-ball early`,
      eightFoulLoss: (name) => `${name} fouled while potting the 8-ball`,
      cleanEightWin: (name) => `${name} cleared the table and potted the 8-ball`,
      surrenderWinReason: (surrenderer) => `${surrenderer} conceded`,
      winnerBanner: (winner, reason) => `${winner} wins! ${reason}`,
      congratsWinner: (winner) => `${winner} wins`,
      foulBallInHand: (shooter, reason, opp) =>
        `${shooter} fouled! ${reason} · ${opp} ball-in-hand`,
      openLockCleared: (_name, group) =>
        `Locked ${group.split(' ')[0]}! Table cleared · Next: 8-ball`,
      openLockContinue: (_name, group) => `Extra shot! Locked ${group.split(' ')[0]}`,
      openNoPocket: (opp) => `Turn to ${opp}`,
      assignedCleared: () => 'Table cleared! Next: 8-ball',
      assignedStreak: () => 'Extra shot',
      switchTurnTargetEight: (opp) => `Turn to ${opp}`,
      switchTurnTargetGroup: (opp) => `Turn to ${opp}`,
      snookerInitialBreak: (p1) => `${p1} breaks! Next: Red`,
      snookerFoul: (shooter, _reason, _opp, penalty, _scratched, nextTargetLabel) =>
        `${shooter} fouled! +${penalty} pts · Next: ${nextTargetLabel}`,
      snookerPotRed: (_name, _count, _break, nextTargetLabel) =>
        `Extra shot! Next: ${nextTargetLabel}`,
      snookerPotColor: (_name, _color, _pts, _break, _toEndgame, nextTargetLabel) =>
        `Extra shot! Next: ${nextTargetLabel}`,
      snookerEndgamePot: (_name, _potted, nextColorName) =>
        `Extra shot! Next: ${nextColorName}`,
      snookerRespottedBlack: () => 'Re-spotted Black! Next: Black',
      snookerFrameWin: (winner, p1Score, p2Score) =>
        `${winner} wins the Snooker frame ${p1Score}–${p2Score}`,
      snookerSwitchTurn: (opp, targetLabel) =>
        `Turn to ${opp}! Next: ${targetLabel}`,
    },
  },
};

export function getCharacterSelectCopy(
  locale: Locale,
  id: CharacterId,
  ruleMode: RuleMode = 'eight_ball'
): CharacterSelectCopy {
  const base = TRANSLATIONS[locale].select[id];
  if (ruleMode !== 'snooker') return base;
  return {
    ...base,
    cooldown: base.snookerCooldown ?? base.cooldown,
    bullets: base.snookerNote ? [...base.bullets, base.snookerNote] : base.bullets,
  };
}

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
        return 'Scratch';
      case 'no_hit':
        return 'No hit';
      case 'wrong_first_contact':
        return 'Wrong first contact';
      case 'no_rail_after_contact':
        return 'No pot or rail';
    }
  }
  switch (reason) {
    case 'scratch':
      return '母球洗袋';
    case 'no_hit':
      return '未撞到球';
    case 'wrong_first_contact':
      return '首撞错球';
    case 'no_rail_after_contact':
      return '无进袋无碰库';
  }
}

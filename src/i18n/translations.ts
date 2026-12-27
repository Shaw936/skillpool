import type { AssignedGroup, FoulReason } from '../types/game';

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
    startMatch: (p1Char: string, p2Char: string) => string;
    ruleEightBall: string;
    ruleSnooker: string;
    lawrence: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
    };
    jebson: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
    };
    yun: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
    };
    rudeus: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
    };
    esdeath: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
    };
    reze: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
    };
    mikasa: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
    };
    celeste: {
      roleTag: string;
      shortTag: string;
      skillName: string;
      summary: string;
      bullets: string[];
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
        roleTag: '力量爆发 · 重击扩袋',
        shortTag: '重击·扩袋',
        skillName: '狂暴重击',
        summary: '强化本杆出杆力度并随蓄力扩大袋口。首撞震散周围球堆，且本杆母球洗袋不判犯规。',
        bullets: [
          '重击扩袋：击球力度翻倍，蓄力越满六个袋口扩大越明显。蓄满时袋口达到最大。',
          '震撼冲击：母球首次撞击目标球时释放冲击波，将碰撞点附近的贴球与球堆向外震散。',
          '免洗护航：本杆母球进袋不判犯规，停球后在所进袋口旁重生。斯诺克误进非目标球会重置回台且免罚。',
          '冷却刷新：使用后冷却两回合。本杆在无犯规前提下打进己方目标球，冷却立即刷新。',
        ],
      },
      jebson: {
        roleTag: '战术洞察 · 零偏预演',
        shortTag: '轨迹·零偏',
        skillName: '轨迹洞察',
        summary: '提前预演完整球路并消除本杆碰库随机偏差，让实际走位与预览轨迹保持一致。',
        bullets: [
          '全段轨迹：实时推演母球多段碰库路径，以及撞击首颗目标球后的分离方向与目标球反弹路线。',
          '精准碰库：本杆完全消除普通击球的碰库随机偏移，落点与预览完全吻合。',
          '特技兼容：激活期间即使切换跳球或弧线球，依然可以查看完整的精准预演轨迹。',
          '锁定冷却：一旦开启本杆不可取消。出杆后美式八球冷却四回合，斯诺克冷却五回合。',
        ],
      },
      yun: {
        roleTag: '幽灵穿行 · 穿库折跃',
        shortTag: '穿球·折跃',
        skillName: '幽灵母球',
        summary: '母球与首撞目标球均可穿透阻挡球。母球首次撞库不会反弹，而是从正对面库边穿出。',
        bullets: [
          '幽灵穿透：母球可穿透对手花色球与清台前的黑八。斯诺克模式下按目标阶段穿透红球或彩球。',
          '幽灵传导：母球击中的第一颗目标球在本杆停球前同样获得穿透能力，可直穿阻挡球进袋。',
          '穿库折跃：母球首次撞库时从对面库边同坐标保速穿出，每杆限一次。若直接入袋仍正常判洗袋。',
          '使用冷却：开放球台即可开启，使用后冷却两回合。',
        ],
      },
      rudeus: {
        roleTag: '三重幻影 · 本体切换',
        shortTag: '分身·换体',
        skillName: '三重分身',
        summary: '出杆时同时打出三颗等速母球。存活的分身会留到你下一回合，让你任选一颗作为本体。',
        bullets: [
          '三球齐发：出杆瞬间在母球两侧各生成一颗等速分身母球。分身与本体互不碰撞，分身落袋不判犯规。',
          '分身留存：本杆停球后，未进袋的分身位置会保留至你的下一回合。对手回合期间分身不会干扰碰撞。',
          '本体切换：回到你的回合时，点击三颗母球中的任意一颗即可将其变为本体，其余两颗随即消失。',
          '冷却缩减：使用后冷却三回合。每合法打进一颗己方目标球，冷却减少一回合。',
        ],
      },
      esdeath: {
        roleTag: '冰霜控场 · 封袋冰路',
        shortTag: '封袋·冰路',
        skillName: '冰霜领域',
        summary: '选定袋口在对手回合升起冰墙，并在母球路径上凝结打滑冰带。进球刷新后可在一回合内叠加铺场。',
        bullets: [
          '对手封袋：出杆前点选一个袋口。己方回合该袋口照常进袋，轮到对手回合时冰墙升起，将任意球弹性弹回。',
          '寒冰路径：母球经过之处凝结低摩擦冰带。对手回合有球滑入冰带时会大幅降低摩擦并产生偏移，己方免疫。',
          '刷新叠加：本杆合法打进己方球立即刷新冷却。同回合多次释放，所有标记袋口与冰带都会叠加保留。',
          '持续冷却：所有冰墙与寒冰路径持续至对手下一回合结束后融化。使用后冷却三回合。',
        ],
      },
      reze: {
        roleTag: '爆破清场 · 导弹埋雷',
        shortTag: '导弹·炸弹',
        skillName: '炸弹导弹',
        summary: '母球化身导弹烧毁首撞球并引发巨型冲击波。平时合法得分还会在台面随机埋下定时炸弹。',
        bullets: [
          '炸弹导弹：首撞直接烧毁目标球并引爆巨型冲击波弹开周围球。全阶段无法烧毁黑八，且仅导弹烧毁不触发连击。',
          '被动埋雷：每次合法得分后，在球台随机空位生成一颗炸弹。己方台面最多同时存在三颗，被任意球触碰即销毁。',
          '炸弹触发：母球碰到炸弹会提速。己方球碰到直接烧毁得分且可连击，对手球碰到会引发小范围冲击波。',
          '冷却时间：主动技能使用后冷却三回合。',
        ],
      },
      mikasa: {
        roleTag: '立体机动 · 双态钩索',
        shortTag: '钩索·双态',
        skillName: '立体机动钩索',
        summary: '朝瞄准方向的库边发射钢索钉下锚点。之后可选择直接凌空飞过去，或正常击球后沿台面拉回锚点。',
        bullets: [
          '一段钉锚：按下技能后，从母球朝球杆指向的库边发射钢索标记锚点。此时仍可继续瞄准。',
          '空中拉回：锚点已标记时再次按下技能，母球直接腾空飞越全桌落在库边。全程不碰球，也不计作一次出杆。',
          '平面拉回：锚点已标记时直接正常击球。母球撞击首颗目标球后立刻沿台面拉向锚点，并将沿途挡路的球撞开。',
          '冷却时间：使用后冷却两回合。',
        ],
      },
      celeste: {
        roleTag: '定向控场 · 加速导流',
        shortTag: '导流·加速',
        skillName: '定向加速导流带',
        summary: '在台面布置一条加速导流带。母球与被它撞到的球会顺箭头疾驰，其他球仅向中线靠拢。',
        bullets: [
          '两步布置：开启技能后先确定落点，再转动箭头设定方向。导流带允许超出台边，超出部分自动裁切。',
          '分档驱动：母球与本杆被母球撞到的球进入后沿箭头加速并居中。未撞到的球仅向中线靠拢，离开后照常滚动。',
          '持续缩小：导流带持续到你下一回合开始。借导流带连续进球会使它逐级缩小，换手后保持缩小尺寸。',
          '冷却时间：己方回合连杆期间不减冷却，回合结束换边后结算两回合冷却。',
        ],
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
      rudeusPickCuePrompt: '点击任意一颗母球作为本体（其余两颗将消失）',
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
        roleTag: 'Power · Smash & Wide Pockets',
        shortTag: 'Smash·Wide',
        skillName: 'Power Smash',
        summary: 'Double shot power and widen all pockets with charge. Scatters clusters on first hit and protects against scratches.',
        bullets: [
          'Power & Size: Shot power is doubled, and pockets widen smoothly as you charge, peaking at full power.',
          'Shockwave: First object-ball contact releases a radial shockwave that scatters nearby clusters.',
          'Protection: Scratching is not a foul and respawns the cue ball beside that pocket. Off-target Snooker pots respot freely.',
          'Cooldown: Two-shot cooldown. Legally pocketing your own target ball on this shot immediately resets it.',
        ],
      },
      jebson: {
        roleTag: 'Tactical · Zero-Drift Sight',
        shortTag: 'Path·Zero',
        skillName: 'Trajectory Insight',
        summary: 'Preview the full shot trajectory with zero cushion drift so the real shot matches the guide exactly.',
        bullets: [
          'Full Sight: Shows multi-cushion cue banks, separation angle, and the target ball’s path after contact.',
          'Zero Drift: Completely removes normal random cushion deviation for this shot.',
          'Trick Shots: Keeps full precision trajectory previews active even when using Jump or Curve shots.',
          'Locked CD: Cannot be cancelled once activated. Four-shot cooldown in Eight-Ball, five in Snooker.',
        ],
      },
      yun: {
        roleTag: 'Phantom · Phase & Rail Warp',
        shortTag: 'Phase·Warp',
        skillName: 'Ghost Cue',
        summary: 'Phase through blocking balls, pass ghost power to your first hit, and warp through your first rail.',
        bullets: [
          'Ghost Phase: Cue ball passes through opponent balls and pre-clear black eight, or off-phase balls in Snooker.',
          'Conduction: The first object ball struck also gains pass-through for this shot, slipping past blockers.',
          'Rail Warp: First cushion hit teleports out the opposite rail keeping speed and angle (once per shot; scratches still foul).',
          'Cooldown: Usable even on an open table. Two-shot cooldown after shooting.',
        ],
      },
      rudeus: {
        roleTag: 'Illusion · Split & Cue Swap',
        shortTag: 'Split·Swap',
        skillName: 'Triple Split',
        summary: 'Launch three equal-speed cue balls together. Surviving clones stay until your next turn so you can swap to any of them.',
        bullets: [
          'Triple Shot: Spawns two side clone cue balls at matching speed. Clones never hit each other or foul on scratch.',
          'Persistence: Unpocketed clone positions stay saved until your next turn without interfering during the opponent’s turn.',
          'Cue Swap: When your turn returns, tap any of the three cue balls to make it the real cue ball; the others vanish.',
          'Cooldown: Three-shot cooldown. Each legally pocketed own ball reduces cooldown by one turn.',
        ],
      },
      esdeath: {
        roleTag: 'Control · Ice Walls & Trail',
        shortTag: 'Seal·Ice',
        skillName: 'Frost Domain',
        summary: 'Mark pockets to freeze on your opponent’s turn and lay slippery ice trails. Pot resets let you stack multiple walls and trails.',
        bullets: [
          'Ice Walls: Pick a pocket before shooting. It stays open for you, then freezes on your opponent’s turn to rebound every ball.',
          'Ice Trail: Cue ball leaves a slick low-friction trail that deflects opponent balls on entry; you are immune.',
          'Stacking: Potting your own ball resets cooldown immediately. Repeated casts in one turn stack all marked pockets and trails.',
          'Duration: All ice walls and trails melt after your opponent’s next turn ends. Three-shot cooldown.',
        ],
      },
      reze: {
        roleTag: 'Demolition · Missile & Bombs',
        shortTag: 'Blast·Bomb',
        skillName: 'Bomb Missile',
        summary: 'Turn the cue ball into a missile that burns its first hit with a huge blast, and plant table bombs whenever you score.',
        bullets: [
          'Missile: Burns its first hit and blasts nearby balls away. Never burns the black eight, and missile burns alone do not grant a streak.',
          'Table Bombs: Every legal score spawns a bomb on a clear spot (up to three per Reze). Bombs vanish on contact.',
          'Bomb Effects: Speeds up cue balls, burns your own balls for a streak score, and triggers a small blast on opponent balls.',
          'Cooldown: Active missile skill has a three-shot cooldown.',
        ],
      },
      mikasa: {
        roleTag: 'Mobility · Dual ODM Grapple',
        shortTag: 'Hook·Pull',
        skillName: 'ODM Grapple',
        summary: 'Fire a steel tether to mark an anchor on the rail, then either fly straight there for free or shoot and zip back after first contact.',
        bullets: [
          'Plant Anchor: Activate to fire a cable and mark an anchor on the aimed cushion while staying in aiming mode.',
          'Air Pull: Activate again while anchored to soar over all balls and land cleanly on the rail without using a stroke.',
          'Felt Pull: Shoot normally while anchored. After hitting the first ball, the cue ball zips across the felt to the anchor, knocking balls aside.',
          'Cooldown: Two-shot cooldown after use.',
        ],
      },
      celeste: {
        roleTag: 'Control · Guide Belt Boost',
        shortTag: 'Belt·Boost',
        skillName: 'Acceleration Guide Belt',
        summary: 'Place a directional guide belt on the felt. Your cue ball and balls it hits accelerate along the arrow while others drift inward.',
        bullets: [
          'Placement: Activate to pick a spot first, then aim the arrow direction. Overhanging edges are clipped automatically.',
          'Drive Tiers: The cue ball and balls it strikes speed up along the arrow and center up. Other balls only drift toward the axis.',
          'Duration: Lasts until your next turn begins. Belt-assisted pots shrink it step by step and it stays shrunk during the opponent’s turn.',
          'Cooldown: Two-turn cooldown. Cooldown does not tick down during your own turn and only settles when your turn ends.',
        ],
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
      rudeusPickCuePrompt: 'Tap any cue ball to make it the real cue ball (others vanish)',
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

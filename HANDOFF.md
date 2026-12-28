# HANDOFF

> 最后更新：2026-12-28。新对话先读这里；选角文案细稿见 `docs/角色选角文案.md`，实际运行状态以 `git status -sb` 和当前源码为准。

## 当前状态

- 技术栈：Vite + React + TypeScript，Canvas 渲染台球；纯本地可运行，联机用 Supabase Realtime + Presence。
- 已有内容：本地双人 / 联机房间与观战、美式八球 / 斯诺克、8 个可选角色及其技能。
- 当前已并入远端 2v2 联机更新（`42fb64f`、`6b3a6b4`，基于 `1262c1e`），并保留跳球/杰布森/播报/精彩球/技能飘字优化；提交与推送记录见 `git log`。

## 最近关键决定

### 比赛结算与评级（2026-12-28）
- 权威结算数据：`src/matchRecap.ts` 的 `accumulateRecap` 在每杆合法结算后累计 `MatchState.recap`（合法进球、最高连击、单杆最多进球、翻袋、技能进球、最高单杆、高光杆数），`recordBestShot` 每方保留一杆最佳表现；数据随 `MatchState` 进入联机快照，旧快照缺字段按 0 处理。犯规杆（含开球犯规与非法 8 号球）不计入；2v2 两名队友的贡献按出杆方归入同一队。
- 评级：`getGrade` 用 `GRADE_TUNING` 把上述数据加获胜加分算成分数，分档 S+ / S / A / B / C；调参只需改 `GRADE_TUNING`。
- 结算界面：`src/components/MatchResults.tsx` + `matchResults.css` 取代 `App.tsx` 里旧的结算弹窗，显示双方数据、评级、最佳一杆、称号、对局时长，并保留联机再来一局 / 返回房间 / 返回选角按钮；视角按本地玩家排序。结算入场与开评级音效由 `soundEngine.playResultEntry` / `playGradeReveal` 提供，仍受音效静音开关控制。
- 音效重调：`src/audio/soundEngine.ts` 调整了击球、碰库、爆炸、抓钩、高光音效的增益与层次，去掉旧的 `playVictory`；高光飘字的 `finish` 现在可被点击或按键跳过（`ShotCallout.tsx`）。
- `scripts/check-recap.ts`（已并入 `npm run check`，12 项）：8 球 / 斯诺克 / 2v2 统计、犯规不计、快照携带、同杆去重、技能球归属、最佳杆、评级分档；`scripts/check-highlights.ts` 新增结算音效静音与 S / S+ 分层检查。

### 背景音乐与分项声音开关（2026-12-28）
- 主界面背景音乐：`music/skillpool -K.mp3` 复制为 `public/music/skillpool-k.mp3`（原文件留在用户放置的未跟踪 `music/`），在选角与联机大厅界面循环播放，默认音量 0.4。浏览器禁止无手势自动播放：首次点击/按键后自动补播，被拒不会报错。
- 局内轮换已就位但暂无曲目：`src/audio/musicPlayer.ts` 的 `MUSIC_PLAYLISTS.match` 目前为空数组，进入对局会暂停主界面音乐、不播任何歌，回到选角恢复；以后只往 `match` 里加 `{ src: 'music/xxx.mp3' }` 即按顺序轮换、播完一首切下一首、末尾回绕，单曲列表自动重播。
- 设置里两个独立开关：`音效`（控制全部合成音效与导流带音效）和`背景音乐`（关闭即暂停，重开从原位置继续），分别存 localStorage `skill-billiards-sfx-enabled` / `skill-billiards-music-enabled`，刷新后保留；HUD 的静音按钮仍只管音效。设置弹窗加了最大高度与内部滚动，横屏手机可点到新增开关。
- `scripts/check-music.ts`（`npm run check:music`，8 组）：真实 MP3 资源、空局内列表静音、多曲顺序轮换与回绕、单曲重播、切场景、暂停/原位恢复、自动播放被拒后手势重试。

### 跳球削弱（2026-12-27）
- 目的：保留跳球的“越过障碍球”特点，但让它更像一次有代价的控球手段，不再满力横跨整桌。
- `jumpHorizontalScale` 0.84 → 0.42（`src/config/gameConfig.ts`）：把抬球的力量成本算进水平初速。满力首次落点 935 → 467 px、落地后水平速度 1227 → 614 px/s（均约 -50%）；空桌滚到停的总路程 3115 → 1240 px（约 -60%）。起跳的竖直速度、重力、滞空时间、32% 最低有效力度均未改；满力仍能越过整颗障碍球。
- 落点光圈：`computeJumpPreview` 新增 `landingGlowScale`，普通跳球的黄色落点光晕（基础半径 2.1R）按预测飞行距离线性从 1 放大到 1.5（满力封顶，直径 150%）。杰布森保持精确：开启轨迹洞察时蓝色落点环固定半径（`landingGlowScale = 1`），不随距离放大；落点中心仍是确定的。
- 滞空空气阻力 0.08 提到 `jumpAirDrag` 配置，预览改用与物理一致的指数衰减公式。
- 新增 `scripts/check-jump.ts`（`npm run check:jump`）：校验满力落点/落地速度相对旧 0.84 系数约减半、预览落点与真实引擎落地误差、普通光圈随力度单调增长到 150%、杰布森落点环固定、以及中力跳球越过障碍球后仍能打到后面的球。
- 杰布森预测线长度修复：`computeTrajectoryPreview` 新增 `limitByPower` 选项（仅 `jebsonPreview` 开启）和力度参数。目标球初速按真实等质量碰撞 `v_cue × (1+e)/2 × cos(切角)` 计算，再按台面摩擦/阻力算出可滚距离；母球预判线和碰库反弹后的各段也按剩余速度截断（碰库按 restitution 掉速）；力度不够时母球线停在滚停点，不再画出根本碰不到的目标球路线。普通瞄准线和云/其他预览不受影响。新增 `scripts/check-jebson.ts`（`npm run check:jebson`，4 项，含真实引擎对照）。

### 选角与技能文案（V4，2026-12-27）
- 文案源：`docs/角色选角文案.md`（用户整理的 V4 中英文），同步写入 `src/i18n/translations.ts` 的 `select`；`roleTag` 只保留定位，`shortTag` 已删除。
- 卡片结构统一：`roleTag / skillName / summary / bullets / cooldown`；冷却不再混在技能说明中，`CharacterCooldownRow` 在本地选角与联机大厅卡片底部固定显示（时钟图标 + 「冷却 / Cooldown」标签）。
- 斯诺克差异：劳伦斯/云/蕾塞的「斯诺克：…」额外说明仅在斯诺克模式追加到 bullets；杰布森冷却按模式切换（八球 4 杆、斯诺克 5 杆，用 `snookerCooldown`），八球冷却文案不再内嵌斯诺克数值。
- `scripts/check-copy.ts` 第一项检查 V4 元数据、冷却独立行（bullets 不得含冷却/Cooldown）与斯诺克追加/覆盖；其余三项继续检查短播报与斯诺克下一球颜色。
- `docs/角色选角文案复核.md` 是旧的 V2 复核记录，仅存档；实际文案看 `docs/角色选角文案.md` 与源码。

### 2v2 联机合入与兼容（2026-12-27）
- 已合并远端 2v2 更新（`42fb64f`、`6b3a6b4`）：四座位房间/入座、按队轮换、按座位独立技能状态、局内双人名单与播报。
- 冲突处理：选角文案以 V4 为准；本地保留跳球/杰布森/播报/精彩球/技能飘字；远端座位同步与轮换全部保留。
- 2v2 名单标签：只有当前轮到该队出杆时，当前队员才显示「出杆中」；未轮到的一队的当前座位显示「下一棒」，另一人不带标签。
- 实测：真实 4 人 2v2 联机（临时公共 Supabase 配置，本机 Vite）31/31 项通过：建房/入座/选角冷却行/队友互斥/开局四人名单标签/1a 出杆后轮换 2a 且 1b 预置下一棒/2a 自由球放置后再出杆轮换到 1b/两端状态同步/播报名字。

### 技能飘字归属（2026-12-27）
- 角色专属技能飘字（SMASH! / PRECISION! / PHASE! / TRIPLE! / BOOM! / GRAPPLE! / BOOST!）只对己方目标球触发：新增 `filterOwnTargetPotIds`（`src/skillPot.ts`），在 `showSkillPot` 内先按己方花色过滤；斯诺克/开球/开放球台不按花色过滤，8 号球保留。
- `scripts/check-skill-pot.ts` 增至 31 项，新增「技能把对手球打进不触发飘字」用例。

### 上方信息栏
- 桌面端移除了常驻长句横幅，玩家卡只保留短技能名、就绪状态和按钮。
- 规则事件由 `eventCallout` 显示成桌面/手机上方的动画飘字：大字取原事件首句，小字放补充说明，约 3 秒上浮淡出；可点击区域不受影响。
- 事件播报已压短：标题一般是结果（如「获得连击」「轮换至 玩家 2 出杆」「清台成功」「玩家 1 犯规」），说明只放必要补充（自由球、目标球、锁定花色等）。`scripts/check-copy.ts` 统一检查所有中英文 `banners` 样例：中文标题/说明去掉玩家名、空格和标点后各不超过 13 字，英文标题最多 10 词、说明最多 12 词，并禁掉「震撼/极致/精彩」等套话。
- 斯诺克所有出杆结果播报都带 `下一球：红球 / 任意彩球 / 黄球…黑球`（英文 `Next: ...`），使用不含分值的短颜色名；`eventCallout` 对含「下一球」或「Next:」的说明行用琥珀色加粗（`text-amber-200 font-bold`）单独强调。争黑加赛写「争黑加赛！下一球：黑球」。
- 技能选择提示、冷却刷新提示的优先级高于普通事件飘字；联机的「等待对手 / 同步中」放在中间状态徽章里。
- 竖屏手机不再重复显示旧的常驻状态行；横向打开菜单时才显示完整状态行。手机端的开局提示使用触屏文案。

### 导流带（前一轮已完成）
- 正式导流带主音为 B · 丝绒滑轨（30% 音量）；仅母球或被母球击中的球在带上触发，一次连续在带只响一次，离带约 0.11 秒淡出。`?guideSfx=1` 仍可打开试听面板做对比。
- 回充：动画 800ms（100 / 550 / 150），音效 1 秒、音量降到原来的 80%。
- 尺寸：成功利用导流带进球后长宽各缩到当前 80%，每次回充后最多累计 3 次；缩小动画 600ms，换手回充恢复满尺寸。成功进球按非犯规实际落袋且母球本杆击中过该球计算。

## 常用命令

```powershell
npm.cmd run dev                 # 本地开发
npm.cmd run check               # 全量检查：规则 / 跳球 / 预测 / 联机 / 手机 / UI / 音乐播放器 / 文案 / 精彩球 / 技能进球
npm.cmd run check:music         # 仅背景音乐播放器与音乐资源检查
npm.cmd run check:jump          # 仅跳球物理与光圈校验
npm.cmd run check:jebson        # 仅杰布森预测线长度校验
npm.cmd run check:copy          # 仅文案守卫
npm.cmd run check:guide-sounds  # 五条候选音效资源检查
npm.cmd run build               # 生产构建
```

PowerShell 若禁止 `npm.ps1` / `npx.ps1`，用 `npm.cmd` 或 `node .\node_modules\typescript\bin\tsc -b`。

## 验证与限制

- 最近一次验证（提交比赛结算/评级改动 + 背景音乐 + 独立开关时，2026-12-28 18:25）：`tsc -b`、`npm run check`（含 `check-recap` 12 项、`check-highlights` 16 项、`check-music` 8 组等）、`npm run build` 全部通过。注意：比赛结算界面与重调后的音效尚未单独做浏览器目检/听感验收，只经过自动检查与构建。
- 背景音乐验证（2026-12-28 16:36）：Playwright 14 项通过：主界面主题解码时长 195.7 秒、首次手势起播、设置两开关互不影响、音乐暂停原位恢复、刷新后记住关闭状态、进入对局停主界面曲且返回恢复、中英文标签、844×390 横屏手机可滚动点到音乐开关。控制台只有仓库原有的 `favicon.ico` 404，与本次无关。临时 QA 脚本与截图在 `C:\Users\admin\AppData\Local\Temp\skillpool-mobile-qa\qa-music.mjs`，不在仓库内。
- 常用脚本补充：`npm.cmd run check:music` 单独校验背景音乐播放器与资源；`check-recap` 目前通过 `npm run check` 末尾执行，没有单独的 npm 别名。
- 上一轮验证（合并远端 2v2 + V4 选角文案 + 冷却固定行 + 2v2 名单标签 + 技能飘字归属后，2026-12-27）：`tsc -b` 通过、`npm run check` 120 项全部通过、`npm run build` 通过。Playwright 目检：中英文桌面、斯诺克模式（劳伦斯/云/蕾塞补充说明、杰布森 5 杆冷却）、手机横屏 844×390 无横向溢出；真实 4 人 2v2 联机 31/31 项通过。此前跳球 150% 光圈、杰布森预测修复与短播报的验证记录见上文。
- 临时浏览器脚本和截图在 `C:\Users\admin\AppData\Local\Temp\skillpool-mobile-qa\`，不在仓库内，也不是永久保证。
- 联机实测使用临时公开配置启动本机 Vite；仓库内没有提交 `.env` 或任何密钥。
- 推送注意：远端是 HTTPS，Git Credential Manager 保存了 `SX-GZ` 和 `dseekAgent` 账号。普通推送若弹出「Select an account」会一直卡住；可指定 `SX-GZ` 的非交互方式，例如设置 `GCM_INTERACTIVE=never`、`GIT_TERMINAL_PROMPT=0` 后向 `https://SX-GZ@github.com/Shaw936/skillpool.git` 推送，再抓取更新 `origin/main`；不要输出或写入任何凭据内容。

## 下一步

- 局内音乐素材就绪后，把曲目对象加进 `src/audio/musicPlayer.ts` 的 `MUSIC_PLAYLISTS.match` 即可开启局内轮换；若想调主界面音乐音量，改 `MusicPlayer` 的默认音量 0.4。
- 继续等用户实际打几局 2v2 与技能飘字的反馈；若还有异常，优先确认是哪个角色/技能与哪颗球（己方花色还是对手花色）。
- 文案以 `docs/角色选角文案.md` 为准；改文案后跑 `npm run check`，确认冷却不回到 bullets 中。
- 新功能或改文案后优先跑 `npm run check`；涉及界面再跑本地浏览器验证并看桌面、横屏手机、竖屏手机三种尺寸。

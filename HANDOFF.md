# HANDOFF

> 最后更新：2027-01-02。新对话先读这里；选角文案细稿见 `docs/角色选角文案.md`，实际运行状态以 `git status -sb` 和当前源码为准。

## 当前状态

- 技术栈：Vite + React + TypeScript，Canvas 渲染台球；纯本地可运行，联机用 Supabase Realtime + Presence。
- 已有内容：本地双人 / 联机房间与观战、美式八球 / 斯诺克、9 个可选角色及其技能。
- 当前已并入远端 2v2 联机更新（`42fb64f`、`6b3a6b4`，基于 `1262c1e`），并保留跳球/杰布森/播报/精彩球/技能飘字优化；提交与推送记录见 `git log`。

## 最近关键决定

### 维拉丝线视听与弧线辅助线（2027-01-02）
- 本节取代下方上一节中的连线线宽、配色和触发反馈数值；维拉更名、定位“联动型 / Synergy”和首撞豁免规则均不变。
- 建立连接：新增 `soundEngine.playWeaverConnection()`，用两枚 Karplus-Strong 拨弦（E5 主弦 + 较晚 24ms 的 B4 轻弦，0.46s / 0.43s）合成轻柔拨弦声，不再叠旧的三角波技能提示音。`BilliardsCanvas` 的 `completeWeaverPairKey` 只在草稿→完整、或换了一对球时置 `weaverConnectStartedAtRef` 并播放；本地第二次点球、远端 `aim_update`、以及缺失预览时的 `shot_execute` 都走这一入口，同对球的重复同步不重播。
- 建立连接特效：`getWeaverThreadConnectionFrame()`（新文件 `src/renderer/weaverThreadEffect.ts`）驱动：先是约 0.15s 的 ease-out 延伸（线头有极小亮点领向第二颗球），随后轻微弓形 2.6px 回弹、线宽从约 1.69px 收到 1.35px、端点环收紧约 2.4px，第二颗球到达时有短暂收束高光，约 0.27s 完全绷直。特效只影响绘制；不改变点击选择/出杆。
- 维持连接：主线改为更淡的两层细丝：低对比细底线 `rgba(247, 209, 108, 0.17)` + 缓慢流动虚线 `rgba(252, 224, 148, 0.58)`，虚线 `[6,11]`、10px/s、线宽 1.35px，细暗边 2.45px/0.16；保留更小的双向箭头（5.6×2.6，最大透明度 0.72）。候选/端点环仍是虚线圈；移除了完成连接时旧的重型 33px 金环，完成反馈由专用丝线动画负责。维持阶段完全静音（无音频节点）。
- 反向冲量：`WeaverLinkTriggerEvent` 的命中球 → 远端球仍由既有物理事件给出；新增本地 `WeaverThreadBurst` 数组（不入联机协议，物理与触发时序未改）。`getWeaverThreadBurstFrame()` 让一道渐变光沿细线在 0.16s 内从命中球传到远端球，带约 24% 长度的拖尾光尾与一颗小亮点；到达后远端球只出现两圈小光环（外圈半径约 18.4→26.3px、内圈约 16.6→20.5px），旧丝线约 0.34s 内淡出；同时移除维拉触发时追加的旧命中/远端冲击环和火花（其他普通物理碰撞反馈原样）。音效改用 `soundEngine.playWeaverResonance()`：G5/D6 两枚约 0.34s / 0.27s 的短拨弦，音高从 0.975/0.985 在 75ms 内回到原调，带一次约 40ms 的包络回弹，替换旧 `playSkillToggle('weaver', true)`；普通击球/碰球物理音效未改。
- 生命周期：`weaverConnectStartedAtRef`、`weaverThreadBurstsRef` 仅本地；新局、投降、取消、换局/结算/首撞消耗时清理连接计时，新局与投降清空残留 burst，首撞后让 burst 在渲染循环里自然衰减。无新增联机字段，旧客户端仍按原协议互通。
- 弧线球辅助线：`src/engine/trajectory.ts` 新增 `NORMAL_CURVE_GUIDE_LENGTH = 244`（原 122），普通非杰布森模式 `shortPoints` 的可见弧长目标翻倍，仍用原真实弧线积分到首个碰球/碰库点；杰布森完整 `points`/目标路径逻辑不变，物理与动画未改。60% 力度单球实测绘制路径 246.33px（末端采样略超阈值）。
- 验证（2027-01-02）：`tsc -b`、`npm run check` 全量通过，`npm run build` 通过（仅既有 chunk 体积警告）。新增 `check-weaver` 2 项（现 11 项）锁住延伸/收紧/稳态与光点→光环→淡出时序；`check-highlights` 18 项（含新增 mute、拨弦 buffer 非空、音高回弹守卫）；`check-jebson` 8 项（含 244px 弧长、约 2 倍旧长度、仍为真实弯弧）。生产构建无头 Chrome 实测：普通弧线绘制 246.33px；连接从 95→…→514px 多阶段延伸，线宽 1.69→1.35、虚线 `[6,11]`、无 `shadowBlur`、虚线偏移持续流动、箭头最大 0.72，连接动画期间帧间隔约 13.3ms；建立连接仅创建两枚 0.46s/0.43s 拨弦 buffer（无 oscillator），静候 720ms 无新音源；反冲实测 19 帧光点、12 帧双环，外圈 18.38→26.25px、内圈 16.59→20.53px，约 0.34s 内丝线/光环全部退场，反冲音源为 0.34s/0.27s 两枚且带从 <1 回到 1 的音高自动化；原斯诺克合法性结果（轮换 P2、无犯规）仍通过；0 页面错误。手机 844×390 实测连线/取消正常，宽度 1.69→1.35、无发光、箭头保留。**未做人耳听感验收**（只验证了合成器调用、非静音波形与参数），**未做真实双端联机目检**。临时脚本在 `C:\Users\admin\AppData\Local\Temp\skillpool-mobile-qa\qa-vera-silk-*.mjs`，截图在同目录 `shots\vera-silk-20270102`（均未提交）。

### 维拉更名、连线视觉和首撞豁免（2027-01-02）
- 显示名称：角色中文名“编织者”→“维拉”，英文名“Weaver”→“Vera”；内部角色 ID `weaver`、文件名/类型名/字段名及历史统计 key 保持不变（避免破坏联机和旧记录）。以下旧日志中的“编织者 / Weaver”均为历史名称。
- 定位标签：中文“编织型”→“联动型”，英文 `Weaving` → `Synergy`；技能名仍为“逆流织线 / Counterweave”。来源为 `GAME_CONFIG.skills.weaver`、`formatCharacterName`、`translations.ts` 的 `select.weaver.roleTag` 与 `docs/角色选角文案.md`。
- 连线视觉（`tableRenderer.ts`）：主线宽 4.2 → 1.9、半透明暖金 `rgba(247,209,108,0.72)`，虚线 `[8,6]`；去掉白色高光内芯、14px 发光（`shadowBlur=0`）、大范围渐变描边（粗细 9/不透明度 0.78 的粗暗边 → 3.2/0.24）；双箭头从 12×7 缩为 6.4×3.1。线画在球体下方，穿过的球会自然遮住线，球面和球号保持清晰。完全移除选第一颗及连成后的 ①② 徽标；候选球与已连线端点只剩较淡的细虚线环（已连线球环 1.7px / 0.42–0.58 透明度）。选球阶段和普通瞄准功能不变。
- 首撞豁免（仅维拉主动技能杆）：`EvaluateShotOptions.weaverLink` / `EvaluateSnookerOptions.weaverLink` 接收本次出杆的完整链接；`isWeaverFirstContactExempt` 要求 `link.owner === shooterId`、首撞球属于这对链接，且**另一颗连接球**是当前合法目标。8 球：开放球台/开球时非 8 球，锁定花色后为已方组球，清组后为 8；斯诺克：打红时红球、打彩时任意彩球、清彩时严格为当前下一颗彩球。仅豁免 `wrong_first_contact`；母球洗袋、空杆、接触后无进球且无碰库、误进非目标球、提前进 8 等其他犯规仍照旧，未使用技能/另一颗不合法/不是首撞球都不豁免。
- 生命周期：`BilliardsCanvas` 新增 `weaverShotLinkRef`，在 `executeShotLocally` 保存本次技能杆的权威链接；物理层首撞触发清掉只用于绘制/后续冲量的 `weaverLinkRef`，保留 `weaverShotLinkRef` 到停球结算，再把 `weaverLink` 传给规则评估，并在换局/回合结算/新会话重置时清空。本地、联机权威端、8 球和斯诺克走同一评估选项；物理冲量、冷却、联机线协议未改。
- 技能文案：按要求“简化或干脆省略”，本次**没有**把首撞豁免加进选角技能卡，仍保持原有四条；精确规则仅记录在代码与本交接。中英文选角名和定位已同步。
- 验证（2027-01-02）：`tsc -b`、`npm run check` 全量通过；`check-rules` 15 项（新增 8 球与斯诺克的豁免正反例、清彩/清组/开放台/开球等）、`check-weaver` 9 项（新增 helper 边界）、`check-copy` 7 项（新增维拉名称与联动型/Synergy 守卫）。`npm run build` 通过（仅既有 chunk 体积警告）。无头 Chrome 生产包：中英文选角显示“维拉 / Vera、联动型 / Synergy”且旧名不再出现；斯诺克链接黄球+红 1 后实测黄球首撞不犯规，玩家 1 出杆 1 / 冷却 2，轮换玩家 2；同场景连接两颗彩球后黄球首撞如实判犯规（玩家 1 犯规 1、玩家 2 +4 分），证明另一颗不合法不豁免；8 球对局内 15 颗目标球自身的号码仍正常绘制，徽标文本/描边计数为 0；浏览器记录到主线宽 1.9、虚线 8,6、shadowBlur 0、每帧双箭头填充。手机 844×390 实测“维拉”技能按钮进入选球、两球连线、再次点击免费取消，0 页面错误。截图/脚本在 `C:\Users\admin\AppData\Local\Temp\skillpool-mobile-qa\shots\vera-20270102` 与同目录 `qa-vera-*` 临时文件（未提交）。未做真实双端联机对局目检。

### 新角色：编织者 Weaver（2027-01-01）
- 选角/联机名单由 8 人扩为 9 人，新增 `weaver`；中文名“编织者”，英文名 Weaver，主动技能“逆流织线 / Counterweave”，基础冷却 2 杆，开局 0 冷却。角色主题色 `#f5c451`，图标 `Waypoints`。
- 主动：按 Q 进入两球选择，依次点击两颗不同的在台非母球（不能是母球、已进袋球或 Rudeus 分身）；选齐前禁止蓄力/出杆并可 Q/Esc 免费取消。选齐后显示金色连线、编号环和可出杆提示；出杆才消耗技能并进入 2 杆冷却。
- 冲量规则：链接只由球与球碰撞触发一次（任一连接球参与碰撞，无论作为撞击方还是被撞方）。发生碰撞的连接球保留普通弹性碰撞的完整结果；另一颗连接球额外获得“该连接球实际收到的碰撞冲量 × `impulseTransferScale`（当前 1）”的反方向增量，不扣除该连接球本身的速度。触发瞬间清除上下文链接；未触发的链接在本杆结束时清除，均不影响下一杆。
- 被动：同一杆结算中 `legallyPocketedOwnCount >= 2`、非犯规且未结束对局时，立即将施放者冷却清零；若此时仍有剩余冷却，会追加“双球入袋！主动就绪”并触发 `weaver_refresh` 飘字。只在单杆内计数，不跨杆累积；若出杆本身的默认 -1 已把冷却降到 0，则直接保持就绪。击球归属将两颗连接球及其后续真实碰撞传播记入 `skillInfluencedBallIds.weaver`，沿用精彩球/统计的技能进球口径。
- 交互与联机：`aim_update.weaverLink` 同步选球草稿/已选连接，`shot_execute.weaverLink` 携带权威连接供远端确定性重放，`spectator_sync_state.weaverLink` 供中途观战恢复。`parseWeaverLink`/`cloneWeaverLink` 校验并隔离不可信/可变引用，运行时还要求链接 owner 等于出杆者。`realtimeRoom.ts` 仅把 `weaver` 加入角色名单；没有改旧角色逻辑或 Realtime 流程。
- 文件：`src/skills/weaver.ts`（选球/解析/冲量计算/被动条件）、`src/engine/physics.ts`（碰撞回调与单次触发）、`src/components/BilliardsCanvas.tsx`（交互/生命周期/联机）、`src/renderer/tableRenderer.ts`（选球/连线和触发环）、`src/i18n/translations.ts` 与 `docs/角色选角文案.md`（中英文四条 + 冷却行）、9 人名单/图标/主题/统计展示；文案守卫与统计测试名单同步扩展。
- 验证（2027-01-01）：`npm run check` 全量通过，新增 `check-weaver` 8 项（身份/冷却、选球、线协议、双方向冲量、真实物理碰撞对照、无关碰撞不触发、双端重放一致、被动刷新）；`npm run build` 通过（仅原有 chunk 体积警告）。无头 Chrome 生产包实测：中英文选角文案、Q→提示选第一颗→第二颗→“已连接两球”→满蓄力出杆→实际触发金色特效（运行时拦截到触发环描边）→冷却显示 2 杆→回合结算；手机 844×390 实测点技能按钮“选球”→点两颗→“已连线”→再点取消且不耗冷却。桌面 1440×980 与手机横/竖屏选角页无横向溢出，截图确认 9 人布局正常、0 页面错误（仅原有 favicon 404）。**未做真实双端联机对局目检，也未在浏览器里实际打出“被动双球刷新”的随机进球路径（由纯逻辑回归覆盖）。**

### 技能文案精简与冷却描述统一（2027-01-01）
- 玛德琳技能卡重写四条说明：不再写初始大小、初始 85%、回充动画时长、回充到初始多少、冻结/续杆冷却等实现细节。只保留玩家需要的规则：如何放置与选方向；带面上的加速/聚中和其他球的聚中效果；本杆被母球撞到、经过导流带并合法落袋的每颗球使导流带缩至当前尺寸 90%，最多 3 次；对手回合开始回充一档，双方可用，再次轮到自己时消失。冷却为“2 杆。施放当回合不减少冷却。”
- 冷却文案统一：默认每次出杆减 1 不再重复写，只保留非默认规则。劳伦斯 / 艾斯德斯为“2/3 杆。技能杆合法打进己方球，立即刷新冷却。”；鲁迪乌斯为“2 杆。每合法打进一颗己方球，额外减少 1 杆冷却。”；三笠为“2 杆；空中拉回穿过其他球时为 3 杆。”；玛德琳为“2 杆。施放当回合不减少冷却。”；杰布森 4 杆、云 2 杆、蕾塞 4 杆只写数值。中英文均同步。
- 三笠文案与实现不一致的处理：旧卡写“任意一杆合法打进己方球均可刷新技能”，但自 `42fb64f` 移除 `refreshMikasaCooldown` 及调用后实际已无进球刷新（只遗留未使用的 toast 类型/文本）。用户确认按当前实际改文案，因此删掉三笠的刷新描述，**不恢复刷新逻辑，本次不改任何玩法逻辑**。
- 同步 `src/i18n/translations.ts` 中英文与 `docs/角色选角文案.md`（文档中原本混在 bullet 里的冷却说明拆成独立行）。`scripts/check-copy.ts` 由 4 项增至 6 项：锁定 8 角色的中英文冷却文案，并守卫玛德琳描述不再出现初始尺寸、动画/时长等实现细节，同时保留 90%、最多 3 次、回充一档规则。
- 验证（2027-01-01）：`npm run check` 全量通过（含 `check-copy` 6 项、`check-celeste` 31 项、`check-skill-pot` 38 项等）；`npm run build` 通过（仅原有 chunk 体积警告）。生产构建用无头 Chrome 逐一点选 8 个角色，中英文冷却行与玛德琳四条说明均按预期显示，旧细节消失，0 页面错误（控制台仅原有 `favicon.ico` 404）。

### 劳伦斯/雷赛/玛德琳平衡调整（2027-01-01）
- 劳伦斯：满蓄力袋口倍率上限 `pocketScaleMax` 1.35 → 1.25，仍按蓄力从 1.0 线性放大；技能其余参数与刷新机制不变。
- 雷赛：`shouldSpawnRezeBomb` 的输入由 `missileBurnBallId` 改为本杆 `burnedBallIds`（调用方传 `telemetry.rezeBurnedBallIds`，同时覆盖主动导弹烧毁和被动炸弹烧毁）。本杆只要有己方球被自己的被动炸弹消除并得分，就不生成新炸弹；没有烧毁的普通合法得分仍每杆最多生成一颗、同时最多 2 颗。被动炸弹的消除计分、连击、加速与归属逻辑未改。
- 玛德琳：新增 `initialSizeScale: 0.85`（落带初始长宽为原尺寸的 85%），`potShrinkFactor` 0.8 → 0.9；`maxShrinkCount` 仍为 3，对手回合回充一档仍保留。实际档位为 85% → 76.5% → 68.85% → 61.965%（`CONVEYOR_MIN_SIZE_SCALE = 0.85 × 0.9³`）；回充一档依次回到上一档，最高回到初始 85%。`createConveyorBelt`、压缩/回充、联机解析量化、压缩/回充动画起点都改按新档位；布带预览轮廓与瞄准引导线也按初始 85% 绘制。文案旧示例 80%/64%/100% 已全部替换，中英文及 `docs/角色选角文案.md` 已同步。
- 验证（2027-01-01）：`tsc -b` 通过，`npm run check` 全量通过（`check-celeste` 31 项、`check-skill-pot` 38 项，含满蓄力 1.25 不再吃进旧 1.35 边缘球、被动炸弹得分禁生成、85%/90% 量化与三档回充等回归；`check-online` 5 项、`check-copy` 4 项等），`npm run build` 通过（仅原有 chunk 体积警告）。生产构建浏览器冒烟：中英文角色卡的新文案均显示旧文案消失（0 页面错误）；实际选择玛德琳、进入对局、按 Q 进入方向预览并点击布置成功，预览与落带轮廓一致。**未做真实双端联机对局目检，也未进行手工击球后的多档缩小/回充实机验证（由回归脚本覆盖）。**

### 雷赛/鲁迪乌斯/杰布森/三笠平衡调整（2027-01-01）
- 雷赛：同时存在的被动桌雷上限 `maxActiveBombsPerPlayer` 3 → 2；主动导弹冷却 `cooldownShots` 3 → 4。`shouldSpawnRezeBomb` 仍用配置判上限。
- 杰布森：冷却双模式统一为 4 杆；移除 `jebson.snookerCooldownShots`、文案的 `snookerCooldown` 与 HUD 分支，`onShotFiredSkillUpdate` 统一取 `GAME_CONFIG.skills[characterId].cooldownShots`。
- 鲁迪乌斯：二段选择新增 `resolveRudeusCueSelection`。选原母球时其余分身消失（原行为）；选分身时只让旧母球消失、被选分身成为母球，其余分身保留原位，并在后续回合仍可作为候选。通过 `rudeusChoiceResolvedRef` 保证每回合只选择一次，选完后其余分身不再显示选择环。联机 `rudeus_select_cue` 新增可选 `choseClone` / `remainingClones`，远端按新语义保留其余分身；旧消息缺字段时回退原清空行为。选中横幅区分「已选分身 / 已选本体」，中英文选角文案已同步。
- 三笠：随机偏移版本经实测手感差且削弱不足，已完整撤回（`computeMikasaGrappleTargetWithOffset` 与 `grappleAngleDeviationDeg` 已删除）。改为不做直接角度限制、用负收益间接限制变向：空中直接拉回的直线路径若穿过任意未进袋目标球（中心到线段距离 < 2R，计入挥扫球体），冷却在基础 2 杆上额外 +1，共 3 杆；路径不穿球仍为 2 杆。击球后自动拉回不变，仍为 2 杆。`mikasaAirbornePullCrossesBalls` 统一本地路径判定，`mikasa_anchor_action` 携带 `passesOverBall` 保证联机冷却一致；文案冷却行同步说明。
- 验证（2027-01-01）：`tsc -b`、`npm run check` 全量通过（`check-skill-pot` 37 项、`check-mikasa` 6 项、`check-copy` 4 项等）、`npm run build` 通过；无头 Chrome 对生产构建跑文案/模式/移动横屏溢出检查通过，0 页面错误。**尚未做真实双端联机对局目检。**

### 鲁迪乌斯增强 / 劳伦斯与瑞兹削弱 / 斯诺克多红球核查（2026-12-31）
- 鲁迪乌斯：三重分身施放杆在 8 球与斯诺克中忽略“母球洗袋”和“首次撞错球”两类犯规（不扣分、不计犯规）；其他犯规（空杆、无进球无碰库、斯诺克误进非目标球等）仍照常判罚。洗袋且无其他犯规时，本体母球按劳伦斯同款逻辑在袋口旁重生，不进入自由球；CD 3 → 2 杆（每合法打进一颗己方球仍减 1 杆）。`check-rules` 新增 8 球（含开放球台）和斯诺克（打红 / 打彩 / 清彩）回归。
- 劳伦斯：满蓄力袋口倍率 `pocketScaleMax` 1.55 → 1.35，其余参数与刷新机制不变。
- 瑞兹：被动桌雷不再有径向小冲击波。母球、分身或非己方球碰到桌雷时方向不变、速度 ×1.2；仅瑞兹自己回合可烧球（8 球：己方组球，清组后含黑八；斯诺克：任意非母球），对手回合所有球都只加速，对手也能主动利用。主动导弹烧毁得分后不生成新桌雷；`bombSmallShockwave*` 配置与 `opp_shockwave` 事件已删除，`bombSpeedMultiplier` 取代 `bombCueSpeedMultiplier`。中英文说明与 `docs/角色选角文案.md` 已同步。
- 斯诺克一杆多红球核查：现有 `evaluateSnookerShot` 按 `pocketedReds.length` 逐颗加分，不会倒扣（实测 3 红球：本方 +3、单杆 +3、目标转为彩球、继续出杆、对手分数不变）；未发现扣分 Bug，已补回归断言锁住，不改计分逻辑。
- 验证（2026-12-31）：`npm run check` 全量通过（含 `check-rules` 13 项、`check-skill-pot` 36 项、`check-copy` 4 项）、`npm run build` 通过；Chrome 打开构建产物核对三名角色中文说明正常显示且无页面错误。

### Reze 斯诺克爆炸犯规修复 + 局内新增三首音乐（2026-12-31）
- 斯诺克：移除 `evaluateSnookerShot` 中 `wasRezeBlast` 对误进球的豁免。导弹冲击波或被动桌雷炸进非目标颜色（打红阶段进彩球、打彩阶段进红球或同杆多颗彩球、清彩阶段进非目标彩球）现在判犯规：犯规方不得分，对手获对应罚分（最低 4 分），被炸进的彩球重新摆回。合法炸进当前目标球仍按原规则得分，主动导弹烧毁仍不续杆。`scripts/check-rules.ts` 由 6 项增至 10 项，覆盖主动导弹 / 被动桌雷、打红 / 打彩 / 清彩和合法烧毁回归。
- 音乐：`public/music/` 新增 `for-no-one.mp3`、`who-is-it.mp3`、`woman.mp3`（来自同级 `music/`），`MUSIC_PLAYLISTS.match` 扩为 6 首，进入对局随机洗牌、每轮六首不重复、跨轮不连播同一首。三首新曲用两遍 `loudnorm` 线性增益归一化（目标 -16.5 LUFS / -1.9 dBTP；MP3 复测依次为 -16.50 LUFS、真峰值 -3.22 / -3.93 / -4.50 dBTP）；`scripts/check-music.ts` 13 组已更新并通过。
- 验证（2026-12-31）：`npm run check` 全量通过、`npm run build` 通过；Playwright/Chrome 在生产构建上实测 6 首局内曲目 HTTP 200、`canplaythrough` 且均可实际播放。

### Supabase 托管项目连接（2026-12-31）
- 已连接托管项目 **SkillPool**（ref `msrbuytzlgosiqtrxeuo`，eu-west-1，PostgreSQL 17，状态 ACTIVE_HEALTHY）。本地 `.env.local` 写入 `VITE_SUPABASE_URL` 与 publishable key（填入应用现有 `VITE_SUPABASE_ANON_KEY` 变量），由 `.gitignore` 忽略、未提交；没有使用或索取 Secret key、数据库密码。`SUPABASE_JWKS_URL` 当前无服务端校验场景，暂未使用。
- 工具：`supabase` 3.8.0 已加入 devDependencies；`supabase/config.jsonc`、`supabase/README.md`、`supabase/.gitignore` 由 `supabase init` 生成（新版本默认 `config.jsonc`）；已执行 `supabase link --project-ref msrbuytzlgosiqtrxeuo`。`npx plugins add supabase-community/supabase-plugin --yes` 已把插件注册到 VS Code；本机没有 GitHub Copilot CLI，所以该目标被跳过，不影响连接。
- 托管库现状（只读核对）：`public.online_matches` 存在（7 列、RLS 开启、仅有 insert-only policy），`get_online_character_stats` 与 `get_online_match_versions` 存在且 anon 可执行；表中 0 行。`supabase_migrations.schema_migrations` 不存在，尚无迁移历史。未执行 `db pull`、未推送配置/迁移，也未创建 `todos` 表。
- 连接验证：本地 Vite 在线大厅显示 `Supabase Realtime Ready`；在运行中的应用页面里用应用自己的客户端只读查询 `online_matches`（0 行、无错误）、`get_online_match_versions`（`[]`）、`get_online_character_stats`（`[]`），接口均 HTTP 200；「对战统计」弹窗显示「0 场对局 / 0 人次 / 暂无符合条件的联机对局记录」。
- 待用户确认：是否执行 `npx supabase db pull --yes --remote` 建立基线迁移。该命令会生成本地 baseline migration，并把版本记录写入托管库的 `supabase_migrations.schema_migrations`；不会改表结构或数据。按约定，在执行这类会写托管库的命令前先等用户确认。

### 玛德琳冷却改版 + 三笠库边落点避让削弱（2026-12-31）
- 玛德琳冷却（现行）：施放当回合完全冻结（当回合内所有出杆，包括进球续杆都不减）；从下一回合起每次实际出杆减 1（犯规、未进球、合法进球续杆都按一次出杆计），回合结束不再减冷却，最低 0。`onShotFiredSkillUpdate` 在 `castThisTurn` 为真时冻结玛德琳，否则每次出杆减 1；`applyShotSkillUpdate` 记录施放标记，标记在换手/重置时清理，并继续经 `turn_settled` 与观战快照同步。已移除 `reduceCelesteCooldown`、`settleCelesteCooldownAfterShot`、`onTurnEndedSkillUpdate` 及回合结算里的冷却处理。
- 导流带回充（增强版）：`advanceConveyorBeltsAfterTurn` 在己方回合首次交给对手时回充一档（`0.8^step → 0.8^(step-1)`，即 64%→80%、80%→100%，100% 不变；已等待的带不重复回充）。带在对手回合保持回充后的尺寸，主人下次拿回回合时仍按原规则消失；己方续杆/对手续杆不改变档位。沿用现有 800ms restore 动画（100+550+150ms）与 `playConveyorRecharge()` 音效。
- 联机同步：`turn_settled.conveyorRecharge?: Array<{ beltId, owner, fromScale }>` 携带回充前尺寸，远端与观战据此从 64%→80% 等正确起点播放 800ms 回充动画并只响一次音效；旧客户端缺该字段时，纯函数 `computeConveyorScaleTransitions` 按 `owner + beltId` 匹配前后快照回退（镜像对局不会串带）。本地动画缓存键也改为 `owner:id`，避免镜像同 ID 带子串动画。`spectator_sync_state` 另同步 `celesteCastThisTurn`，中途加入的观战者不会在施放回合续杆时误显示冷却下降。
- 三笠库边落点避让：现有代码没有独立的钩索撞球反弹；“被阻挡而偏移”实际是落点避让。新增 `findMikasaLandingSpot` / `mikasaLandingClearance`，仅用于三笠开出锚点与空中拉回（本机、远端共 3 处）：默认中心距 `2R+1.5 = 29.5px`，贴着库边的球额外增加 14px（满值 43.5px），向台内 28px 范围线性衰减。普通复位、自由球、8 号重摆仍用原 29.5px 间距。测试场景：挡在原落点的贴库球会把最近落位从目标点外移约 32px→44px（+12px）；锚点射线和拉回路径不变。
- 文案：`src/i18n/translations.ts` 与 `docs/角色选角文案.md` 已同步中英文玛德琳冷却与三笠“库边球扩大落点避让”说明。
- 测试：`check-celeste` 31 项更新覆盖“施放回合冻结（含续杆）→之后每次出杆减 1（含进球续杆）→最低 0→再次施放重置并冻结”，并验证回合切换仅清标记、回合结束不减 CD、其他角色仍按杆减；`scripts/check-mikasa.ts` 4 项（`npm run check:mikasa`，已并入 `npm run check`），覆盖贴库球避让增幅、普通落位不变、向内衰减与多球阻挡。

### 联机对战统计（2026-12-30）
- 目的：按角色统计联机对局表现，支持按游戏模式（美式八球 / 斯诺克）与游戏版本筛选；无账号、无防作弊、不重构现有 Realtime 联机流程。
- 数据链路：Supabase 沿用现有 `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`（无需新增环境变量）。`match_start` 增加 host 生成的 `matchId`（UUID，再来一局重新生成）；联机对局结束（结算/投降）后，所有在场非观战玩家把同一份记录插入 `online_matches`，本地 `uploadOnlineMatch` 按 matchId 缓存 promise，数据库以 `match_id` 为主键，冲突 `23505` 视为已上传；`uploadOnlineMatch` 对网络/5xx 重试一次。观战者与本地双人不触发上传。
- 保存内容：`raw_data` 为完整 `OnlineMatchRecord`：`raw_match`（最终权威 `MatchState`，含 recap/seatRecap/bestShots/比分/胜者）、座位名单、`participants`（每座位 team/character/won/pots/grade 摘要）、模式、版本、时长。当前没有逐杆时间线，故“原始对局”指最终完整对局状态，不含逐杆录像。
- 统计口径（与结算面板一致）：单座位队伍用队伍 recap/getGrade，多座位队伍用个人 seatRecap/getSeatGrade；使用次数 = 角色出场座位数；选用率 = 出场座位数 ÷ 全部角色出场座位数；胜率 = 所在队获胜的出场数 ÷ 出场数（胜队两个座位都计胜）；总进球 = 合法进球和；场均进球 = 总进球 ÷ 出场数；平均评分 = C=0/B=1/A=2/S=3/S+=4 的平均值，UI 四舍五入到最近档位并显示两位小数。
- Supabase 配置：新增 [supabase/online_stats.sql](supabase/online_stats.sql)，需在 Supabase Dashboard → SQL Editor 手动执行一次。脚本建 `online_matches`（RLS 仅允许 anon/authenticated INSERT，原始数据无 SELECT/UPDATE/DELETE 策略）、聚合 RPC `get_online_character_stats(p_game_mode, p_game_version)` 与 `get_online_match_versions()`、索引并通知 PostgREST reload schema。详见 [docs/online-stats.md](docs/online-stats.md)。未建表时联机与实时对战不受影响，上传仅 console.warn，统计弹窗提示未初始化。
- 游戏版本：`package.json` 的 `version` 经 Vite `define.__APP_VERSION__` 注入（`src/network/gameVersion.ts`，Node 检查回退 `0.1.0`）；发版前改 `package.json` 版本重新构建即可让新对局归入新版本。
- UI：在线联机大厅顶部栏新增「对战统计」入口（`CharacterSelectScreen`），打开 `OnlineStatsPanel` 弹窗：模式/版本下拉筛选、刷新、总场次/总出场人次摘要、8 个角色完整表格（0 出场也显示）、空态/未配置/数据库未初始化/网络错误提示；移动端弹窗自适应，表格内部横向滚动。中英文文案已补齐。
- 测试：`scripts/check-stats.ts`（`npm run check:stats`，6 项）覆盖 2v2 / 1v1 / 1v2 归属与评级、原始对局序列化、`match_id` 唯一性、统计行补齐排序、平均评分映射；已加入 `npm run check`。

### 争黑单杆修复与平衡调整（2026-12-30）
- 斯诺克争黑加赛：打进最后一颗黑球追平时，`SnookerEvaluationResult.breakAfterShot` 携带清零前的 `nextBreak`，`RecapShot.breakAfterShot` 传入结算，`addLegalShot` 优先用它更新 `bestBreak`；队伍与个人座位统计都保留这杆 7 分，下一回合仍从 0 开始。Reze 导弹灼烧导致换手/清零 `currentBreak` 的三个合法得分分支也补传 `breakAfterShot`。`check-recap` 新增队伍+座位回归断言（现 18 项）。
- 鲁迪乌斯：`cloneLateralOffset` 30 → 58px（中心距多一个球径；母球与分身表面间距从约 2px 变为约 30px，约一个球）。新增 `computeRudeusClonePreviews`（`src/engine/trajectory.ts`）：按真实生成条件跳过被挡分身，为每个分身绘制完整普通辅助线（到首次碰撞/库边、落点幽灵球、短分离线），保持原有青绿色 `rgba(45, 212, 191, ...)` 不变；主瞄准线仍为白色。`check-skill-pot` 增至 32 项，覆盖间距与完整辅助线。
- 杰布森普通球：`GAME_CONFIG.aim.jebsonPreview.useFullPower = true`，普通杆预览无论当前蓄力多少都按满力计算可滚距离（仍保留按力度截断的物理计算，测试用 `useFullPower:false` 单独校验）；跳球/弧线仍按当前力度预览。
- 杰布森弧线球：`computeCurvePreview` 改为按真实物理的 60Hz × 16 子步（约 1/960s）积分，顺序与 `stepPhysics` 对齐（曲线加速→位置→碰撞→阻力/摩擦）；用连续线段-圆求交得到准确接触点和法线，目标球速度按 `v·n × (1+e)/2` 计算，并用共享 `traceRollingBallPath` 输出真实滚动距离/1 次碰库预测（`targetPath`），取代原固定 180px 方向提示；黄色目标球辅助线随之绘制。预览仍在母球首次碰库时停止，不模拟多库；蓄力时使用实际力度（不再抬高到 18% 下限）。`check-jebson` 增至 7 项，含全中/切球与 8% 低力度对照真实物理引擎。
- 评分：`GRADE_TUNING.perSnookerFoul = 0.5`，仅斯诺克扣分；队伍评级用 `players[id].foulsCommitted`，个人座位评级用 `seatRecap[seat].foulsCommitted`。美式八球仅降低高评分门槛：S `23 → 20`、S+ `32 → 28`（约半档），B/A 门槛与斯诺克门槛不变。`check-recap` 已更新。

### 比赛结算与评级（2026-12-28）
- 权威结算数据：`src/matchRecap.ts` 的 `accumulateRecap` 在每杆合法结算后累计 `MatchState.recap`（合法进球、最高连击、单杆最多进球、翻袋、技能进球、最高单杆、高光杆数），`recordBestShot` 每方保留一杆最佳表现；数据随 `MatchState` 进入联机快照，旧快照缺字段按 0 处理。犯规杆（含开球犯规与非法 8 号球）不计入；2v2 两名队友的贡献按出杆方归入同一队。
- 评级：`getGrade` 用 `GRADE_TUNING` 把上述数据加获胜加分算成分数，分档 S+ / S / A / B / C；调参只需改 `GRADE_TUNING`。
- 结算界面：`src/components/MatchResults.tsx` + `matchResults.css` 取代 `App.tsx` 里旧的结算弹窗，显示双方数据、评级、最佳一杆、称号、对局时长，并保留联机再来一局 / 返回房间 / 返回选角按钮；视角按本地玩家排序。结算入场与开评级音效由 `soundEngine.playResultEntry` / `playGradeReveal` 提供，仍受音效静音开关控制。
- 音效重调：`src/audio/soundEngine.ts` 调整了击球、碰库、爆炸、抓钩、高光音效的增益与层次，去掉旧的 `playVictory`；高光飘字的 `finish` 现在可被点击或按键跳过（`ShotCallout.tsx`）。
- `scripts/check-recap.ts`（已并入 `npm run check`，12 项）：8 球 / 斯诺克 / 2v2 统计、犯规不计、快照携带、同杆去重、技能球归属、最佳杆、评级分档；`scripts/check-highlights.ts` 新增结算音效静音与 S / S+ 分层检查。

### 2v2 个人结算面板（2026-12-29）
- `MatchState.seatRecap` 按座位 `1a/1b/2a/2b` 记录个人结算：合法进球、最高连击、单杆最多、翻袋、技能进球、最高单杆、高光杆数、出杆、犯规、最佳一杆。`accumulateSeatRecap` 在每次权威出杆结算时用 `activeSeatByTeamRef` 的当前出杆座位累计（在轮换前取座位），随 `match` 快照同步；原队伍级 `recap` / `bestShots` 保留不动，1v1 仍走原逻辑。
- 结算界面在 2v2（以及 2v1 的双人一侧）按人显示卡片：每人独立姓名、角色、评级、统计、称号、最佳一杆。我的座位排最前并标「我 / 队友 / 对手」（观战为 P1/P2），胜方两名队员都有胜者标与金色卡面；评级、称号与结算提示音取自己的座位。
- 布局：≥1100px 四列一行（`.results-many`，最大宽 1800px）；<1100px 2×2；≤650px 竖屏单列；横屏手机 2×2 可滚动；竖屏按钮底部吸底。四列英文「RIVAL + WINNER」在窄卡片会按需换行，不压评级球。
- 旧快照（该队有统计但无 `seatRecap`）按队伍数据回退；一旦该队有座位记录，未出杆队友显示 0。
- 追加修复：提前打进 8 号球（非清台阶段）现在也计 1 次犯规，与个人卡统计一致；中途加入观战者点「再来一局」时会清空旧的 `initialMatch` 等快照，避免把上一局状态带进新局。
- `scripts/check-recap.ts` 增至 15 项：新增座位归属/犯规/最佳一杆、快照与按队回退、个人评级与胜方加分。
- 已知未改：「最佳一杆」仍只记录高光或技能球，普通单球不记，这是原设计。

### 背景音乐与分项声音开关（2026-12-29，2026-12-31 扩充）
- 局外循环 K，局内随机播放 b、Come Together、L、For No One、Who Is It、Woman 共 6 首。每次进入对局重新洗牌，避开本次会话上次离场时的曲目。每轮六首不重复，跨轮不连播同一首。进出场交叉淡化 1 秒，回到局外续播 K。默认音量 0.4。
- 原曲位于项目同级的 music/。public/music/ 下全部七首播放版都以固定增益统一至 -16.5 LUFS，最高真峰值不超过 -1.9 dBTP（2026-12-31 新增的 For No One / Who Is It / Woman 为两遍 `loudnorm` 线性归一化）；L 已剪去末尾 7 秒，保留段最后 1.2 秒淡出。
- 设置里两个独立开关：`音效`（控制全部合成音效与导流带音效）和`背景音乐`（关闭即暂停，重开从原位置继续），分别存 localStorage `skill-billiards-sfx-enabled` / `skill-billiards-music-enabled`，刷新后保留。局内 HUD 的一键静音按钮同时控制两者：任一开启时点击会同时关闭音效与音乐；两者都关闭时再点会同时开启。设置弹窗里的音效/音乐开关仍各自独立。设置弹窗加了最大高度与内部滚动，横屏手机可点到新增开关。
- scripts/check-music.ts（npm run check:music）覆盖资源、随机轮换、切场淡化、快速切换、原位恢复与自动播放重试。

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
- 尺寸：成功利用导流带进球后长宽各缩到当前 80%，每个回充周期最多累计 3 次；缩小动画 600ms，对手回合开始时回充一档（64%→80%、80%→100%）并播放 800ms 回充动画。成功进球按非犯规实际落袋且母球本杆击中过该球计算。

## 常用命令

```powershell
npm.cmd run dev                 # 本地开发
npm.cmd run check               # 全量检查：规则 / 跳球 / 预测 / 联机 / 手机 / UI / 音乐播放器 / 文案 / 精彩球 / 技能进球
npm.cmd run check:music         # 仅背景音乐播放器与音乐资源检查
npm.cmd run check:jump          # 仅跳球物理与光圈校验
npm.cmd run check:jebson        # 仅杰布森预测线长度校验
npm.cmd run check:copy          # 仅文案守卫
npm.cmd run check:mikasa        # 仅三笠落点避让检查
npm.cmd run check:guide-sounds  # 五条候选音效资源检查
npm.cmd run build               # 生产构建
```

PowerShell 若禁止 `npm.ps1` / `npx.ps1`，用 `npm.cmd` 或 `node .\node_modules\typescript\bin\tsc -b`。

## 验证与限制

- 局内一键静音验证（2026-12-31）：Playwright 7 项通过——默认音效与音乐都开启；点 HUD 静音同时关闭两者并持久化、所有音乐音频元素暂停；再点一次同时恢复；设置里的「背景音乐」开关仍只影响音乐；仅音乐关闭时 HUD 仍能关掉剩余音效；全静音后再点恢复；刷新后状态保留、无页面错误。`tsc -b`、`npm run check`、`npm run build` 通过。
- Supabase 连接验证（2026-12-31）：托管项目已关联；本地 Vite 页面通过应用客户端只读访问 `online_matches` 与两个统计 RPC 均成功（HTTP 200），在线大厅显示 `Supabase Realtime Ready`，统计弹窗显示 0 场。未做真实双客户端联机对战测试，也未写入任何托管数据。
- 最近一次验证（玛德琳改为施放回合冻结、之后逐杆减 1 CD，2026-12-31）：`tsc -b` 通过；`npm run check` 全部通过（`check-celeste` 31 项、`check-mikasa` 4 项、`check-online` 5 项、`check-copy` 4 项等）；`npm run build` 通过（仅原有 chunk 体积警告）。未做真实双端联机目检，仅通过逻辑检查、类型检查与构建验证。
- 前一次验证（玛德琳逐杆冷却恢复与对手回合回充，2026-12-31）：`tsc -b` 通过；`npm run check` 全部通过（`check-celeste` 31 项、`check-online` 5 项、`check-copy` 4 项等）；`npm run build` 通过。DeepSeek 独立复查确认无阻断问题；按复查意见补齐了真实击球更新路径测试、`owner + beltId` 回退匹配、旧客户端回充提示和观战中途加入的 `celesteCastThisTurn` 同步。
- 最近一次验证（联机对战统计，2026-12-30）：`tsc -b` 通过；`npm run check` 全部通过（含新增 `check-stats` 6 项）；`npm run build` 通过。Playwright 目检（临时脚本 `qa-stats.mjs` / `qa-stats-upload.mjs` / `qa-stats-unconfigured.mjs` 在 `C:\Users\admin\AppData\Local\Temp\skillpool-mobile-qa\`，未提交）：以 `https://example.supabase.co` + 拦截 RPC 模拟数据验证 28 项（桌面/390×844 移动端入口、表格、模式/版本筛选请求参数、缺失 schema 提示、关闭/Escape、无页面错误）；上传函数 mock 验证 4 项（行结构与 anon header；同 matchId 缓存去重与 23505 视为成功；缺失表跳过；5xx 重试一次）；未配置环境变量时统计弹窗显示配置步骤 1 项。**注意：尚未在真实 Supabase 项目执行 SQL 或跑真实两客户端联机上传；SQL 与 RPC 需按上述步骤在 Supabase 实测确认。**
- 最近一次验证（争黑单杆修复、鲁迪乌斯/杰布森/玛德琳/评分平衡，2026-12-30）：`tsc -b` 通过；`npm run check` 全部通过（`check-jebson` 7 项、`check-celeste` 29 项、`check-recap` 18 项、`check-skill-pot` 32 项等）；`npm run build` 通过。Playwright 目检：临时脚本 `qa-balance-visual.mjs` / `qa-balance-curve-hit.mjs`（位于 `C:\Users\admin\AppData\Local\Temp\skillpool-mobile-qa\`，未提交）无页面错误，截图 `shots\balance\` 确认鲁迪乌斯分身间距与青绿色完整辅助线、杰布森满力普通预览与弧线预览正常。DeepSeek 独立复查发现并修复：玛德琳连杆标记被每杆清除、Reze 无连击得分分支漏传 `breakAfterShot`、低力度弧线预览沿用 18% 下限；均已补断言。
- 最近一次验证（2v2 个人结算面板，2026-12-29 22:12）：`tsc -b`、`npm run check`（含 `check-recap` 15 项、`check-highlights`、`check-music` 等全部通过）、`npm run build` 通过。Playwright 目检 30 项：2v2 中英文、旧快照回退、1v1 回归、斯诺克、观战，1920×1080 / 1366×768 / 1440×900 / 1280×720 / 2560×1440 桌面四列单行单屏，1024×768 / 768×1024 2×2，390×844 单列，844×390 横屏 2×2 可滚动；边界 17 项：1100–1440 宽度下英文胜/败方视角标签按需换行、不压评级球。临时 QA 脚本与截图在 `C:\Users\admin\AppData\Local\Temp\skillpool-mobile-qa\`，未提交。
- 最近一次验证（提交比赛结算/评级改动 + 背景音乐 + 独立开关时，2026-12-28 18:25）：`tsc -b`、`npm run check`（含 `check-recap` 12 项、`check-highlights` 16 项、`check-music` 8 组等）、`npm run build` 全部通过。注意：比赛结算界面与重调后的音效尚未单独做浏览器目检/听感验收，只经过自动检查与构建。
- 背景音乐验证（2026-12-28 16:36）：Playwright 14 项通过：主界面主题解码时长 195.7 秒、首次手势起播、设置两开关互不影响、音乐暂停原位恢复、刷新后记住关闭状态、进入对局停主界面曲且返回恢复、中英文标签、844×390 横屏手机可滚动点到音乐开关。控制台只有仓库原有的 `favicon.ico` 404，与本次无关。临时 QA 脚本与截图在 `C:\Users\admin\AppData\Local\Temp\skillpool-mobile-qa\qa-music.mjs`，不在仓库内。
- 常用脚本补充：`npm.cmd run check:music` 单独校验背景音乐播放器与资源；`check-recap` 目前通过 `npm run check` 末尾执行，没有单独的 npm 别名。
- 上一轮验证（合并远端 2v2 + V4 选角文案 + 冷却固定行 + 2v2 名单标签 + 技能飘字归属后，2026-12-27）：`tsc -b` 通过、`npm run check` 120 项全部通过、`npm run build` 通过。Playwright 目检：中英文桌面、斯诺克模式（劳伦斯/云/蕾塞补充说明、杰布森 5 杆冷却）、手机横屏 844×390 无横向溢出；真实 4 人 2v2 联机 31/31 项通过。此前跳球 150% 光圈、杰布森预测修复与短播报的验证记录见上文。
- 临时浏览器脚本和截图在 `C:\Users\admin\AppData\Local\Temp\skillpool-mobile-qa\`，不在仓库内，也不是永久保证。
- 本地 `.env.local` 已配置正式托管项目（被忽略、未提交）；仓库内没有提交 `.env` 或任何密钥。此前联机实测使用临时公开配置启动本机 Vite。
- 推送注意：远端是 HTTPS，Git Credential Manager 保存了 `SX-GZ` 和 `dseekAgent` 账号。普通推送若弹出「Select an account」会一直卡住；可指定 `SX-GZ` 的非交互方式，例如设置 `GCM_INTERACTIVE=never`、`GIT_TERMINAL_PROMPT=0` 后向 `https://SX-GZ@github.com/Shaw936/skillpool.git` 推送，再抓取更新 `origin/main`；不要输出或写入任何凭据内容。

## 下一步

- 托管项目已确认存在 `online_matches` 和两个统计 RPC；下一步用两个浏览器完成一局联机对战，确认 `online_matches` 仅落一条，再打开大厅「对战统计」核对 8 个角色统计与模式/版本筛选；如需新版本分组，修改 `package.json` 的 `version` 后重新部署。
- 托管库尚无迁移历史；如后续要长期管理数据库结构，先征得用户同意再执行 `npx supabase db pull --yes --remote` 建立 baseline migration，之后再有结构变更时用 `npx supabase migration new <name>` 写迁移并在推送前预览、等用户确认。
- 统计页只展示聚合结果，不显示玩家昵称；查看原始对局可在 Supabase Table Editor / SQL Editor 查询 `public.online_matches.raw_data`。
- 弧线球预览的已知边界：`computeCurvePreview` 为单杆目标预测，母球首次碰库即停止，不模拟多库路线或复杂球堆的二次碰撞传播；若实战反馈需要，可复用 `stepPhysics` 做缓存推演。
- 曲目与淡化时间见 src/audio/musicPlayer.ts 的 MUSIC_PLAYLISTS 和 MUSIC_CROSSFADE_MS。
- 收到结算/平衡实测反馈后，优先确认鲁迪乌斯分身可生成位置与杰布森弧线预测在球堆附近的表现。
- 继续等用户实际打几局 2v2 与技能飘字的反馈；若还有异常，优先确认是哪个角色/技能与哪颗球（己方花色还是对手花色）。
- 文案以 `docs/角色选角文案.md` 为准；改文案后跑 `npm run check`，确认冷却不回到 bullets 中。
- 新功能或改文案后优先跑 `npm run check`；涉及界面再跑本地浏览器验证并看桌面、横屏手机、竖屏手机三种尺寸。

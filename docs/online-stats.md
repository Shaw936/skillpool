# 联机对战统计（Supabase）

## 功能概览

- 每场**联机**对局结束（含正常结算、8 号球/斯诺克结束、投降）后，所有在场玩家会自动把自己的最终对局快照上传到 Supabase；本地双人对局与观战者不上传。
- 一场对局在 `online_matches` 中只有一行记录，主键为 `match_id`。同一场 `match_id` 即使多名玩家同时上传，也只有第一条会写入（客户端忽略主键冲突 `23505`）；再来一局会生成新的 `match_id`。
- 原始数据（`raw_data`）保存完整最终 `MatchState`（`recap`、`seatRecap`、`bestShots`、比分、胜者等）、座位名单、每位角色的统计摘要与时长。当前游戏没有逐杆时间线，所以不会额外记录每一杆的历史。
- 大厅右上角（在线联机页）的「对战统计」入口可打开统计弹窗；可按游戏模式（美式八球 / 斯诺克）与游戏版本筛选。

## 统计口径

| 指标 | 计算方式 |
| --- | --- |
| 使用次数（Picks） | 该角色在已结算联机对局中的出场座位数（2v2 每名玩家各算一次） |
| 选用率（Pick Rate） | 该角色出场座位数 ÷ 筛选范围内全部角色出场座位数 |
| 胜率（Win Rate） | 该角色所在队伍获胜的出场次数 ÷ 该角色出场次数（2v2 胜队两名角色都计胜场，与结算面板一致） |
| 总进球（Total Pots） | 该角色所在座位的合法进球数之和 |
| 场均进球（Avg Pots） | 总进球 ÷ 出场次数 |
| 平均评分（Avg Rating） | 每场结算评级的平均值；C=0、B=1、A=2、S=3、S+=4，显示时四舍五入到最近档位并附两位小数 |

1v1（以及 1v2 中只有一人的队伍）按队伍总计/队伍评级统计，与结算界面一致；2 人队伍按每个座位的个人统计与个人评级统计。出场次数为 0 的角色也会显示为 0 行，方便查看冷门角色。

游戏版本取自 `package.json` 的 `version`，构建时由 Vite 注入（`__APP_VERSION__`）；如需区分后续版本，修改 `package.json` 版本后重新构建部署即可。

## 手动配置步骤（一次性）

不需要新增环境变量，也不需要注册/登录系统；沿用现有 `.env` 与 Vercel 环境变量里的 `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY`。

1. 打开 Supabase Dashboard，选择现有项目 → **SQL Editor** → **New query**。
2. 把仓库中 [supabase/online_stats.sql](../supabase/online_stats.sql) 的全部内容粘贴进去并点击 **Run**。脚本会创建：
   - 表 `public.online_matches`（主键 `match_id`，含 `game_mode` / `game_version` 索引）；
   - 行级安全策略：匿名只能 `INSERT`，没有 `SELECT`/`UPDATE`/`DELETE` 策略，原始对局不对匿名客户端公开；
   - RPC 函数 `public.get_online_character_stats(p_game_mode, p_game_version)` 与 `public.get_online_match_versions()`，只返回聚合统计和版本列表；
   - 授权 `anon` / `authenticated` 执行这两个只读聚合函数。
3. 脚本末尾会通知 PostgREST 刷新 schema；若统计页仍提示未初始化，等几秒重试或刷新页面/重新部署。
4. 本地开发：确认 `.env` 已填入 `VITE_SUPABASE_URL` 和 `VITE_SUPABASE_ANON_KEY`，重启 `npm run dev`。Vercel：在 Project Settings → Environment Variables 确认这两个变量已配置（联机功能本来就需要它们），重新部署即可。

未执行 SQL 脚本时：联机房间、实时对战与本地模式不受影响；对局结束后的上传会被跳过并只在控制台 `warn`，统计弹窗会显示「数据库尚未初始化」提示。

## 隐私与边界

- 无账号、无登录、无防作弊：知道项目 anon key 的客户端可以写入记录；这是按需求刻意保持的简单方案。
- 原始数据包含昵称，但只保存在 `online_matches.raw_data` 中，匿名客户端没有 `SELECT` 权限；统计弹窗只读取聚合结果，不显示昵称。
- 如果要在后续版本用 SQL 直接查看原始对局，请使用 Supabase Dashboard 的 Table Editor / SQL Editor（它们以项目管理员身份运行，不受匿名 RLS 限制）。
- 若要清理旧数据，可在 SQL Editor 执行 `delete from public.online_matches where created_at < ...;`（统计随之更新，无需改前端）。

## 验证

- `scripts/check-stats.ts` 覆盖 2v2 / 1v1 / 1v2 的出场归属与评级、原始对局序列化、统计行补齐与排序、平均评分换算、`match_id` 唯一性。
- 浏览器目检：使用本地 Vite 与拦截 RPC 模拟数据，验证统计入口、模式/版本筛选、空态/未初始化错误态、移动端可用性。

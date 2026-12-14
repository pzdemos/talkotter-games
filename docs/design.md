# OtterPlay 双人游戏馆 · 设计与架构（2026-12-15）

## 一句话灵魂
雪夜温泉旅馆的桌上游戏角——暖纸、汤烟绿、琥珀双釉。

## 决策记录
1. **独立仓库**：`/opt/talkotter-games` → GitHub `pzdemos/talkotter-games`，与单机 web-games、chat-client 严格分离（土豆大人要求）。
2. **本地先行**：不配置海外机房，全量部署在本机 `duo.haoaiganfan.top`；海外上线时同镜像迁 LA VPS 挂 `games.talkotter.com`（土豆大人决定）。
3. **不改动 chat-client 库**：只对齐设计语言。嵌入用 `?embed=1` 隐藏站点 chrome，聊天端分享 `?embed=1&n=<昵称>` 房间链接即可，聊天仓库零改动。
4. **服务端权威**：所有隐藏信息（翻牌牌面、战舰布阵、画猜词）经 seat-view 裁剪，对手客户端拿不到；`view(state, seat)` 是引擎接口的一部分。
5. **对座双釉**：座位 0 = 汤烟绿 `#3E8E6D`、座位 1 = 琥珀 `#D97706`——与聊天端破冰卡的敌我配色同源，贯穿全部 8 款游戏（棋子/圆盘/舰队/翻牌归属/进度条/比分章）。
6. **Socket.IO 双端**：与 chat-client 同栈；房间码 4 位（去 I L O 0 1），断线 30 秒保护 + localStorage 令牌重连，再战自动换先手。

## 8 款游戏
五子棋、四子连线、终极井字棋、海战棋、獭崽翻翻乐、心画心语（你画我猜，英语词库 80 词）、反应对决（亮灯抢拍 + 对色速判，抢五）、滑块竞速（同题乱序竞速）。

引擎接口：`create({first})` / `move(state, seat, payload)` / `view(state, seat)` / `tick(state, now)`；`over = {winner|null}` 统一终局。

## 关键坑（联调实录·续）
- **URL 参数滚雪球**：`?g=` 是建房指令，建房完成后必须从 URL 剥掉，只留白名单（embed/lang）——否则退出大厅再点游戏卡会拼出 `/r/new?g=a?g=b?g=c` 坏链。`carryParams()` 白名单 + `gameUrl(id, carry)` 用 & 正确合并。
- **海战 seat1 视角 shots 未重排**：view() 里 shots 数组不按座位重排的话，B 的「敌方海域」显示的是自己盘子上的炮痕（A 的弹着点被 B 当成已射过而永久禁用）。per-seat view 必须重排一切有方向性的数组：`shots: [own, enemy]`。E2E 的「seat1 hit=0」诊断信号直接定位了它。

## 关键坑（联调实录）
- **tokens.css 漏写 `@tailwind` 三指令** → 整站工具类不生成（CSS 只有 2.9KB），页面裸奔。构建产物 CSS 体积是检验信号。
- **socket 广播的引用陷阱**：每次广播数据都是新对象/新数组，React effect 千万不能按引用比较来决定「重置本地状态」——滑块竞速的本地解算被反复重置。用值稳定的锚（如 `startAt`）。
- **快速连点的闭包过期**：竞速类本地操作用 ref 读最新局面（`permRef.current`），不依赖渲染时序。
- **aria-label 的测试语义**：滑块用 `tile-<值>`/`tile-blank`，测试点击按值定位；翻牌页面按「You 徽章所在 chip 的 data-my-turn」判定本页回合，不能用全局 turn 标志短路。

## AI 陪玩（2026-12-15 二期）
- 定位：**自动陪玩**，不是接 LLM——启发式大脑扮演座位 1（土豆大人确认方向）；画猜不支持（无视觉不装猜词，按钮隐藏 + 友好提示）。
- 公平性结构化保证：bot 只读 `engine.view(state, botSeat)`（与人类客户端同视角），记忆牌堆/战舰布阵结构上不可见。
- 拟人化：思考延迟 0.75-1.65s（海战对射 0.5-1.1s）、反应时间采样 240-420ms、5% 抢拍、12% 拍错色、记忆 30% 遗忘率、终局贴纸（party/sad/ok）+ 1.3-2.5s 自动同意再战。
- 接线：`room:bot` → `addBot`（座位 1，isBot 标记）；`moveRaw(room, seat, payload)` 统一人类/AI 落子；`botTick` 挂在 sync 尾部，全部动作 setTimeout 调度；海战布阵分支必须在 turn 检查之前（布阵不受回合限制——联调抓到的坑）。
- 单测 12 用例（含公平性断言）+ bot E2E 31 检查项（7 款人机闭环 + 画猜排除断言 + AI 自动再战）。

## 验收
- 引擎单测 40/40（node --test）。
- Playwright 双浏览器上下文全链路 **33/33**：8 款游戏建房→加入→对局→终局→再战闭环、大厅 8 卡、明暗切换、中英切换、移动端 375px、零页面错误。跑在 https://duo.haoaiganfan.top 完整栈上。
- 视觉三态：亮色暖纸 / 暗色暖炭 / 375px 手机端均过目。

## 部署拓扑（本机）
- systemd `talkotter-games.service` → `node server/index.mjs`，PORT=3910，仅回环。
- nginx `/etc/nginx/conf.d/duo.haoaiganfan.top.conf`：静态根 `/var/www/talkotter-games`（html no-cache / assets immutable）+ `/socket.io` WS 反代 + SPA 回退。
- 登记：游戏门户 `games.haoaiganfan.top` GAMES 数组「獭游馆 · 双人游戏馆」+ expose-service SKILL.md 清单（游戏类按规则不进面板库）。

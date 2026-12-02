# StackFarm 网站交接

更新：2026-12-02

## 目标与验收标准

站点继续由 GitHub Pages 发布，正式入口 `https://stackfarm.org/`。这一阶段要交付的是一个内容管理工具，给实验室 3-5 个人用，使用者不一定懂代码，要能改动态、项目页、成员页。

验收标准：

1. 没写过代码的同学，不看说明，10 分钟内独立发一条动态，网站正确显示。
2. 同类同学能改一个项目的成员名单，网站正确显示。
3. n8n 侧手动触发一次 HTTP 请求访问正式首页，成功返回网页 HTML。

## 已完成

本轮（2026-12-02）只改文档，没动站点代码：

- 重写 `HANDOFF.md`：上一版按「访问检查」写，方向已变成内容管理工具，按目标、已完成、下一步、未决、验证、踩坑重新组织，并补上方案取舍。
- `AGENTS.md` 加三条约定：content.js 的格式约束、n8n 实例与工作流名、按「不懂代码能操作」设计流程。
- `.gitignore` 加 `/.memsearch/`：本地记忆索引会一直出现在 git status 里，干扰「工作区干净」这条验证。

此前：`CNAME` 指向 stackfarm.org；`index.html` 换透明 Logo；`styles.css` 搜索框改直角、去掉次要按钮边框。n8n 工作流「StackFarm 网站访问检查」已建（实例 `zhanhui-automation.app.n8n.cloud`，个人项目），手动执行两节点通过、各输出 1 件；试用约 12/15 到期。

## 下一步

1. 在 n8n 打开「HTTP 请求」节点 →「输出」，确认 `body` 含 `<!doctype html>`。
2. 把 A/B/C 三种形态的一页对比发给学长，确认是否接受「自建 admin 页 + n8n 后端」。
3. 学长确认后，出 `admin.html`（动态投稿、项目成员编辑两页）结构与 n8n 工作流节点清单，先给站晖过目。
4. 实现「新增动态」最小闭环：表单 → n8n webhook → 校验 → 写 `content.js` → 通知。
5. 增加「项目成员编辑」页。
6. 12/15 前决定 n8n 试用到期后怎么办。

## 未决问题

- 用 n8n 是学长的硬要求，还是只要「不懂代码的人能用」？这决定走 A（Pages CMS）、B（纯 n8n 表单）还是 C（admin 页 + n8n 后端，当前倾向）。
- 提交的内容要不要审核？谁审？
- 3-5 人怎么登录：GitHub 账号还是统一口令？
- GitHub 仓库、n8n 实例、域名和证书的权限归谁？
- 网站故障监控还做不做？

## 验证方式

- `node --check site.js`、`node --check content.js` → 无输出，退出码 0。
- `git diff --check` → 无输出。
- `git status` → 工作区干净，main 与 origin/main 同步。
- 浏览器打开 `https://stackfarm.org/` → 200，标题「StackFarm软件创新实验室」。
- n8n 点「执行」→ 两个节点绿勾，HTTP 请求输出的 `body` 含 `<!doctype html>`。

## 踩过的坑

- 纯 n8n Form 的下拉选项是写死的，没法动态列出 15 个项目、9 个成员，所以「改已有条目」这条路走不通。
- `content.js` 是 JS 文件不是 JSON，CMS 不能直接编辑；但内容本身是纯 JSON 结构，`JSON.parse` 后 `JSON.stringify(obj, null, 2)` 与原文件逐字节一致，程序化改写风险低。
- 仓库已改名 StackFarm-- → StackFarm-lab，旧地址会跳转，remote 已换。
- 本机 DNS 被代理改写为 `198.18.0.161`（fake-ip），本地访问 `http://stackfarm.org/` 也回 200 且无跳转，不能代表公网行为。
- 上一版交接只写「访问检查已跑通」，没记实例、工作流 ID、试用期，接手时无法定位。

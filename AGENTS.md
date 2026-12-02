# StackFarm 网站维护约定

- 正式站点为 `https://stackfarm.org/`。编写站点访问检查或配置 n8n 的站点请求时，使用此域名。
- 网站由 GitHub Pages 发布。域名配置保存在仓库根目录的 `CNAME`。
- 站点内容源是 `content.js`（`window.labContent`，纯 JSON 结构）。改完必须仍能 `JSON.parse`，并保持 2 空格缩进；工具按这个格式读写。
- n8n 实例为 `zhanhui-automation.app.n8n.cloud`，站点访问检查工作流名为「StackFarm 网站访问检查」。
- 网站的使用者包含不懂代码的同学。改内容的流程按「不看代码也能操作」设计，不要求他们直接编辑仓库文件。

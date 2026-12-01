# StackFarm 网站交接

## 目标与验收标准

网站继续由 GitHub Pages 发布，正式入口为 `https://stackfarm.org/`。第一条 n8n 工作流通过手动触发访问正式首页，HTTP 请求成功并返回网页内容。自动发布或定时监控留待需求确认。

## 已完成

- `CNAME` 配置正式域名。
- `index.html` 引用 `StackFarm-logo-transparent.png`，让圆形 Logo 外部透明。原始 `StackFarm-logo.jpg` 保留。透明版由 ImageGen 处理，部分笔画和边缘略有变化。
- `styles.css` 将动态搜索框改成直角，并去掉首页次要按钮和成果筛选按钮的边框。
- n8n Cloud 上已跑通「手动触发 → HTTP Request（GET、无认证）→ 正式首页」，截图显示两个节点均成功。已建议命名为「StackFarm 网站访问检查」，实际是否改名未确认。

## 下一步

1. 在 n8n 确认访问检查工作流名称。
2. 向学长确认「管理网站」的具体目标。
3. 按确认的目标配置工作流。

## 未决问题

- 优先做网站故障监控，还是做提交网站动态的审核发布流程？
- 如需长期运行，由谁管理 n8n 实例及相关凭据？

## 验证方式

- 在仓库根目录运行 `node --check site.js` 和 `node --check content.js`，预期均无报错。
- 运行 `git diff --check` 和 `git status`，预期无差异格式错误，交接提交后工作区干净。
- 在 n8n 点击「执行」，预期 HTTP Request 节点显示绿勾，输出含首页 HTML。

## 踩过的坑

- 注册时网络卡顿，刷新后偏好问卷消失。直接进入工作流编辑器，手动请求仍成功。
- 早期教程使用 GitHub Pages 默认地址。访问检查已改用正式域名。
- GET 首页只能验证访问，不能发布动态。当前流程是手动测试，无需点「发布」。

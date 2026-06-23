# 部署

纯静态，四个文件 `index.html` + `style.css` + `calc.js` + `app.js`，无构建步骤。

## 本地预览
双击 `index.html` 直接打开（file:// 即可，无需服务器）。

## 部署到 Cloudflare Pages（免费）

1. 注册 Cloudflare 账号 → Pages → 创建项目。
2. 两种方式任选：
   - **连 Git**：把本仓库推到 GitHub/GitLab，绑定后每次 push 自动部署。
   - **直接上传**：Pages → Create project → Upload assets，把这 4 个文件拖进去。
3. 构建命令留空、输出目录填 `.`（或根目录）。
4. 部署完成后得到 `xxx.pages.dev` 免费子域名，国内可访问。

## 可选：绑定自己的 .com 域名

1. 在 Namesilo / Cloudflare Registrar 买个域名（约 60-100 元/年）。
2. Cloudflare Pages → 自定义域名 → 添加你的域名 → 按提示加 CNAME 记录。
3. 无需备案（Cloudflare 是境外 CDN/服务器）。

## 注意
- 字体走 Google Fonts CDN，首次加载需联网；离线时回退到系统字体。
- 所有数据存浏览器 localStorage，换设备/清缓存会丢（设计如此）。

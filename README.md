# 云端音乐

React 与 TypeScript 私人播放器，部署在 Cloudflare Pages 项目 `mymusic`。Pages Functions 通过 D1 读取会话和已发布曲库，通过服务端签名从私有 B2 读取音频。收藏、音量和进度保存在浏览器中。

## 开发

需要 Node.js 22.12 或更新版本。执行 `npm ci`，从 `.dev.vars.example` 复制一份 `.dev.vars`，填入本地配置。生产密钥不要使用 VITE_ 前缀。真实曲库和待发布文件保存在被 Git 忽略的 `.cache/v2/` 中，应另行备份。

```powershell
npm run check
npm run build
npx wrangler d1 execute mymusic-v2 --local --file migrations/0001_initial.sql
npx wrangler d1 execute mymusic-v2 --local --file migrations/0002_hidden_albums.sql
node --env-file=.dev.vars --import tsx scripts/prepare-library.ts
npm run publish:library -- --local
npm run preview:pages
```

本地启动前需将私有清单放在 `.cache/v2/library.json`。普通构建不读取清单、不连接 B2 或 D1。开发前端可在 Pages 本地服务启动后另开终端执行 `npm run dev`。

## 维护曲库

私有清单结构为 `{schemaVersion: 1, updatedAt, tracks}`。每首歌包含稳定的 id、title、artist、album、duration、mimeType 和 objectKey。改名时保留 ID 并手动更新路径。新增歌曲可运行 `node --env-file=.dev.vars --import tsx scripts/sync-library.ts`，仅追加新曲，原路径缺失时会停止。替换音频后需要复核时长。

1. 使用有 listFiles 权限的本地配置运行 prepare-library 脚本，核对 B2 全量路径、文件大小及 ETag。检查生成的 candidate.json 与上个版本的差异。
2. 按顺序执行 migrations 目录中尚未应用的迁移。hidden_albums 表按专辑全名控制显示，独立于曲库版本。隐藏不删除音频、收藏或曲目，也不限制已知 ID 的直接播放。
3. 使用已授权的 Wrangler 运行 `npm run publish:library -- --remote <完整候选版本号>`。工具先写入独立版本并回读校验，最后有条件地更新 app_state.active_revision。保存输出的 previous 版本号。回滚时将指针改回已核验完整、且 B2 文件仍可用的旧版本。
4. 保留上一版清单和对应的 B2 对象。每次代码部署无需重复导入数据。

## 部署和访问控制

正式主机为 `music.he4001.cc`。生产 D1 绑定名为 DB，预览环境不绑定生产数据库。Pages Secrets 中配置 SITE_PASSWORD、B2_BUCKET、B2_KEY_ID 和 B2_APPLICATION_KEY。兼容 B2_ACCESS_KEY_ID 和 B2_SECRET_ACCESS_KEY 别名。端点与区域在 wrangler.jsonc 配置。运行时仅需目标桶的 readFiles 权限。

- 使用密码管理器生成高熵访问密码，最低 12 个字符。应用不记录登录次数，也不按尝试次数限流。
- 会话绝对有效期 7 天。浏览器持有随机令牌，D1 保存摘要。退出成功即撤销当前会话。更换密码后需执行 `UPDATE app_state SET session_epoch=session_epoch+1 WHERE id=1;` 撤销全部旧会话。旧版签名 Cookie 在首次升级后自动失效。
- GET /api/library 保留 schemaVersion 1。GET 与 HEAD /api/stream 每个请求先验证会话并读取当前版本曲目，再按需访问 8 MiB 边缘缓存。音频缓存按文件路径、ID、大小及 ETag 隔离，有效期 30 天，可能提前淘汰。X-Audio-Cache 只反映响应首块。
- 登录、检查和退出使用 POST、GET、DELETE /api/session。API 响应禁止持久缓存，D1 故障时拒绝受保护请求。

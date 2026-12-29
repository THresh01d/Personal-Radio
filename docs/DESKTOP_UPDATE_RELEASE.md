# Windows 软件内更新发布说明

适用于非商业 Windows x64 发行包。日常用户只需要在电台中选择「立即更新」，下载完成后点「退出并安装」，按 Windows 安装向导完成更新。可从总设置重新查看进度。关闭电台会中断未完成的下载，重试从头开始。完整且校验通过的安装包可留到下次启动后安装。

## 更新渠道

- GitHub 保留公开源码与历史发布。国内渠道使用 [CNB 公开仓库](https://cnb.cool/THresh01d/Personal-Radio) 的发行版附件。仅发布经核对的非商业安装包、更新清单、校验文件及公开说明，保留 Rainform 许可和署名。
- 旧的 0.1.7 安装包只会到 GitHub 检查更高版本。第一次切到本渠道要运行一次新的安装包。之后允许同版本内部修订递增。
- 启动时检查一次，也可在总设置里手动检查。客户端匿名获取 `https://cnb.cool/THresh01d/Personal-Radio/-/releases/latest/download/update.json`，不需要内置访问令牌。收到可信的版本信息后，按固定的版本标签下载对应安装包，避免发布切换时混用文件。
- 自动检查失败不阻塞使用。手动检查会显示错误。下载时校验长度与 SHA-256，用户选择安装后复核缓存文件，停止播放器及后端，再运行本机安装向导。更新清单使用 Ed25519 签名，Windows 可执行文件的 Authenticode 签名是独立事项。

## 维护者发布步骤

1. 从已核对的公开发行源码准备安装包，保留非商业许可。用户界面版本取自桌面 package.json。同版本下一次发布时在打包前递增 `desktop/release-target.json` 的 build 字段。同步核对前端离线公告。每个修订只能对应一个安装包。
2. 在原发布 Windows 用户下执行签名工具。使用全新的输出目录，文件名需与公开非商业版配置一致。下面命令以 0.1.7 首个带更新功能的发行包为例。

```powershell
node desktop/release-update.cjs sign desktop/dist/Personal-Radio-0.1.7-Noncommercial-Win-x64-Setup.exe .cache/cnb-017-r1 "新增软件内更新，下载时可以继续听歌。"
```

3. 在 CNB 已初始化的公开仓库中创建对应标签，例如 `v0.1.7-r1`。上传工具输出的安装包、`SHA256SUMS.txt` 和 `update.json`。清单最后上传，全部就绪再将发行版设为最新。不要把本机工作目录或测试包推到公开仓库。
4. 未登录时复核 latest 清单签名、固定标签安装包的实际大小和 SHA-256，使用隔离的前一修订验证升级。下载地址为 `https://cnb.cool/THresh01d/Personal-Radio/-/releases/download/v0.1.7-r1/Personal-Radio-0.1.7-Noncommercial-Win-x64-Setup.exe`。若需撤回，先取消问题版本的最新标记，再发布更高修订修正，避免客户端降级。

## 密钥维护

原发布机使用 Windows 当前用户数据保护功能保管发布密钥，文件位于 `%LOCALAPPDATA%\PersonalRadio-Publisher\update-signing.dpapi`。仅客户端验证公钥进入发行包。不要上传密钥文件或在聊天中传送密钥。不要在重装系统或更换发布账户前删除原用户资料。单独复制该文件到其他账户无法保证恢复。需要迁移时应在原账户仍可用时安排安全的密钥迁移并验证。丢失签名能力会导致旧客户端无法信任新清单，届时需要手动安装带新公钥的程序。

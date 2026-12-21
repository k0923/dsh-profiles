# Profile 切换器

为 DSH 增加可创建的 Profile：每个 Profile 拥有独立的工作区、会话和插件，共用模型设置与模型凭据，可在 **设置 → Profile** 中创建并切换。

## 它怎么工作

DSH 自己的 profile 只隔离插件组合；工作区登记、会话、凭据等仍位于共享的 `DSH_HOME`。本插件把一个 Profile 定义为一整个独立的 `DSH_HOME`（默认位于 `~/.dsh-profiles/profiles/<name>/`），其中是一个标准 DSH `web` profile 加上本切换器。

- **工作区与会话**：每个 Profile 有自己的 `storages/` 和 `sessions/`，因此工作区列表、工作区登记和会话历史互不共享。
- **插件**：每个 Profile 有自己的 `profiles/web/package.json`、`node_modules` 和 `cordis.patch.yml`。进入该 Profile 后，在插件页面安装或启用插件只影响这个 Profile。
- **模型共用**：所有 Profile（包括默认环境）共用模型 Provider 配置、默认模型与凭据文档。共享值保存在 `<root>/shared/models.json`，生成的 home patch 在 `<root>/shared/models.patch.yml`；托管 Profile 的 `<profile home>/cordis.patch.yml` 是指向它的符号链接，并通过 `credentials.path` 使用默认环境的 `.credentials.yaml`。在任一 Profile 的 **设置 → 模型** 中修改会同步到其它 Profile。
- **默认环境**：你安装本插件的 DSH 保持原样，显示为「默认环境」。它不是托管 Profile，数据不会被搬动；当它运行时，会在列表里显示为一个可切回的目标。

## 使用

安装后打开 **设置 → Profile**（英文界面：**Settings → Profiles**）。

- **新建**：填写名称（1–32 位小写字母、数字、`-` 或 `_`，以字母或数字开头）和可选的显示名称，点「创建」。新 Profile 从标准 DSH base 和 Web 应用 bundle 开始，只额外安装本切换器，并直接使用共享的模型设置与凭据；它不会继承默认环境额外安装的插件，也不会自动安装「我的产物」。需要其他插件时，请在**插件**页面添加。
- **切换**：点「切换」。需要时宿主会启动 `dsh --profile web --port 0 --no-open`（`DSH_HOME` 指向该 Profile 的目录），读取带启动 token 的 URL 后让当前页面跳转。浏览器中当前标签页会导航；桌面应用中按钮显示为「在浏览器中打开」，该 URL 由系统默认浏览器打开，桌面窗口仍停留在当前 Profile。列表中的「默认环境」行可切回仍在运行的默认环境。
- **停止**：运行中的其他 Profile 可以点「停止」。这会中断其中正在进行的工作。
- **计数**：列表里的「工作区」来自该 Profile 的 workspace 登记，「组合包」来自它 `web` profile 的 `dsh.profile.bundles`。

## 数据与配置

默认根目录是 `~/.dsh-profiles`：

| 路径 | 内容 |
| --- | --- |
| `profiles/<name>/` | 该 Profile 的完整 `DSH_HOME` |
| `registry.json` | Profile 列表（名称、标签、创建时间、上次使用时间） |
| `state.json` | 运行中的 Host（PID、端口、token URL）与默认环境的 owner 登录链接，权限 0600 |
| `shared/models.json` | 共享模型设置的 JSON 影子，用于变更检测与同步 |
| `shared/models.patch.yml` | 所有托管 Profile 共用的 home patch（模型行、默认模型与 credentials path） |
| `logs/<name>.log` | Host 启动日志 |
| `registryRoot`（插件配置） | 覆盖根目录的可选字符串 |
| `DSH_PROFILE_SWITCHER_ROOT`（环境变量） | 同上，优先级低于插件配置 |

新建 Profile 的 `profiles/web/cordis.patch.yml` 会写入根目录；它的 home patch `<profile home>/cordis.patch.yml` 是指向共享模型 patch 的符号链接。托管 Host 的环境包含 `DSH_HOME=<profile home>`、`DSH_PROFILE_SWITCHER_ROOT` 和 `DSH_PROFILE_SWITCHER_PROFILE=<name>`。

## 边界与限制

- 只有本插件创建的 Profile 以及默认环境会被列出和切换。已有的 DSH profile 不会被迁移，也不会改变数据位置。
- Profile 以同一个 OS 用户运行；workspace 里的文件仍在磁盘上，可被该用户和 agent 读取。**这不是安全沙箱。**
- 模型 Provider 配置、默认模型与凭据文档共享；工作区、会话、插件和其它 profile 配置保持隔离。共享凭据文档就是默认环境的 `~/.dsh/.credentials.yaml`，因此其中 DSH 自身的登录/设备记录也会一起被各 Profile 使用。
- 如果某个托管 Profile 的 home patch `cordis.patch.yml` 已经是普通文件，插件不会覆盖它，该 Profile 不会启用模型共享。默认环境的家目录 patch 不会整体共享，只同步其中模型相关的行。
- 插件更新后会给已有托管 Profile 补上共享 home patch 链接；正在运行的 Host 依赖 HMR 重载，如模型未生效，停止后重新切换即可。
- 切换不会停止当前 Host，后台任务可以继续；停止由你显式操作。浏览器或桌面端退出后遗留的 Host 可在列表里停止，或按 `state.json` 的 PID 清理。
- 暂不提供删除 Profile 的界面。手动清理的顺序是：先在列表里停止该 Profile 的 Host（未运行时跳过），再从 `registry.json` 删除条目、从 `state.json` 的 `hosts` 删除对应项，最后删除 `~/.dsh-profiles/profiles/<name>`。
- 切换依赖本机 DSH CLI：插件使用当前 Host 的安装位置（`profileContext.installAnchor`）和 `process.execPath` 启动新 Host。
- 默认环境只有在它运行并且打开过 **设置 → Profile**（从而记录 owner 登录链接）后，才会出现在托管 Profile 的列表里；如果它已停止，请先重新打开原来的 DSH 窗口。浏览器里切换会替换当前标签页，可在列表里点「默认环境」返回，或在默认环境仍运行时使用浏览器后退。

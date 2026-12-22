# 分身管理

创建由本插件管理的 DSH Profile，并用两种方式打开：浏览器页面，或 macOS 上独立的 DeepSeek Harness 应用窗口。每个 Profile 有自己的工作区、会话和插件；只有模型设置可以选择共享。

## 安装

仓库根目录就是 DSH 本地 bundle。克隆后，在 DSH 中打开 **插件 → 添加插件** 并选择这个目录。该包是私有本地包，不发布到 npm。

```sh
git clone https://github.com/k0923/dsh-profiles.git
```

也可以不克隆：在 DSH 中打开 **插件 → 添加插件**，在安装框里输入这个 Git 地址：

```text
github:k0923/dsh-profiles
```

## 打开与停止

每个托管 Profile 未运行时始终提供两个入口：**用浏览器打开** 和 **用 Mac App 打开**，由用户当场选择。运行中才变成两个按钮：**打开** 和 **停止**。

- **用浏览器打开**：启动或复用该 Profile 的 DSH Web Host，并在浏览器中新建页面打开它。在桌面应用中使用时，会交给系统默认浏览器打开新页面。
- **用 Mac App 打开**：用该 Profile 的 `DSH_HOME` 和独立的 Electron `userData` 目录启动已安装的 DeepSeek Harness 应用。不会复制、改名或重签名 `.app`。
- **打开**：按这个 Profile 当前正在运行的方式再次打开；浏览器方式新建页面，Mac 应用方式唤醒并显示已有窗口。
- **停止**：浏览器方式会停止该 Profile 的 Host；Mac 应用方式会通过 macOS 请求对应的应用实例正常退出，窗口随之关闭，不会出现渲染进程崩溃提示。如果应用正在等待自身的退出确认，请在应用窗口中确认后重试。**当前窗口所属的 Profile 不能被停止**，按钮会禁用，Host 也会拒绝这个请求。

同一个 Profile 同时只能用一种方式运行。要更换打开方式，需要先停止当前实例。停止只作用于经过进程和启动参数校验的那个已记录实例；停止其他 Profile 不会中断当前窗口的工作。

默认环境的操作与其他 Profile 保持一致：停止时提供 **用浏览器打开** 和 **用 Mac App 打开**，运行时提供 **打开** 和 **停止**，并显示正在运行的是浏览器 Host 还是 Mac 应用。重新打开会使用原来的默认数据目录并记住上次的打开方式，不会加入托管 Profile 列表。已经退出或仅残留旧记录的进程不会再被误报为运行中。

Mac 分身需要 macOS 和已安装的 DeepSeek Harness 应用。插件会从当前运行的应用、`/Applications`、`~/Applications` 或可选的 `desktopAppPath` 配置中寻找它。

兼容处理：

- macOS 上没有安装应用时，“用 Mac App 打开”仍然显示，但会禁用并提示未找到应用；“用浏览器打开”继续可用。
- 非 macOS 不显示 Mac App 入口。
- Mac 应用已经在运行时即使安装路径后来不可用，仍可“停止”；“打开”会禁用并提示原因。

在托管 Profile 中，左侧栏顶部的品牌文字会显示当前 Profile 的显示名称，旁边的应用标志保留；默认环境继续显示官方品牌。

## 模型共享

打开 **设置 → 分身管理**。共享控制只在托管 Profile 中显示；默认环境仍可管理 Profile 和使用共享模型设置。

- **模型设置**：共享 Provider 配置和默认模型。关闭后保留各 Profile 当前生效的值，并停止后续同步。共享凭据文档与这个开关分开，仍然共用。
- **插件**：每个 Profile 各自安装、启用和管理插件，不跨 Profile 共享安装状态或配置。
- **工作区和会话**：始终各自独立。

模型共享继续使用已经链接到共享补丁的 Profile 的共享 home patch。关闭模型共享时，本插件创建的符号链接会替换成保存当前值的本地文件，因此现有设置不会消失。之后重新开启共享，重新打开的 Profile 会通过 DSH 设置服务应用共享值并监听后续变化。用户自己编写的普通 home patch 永远不会被替换。

## 数据与配置

默认根目录是 `~/.dsh-profiles`：

| 路径 | 内容 |
| --- | --- |
| `profiles/<name>/` | 该 Profile 的完整 `DSH_HOME` |
| `instances/<name>/desktop-user-data/` | 该 Profile 的 Mac 分身使用的 Electron userData 与单实例锁 |
| `registry.json` | Profile 列表、标签和时间 |
| `state.json` | 运行中的浏览器 Host 与默认环境登录链接，权限 0600 |
| `desktop.json` | Mac 实例（包括默认应用）、待完成的启动和打开方式偏好，权限 0600 |
| `sharing.json` | 是否共享模型设置 |
| `shared/models.json` | 共享模型设置的 JSON 影子 |
| `shared/models.patch.yml` | 链接到共享模型设置的 Profile 使用的生成补丁 |
| `logs/<name>.log` | 浏览器 Host 启动日志 |
| `logs/desktop-<name>.log` | Mac 应用启动时的 stderr |
| `logs/default-environment.log` | 重新打开已关闭的默认环境时，浏览器 Host 的启动日志 |
| `logs/desktop-default.log` | 重新打开默认 Mac 应用时的 stderr |
| 插件配置 `registryRoot` | 覆盖根目录的可选字符串 |
| `DSH_PROFILE_SWITCHER_ROOT` | 环境变量覆盖，优先级低于插件配置 |

新 Profile 同时创建 `profiles/web` 和 `profiles/desktop`，使用两种方式的标准组合包并额外包含本插件。已有的 `profiles/desktop` 组合保持不动。托管 home 传递 `DSH_HOME`、`DSH_PROFILE_SWITCHER_ROOT` 和 `DSH_PROFILE_SWITCHER_PROFILE`；Mac 应用还会得到每个 Profile 单独的 `--user-data-dir`。

## 边界与限制

- 只有本插件创建的 Profile 会被管理。已有 DSH Profile 和默认环境的 Desktop Profile 不会迁移或重写。
- Profile 和分身以同一个 OS 用户运行；workspace 文件仍可被该用户及其 agent 读取。**这不是安全沙箱。**
- 多个 Mac 窗口共用同一个应用身份、Dock 图标、版本和更新器，不会为每个 Profile 复制一份 `.app`。
- 共享模型设置和共享凭据文档是两件事。凭据文档仍是默认环境的 `~/.dsh/.credentials.yaml`，其中也包含 DSH 自己的登录记录。
- 从本地目录安装的插件使用绝对 `link:` 路径；移动这个仓库后需要重新安装／链接。插件不会在 Profile 之间复制。
- 暂不提供删除 Profile 的界面。需要手动停止该 Profile 的运行实例，然后删除注册表条目、状态条目、共享引用和 `profiles/<name>` 目录。
- 打开方式依赖本机 DSH CLI 或 Desktop 应用。Mac 启动器通过 macOS 的 `open` 让应用在启动服务下运行，而不是继承当前 Node 模式进程的环境。

## 验证

Bun 1.4.5 负责依赖、脚本和单元测试，单元测试使用 Bun 的测试运行器。在仓库根目录运行：

```sh
bun install
bun run test
bun run check
bun run check:syntax
```

可选的端到端脚本会在临时 Profile 中启动真实 DSH Host，因此仍由 Node 运行。在 macOS 上，也可以用隔离的临时 Profile 和 userData 目录测试启动器；不要把测试指向用户当前的 `~/.dsh` 或 `~/.dsh-profiles`。

```sh
DSH_DESKTOP_E2E=1 bun run test:e2e:desktop
```

它会用临时 Profile 打开两个可见的 DeepSeek Harness 窗口，等待其中的 Host 启动，然后停止它们。

window.__ModuleLoader__.load({
  id: '@local/profile-switcher',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'profileSwitcher'
    const CHANNEL = '/profile-switcher'

    const EN = {
      nav: 'Instances',
      title: 'Instances',
      subtitle: 'Each profile has its own workspaces and sessions. Open it in a browser or as a separate Mac app window, and manage running instances.',
      openInBrowser: 'Open in browser',
      desktopHint: 'Open in browser opens the target profile in your default browser. Open Mac app opens a separate DeepSeek Harness window; this window stays on the current profile.',
      refresh: 'Refresh',
      loading: 'Loading profiles…',
      currentTitle: 'Current profile',
      currentBadge: 'Current',
      defaultName: 'Default',
      defaultHint: 'You are in the default DSH environment. Its existing data is left as-is; profiles created here use their own data directories.',
      dataDirectory: 'Data directory',
      listTitle: 'All profiles',
      empty: 'No profiles yet. Create one below.',
      runningBadge: 'Running',
      counts: '{workspaces} workspaces · {bundles} bundles',
      switch: 'Switch',
      browserSwitch: 'Open in browser',
      launchApp: 'Open Mac app',
      open: 'Open',
      opening: 'Opening…',
      launching: 'Starting…',
      launched: '“{name}” started in a separate DeepSeek Harness window.',
      openedBrowser: 'Opened “{name}” in a new browser page.',
      focusedApp: 'Showing the existing “{name}” Mac app window.',
      shareTitle: 'Model sharing',
      shareHint: 'Only model settings are shared. Each profile installs and manages its own plugins.',
      shareModels: 'Share model settings',
      shareModelsHint: 'Provider settings and the default model. The shared credentials document is still used by every profile.',
      shareUnavailable: 'Model sharing is available inside a managed profile.',
      restartHostHint: 'The page has new controls that this running Host does not know yet. Refresh or restart this Profile to load the updated plugin.',
      switchingShort: 'Starting…',
      switching: 'Starting “{name}”…',
      openedExternal: '“{name}” opened in your browser.',
      stop: 'Stop',
      stopping: 'Stopping…',
      stopConfirm: 'Stop “{name}”? Its browser page or Mac app will be closed, and work in progress there will be interrupted.',
      stopped: 'Stopped “{name}”.',
      currentMark: 'In use',
      defaultNotRunning: 'Not running',
      defaultOfflineHint: 'Open the original default DSH window to make it switchable again.',
      createTitle: 'Create profile',
      nameLabel: 'Name',
      namePlaceholder: 'e.g. work',
      nameHint: '1–32 lowercase letters, digits, “-” or “_”, starting with a letter or digit; used as the directory name.',
      labelLabel: 'Display name (optional)',
      labelPlaceholder: 'e.g. Work',
      create: 'Create',
      creating: 'Creating…',
      createHint: 'A new profile starts with the standard Web and Desktop apps plus this switcher. Open it in the browser or a separate Mac app window whenever you like.',
      created: 'Created “{name}”. Use “Open Mac app” or “Open in browser” when you want to open it.',
      footnote: 'Profiles are stored under {root}. Each profile is a separate DSH home: workspace registrations and sessions are not shared.',
      footnoteSafety: 'Model sharing is opt-in. Plugins, workspaces, and sessions stay local to each profile. The credentials document remains shared and contains DSH sign-in records. Profiles run as your OS user and are not a security sandbox.',
      'error.nameRequired': 'Enter a profile name.',
      'error.invalid-name': 'Use 1–32 lowercase letters, digits, “-” or “_”, starting with a letter or digit.',
      'error.invalid-label': 'Display name must be text.',
      'error.already-exists': 'A profile with that name already exists.',
      'error.not-found': 'That profile no longer exists.',
      'error.already-current': 'You are already using that profile.',
      'error.forbidden': 'Only the host owner can manage profiles.',
      'error.spawn-failed': 'Could not start the profile host.',
      'error.busy': 'The profile store is busy. Try again.',
      'error.cannot-stop-current': 'You cannot stop the profile you are currently using.',
      'error.stop-failed': 'Could not stop the profile host.',
      'error.stop-pending': 'The Mac app is still running. Confirm its quit prompt in the app, then try again.',
      'error.default-not-running': 'The default environment is not running. Open its original DSH window first.',
      'error.store-corrupt': 'The profile store could not be read.',
      'error.desktop-unsupported': 'Mac app instances are only available on macOS.',
      'error.app-unavailable': 'The DeepSeek Harness Mac app could not be found.',
      'error.browser-running': 'This profile is running in the browser. Stop it before starting the Mac app.',
      'error.desktop-running': 'This profile is running as a Mac app. Stop it before switching in the browser.',
      'error.already-running': 'This profile is already running as a Mac app.',
      'error.launch-pending': 'This profile is already starting.',
      'error.invalid-sharing': 'That sharing setting could not be changed.',
      'error.invalid-open-with': 'Choose how this profile should open.',
      'error.unknown-method': 'The profile switcher does not support that request.',
      'error.internal': 'Something went wrong.',
    }

    const ZH = {
      nav: '分身管理',
      title: '分身管理',
      subtitle: '每个 Profile 有独立的工作区和会话；可以用浏览器或独立 Mac 应用窗口打开，并管理正在运行的分身。',
      openInBrowser: '在浏览器中打开',
      desktopHint: '“打开浏览器”会在系统默认浏览器中打开目标 Profile；“打开 Mac 分身”会打开独立的 DeepSeek Harness 窗口，当前窗口保持不变。',
      refresh: '刷新',
      loading: '正在加载 Profile…',
      currentTitle: '当前 Profile',
      currentBadge: '当前',
      defaultName: '默认环境',
      defaultHint: '你正在默认 DSH 环境中。它原有的数据保持不变；在这里新建的 Profile 使用各自独立的数据目录。',
      dataDirectory: '数据目录',
      listTitle: '全部 Profile',
      empty: '还没有 Profile，在下面创建一个。',
      runningBadge: '运行中',
      counts: '工作区 {workspaces} · 组合包 {bundles}',
      switch: '切换',
      browserSwitch: '用浏览器打开',
      launchApp: '用 Mac App 打开',
      open: '打开',
      opening: '正在打开…',
      launching: '启动中…',
      launched: '“{name}” 已在独立的 DeepSeek Harness 窗口中启动。',
      openedBrowser: '已在新浏览器页面中打开“{name}”。',
      focusedApp: '已显示正在运行的“{name}” Mac 应用窗口。',
      shareTitle: '模型共享',
      shareHint: '只共享模型设置。每个 Profile 各自安装和管理插件。',
      shareModels: '共享模型设置',
      shareModelsHint: 'Provider 设置与默认模型。共享凭据文档仍由所有 Profile 使用。',
      shareUnavailable: '模型共享需在托管 Profile 中修改。',
      restartHostHint: '当前运行的 Host 尚未加载新版插件，所以暂时没有新的共享和 Mac 分身控制。请刷新或重启这个 Profile。',
      switchingShort: '启动中…',
      switching: '正在启动“{name}”…',
      openedExternal: '“{name}”已在浏览器中打开。',
      stop: '停止',
      stopping: '停止中…',
      stopConfirm: '停止“{name}”？它的浏览器页面或 Mac 应用会被关闭，其中正在进行的工作会被中断。',
      stopped: '已停止“{name}”。',
      currentMark: '使用中',
      defaultNotRunning: '未运行',
      defaultOfflineHint: '请先打开原来的默认 DSH 窗口，之后才能切回。',
      createTitle: '新建 Profile',
      nameLabel: '名称',
      namePlaceholder: '例如 work',
      nameHint: '1–32 个小写字母、数字、- 或 _，并以字母或数字开头；会用作目录名。',
      labelLabel: '显示名称（可选）',
      labelPlaceholder: '例如 工作',
      create: '创建',
      creating: '创建中…',
      createHint: '新 Profile 从标准的 Web、Desktop 应用和本切换器开始。需要时用“打开 Mac 分身”或“打开浏览器”即可。',
      created: '已创建“{name}”。需要时用“打开 Mac 分身”或“打开浏览器”即可。',
      footnote: 'Profile 存放在 {root}。每个 Profile 是独立的 DSH 数据目录：工作区登记和会话互不共享。',
      footnoteSafety: '模型共享是可选项。插件、工作区和会话始终留在各自的 Profile 中。凭据文档仍然共用，其中包含 DSH 的登录记录。Profile 以你的 OS 用户身份运行，不是安全沙箱。',
      'error.nameRequired': '请输入 Profile 名称。',
      'error.invalid-name': '名称需为 1–32 个小写字母、数字、- 或 _，并以字母或数字开头。',
      'error.invalid-label': '显示名称必须是文本。',
      'error.already-exists': '同名 Profile 已存在。',
      'error.not-found': '该 Profile 已不存在。',
      'error.already-current': '你已经在使用这个 Profile。',
      'error.forbidden': '只有 Host 所有者才能管理 Profile。',
      'error.spawn-failed': '无法启动该 Profile 的 Host。',
      'error.busy': 'Profile 存储正忙，请重试。',
      'error.cannot-stop-current': '不能停止你当前正在使用的 Profile。',
      'error.stop-failed': '无法停止该 Profile 的 Host。',
      'error.stop-pending': 'Mac 应用仍在运行。请先在它的窗口中确认退出，然后再试一次。',
      'error.default-not-running': '默认环境当前没有运行。请先打开原来的 DSH 窗口。',
      'error.store-corrupt': '无法读取 Profile 存储。',
      'error.desktop-unsupported': 'Mac 分身仅支持 macOS。',
      'error.app-unavailable': '找不到已安装的 DeepSeek Harness Mac 应用。',
      'error.browser-running': '该 Profile 正在浏览器中运行。请先停止，再启动 Mac 分身。',
      'error.desktop-running': '该 Profile 正在作为 Mac 分身运行。请先停止，再切换到浏览器。',
      'error.already-running': '该 Profile 已经作为 Mac 分身运行。',
      'error.launch-pending': '该 Profile 正在启动。',
      'error.invalid-sharing': '无法修改这个共享设置。',
      'error.invalid-open-with': '请选择该 Profile 的打开方式。',
      'error.unknown-method': 'Profile 切换器不支持该请求。',
      'error.internal': '出了点问题。',
    }

    const CSS = `
      .dsh-ps { display: flex; flex-direction: column; gap: 28px; padding: 8px 0; min-width: 0; color: var(--dsw-alias-label-primary); font-size: 14px; line-height: 22px; }
      .dsh-ps * { box-sizing: border-box; }
      .dsh-ps-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
      .dsh-ps-title { margin: 0; font-size: 18px; line-height: 28px; font-weight: 500; }
      .dsh-ps-sub { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
      .dsh-ps-group { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
      .dsh-ps-group-title { margin: 0; font-size: 13px; line-height: 22px; font-weight: 500; }
      .dsh-ps-card { min-width: 0; border: 0.5px solid var(--dsw-alias-settings-card-stroke, var(--dsw-alias-border-l1)); border-radius: var(--dsw-radius-xl, 12px); background: var(--dsw-alias-settings-card-fill, var(--dsw-alias-bg-layer-1)); padding: 14px 16px; }
      .dsh-ps-btn { box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0 12px; border: 0.5px solid transparent; border-radius: var(--dsw-radius-md, 8px); font: inherit; font-size: 13px; line-height: 20px; cursor: pointer; color: var(--dsw-alias-label-primary); background: transparent; white-space: nowrap; }
      .dsh-ps-btn:disabled { cursor: not-allowed; opacity: 0.4; }
      .dsh-ps-btn-primary { background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary)); color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-base)); }
      .dsh-ps-btn-ghost { color: var(--dsw-alias-label-secondary); }
      .dsh-ps-btn-outline { border-color: var(--dsw-alias-border-l3, var(--dsw-alias-border-l2)); }
      @media (hover: hover) {
        .dsh-ps-btn-primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover, var(--dsw-alias-brand-primary)); }
        .dsh-ps-btn-ghost:hover:not(:disabled), .dsh-ps-btn-outline:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2)); }
      }
      .dsh-ps-btn:focus-visible, .dsh-ps-input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
      .dsh-ps-current-head, .dsh-ps-row-title { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .dsh-ps-name { font-size: 15px; line-height: 22px; font-weight: 500; }
      .dsh-ps-label { font-weight: 500; }
      .dsh-ps-mono { font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace); font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
      .dsh-ps-meta { margin-top: 4px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
      .dsh-ps-path { margin-top: 2px; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace); font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); word-break: break-all; }
      .dsh-ps-hint { margin: 4px 0 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
      .dsh-ps-list { display: flex; flex-direction: column; gap: 8px; }
      .dsh-ps-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 16px; }
      .dsh-ps-row-main { min-width: 0; flex: 1; }
      .dsh-ps-row-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
      .dsh-ps-row-current { border-color: var(--dsw-alias-brand-primary); }
      .dsh-ps-badge { display: inline-flex; align-items: center; height: 18px; padding: 0 6px; border-radius: 999px; border: 0.5px solid transparent; font-size: 11px; line-height: 17px; white-space: nowrap; }
      .dsh-ps-badge-brand { color: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
      .dsh-ps-badge-success { color: var(--dsw-alias-label-secondary); border-color: var(--dsw-alias-border-l2); }
      .dsh-ps-badge-success::before { content: ''; display: inline-block; width: 6px; height: 6px; margin-right: 4px; border-radius: 50%; background: var(--dsw-alias-state-success-primary); }
      .dsh-ps-currentmark { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
      .dsh-ps-empty { padding: 20px 16px; border: 0.5px dashed var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-xl, 12px); color: var(--dsw-alias-label-secondary); font-size: 13px; text-align: center; }
      .dsh-ps-alert { padding: 8px 12px; border: 0.5px solid transparent; border-radius: var(--dsw-radius-md, 8px); font-size: 13px; line-height: 20px; }
      .dsh-ps-alert-error { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
      .dsh-ps-alert-info { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
      .dsh-ps-create { display: flex; flex-direction: column; gap: 12px; }
      .dsh-ps-field { display: flex; flex-direction: column; gap: 4px; }
      .dsh-ps-field label { font-size: 13px; line-height: 20px; font-weight: 500; }
      .dsh-ps-input { width: 100%; height: 32px; padding: 0 10px; border: 0.5px solid var(--dsw-alias-border-l4, var(--dsw-alias-border-l2)); border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font: inherit; font-size: 14px; line-height: 22px; outline: none; }
      .dsh-ps-input::placeholder { color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary)); }
      .dsh-ps-input:focus { border-color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary)); }
      .dsh-ps-input:disabled { opacity: 0.6; }
      .dsh-ps-share { display: flex; flex-direction: column; gap: 8px; }
      .dsh-ps-share-title { margin-top: 8px; font-size: 13px; font-weight: 500; }
      .dsh-ps-check { display: flex; align-items: center; gap: 8px; font-size: 13px; line-height: 22px; }
      .dsh-ps-check input { width: 16px; height: 16px; margin: 0; accent-color: var(--dsw-alias-brand-primary); }
      .dsh-ps-check .dsh-ps-label { font-weight: 400; }
      .dsh-ps-create-foot { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .dsh-ps-create-foot .dsh-ps-hint { margin-top: 0; flex: 1; min-width: 200px; }
      .dsh-ps-footnote { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
      .dsh-ps-spinner { display: inline-block; width: 12px; height: 12px; flex: none; border: 2px solid currentColor; border-right-color: transparent; border-radius: 50%; animation: dsh-ps-spin 0.8s linear infinite; }
      @keyframes dsh-ps-spin { to { transform: rotate(360deg); } }
      @media (prefers-reduced-motion: reduce) { .dsh-ps-spinner { animation: none; } }
      .dsh-ps-field-error { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-state-error-primary); }
      @media (max-width: 520px) {
        .dsh-ps-head { flex-direction: column; }
        .dsh-ps-row { flex-direction: column; align-items: stretch; }
        .dsh-ps-row-actions { justify-content: flex-end; }
      }
    `

    function Spinner() {
      return h('span', { className: 'dsh-ps-spinner', 'aria-hidden': 'true' })
    }

    function Badge({ tone, children }) {
      return h('span', { className: `dsh-ps-badge dsh-ps-badge-${tone}` }, children)
    }

    const BRAND_CSS = `
      .dsh-ps-brand-name { display: block; min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: inherit; font-size: 17px; line-height: 24px; font-weight: 600; letter-spacing: -0.01em; }
    `

    function ProfileBrandName({ label }) {
      return h(React.Fragment, null,
        h('style', null, BRAND_CSS),
        h('span', { className: 'dsh-ps-brand-name', title: label }, label),
      )
    }

    function errorText(t, error) {
      const raw = error && typeof error.code === 'string' ? error.code : ''
      const code = raw.replace(/^profile-switcher\//u, '') || 'internal'
      const key = `error.${code}`
      const localized = t(key)
      const detail = error && typeof error.message === 'string' ? error.message : ''
      if (localized !== key) {
        if ((code === 'spawn-failed' || code === 'internal') && detail) return `${localized} ${detail}`
        return localized
      }
      return detail || t('error.internal')
    }

    const PROFILE_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/

    function ProfilesSection({ t, api }) {
      const [snap, setSnap] = React.useState(null)
      const [loadError, setLoadError] = React.useState(null)
      const [busy, setBusy] = React.useState(null)
      const [notice, setNotice] = React.useState(null)
      const [actionError, setActionError] = React.useState(null)
      const [name, setName] = React.useState('')
      const [nameError, setNameError] = React.useState(null)
      const [label, setLabel] = React.useState('')
      const idBase = React.useId()
      const nameInputId = `${idBase}-name`
      const nameHintId = `${idBase}-name-hint`
      const nameErrorId = `${idBase}-name-error`
      const labelInputId = `${idBase}-label`
      const external = window.location.protocol === 'dsh-app:'
      const alive = React.useRef(true)
      const busyRef = React.useRef(null)
      busyRef.current = busy

      const validateName = (value) => {
        const trimmed = value.trim()
        if (trimmed === '') return t('error.nameRequired')
        if (!PROFILE_NAME_RE.test(trimmed)) return t('error.invalid-name')
        return null
      }

      const refresh = React.useCallback(async () => {
        if (!alive.current) return
        setLoadError(null)
        try {
          const next = await api.list()
          if (alive.current) setSnap(next)
        } catch (error) {
          if (alive.current) setLoadError(errorText(t, error))
        }
      }, [api, t])

      React.useEffect(() => {
        alive.current = true
        void refresh()
        const onFocus = () => { if (!busyRef.current) void refresh() }
        window.addEventListener('focus', onFocus)
        return () => {
          alive.current = false
          window.removeEventListener('focus', onFocus)
        }
      }, [refresh])

      const onRefresh = async () => {
        if (busyRef.current) return
        setBusy('refresh')
        await refresh()
        if (alive.current) setBusy(null)
      }

      const onCreate = async (event) => {
        event.preventDefault()
        if (busyRef.current) return
        const trimmed = name.trim()
        const validationError = validateName(name)
        if (validationError !== null) {
          setNameError(validationError)
          return
        }
        setBusy('create')
        setActionError(null)
        setNotice(null)
        try {
          const next = await api.create({ name: trimmed, label: label.trim() || undefined })
          if (!alive.current) return
          setSnap(next)
          setName('')
          setLabel('')
          setNameError(null)
          setNotice(t('created', { name: trimmed }))
        } catch (error) {
          if (alive.current) {
            const message = errorText(t, error)
            setActionError(message)
            if (error && typeof error.code === 'string' && error.code.endsWith('invalid-name')) setNameError(message)
          }
        } finally {
          if (alive.current) setBusy(null)
        }
      }

      const onOpen = async (profile, mode) => {
        if (busyRef.current) return
        let pendingPage = null
        if (mode === 'browser' && !external) {
          pendingPage = window.open('about:blank', '_blank')
          if (pendingPage) {
            try { pendingPage.opener = null } catch {}
          }
        }
        setBusy(`open:${profile.name}:${mode}`)
        setActionError(null)
        setNotice(null)
        try {
          const result = await api.open({ name: profile.name, mode })
          if (!alive.current) {
            if (pendingPage) pendingPage.close()
            return
          }
          if (result.mode === 'browser' && typeof result.url === 'string') {
            if (external) window.location.assign(result.url)
            else if (pendingPage) {
              pendingPage.location.href = result.url
              try { pendingPage.opener = null } catch {}
            } else {
              window.location.assign(result.url)
            }
          } else if (pendingPage) {
            pendingPage.close()
          }
          setSnap(await api.list())
          if (result.mode === 'browser') setNotice(t('openedBrowser', { name: profile.label }))
          else if (result.focused) setNotice(t('focusedApp', { name: profile.label }))
          else setNotice(t('launched', { name: profile.label }))
        } catch (error) {
          if (pendingPage) pendingPage.close()
          if (alive.current) setActionError(errorText(t, error))
        } finally {
          if (alive.current) setBusy(null)
        }
      }

      const onSetSharing = async (input) => {
        if (busyRef.current) return
        setBusy('sharing')
        setActionError(null)
        setNotice(null)
        try {
          const next = await api.setSharing(input)
          if (alive.current) setSnap(next)
        } catch (error) {
          if (alive.current) setActionError(errorText(t, error))
        } finally {
          if (alive.current) setBusy(null)
        }
      }

      const onSwitchDefault = async () => {
        if (busyRef.current) return
        setBusy('switch-default')
        setActionError(null)
        setNotice(null)
        try {
          const result = await api.switchDefault()
          if (!alive.current) return
          if (external) {
            window.location.assign(result.url)
            setBusy(null)
            setNotice(t('openedExternal', { name: t('defaultName') }))
          } else {
            setNotice(t('switching', { name: t('defaultName') }))
            window.location.assign(result.url)
          }
        } catch (error) {
          if (alive.current) {
            setActionError(errorText(t, error))
            setBusy(null)
          }
        }
      }

      const onStop = async (profile) => {
        if (busyRef.current) return
        if (typeof window.confirm === 'function' && !window.confirm(t('stopConfirm', { name: profile.label }))) return
        setBusy(`stop:${profile.name}`)
        setActionError(null)
        setNotice(null)
        try {
          const next = await api.stop({ name: profile.name })
          if (!alive.current) return
          setSnap(next)
          setNotice(t('stopped', { name: profile.label }))
        } catch (error) {
          if (alive.current) setActionError(errorText(t, error))
        } finally {
          if (alive.current) setBusy(null)
        }
      }

      const anyBusy = busy !== null
      let content
      if (snap === null) {
        content = loadError === null
          ? h('div', { className: 'dsh-ps-meta', role: 'status' }, t('loading'))
          : h('div', { className: 'dsh-ps-alert dsh-ps-alert-error', role: 'alert' },
              loadError,
              ' ',
              h('button', { type: 'button', className: 'dsh-ps-btn dsh-ps-btn-outline', onClick: onRefresh }, t('refresh')),
            )
      } else {
        const current = snap.current
        const currentLabel = current.name === null ? t('defaultName') : current.label
        const desktopSupported = Boolean(snap.capabilities && snap.capabilities.desktopApp && snap.capabilities.desktopApp.supported)
        const desktopAvailable = Boolean(snap.capabilities && snap.capabilities.desktopApp && snap.capabilities.desktopApp.available)
        const rows = snap.profiles.map((profile) => {
          const openPrefix = `open:${profile.name}:`
          const openingMode = typeof busy === 'string' && busy.startsWith(openPrefix) ? busy.slice(openPrefix.length) : null
          const stopBusy = busy === `stop:${profile.name}`
          const runningMode = profile.runningMode === 'browser' || profile.runningMode === 'desktop' ? profile.runningMode : null
          const actions = runningMode === null
            ? [
                desktopSupported
                  ? h('button', {
                      key: 'app',
                      type: 'button',
                      className: 'dsh-ps-btn dsh-ps-btn-outline',
                      disabled: anyBusy || !desktopAvailable,
                      'aria-busy': openingMode === 'desktop' ? 'true' : undefined,
                      title: !desktopAvailable ? t('error.app-unavailable') : undefined,
                      onClick: () => onOpen(profile, 'desktop'),
                    }, openingMode === 'desktop' ? h(Spinner) : null, openingMode === 'desktop' ? t('opening') : t('launchApp'))
                  : null,
                h('button', {
                  key: 'browser',
                  type: 'button',
                  className: 'dsh-ps-btn dsh-ps-btn-outline',
                  disabled: anyBusy,
                  'aria-busy': openingMode === 'browser' ? 'true' : undefined,
                  onClick: () => onOpen(profile, 'browser'),
                }, openingMode === 'browser' ? h(Spinner) : null, openingMode === 'browser' ? t('opening') : t('browserSwitch')),
              ]
            : [
                h('button', {
                  key: 'open',
                  type: 'button',
                  className: 'dsh-ps-btn dsh-ps-btn-primary',
                  disabled: anyBusy || (runningMode === 'desktop' && !desktopAvailable),
                  'aria-busy': openingMode === runningMode ? 'true' : undefined,
                  title: runningMode === 'desktop' && !desktopAvailable ? t('error.app-unavailable') : undefined,
                  onClick: () => onOpen(profile, runningMode),
                }, openingMode === runningMode ? h(Spinner) : null, openingMode === runningMode ? t('opening') : t('open')),
                h('button', {
                  key: 'stop',
                  type: 'button',
                  className: 'dsh-ps-btn dsh-ps-btn-outline',
                  disabled: anyBusy || profile.isCurrent,
                  title: profile.isCurrent ? t('error.cannot-stop-current') : undefined,
                  onClick: () => onStop(profile),
                }, stopBusy ? h(Spinner) : null, stopBusy ? t('stopping') : t('stop')),
              ]
          return h('div', {
            key: profile.name,
            className: 'dsh-ps-card dsh-ps-row' + (profile.isCurrent ? ' dsh-ps-row-current' : ''),
          },
            h('div', { className: 'dsh-ps-row-main' },
              h('div', { className: 'dsh-ps-row-title' },
                h('span', { className: 'dsh-ps-label' }, profile.label),
                profile.label === profile.name ? null : h('span', { className: 'dsh-ps-mono' }, profile.name),
                profile.isCurrent ? h(Badge, { tone: 'brand' }, t('currentBadge')) : null,
                profile.running ? h(Badge, { tone: 'success' }, t('runningBadge')) : null,
              ),
              h('div', { className: 'dsh-ps-meta' }, t('counts', {
                workspaces: profile.workspaceCount,
                bundles: profile.bundleCount,
              })),
              h('div', { className: 'dsh-ps-path' }, profile.home),
            ),
            h('div', { className: 'dsh-ps-row-actions' }, actions),
          )
        })
        const defaultRow = snap.current.name === null || snap.default === null
          ? null
          : h('div', {
              key: 'default',
              className: 'dsh-ps-card dsh-ps-row',
            },
              h('div', { className: 'dsh-ps-row-main' },
                h('div', { className: 'dsh-ps-row-title' },
                  h('span', { className: 'dsh-ps-label' }, t('defaultName')),
                  snap.default.running ? h(Badge, { tone: 'success' }, t('runningBadge')) : null,
                ),
                h('div', { className: 'dsh-ps-meta' }, t('dataDirectory')),
                h('div', { className: 'dsh-ps-path' }, snap.default.home),
                snap.default.running ? null : h('p', { className: 'dsh-ps-hint' }, t('defaultOfflineHint')),
              ),
              h('div', { className: 'dsh-ps-row-actions' },
                h('button', {
                  type: 'button',
                  className: 'dsh-ps-btn dsh-ps-btn-primary',
                  disabled: anyBusy || !snap.default.running,
                  'aria-busy': busy === 'switch-default' ? 'true' : undefined,
                  onClick: onSwitchDefault,
                },
                  busy === 'switch-default' ? h(Spinner) : null,
                  busy === 'switch-default'
                    ? t('switchingShort')
                    : !snap.default.running
                      ? t('defaultNotRunning')
                      : (external ? t('openInBrowser') : t('switch')),
                ),
              ),
            )

        const sharing = snap.sharing || null
        const sharingSection = sharing === null
          ? h('section', { className: 'dsh-ps-group' },
              h('h3', { className: 'dsh-ps-group-title' }, t('shareTitle')),
              h('p', { className: 'dsh-ps-hint' }, t('shareUnavailable')),
            )
          : h('section', { className: 'dsh-ps-group' },
              h('h3', { className: 'dsh-ps-group-title' }, t('shareTitle')),
              h('p', { className: 'dsh-ps-hint' }, t('shareHint')),
              h('div', { className: 'dsh-ps-card dsh-ps-share' },
                h('label', { className: 'dsh-ps-check' },
                  h('input', {
                    type: 'checkbox',
                    checked: sharing.models,
                    disabled: anyBusy,
                    onChange: (event) => onSetSharing({ kind: 'models', enabled: event.target.checked }),
                  }),
                  h('span', { className: 'dsh-ps-label' }, t('shareModels')),
                ),
                h('p', { className: 'dsh-ps-hint' }, t('shareModelsHint')),
              ),
            )

        content = h(React.Fragment, null,
          h('section', { className: 'dsh-ps-group' },
            h('h3', { className: 'dsh-ps-group-title' }, t('currentTitle')),
            h('div', { className: 'dsh-ps-card' },
              h('div', { className: 'dsh-ps-current-head' },
                h(Badge, { tone: 'brand' }, t('currentBadge')),
                h('span', { className: 'dsh-ps-name' }, currentLabel),
                current.name === null || current.label === current.name
                  ? null
                  : h('span', { className: 'dsh-ps-mono' }, current.name),
              ),
              h('div', { className: 'dsh-ps-meta' }, t('dataDirectory')),
              h('div', { className: 'dsh-ps-path' }, current.home || '—'),
              current.name === null ? h('p', { className: 'dsh-ps-hint' }, t('defaultHint')) : null,
            ),
          ),
          h('section', { className: 'dsh-ps-group' },
            h('h3', { className: 'dsh-ps-group-title' }, t('listTitle')),
            snap.profiles.length === 0 && defaultRow === null
              ? h('div', { className: 'dsh-ps-empty' }, t('empty'))
              : h('div', { className: 'dsh-ps-list' }, defaultRow, rows),
          ),
          sharingSection,
          h('section', { className: 'dsh-ps-group' },
            h('h3', { className: 'dsh-ps-group-title' }, t('createTitle')),
            h('form', { className: 'dsh-ps-card dsh-ps-create', onSubmit: onCreate },
              h('div', { className: 'dsh-ps-field' },
                h('label', { htmlFor: nameInputId }, t('nameLabel')),
                h('input', {
                  id: nameInputId,
                  className: 'dsh-ps-input',
                  value: name,
                  onChange: (event) => {
                    const next = event.target.value
                    setName(next)
                    if (nameError !== null || next.trim() !== '') setNameError(validateName(next))
                  },
                  placeholder: t('namePlaceholder'),
                  disabled: anyBusy,
                  autoComplete: 'off',
                  spellCheck: false,
                  maxLength: 32,
                  'aria-invalid': nameError === null ? undefined : 'true',
                  'aria-describedby': nameError === null ? nameHintId : nameErrorId,
                }),
                nameError === null
                  ? h('div', { id: nameHintId, className: 'dsh-ps-hint' }, t('nameHint'))
                  : h('div', { id: nameErrorId, className: 'dsh-ps-field-error', role: 'alert' }, nameError),
              ),
              h('div', { className: 'dsh-ps-field' },
                h('label', { htmlFor: labelInputId }, t('labelLabel')),
                h('input', {
                  id: labelInputId,
                  className: 'dsh-ps-input',
                  value: label,
                  onChange: (event) => setLabel(event.target.value),
                  placeholder: t('labelPlaceholder'),
                  disabled: anyBusy,
                  autoComplete: 'off',
                  maxLength: 60,
                }),
              ),
              h('div', { className: 'dsh-ps-create-foot' },
                h('button', {
                  type: 'submit',
                  className: 'dsh-ps-btn dsh-ps-btn-primary',
                  disabled: anyBusy || name.trim() === '' || nameError !== null,
                  'aria-busy': busy === 'create' ? 'true' : undefined,
                }, busy === 'create' ? h(Spinner) : null, busy === 'create' ? t('creating') : t('create')),
                h('span', { className: 'dsh-ps-hint' }, t('createHint')),
              ),
            ),
          ),
          h('p', { className: 'dsh-ps-footnote' }, t('footnote', { root: snap.root })),
          h('p', { className: 'dsh-ps-footnote' }, t('footnoteSafety')),
        )
      }

      return h('div', { className: 'dsh-ps' },
        h('style', null, CSS),
        h('div', { className: 'dsh-ps-head' },
          h('div', null,
            h('h2', { className: 'dsh-ps-title' }, t('title')),
            h('p', { className: 'dsh-ps-sub' }, t('subtitle')),
            external ? h('p', { className: 'dsh-ps-hint' }, t('desktopHint')) : null,
          ),
          h('button', {
            type: 'button',
            className: 'dsh-ps-btn dsh-ps-btn-ghost',
            onClick: onRefresh,
            disabled: anyBusy,
            'aria-busy': busy === 'refresh' ? 'true' : undefined,
          }, busy === 'refresh' ? h(Spinner) : null, t('refresh')),
        ),
        snap && !snap.capabilities
          ? h('div', { className: 'dsh-ps-alert dsh-ps-alert-info', role: 'status' }, t('restartHostHint'))
          : null,
        actionError === null ? null : h('div', { className: 'dsh-ps-alert dsh-ps-alert-error', role: 'alert' }, actionError),
        notice === null ? null : h('div', { className: 'dsh-ps-alert dsh-ps-alert-info', role: 'status' }, notice),
        loadError !== null && snap !== null
          ? h('div', { className: 'dsh-ps-alert dsh-ps-alert-error', role: 'alert' }, loadError)
          : null,
        content,
      )
    }

    function createApi(connection) {
      const call = async (method, payload) => {
        const controller = new AbortController()
        const result = await connection.rpc.call(CHANNEL, method, payload, controller.signal)
        if (!result.ok) {
          const error = new Error((result.error && result.error.message) || 'Profile switcher request failed')
          error.code = (result.error && result.error.code) || 'profile-switcher/internal'
          throw error
        }
        return result.value
      }
      return {
        list: () => call('list', {}),
        create: (input) => call('create', input),
        open: (input) => call('open', input),
        switch: (input) => call('switch', input),
        launch: (input) => call('launch', input),
        setSharing: (input) => call('set-sharing', input),
        switchDefault: () => call('switch-default', {}),
        stop: (input) => call('stop', input),
      }
    }

    return {
      inject: ['slots', 'locale', 'connection'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en: EN, zh: ZH }), 'profile-switcher: dictionaries')
        const t = ctx.locale.bind(NS)
        const api = createApi(ctx.connection)
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'profiles',
          order: 30,
          locale: NS,
          label: () => t('nav'),
          inject: () => ({ api }),
        }, ProfilesSection))
        ctx.effect(() => {
          let stopped = false
          let disposeBrand
          void api.list().then((snap) => {
            if (stopped) return
            const current = snap && snap.current
            if (!current || current.name === null) return
            const label = current.label || current.name
            disposeBrand = ctx.slots.inject('sidebar.brand.name', () => ctx.slots.register({
              name: 'sidebar.brand.name',
              priority: -1,
              inject: () => ({ label }),
            }, ProfileBrandName))
          }).catch(() => {})
          return () => {
            stopped = true
            if (disposeBrand) disposeBrand()
          }
        }, 'profile-switcher: profile brand')
      },
    }
  },
})

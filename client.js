window.__ModuleLoader__.load({
  id: '@local/profile-switcher',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'profileSwitcher'
    const CHANNEL = '/profile-switcher'

    const EN = {
      nav: 'Profiles',
      title: 'Profiles',
      subtitle: 'Each profile has its own workspaces, sessions, and plugins. Models and credentials are shared.',
      openInBrowser: 'Open in browser',
      desktopHint: 'In the desktop app, switching opens the target profile in your default browser. This window stays on the current profile.',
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
      switchingShort: 'Starting…',
      switching: 'Starting “{name}”…',
      openedExternal: '“{name}” opened in your browser.',
      stop: 'Stop',
      stopping: 'Stopping…',
      stopConfirm: 'Stop the running host for “{name}”? Work in progress there will be interrupted.',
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
      createHint: 'A new profile starts with the standard Web app and this switcher. Model providers and credentials are shared with the Default environment; workspaces, sessions, and plugins stay independent.',
      created: 'Created “{name}”. Switch to it to choose its own workspaces and install its own plugins.',
      footnote: 'Profiles are stored under {root}. Each profile is a separate DSH home: workspace registrations, sessions, and installed plugins are not shared.',
      footnoteSafety: 'Model settings and the credentials document are shared with the Default environment (the credentials document also contains DSH sign-in records). Workspaces, sessions, and plugins stay separate. Profiles run as your OS user and are not a security sandbox.',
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
      'error.default-not-running': 'The default environment is not running. Open its original DSH window first.',
      'error.store-corrupt': 'The profile store could not be read.',
      'error.unknown-method': 'The profile switcher does not support that request.',
      'error.internal': 'Something went wrong.',
    }

    const ZH = {
      nav: 'Profile',
      title: 'Profile',
      subtitle: '每个 Profile 都有独立的工作区、会话和插件；模型与凭据共用。',
      openInBrowser: '在浏览器中打开',
      desktopHint: '在桌面应用中，切换会在系统默认浏览器里打开目标 Profile；当前窗口仍停留在当前 Profile。',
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
      switchingShort: '启动中…',
      switching: '正在启动“{name}”…',
      openedExternal: '“{name}”已在浏览器中打开。',
      stop: '停止',
      stopping: '停止中…',
      stopConfirm: '停止“{name}”正在运行的 Host？其中正在进行的工作会被中断。',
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
      createHint: '新 Profile 从标准 Web 应用和本切换器开始。模型 Provider 与凭据和默认环境共用；工作区、会话与插件保持独立。',
      created: '已创建“{name}”。切换后可以为它选择自己的工作区，并安装自己的插件。',
      footnote: 'Profile 存放在 {root}。每个 Profile 是独立的 DSH 数据目录：工作区登记、会话和已安装插件互不共享。',
      footnoteSafety: '模型设置与凭据文档和默认环境共用（凭据文档里也包含 DSH 自身的登录记录）。工作区、会话与插件保持独立。Profile 以你的 OS 用户身份运行，不是安全沙箱。',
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
      'error.default-not-running': '默认环境当前没有运行。请先打开原来的 DSH 窗口。',
      'error.store-corrupt': '无法读取 Profile 存储。',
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

      const onSwitch = async (profile) => {
        if (busyRef.current) return
        setBusy(`switch:${profile.name}`)
        setActionError(null)
        setNotice(null)
        try {
          const result = await api.switch({ name: profile.name })
          if (!alive.current) return
          if (external) {
            window.location.assign(result.url)
            setBusy(null)
            setNotice(t('openedExternal', { name: profile.label }))
          } else {
            setNotice(t('switching', { name: profile.label }))
            window.location.assign(result.url)
          }
        } catch (error) {
          if (alive.current) {
            setActionError(errorText(t, error))
            setBusy(null)
          }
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
        const rows = snap.profiles.map((profile) => {
          const switchBusy = busy === `switch:${profile.name}`
          const stopBusy = busy === `stop:${profile.name}`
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
            h('div', { className: 'dsh-ps-row-actions' },
              profile.running && !profile.isCurrent
                ? h('button', {
                    type: 'button',
                    className: 'dsh-ps-btn dsh-ps-btn-outline',
                    disabled: anyBusy,
                    onClick: () => onStop(profile),
                  }, stopBusy ? h(Spinner) : null, stopBusy ? t('stopping') : t('stop'))
                : null,
              profile.isCurrent
                ? h('span', { className: 'dsh-ps-currentmark' }, t('currentMark'))
                : h('button', {
                    type: 'button',
                    className: 'dsh-ps-btn dsh-ps-btn-primary',
                    disabled: anyBusy,
                    'aria-busy': switchBusy ? 'true' : undefined,
                    onClick: () => onSwitch(profile),
                  }, switchBusy ? h(Spinner) : null, switchBusy ? t('switchingShort') : (external ? t('openInBrowser') : t('switch'))),
            ),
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
        switch: (input) => call('switch', input),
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
      },
    }
  },
})

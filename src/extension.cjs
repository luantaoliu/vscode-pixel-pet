const vscode = require('vscode')
const { createInterface } = require('node:readline')
const fs = require('node:fs')
const { spawn } = require('node:child_process')

function activate(context) {
  const { window, workspace, commands } = vscode
  const binary = context.asAbsolutePath(process.platform === 'win32' ? 'bin/pixel-pet.exe' : 'bin/pixel-pet')
  let enabled = context.globalState.get('enabled', true)
  let species = context.globalState.get('species', 'cat')
  let helper
  let panel
  let failed = false
  let lastTyping = 0

  const config = () => workspace.getConfiguration('pixel-pet')
  function sendOptions() {
    const settings = config()
    const number = (key, fallback, min, max) => {
      const value = settings.get(key)
      return Number.isFinite(value) && value >= min && value <= max ? value : fallback
    }
    const motion = settings.get('reducedMotion')
    send('config:' + JSON.stringify({
      sound: settings.get('sound') === true,
      volume: number('volume', 32, 0, 100) / 100,
      speed: number('speed', 1, 0.25, 3),
      propDrop: { enabled: settings.get('autoDrop') !== false },
      circadian: settings.get('circadian') !== false,
      reducedMotion: ['always', 'never'].includes(motion) ? motion : 'auto'
    }))
  }

  const distance = (n, min = 0) => Number.isInteger(n) && n >= min && n <= 65535
  const valid = p => distance(p, 14) ||
    (p && (p.type === 'fence'
      ? distance(p.x) && distance(p.y) && distance(p.width, 128) && distance(p.height, 72) &&
        (p.id === undefined || typeof p.id === 'string')
      : distance(p.height, 14) && distance(p.left) && distance(p.right)))
  function heights() {
    const list = config().get('platformHeights', [])
    return Array.isArray(list) ? list.filter(valid) : []
  }
  const syncPlatforms = () => send('platforms:' + JSON.stringify(heights()))
  const editing = value => commands.executeCommand('setContext', 'pixel-pet.editing', value)
  function saveHeights(values) {
    const target = workspace.workspaceFolders ? vscode.ConfigurationTarget.Workspace : vscode.ConfigurationTarget.Global
    return workspace.getConfiguration('pixel-pet').update('platformHeights', values, target)
  }

  function send(action) {
    if (panel) panel.webview.postMessage(action)
    else if (helper?.stdin.writable) helper.stdin.write(action + '\n')
  }

  function stop() {
    const child = helper
    helper = undefined
    if (!child) return
    editing(false)
    child.stdin.end()
    const timer = setTimeout(() => child.kill(), 2000)
    child.once('exit', () => clearTimeout(timer))
  }

  function openPanel() {
    if (panel) return panel.reveal()
    stop()
    panel = window.createWebviewPanel('pixel-pet', 'pixel-pet', vscode.ViewColumn.Beside, {
      enableScripts: true, localResourceRoots: []
    })
    panel.onDidDispose(() => {
      panel = undefined
      sync()
    })
    panel.webview.onDidReceiveMessage(message => {
      if (message === 'ready') {
        sendOptions()
        send(species)
      }
    })
    panel.webview.html = fs.readFileSync(context.asAbsolutePath('dist/pet.html'), 'utf8')
  }

  function sync() {
    if (!enabled || panel || !window.state.focused) return stop()
    if (helper || failed) return
    const child = spawn(binary, [String(process.ppid)], {
      windowsHide: true, stdio: ['pipe', 'pipe', 'pipe']
    })
    helper = child
    function unavailable(error) {
      if (child !== helper) return
      failed = true
      stop()
      console.error('pixel-pet overlay:', error)
      window.showWarningMessage('pixel-pet 悬浮窗启动失败，可使用标签页模式。', '打开标签页')
        .then(choice => { if (choice) openPanel() })
    }
    const timeout = setTimeout(() => unavailable('startup timeout'), 12000)
    child.once('close', code => {
      clearTimeout(timeout)
      unavailable('exit ' + code)
    })
    child.once('error', unavailable)
    child.stdin.on('error', unavailable)
    child.stderr.on('data', data => console.warn(String(data)))
    createInterface({ input: child.stdout }).on('line', line => {
      if (child !== helper) return
      if (line === 'ready') {
        clearTimeout(timeout)
        sendOptions()
        send(species)
        syncPlatforms()
      } else if (line === 'editing') {
        editing(true)
      } else if (line === 'cancelled') {
        editing(false)
      } else if (line.startsWith('save:')) {
        editing(false)
        const list = JSON.parse(line.slice(5))
        if (Array.isArray(list) && list.every(valid)) {
          saveHeights(list).catch(error => window.showErrorMessage(error.message))
        } else {
          window.showErrorMessage('踏板或围栏坐标无效，未保存。')
        }
      } else if (line.startsWith('mark:')) {
        const height = Number(line.slice(5))
        const current = heights()
        const other = current.filter(value => value.type === 'fence' || Math.abs((value.height ?? value) - height) > 6)
        if (other.length === current.length) other.push(height)
        saveHeights(other).catch(error => window.showErrorMessage(error.message))
      }
    })
  }

  const command = (name, callback) => commands.registerCommand('pixel-pet.' + name, callback)
  context.subscriptions.push(
    command('toggle', () => {
      enabled = panel ? false : !enabled
      failed = false
      if (!enabled) panel?.dispose()
      sync()
      return context.globalState.update('enabled', enabled)
    }),
    command('switch', () => {
      species = species === 'cat' ? 'dog' : 'cat'
      send(species)
      return context.globalState.update('species', species)
    }),
    command('toy', () => send('toy')),
    command('reset', () => {
      if (helper || panel) send('reset')
      else window.showInformationMessage('请先显示宠物或打开宠物标签页。')
    }),
    command('panel', openPanel),
    command('edit', () => {
      if (helper) send('edit')
      else window.showInformationMessage('请先打开 pixel-pet 悬浮窗。')
    }),
    command('cancelEdit', () => send('cancel')),
    command('mark', () => {
      if (helper) send('mark')
      else window.showInformationMessage('请先打开 pixel-pet 悬浮窗。')
    }),
    command('clear', () => saveHeights([])),
    workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration('pixel-pet')) sendOptions()
      if (helper && event.affectsConfiguration('pixel-pet.platformHeights')) syncPlatforms()
    }),
    window.onDidChangeWindowState(sync),
    workspace.onDidChangeTextDocument(event => {
      if (event.document !== window.activeTextEditor?.document || !event.contentChanges.length) return
      if (Date.now() - lastTyping < 800) return
      if (!config().get('reactToTyping', true)) return
      lastTyping = Date.now()
      send('typing')
    }),
    workspace.onDidSaveTextDocument(doc => {
      if (doc === window.activeTextEditor?.document && config().get('reactToSave', true)) send('happy')
    }),
    { dispose() {
      enabled = false
      panel?.dispose()
      stop()
    } }
  )
  sync()
}

module.exports = { activate }

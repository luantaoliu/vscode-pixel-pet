const test = require('node:test')
const assert = require('node:assert/strict')
const { runInNewContext } = require('node:vm')
const { buildSync } = require('esbuild')

// Exercise the real message handler and layout conversion without a desktop.
const script = buildSync({
  entryPoints: ['src/pet.js'], bundle: true, write: false, external: ['pixel-pet'],
  loader: { '.css': 'empty' }, format: 'iife'
}).outputFiles[0].text

function start(panel = false) {
  const stage = { style: {} }
  const events = {}
  const calls = []
  const pet = {
    setPlatforms: list => calls.push(['platforms', list.length]),
    setFences: list => calls.push(['fences', list.length]),
    home: () => calls.push(['home'])
  }
  const window = { ipc: { postMessage() {} }, addEventListener: (k, fn) => { events[k] = fn } }
  const env = {
    window, innerWidth: 800, innerHeight: 500, setInterval() {},
    document: { createElement: () => stage, body: { append() {} } },
    acquireVsCodeApi: panel ? () => window.ipc : undefined,
    require: () => ({ createPet(options) { env.options = options; return pet } })
  }
  runInNewContext(script, env)
  const send = panel ? data => events.message({ data }) : window.pixelPet
  send('cat')
  return { stage, env, send, calls, events, layout: items => send('platforms:' + JSON.stringify(items)) }
}

test('first launch waits for layout and reserves space without adding a platform', () => {
  const { stage, env, layout } = start()
  assert.equal(env.options, undefined)
  layout([])
  assert.equal(env.options.container, stage)
  assert.equal(stage.style.bottom, '22px')
  assert.equal(env.options.platforms.length + env.options.fences.length, 0)
})

test('existing marks remain relative to the window and clearing restores the inset', () => {
  const { stage, env, layout, events } = start()
  layout([22])
  assert.equal(env.options.platforms[0].y, 478)
  assert.equal(stage.style.bottom, '8px')
  layout([{ type: 'fence', x: 30, y: 400, width: 220, height: 100 }])
  assert.equal(stage.style.bottom, '0px')
  env.innerHeight = 550
  events.resize()
  assert.equal(stage.style.bottom, '22px')
  layout([14])
  assert.equal(stage.style.bottom, '0px')
  layout([])
  assert.equal(stage.style.bottom, '22px')
})

test('reset exits a fence and restores the layout', () => {
  const { layout, calls, send } = start()
  layout([{ type: 'fence', x: 10, y: 100, width: 240, height: 120 }])
  send('reset')
  assert.deepEqual(calls, [['fences', 0], ['home'], ['fences', 1]])
})

test('tab uses the full height and supports reset', () => {
  const { stage, send, calls } = start(true)
  assert.equal(stage.style.bottom, '0px')
  send('reset')
  assert.deepEqual(calls, [['home']])
})

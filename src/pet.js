import { editPlatforms, layout } from './platforms.js'
import { createPet } from 'pixel-pet'
import { dog } from 'pixel-pet/species/dog'
import 'pixel-pet/style.css'

const panel = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : null
// Reserve space for the status bar without adding a landable platform.
const stage = document.createElement('div')
stage.style.cssText = 'position:fixed;inset:0'
document.body.append(stage)
let pet
let species
let options = { sound: false }
let platforms = []
let hasLayout = !!panel
let cancelEdit
let dragging = false
let lastBounds = ''
function send(message) {
  if (panel) panel.postMessage(message)
  else window.ipc.postMessage(JSON.stringify(message))
}

function updateFloor() {
  // Existing marks use window coordinates. Keep even a 14px mark reachable.
  let inset = panel ? 0 : 22
  for (const item of platforms) {
    const gap = item.type === 'fence'
      ? innerHeight - item.y - item.height
      : (item.height ?? item) - 14
    inset = Math.min(inset, Math.max(0, gap))
  }
  stage.style.bottom = inset + 'px'
}

function mount() {
  updateFloor()
  pet?.destroy()
  dragging = false
  lastBounds = ''
  pet = createPet({
    ...options,
    container: stage,
    ...layout(platforms),
    species: species === 'dog' ? dog : 'cat',
    petId: 'vscode-' + species,
    watchTyping: false
  })
}

function receive(action) {
  if (typeof action === 'string' && action.startsWith('config:')) {
    const next = JSON.parse(action.slice(7))
    const previous = options
    options = next
    if (!pet) return
    if (next.speed !== previous.speed || next.circadian !== previous.circadian ||
        next.reducedMotion !== previous.reducedMotion ||
        next.propDrop.enabled !== previous.propDrop?.enabled) {
      mount()
    } else if (next.sound !== previous.sound || next.volume !== previous.volume) {
      pet.setSound(next.sound, next.volume)
    }
    return
  }
  if (action === 'edit') {
    if (cancelEdit) return
    cancelEdit = editPlatforms(platforms, result => {
      cancelEdit = undefined
      dragging = false
      send(result ? { editor: 'save', platforms: result } : { editor: 'cancelled' })
    })
    send({ editor: 'editing' })
    return
  }
  if (action === 'cancel' || action === 'hide') cancelEdit?.()
  if (typeof action === 'string' && action.startsWith('platforms:')) {
    const next = JSON.parse(action.slice(10))
    if (hasLayout && JSON.stringify(next) === JSON.stringify(platforms)) return
    platforms = next
    hasLayout = true
    if (!pet && species) mount()
    else if (pet) {
      updateFloor()
      const shapes = layout(platforms)
      pet.setPlatforms(shapes.platforms)
      pet.setFences(shapes.fences)
    }
    return
  }
  if (action === 'cat' || action === 'dog') {
    if (species === action && pet) return
    species = action
    if (hasLayout) mount()
  } else if (action === 'toy') pet?.dropProp()
  else if (action === 'reset' && pet) {
    // home() uses the current room. Leave it temporarily to perch outside.
    const { fences } = layout(platforms)
    if (fences.length) pet.setFences([])
    pet.home()
    if (fences.length) pet.setFences(fences)
  } else if (action === 'hide') {
    pet?.destroy()
    pet = undefined
    species = undefined
    dragging = false
    lastBounds = ''
  } else if (['typing', 'happy', 'celebrate', 'startle'].includes(action)) {
    pet?.react(action)
  }
}

if (panel) {
  window.addEventListener('message', event => receive(event.data))
} else {
  window.pixelPet = receive
  window.addEventListener('resize', () => {
    updateFloor()
    // Numeric fences use fixed stage coordinates. Legacy lines are edge-relative.
    if (pet && platforms.some(item => item.type !== 'fence')) {
      pet.setPlatforms(layout(platforms).platforms)
    }
  })
  // Only the pet and its toys accept input. The rest of the window stays click-through.
  function reportBounds() {
    if (!pet) return
    const boxes = [...document.querySelectorAll('.pp-pet,.pp-prop')].map(element => {
      const { left, top, right, bottom } = element.getBoundingClientRect()
      return [left, top, right, bottom].map(Math.round)
    })
    const next = JSON.stringify({ dragging: !!cancelEdit || dragging, boxes })
    if (lastBounds !== next) {
      window.ipc.postMessage(next)
      lastBounds = next
    }
  }
  window.addEventListener('pointerdown', () => {
    dragging = true
    reportBounds()
  }, true)
  for (const event of ['pointerup', 'pointercancel', 'blur']) {
    window.addEventListener(event, () => {
      dragging = false
      reportBounds()
    }, true)
  }
  setInterval(reportBounds, 50)
}
send('ready')

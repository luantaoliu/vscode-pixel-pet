import './platforms.css'

const FENCE_HEIGHT = 72
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

// Old marks use a bottom offset; drawn lines stay anchored to the window edges.
export function rect(item) {
  if (item.type === 'fence') {
    const { id, x, y, width, height } = item
    return { id, x, y, width, height }
  }
  const { left, right, height } = typeof item === 'number'
    ? { height: item, left: Math.round(innerWidth * .05), right: Math.round(innerWidth * .03) }
    : item
  return { x: left, y: innerHeight - height, width: innerWidth - left - right, height: 6 }
}

export function layout(items) {
  const platforms = [], fences = []
  for (const item of items) {
    const box = rect(item)
    if (item.type === 'fence') fences.push(box)
    else if (box.width > 0) platforms.push(box)
  }
  return { platforms, fences }
}

export function editPlatforms(saved, finish) {
  const draft = saved.slice()
  const layer = document.createElement('div')
  layer.id = 'pp-editor'
  layer.innerHTML = `<div class="pp-tools">
    <span role="status"></span>
    <button data-cancel>取消</button><button data-save>保存</button></div>`
  document.body.append(layer)
  const hint = layer.querySelector('span')
  let stroke
  const guide = () => {
    hint.textContent = '拖动画线或框 · 拖边调整大小'
  }
  guide()
  const close = result => {
    layer.remove()
    finish(result)
  }
  layer.querySelector('[data-cancel]').onclick = () => close()
  layer.querySelector('[data-save]').onclick = () => { if (!stroke) close(draft) }

  const shapes = new Map()
  function place(el, item) {
    const { x, y, width, height } = rect(item)
    const fence = item.type === 'fence'
    el.classList.toggle('pp-fence', fence)
    const remove = el.querySelector('button')
    remove.title = fence ? '删除围栏' : '删除踏板'
    remove.setAttribute('aria-label', remove.title)
    Object.assign(el.style, {
      left: x + 'px', top: y + 'px', width: Math.max(0, width) + 'px', height: height + 'px'
    })
  }
  function draw(item) {
    const el = document.createElement('div')
    el.className = 'pp-ledge'
    for (const side of ['w', 'e', 'n', 's', 'nw', 'ne', 'sw', 'se']) {
      const handle = document.createElement('i')
      handle.dataset.side = side
      handle.style.cursor = side + '-resize'
      el.append(handle)
    }
    const remove = document.createElement('button')
    remove.onclick = () => {
      draft.splice([...shapes.keys()].indexOf(el), 1)
      shapes.delete(el)
      el.remove()
      guide()
    }
    el.append(remove)
    layer.append(el)
    shapes.set(el, item)
    place(el, item)
    return el
  }
  draft.forEach(draw)
  const point = e => ({
    x: clamp(Math.round(e.clientX), 0, innerWidth),
    y: clamp(Math.round(e.clientY), 72, innerHeight)
  })
  const line = (x, y, width) => ({ left: x, right: innerWidth - x - width, height: innerHeight - y })
  layer.onpointerdown = e => {
    if (stroke || e.button !== 0 || e.target.closest('button,.pp-tools')) return
    const start = point(e)
    const target = e.target.closest('.pp-ledge')
    const existing = shapes.get(target)
    const item = existing ?? line(start.x, start.y, 0)
    const el = target ?? draw(item)
    layer.setPointerCapture(e.pointerId)
    el.classList.add('drawing')
    stroke = {
      id: e.pointerId, start, el, existing, item, origin: rect(item),
      side: e.target.dataset.side, penId: item.id ?? 'pen-' + Date.now()
    }
  }
  layer.onpointermove = e => {
    if (stroke?.id !== e.pointerId) return
    const { start, el, existing, origin, side, penId } = stroke
    const end = point(e)
    const dx = end.x - start.x, dy = end.y - start.y
    let { x, y, width, height } = origin
    if (existing == null) {
      x = Math.min(start.x, end.x)
      width = Math.abs(dx)
      height = Math.abs(dy)
      // A shallow stroke stays at the initial pointer height, even when drawn upwards.
      y = height >= FENCE_HEIGHT ? Math.min(start.y, end.y) : Math.min(start.y, innerHeight - 14)
    } else if (side) {
      const right = x + width, bottom = y + height
      if (side.includes('w')) x = clamp(x + dx, 0, right - 1)
      if (side.includes('n')) y = clamp(y + dy, 72, bottom - 1)
      width = side.includes('e') ? clamp(width + dx, 1, innerWidth - x) : right - x
      height = side.includes('s') ? clamp(height + dy, 1, innerHeight - y) : bottom - y
      if (height < FENCE_HEIGHT && side.includes('n')) y = Math.min(bottom - 6, innerHeight - 14)
    } else {
      x = clamp(x + dx, 0, innerWidth - width)
      y = clamp(y + dy, 72, innerHeight - Math.max(height, 14))
    }
    const fence = height >= FENCE_HEIGHT
    stroke.item = fence ? { type: 'fence', id: penId, x, y, width, height } : line(x, y, width)
    place(el, stroke.item)
    hint.textContent = fence ? '围栏 · ' + width + ' × ' + height + ' px' : '踏板 · ' + width + ' px'
  }
  function rollback() {
    const { el, existing } = stroke
    if (existing == null) {
      el.remove()
      shapes.delete(el)
    } else {
      place(el, existing)
      el.classList.remove('drawing')
    }
    stroke = null
  }
  layer.onpointerup = e => {
    if (stroke?.id !== e.pointerId) return
    layer.onpointermove(e)
    const { el, item, existing } = stroke
    const box = rect(item)
    const fence = item.type === 'fence'
    const overlaps = fence && [...shapes].some(([other, f]) => other !== el && f.type === 'fence' &&
      box.x < f.x + f.width && box.x + box.width > f.x &&
      box.y < f.y + f.height && box.y + box.height > f.y)
    if (overlaps || (fence ? box.width < 128 || box.height < FENCE_HEIGHT : box.width < 56)) {
      rollback()
      hint.textContent = overlaps ? '围栏不能重叠' : fence ? '围栏至少 128 × 72 px' : '踏板至少 56 px'
      return
    }
    const index = [...shapes.keys()].indexOf(el)
    if (existing == null || e.clientX !== stroke.start.x || e.clientY !== stroke.start.y) {
      draft[index] = item
      shapes.set(el, item)
    }
    el.classList.remove('drawing')
    stroke = null
    guide()
  }
  layer.onlostpointercapture = e => {
    if (stroke?.id === e.pointerId) {
      rollback()
      guide()
    }
  }
  return () => close()
}

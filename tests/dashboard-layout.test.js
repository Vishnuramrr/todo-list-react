import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultDashboardLayout, decodeDashboardLayout, moveWidget, stepWidget } from '../src/lib/dashboardLayout.js'

test('layout upgrades legacy visibility without inventing locks and falls back safely for future or malformed formats', () => {
  const legacy = decodeDashboardLayout({ today: false })
  assert.equal(legacy.valid, true)
  assert.equal(legacy.value.today, false)
  assert.deepEqual(legacy.value.order, ['today','progress','upcoming','activity','companion'])
  for (const object of [{order:['today']},{order:['today','today','upcoming','activity']},{order:'today'},{locked:null},{locked:[]},{locked:{today:1}},{locked:{missing:true}},{layoutVersion:5}]) {
    assert.equal(decodeDashboardLayout(object).valid, false)
    assert.deepEqual(decodeDashboardLayout(object).value.order, legacy.value.order)
  }
})

test('pointer placement and keyboard movement preserve every locked and hidden slot without mutation', () => {
  const original = defaultDashboardLayout()
  original.locked.progress = true
  const moved = moveWidget(original, 'activity', 'today', 'before')
  assert.deepEqual(moved.order, ['activity','progress','today','upcoming','companion'])
  assert.deepEqual(original.order, ['today','progress','upcoming','activity','companion'])
  assert.equal(moveWidget(original,'progress','today'),original)
  assert.equal(moveWidget(original,'today','progress'),original)
  assert.equal(stepWidget(original,'today',-1),original)
  assert.deepEqual(stepWidget(original,'today',1).order,['upcoming','progress','today','activity','companion'])
  const hidden = { ...original, upcoming: false }
  assert.deepEqual(stepWidget(hidden,'today',1).order,['activity','progress','upcoming','today','companion'])
  assert.equal(moveWidget(hidden,'upcoming','today'),hidden)
})

test('all widget permutations keep fixed slots and visibility when moving unlocked work', () => {
  const base = defaultDashboardLayout()
  for (let mask=0;mask<(1<<base.order.length);mask++) {
    const layout = { ...base, locked: Object.fromEntries(base.order.map((id,i)=>[id,Boolean(mask&(1<<i))])) }
    for (const id of base.order) for (const target of base.order) {
      const next = moveWidget(layout,id,target,'after')
      assert.equal(new Set(next.order).size,5)
      for (const key of base.order) {
        assert.equal(next[key],layout[key])
        if (layout.locked[key]) assert.equal(next.order.indexOf(key),layout.order.indexOf(key))
      }
    }
  }
})


test('legacy ordered layouts append a hidden companion without moving existing slots or rewriting input',()=>{
  const old={layoutVersion:1,today:true,progress:true,upcoming:false,activity:true,order:['activity','today','upcoming','progress'],locked:{today:true}},before=structuredClone(old)
  const decoded=decodeDashboardLayout(old)
  assert.equal(decoded.valid,true);assert.equal(decoded.value.companion,false)
  assert.deepEqual(decoded.value.order,[...old.order,'companion'])
  assert.equal(decoded.value.locked.today,true);assert.deepEqual(old,before)
  const visible={...decoded.value,companion:true}
  assert.equal(stepWidget(visible,'companion',-1).order.at(-2),'companion')
  const locked={...visible,locked:{...visible.locked,companion:true}}
  assert.equal(stepWidget(locked,'companion',-1),locked)
})

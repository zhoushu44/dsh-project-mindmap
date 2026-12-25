import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import vm from 'node:vm';

const source = readFileSync(new URL('./autosave.js', import.meta.url), 'utf8');
const script = new vm.Script(`(() => { 'use strict';\n${source}\nreturn createAutosave; })()`, { filename: 'autosave.js' });
const text = text => Object.freeze({ kind: 'text', text });
const map = Object.freeze({ kind: 'map', tree: Object.freeze({ title: '主干', children: Object.freeze([]) }) });

// Only the debounce clock is mocked. RPC completion order is controlled separately.
function setup(t, options = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const createAutosave = script.runInNewContext({ setTimeout, clearTimeout });
  const calls = [], states = [];
  const queue = createAutosave({
    revision: 'r0', onState: state => states.push({ ...state }),
    save(value, revision) {
      const request = Promise.withResolvers();
      calls.push({ value, revision, ...request });
      return request.promise;
    },
    ...options,
  });
  t.after(queue.dispose);
  return { queue, calls, states, tick: ms => t.mock.timers.tick(ms) };
}

test('无改动不写；从最后一次输入计时 800ms，仅发送最后一份完整草稿', async t => {
  const { queue, calls, states, tick } = setup(t);
  assert.deepEqual({ ...queue.getState() }, { status: 'idle', dirty: false, revision: 'r0' });
  assert.equal(await queue.flush(), true);
  queue.change(text('旧稿'));
  tick(799);
  queue.change(map);
  tick(799);
  assert.equal(calls.length, 0);
  assert.deepEqual(states.at(-1), { status: 'pending', dirty: true, revision: 'r0' });
  tick(1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].value, map);
  assert.equal(calls[0].revision, 'r0');
  assert.deepEqual(states.at(-1), { status: 'saving', dirty: true, revision: 'r0' });
  calls[0].resolve({ revision: 'r1', backup: '原稿.bak' });
  await setImmediate();
  assert.deepEqual(states.at(-1), { status: 'saved', dirty: false, revision: 'r1', backup: '原稿.bak' });
  assert.equal(await queue.retry(), true);
  assert.equal(calls.length, 1);
});

test('自动保存串行：在途修改仍防抖，计时已到的修改在前一次成功后立即写', async t => {
  const { queue, calls, states, tick } = setup(t, { delay: 20 });
  queue.change(text('1'));
  tick(20);
  queue.change(text('2'));
  calls[0].resolve({ revision: 'r1' });
  await setImmediate();
  assert.equal(states.at(-1).status, 'pending');
  assert.equal(states.at(-1).revision, 'r1');
  tick(19);
  assert.equal(calls.length, 1);
  tick(1);
  queue.change(text('3'));
  tick(20);
  assert.equal(calls.length, 2);
  calls[1].resolve({ revision: 'r2' });
  await setImmediate();
  assert.deepEqual(calls.map(c => [c.value.text, c.revision]), [['1', 'r0'], ['2', 'r1'], ['3', 'r2']]);
  assert.ok(states.every(s => s.dirty));
  calls[2].resolve({ revision: 'r3', backup: null });
  await setImmediate();
  assert.deepEqual(states.at(-1), { status: 'saved', dirty: false, revision: 'r3', backup: null });
});

test('在途时多个 flush 一起等到全部排空，包括每一轮新增的修改', async t => {
  const { queue, calls, states, tick } = setup(t);
  queue.change(map);
  tick(800);
  queue.change(text('第二次'));
  const done = [];
  const a = queue.flush().then(ok => done.push(ok));
  const b = queue.flush().then(ok => done.push(ok));
  queue.change(text('第三次'));
  assert.equal(calls.length, 1);
  calls[0].resolve({ revision: 'r1', backup: 'b1' });
  await setImmediate();
  assert.deepEqual(done, []);
  assert.equal(calls[1].value.text, '第三次');
  assert.equal(calls[1].revision, 'r1');
  assert.equal(states.at(-1).backup, 'b1');
  queue.change(text(''));
  calls[1].resolve({ revision: 'r2' });
  await setImmediate();
  assert.deepEqual(done, []);
  assert.equal(calls[2].value.text, '');
  assert.equal(calls[2].revision, 'r2');
  assert.ok(states.every(s => s.dirty));
  calls[2].resolve({ revision: 'r3' });
  await Promise.all([a, b]);
  assert.deepEqual(done, [true, true]);
  assert.equal(queue.getState().dirty, false);
  tick(5000);
  assert.equal(calls.length, 3);
});

test('临时错误保留最新而非失败的草稿；重试用最近成功的版本', async t => {
  const { queue, calls, states, tick } = setup(t);
  queue.change(text('第一份'));
  const saving = queue.flush();
  queue.change(text('第二份'));
  calls[0].resolve({ revision: 'r1' });
  await setImmediate();
  queue.change(map);
  const alsoSaving = queue.flush();
  calls[1].reject(new Error('磁盘空间不足'));
  assert.deepEqual(await Promise.all([saving, alsoSaving]), [false, false]);
  assert.deepEqual(states.at(-1), { status: 'error', error: '磁盘空间不足', dirty: true, revision: 'r1', backup: null });
  tick(5000);
  assert.equal(calls.length, 2);
  const retry = queue.retry();
  assert.equal(calls[2].value, map);
  assert.equal(calls[2].revision, 'r1');
  calls[2].resolve({ revision: 'r2' });
  assert.equal(await retry, true);
  assert.equal(queue.getState().error, undefined);
  assert.equal(queue.getState().dirty, false);
});

test('同步抛错和缺失版本均返回 false，不丢原稿、不推进版本', async t => {
  const writes = [];
  const { queue, tick } = setup(t, { save(value, revision) {
    writes.push([value, revision]);
    if (writes.length === 1) throw new Error('RPC 暂不可用');
    return writes.length === 2 ? {} : { revision: 'r1' };
  } });
  queue.change(map);
  assert.equal(await queue.flush(), false);
  assert.equal(queue.getState().error, 'RPC 暂不可用');
  assert.equal(await queue.retry(), false);
  assert.equal(queue.getState().dirty, true);
  assert.equal(await queue.retry(), true);
  tick(5000);
  assert.deepEqual(writes, [[map, 'r0'], [map, 'r0'], [map, 'r0']]);
});

test('自动保存失败取消已有计时，新的编辑可重新启动自动保存', async t => {
  const { queue, calls, tick } = setup(t, { delay: 0 });
  queue.change(map);
  tick(0);
  queue.change(text('在途修改'));
  calls[0].reject(new Error('暂时不可写'));
  await setImmediate();
  tick(5000);
  assert.equal(calls.length, 1);
  assert.equal(queue.getState().status, 'error');
  queue.change(text('恢复编辑'));
  assert.equal(queue.getState().status, 'pending');
  tick(0);
  assert.equal(calls[1].value.text, '恢复编辑');
  assert.equal(calls[1].revision, 'r0');
  calls[1].resolve({ revision: 'r1' });
  assert.equal(await queue.flush(), true);
});

test('冲突取消待执行计时，编辑、flush、retry 均不能覆盖磁盘', async t => {
  const { queue, calls, states, tick } = setup(t);
  queue.change(text('初稿'));
  tick(800);
  queue.change(text('在途修改'));
  calls[0].reject(Object.assign(new Error('文件已被其他程序修改'), { code: 'CONFLICT' }));
  await setImmediate();
  const conflict = { status: 'conflict', dirty: true, revision: 'r0', error: '文件已被其他程序修改' };
  assert.deepEqual(states.at(-1), conflict);
  queue.change(map);
  assert.equal(await queue.retry(), false);
  assert.equal(await queue.flush(), false);
  tick(5000);
  assert.equal(calls.length, 1);
  assert.deepEqual({ ...queue.getState() }, conflict);
});

test('状态快照独立；回调内重复 flush 不会并行提交或绕过冲突保护', async t => {
  let reentrant;
  const { queue, calls } = setup(t, { onState(state) {
    if (state.status === 'saving') reentrant = queue.flush();
    state.status = 'idle';
    state.revision = '错误版本';
  } });
  queue.change(map);
  const saved = queue.flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].revision, 'r0');
  calls[0].reject(Object.assign(new Error(), { code: 'CONFLICT' }));
  assert.deepEqual(await Promise.all([saved, reentrant]), [false, false]);
  queue.getState().status = 'pending';
  assert.equal(queue.getState().status, 'conflict');
  assert.match(queue.getState().error, /冲突/);
  assert.equal(await queue.retry(), false);
  assert.equal(calls.length, 1);
});

test('dispose 取消防抖，拒绝后续写入和通知', async t => {
  const { queue, calls, states, tick } = setup(t);
  queue.change(map);
  queue.dispose();
  queue.change(text('无效'));
  assert.equal(await queue.flush(), false);
  assert.equal(await queue.retry(), false);
  tick(5000);
  assert.equal(calls.length, 0);
  assert.deepEqual(states.map(s => s.status), ['pending']);
});

for (const outcome of ['resolve', 'reject']) {
  test(`在途 dispose 不撤销已提交请求，忽略迟到的 ${outcome} 并丢弃排队操作`, async t => {
    const { queue, calls, states, tick } = setup(t);
    queue.change(map);
    const saved = queue.flush();
    queue.change(text('排队'));
    queue.dispose();
    assert.equal(await saved, false);
    calls[0][outcome](outcome === 'resolve' ? { revision: 'r1' } : new Error('网络断开'));
    await setImmediate();
    tick(5000);
    assert.equal(calls.length, 1);
    assert.deepEqual(states.map(s => s.status), ['pending', 'saving']);
    assert.equal(queue.getState().revision, 'r0');
  });
}

// One queue per open note. Each immutable draft replaces the entire previous one.
function createAutosave({ revision, save, onState, delay = 800 }) {
  let status = 'idle', error, backup;
  let draft = null, timer = null, flushing = null, disposed = false;

  function getState() {
    const state = { status, dirty: status !== 'idle' && status !== 'saved', revision };
    if (error) state.error = error;
    if (backup !== undefined) state.backup = backup;
    return state;
  }

  function report(next, message) {
    status = next;
    error = message;
    // An observer failure must not turn a committed write into a retry.
    try { onState?.(getState()); }
    catch (e) { console.error('自动保存状态回调失败', e); }
  }

  function cancelTimer() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  function change(value) {
    if (disposed) return;
    draft = value;
    if (status === 'conflict' || flushing) return;
    cancelTimer();
    timer = setTimeout(() => {
      timer = null;
      if (status !== 'saving') void drain();
    }, delay);
    if (status !== 'saving') report('pending');
  }

  function settle(ok) {
    flushing?.resolve(ok);
    flushing = null;
  }

  async function drain() {
    // Only a normal edit can restart the debounce timer. A flush skips it until clean.
    while (draft && timer === null) {
      const value = draft;
      draft = null;
      report('saving');
      if (disposed) return;
      try {
        const result = await save(value, revision);
        if (disposed) return;
        if (result?.revision == null) throw new Error('保存未返回文件版本。');
        revision = result.revision;
        backup = result.backup ?? null;
      } catch (e) {
        if (disposed) return;
        cancelTimer();
        draft ??= value; // Never replace a newer edit with the failed request.
        settle(false);
        if (e?.code === 'CONFLICT') report('conflict', e.message || '文件版本冲突，请重新读取。');
        else report('error', e?.message || '保存失败，请重试。');
        return;
      }
    }
    settle(true);
    report(draft ? 'pending' : 'saved');
  }

  function flush() {
    if (disposed || status === 'conflict') return Promise.resolve(false);
    if (flushing) return flushing.promise;
    if (!draft && status !== 'saving') return Promise.resolve(true);
    cancelTimer();
    const task = Promise.withResolvers();
    flushing = task;
    if (status !== 'saving') void drain();
    return task.promise;
  }

  function dispose() {
    disposed = true;
    cancelTimer();
    draft = null;
    settle(false);
  }

  return { change, flush, retry: flush, dispose, getState };
}

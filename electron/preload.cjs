const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('asterionDesktop', {
  getDisplayState: () => ipcRenderer.invoke('asterion:display:get'),
  quit: () => ipcRenderer.send('asterion:app:quit'),
  setDisplay: (request) => ipcRenderer.invoke('asterion:display:set', request),
  // Large saves on disk (src/application/save-storage.ts, electron/save-store.cjs).
  saveStore: {
    read: (key, writeId) => {
      const result = ipcRenderer.sendSync('asterion:save-store:read', key, writeId);
      if (result && result.ok) return result.text;
      if (result && result.missing) return null;
      throw new Error(result && result.error || 'Save store read failed.');
    },
    write: (key, writeId, text) => {
      const result = ipcRenderer.sendSync('asterion:save-store:write', key, writeId, text);
      if (!result || !result.ok) throw new Error(result && result.error || 'Save store write failed.');
    },
    // The renderer only copies the text out; the disk write runs in the main process.
    writeAsync: async (key, writeId, text) => {
      const result = await ipcRenderer.invoke('asterion:save-store:write-async', key, writeId, text);
      if (!result || !result.ok) throw new Error(result && result.error || 'Save store write failed.');
    },
    // A port to the main process's save files: the live world worker sends its save there as bytes, so the
    // window never copies 50 MB of text. One end goes to the main process, the other to the page (a window message).
    openWritePort: () => {
      const { port1, port2 } = new MessageChannel();
      ipcRenderer.postMessage('asterion:save-store:port', null, [port1]);
      window.postMessage({ asterionSavePort: true }, '*', [port2]);
    },
    // Files of campaigns no slot lists (renderer passes the listed keys).
    pruneOrphans: (keep) => {
      const result = ipcRenderer.sendSync('asterion:save-store:prune', keep);
      if (!result || !result.ok) throw new Error(result && result.error || 'Save store prune failed.');
    },
    remove: (key) => {
      const result = ipcRenderer.sendSync('asterion:save-store:remove', key);
      if (!result || !result.ok) throw new Error(result && result.error || 'Save store remove failed.');
    },
    // Only the save files; the bot journal stays.
    removeSaves: (key) => {
      const result = ipcRenderer.sendSync('asterion:save-store:remove', key, true);
      if (!result || !result.ok) throw new Error(result && result.error || 'Save store remove failed.');
    },
  },
  // Bot journal next to the save (src/ui/bot-journal-store.ts, electron/save-store.cjs).
  botJournal: {
    append: (key, lines) => ipcRenderer.invoke('asterion:bot-journal:append', key, lines),
    read: (key) => ipcRenderer.invoke('asterion:bot-journal:read', key),
    merge: (key, lines) => ipcRenderer.invoke('asterion:bot-journal:merge', key, lines),
  },
  // Series registry in the game's profile (src/application/persona-store.ts, electron/persona-file.cjs).
  personas: {
    read: () => {
      const result = ipcRenderer.sendSync('asterion:personas:read');
      if (!result || !result.ok) throw new Error(result && result.error || 'Persona registry read failed.');
      return { text: result.text, backup: result.backup };
    },
    write: (text) => {
      const result = ipcRenderer.sendSync('asterion:personas:write', text);
      if (!result || !result.ok) throw new Error(result && result.error || 'Persona registry write failed.');
    },
  },
  // Profile-global achievement chronicle, independent from campaign saves.
  achievements: {
    read: () => {
      const result = ipcRenderer.sendSync('asterion:achievements:read');
      if (!result || !result.ok) throw new Error(result && result.error || 'Achievement chronicle read failed.');
      return { text: result.text, backup: result.backup };
    },
    write: (text) => {
      const result = ipcRenderer.sendSync('asterion:achievements:write', text);
      if (!result || !result.ok) throw new Error(result && result.error || 'Achievement chronicle write failed.');
    },
    purchase: (request, earnedTotal) => {
      const result = ipcRenderer.sendSync('asterion:achievements:purchase', request, earnedTotal);
      return result || { ok: false, reason: 'error', error: 'Achievement purchase failed.' };
    },
    exportFile: () => ipcRenderer.sendSync('asterion:achievements:export'),
    importFile: () => ipcRenderer.sendSync('asterion:achievements:import'),
  },
  // Game updates (electron/updater.cjs). `install` only after the saves are flushed.
  updates: {
    get: () => ipcRenderer.invoke('asterion:update:get'),
    check: () => ipcRenderer.invoke('asterion:update:check'),
    install: () => ipcRenderer.invoke('asterion:update:install'),
    onState: (listener) => {
      if (typeof listener !== 'function') return () => undefined;
      const handler = (_event, state) => listener(state);
      ipcRenderer.on('asterion:update:state', handler);
      return () => ipcRenderer.removeListener('asterion:update:state', handler);
    },
  },
  // Cloud world (electron/cloud.cjs, src/ui/menu/cloud.ts). Network and compression run in the main process.
  cloud: {
    get: () => ipcRenderer.invoke('asterion:cloud:get'),
    set: (next) => ipcRenderer.invoke('asterion:cloud:set', next),
    server: () => ipcRenderer.invoke('asterion:cloud:server'),
    campaign: (id) => ipcRenderer.invoke('asterion:cloud:campaign', id),
    record: (id) => ipcRenderer.invoke('asterion:cloud:record', id),
    upload: (id, name, text, meta) => ipcRenderer.invoke('asterion:cloud:upload', id, name, text, meta),
    // The same upload from the save file the main process holds: no text passes through the window.
    uploadSaved: (id, name, key, writeId, options) => ipcRenderer.invoke('asterion:cloud:upload-saved', id, name, key, writeId, options),
    uploadSavedOnExit: (id, name, key, writeId, options) => ipcRenderer.sendSync('asterion:cloud:upload-saved-exit', id, name, key, writeId, options),
    // Synchronous on purpose (pagehide): the main process queues it and returns at once.
    uploadOnExit: (id, name, text, meta) => ipcRenderer.sendSync('asterion:cloud:upload-exit', id, name, text, meta),
    wait: (id) => ipcRenderer.invoke('asterion:cloud:wait', id),
    claim: (id, baseRevision) => ipcRenderer.invoke('asterion:cloud:claim', id, baseRevision),
    download: (id, snapshotId) => ipcRenderer.invoke('asterion:cloud:download', id, snapshotId),
    release: (id) => ipcRenderer.invoke('asterion:cloud:release', id),
    requestUpdate: () => ipcRenderer.invoke('asterion:cloud:update-request'),
    heartbeat: (id, clockOffsetMs) => ipcRenderer.invoke('asterion:cloud:heartbeat', id, clockOffsetMs),
    markSynced: (id, revision, digest) => ipcRenderer.invoke('asterion:cloud:mark-synced', id, revision, digest),
    preferLocal: (id) => ipcRenderer.invoke('asterion:cloud:prefer-local', id),
  },
  onDisplayState: (listener) => {
    if (typeof listener !== 'function') return () => undefined;
    const handler = (_event, state) => listener(state);
    ipcRenderer.on('asterion:display:state', handler);
    return () => ipcRenderer.removeListener('asterion:display:state', handler);
  },
});

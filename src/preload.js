import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld('electronAPI', {
    setGroupState: (group, value) =>
        ipcRenderer.invoke('setGroup', group, value),

    setMultipleGroupStates: (groupSettings) =>
        ipcRenderer.invoke('setMultipleGroup', groupSettings)
});
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("settings", {
	backup: (action, value) => ipcRenderer.invoke("settings:backup", action, value),
	schedule: changes => ipcRenderer.invoke("settings:schedule", changes),
	read: () => ipcRenderer.invoke("settings:read"),
	choose: () => ipcRenderer.invoke("settings:choose"),
	scan: folders => ipcRenderer.invoke("settings:scan", folders),
});

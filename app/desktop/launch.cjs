const { app, BrowserWindow, dialog } = require('electron');
const { createDesktop } = require('./main.cjs');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setAppUserModelId('com.oscard0823.auralis-nms');
  app.on('window-all-closed', () => app.quit());
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  createDesktop().catch((error) => {
    dialog.showErrorBox('Auralis NMS', error.message);
    app.quit();
  });
}

const { app, dialog } = require('electron');
const { createDesktop } = require('./main.cjs');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setAppUserModelId('com.oscard0823.auralis-nms');
  let win;
  app.on('window-all-closed', () => app.quit());
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  createDesktop().then((owner) => { win = owner; }).catch((error) => {
    dialog.showErrorBox('Auralis NMS', error.message);
    app.quit();
  });
}

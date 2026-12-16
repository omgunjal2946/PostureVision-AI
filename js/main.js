import { createApp } from './app.js';
import { initAdvanced } from './advanced.js';
import { initWorkspace } from './workspace.js';
const startup = document.getElementById('startup-status');
try {
  const app = createApp();
  window.postureVision = app;
  // Core UI first. Loading Three.js is optional and must never gate navigation.
  const initialization = app.init();
  const workspace=initWorkspace(app);
  initAdvanced(app,workspace);
  startup.textContent = 'Workspace ready';
  startup.dataset.state = 'ready';
  initialization.catch(error => {
    console.error('Initialization failed:', error);
    startup.textContent = 'Some monitoring features failed: ' + (error.message || error);
    startup.dataset.state = 'error';
  });
} catch (error) {
  console.error('PostureVision startup failed:', error);
  startup.textContent = 'Startup failed: ' + (error.message || error) + '. Reload or see the browser console.';
  startup.dataset.state = 'error';
}

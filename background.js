// Track active tab and time spent on each domain
let activeTab = null;
let startTime = null;
let isWindowFocused = true;
let isUserActive = true;
let trackingData = {};
const MINUTE_MS = 60 * 1000;
const IDLE_THRESHOLD = 60; // 1 minute of inactivity

// Load saved data from storage
async function loadTrackingData() {
  try {
    const data = await chrome.storage.local.get('trackingData');
    console.log('Loaded data:', data);
    if (data.trackingData) {
      trackingData = data.trackingData;
    } else {
      // Initialize empty tracking data if none exists
      trackingData = {};
      const today = new Date().toISOString().split('T')[0];
      trackingData[today] = {};
    }
  } catch (error) {
    console.error('Error loading tracking data:', error);
    trackingData = {};
  }
}

// Initialize tracking
async function initTracking() {
  try {
    await loadTrackingData();
    
    // Get active tab when extension starts
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (tabs[0] && tabs[0].url) {
      activeTab = tabs[0];
      startTime = Date.now();
      console.log('Tracking started for:', activeTab.url);
    }
    
    // Set up periodic save to prevent data loss
    setInterval(saveTrackingData, 5 * MINUTE_MS);
    
    // Initial save to ensure we have a data structure
    await saveTrackingData();
  } catch (error) {
    console.error('Error in initTracking:', error);
  }
}

// Save tracking data to storage
async function saveTrackingData() {
  try {
    if (Object.keys(trackingData).length > 0) {
      await chrome.storage.local.set({ trackingData });
      console.log('Data saved:', trackingData);
    }
  } catch (error) {
    console.error('Error saving tracking data:', error);
  }
}

// Update tracking when tab is activated
chrome.tabs.onActivated.addListener(handleTabActivated);

// Update tracking when tab is updated
chrome.tabs.onUpdated.addListener(handleTabUpdated);

// Handle window focus changes
chrome.windows.onFocusChanged.addListener(handleWindowFocusChanged);

// Handle user idle state
chrome.idle.onStateChanged.addListener(handleIdleStateChanged);

// Handle messages from popup
chrome.runtime.onMessage.addListener(handleMessage);

// Handle tab activation
async function handleTabActivated(activeInfo) {
  try {
    await updateActiveTab(activeInfo.tabId);
  } catch (error) {
    console.error('Error in handleTabActivated:', error);
  }
}

// Handle tab updates
async function handleTabUpdated(tabId, changeInfo, tab) {
  if (changeInfo.status === 'complete' && tab.active) {
    await updateActiveTab(tabId);
  }
}

// Handle window focus changes
async function handleWindowFocusChanged(windowId) {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    // No window is focused (e.g., user switched to another app)
    isWindowFocused = false;
    await saveCurrentActivity();
  } else {
    // A window is focused
    isWindowFocused = true;
    
    // Get the active tab in the focused window
    const tabs = await chrome.tabs.query({ active: true, windowId: windowId });
    if (tabs[0]) {
      await updateActiveTab(tabs[0].id);
    }
  }
}

// Handle user idle state
async function handleIdleStateChanged(newState) {
  const wasActive = isUserActive;
  isUserActive = newState !== 'idle' && newState !== 'locked';
  
  if (wasActive && !isUserActive) {
    // User became idle
    await saveCurrentActivity();
  } else if (!wasActive && isUserActive) {
    // User became active
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (tabs[0]) {
      await updateActiveTab(tabs[0].id);
    }
  }
}

// Update active tab and track time
async function updateActiveTab(tabId) {
  if (!isWindowFocused || !isUserActive) return;
  
  try {
    // Save time spent on previous tab if there was one
    if (activeTab && startTime) {
      await saveCurrentActivity();
    }
    
    // Set new active tab
    const tab = await chrome.tabs.get(tabId);
    if (!tab.url) return; // Skip if no URL (e.g., new tab page)
    
    // Check if URL is valid for tracking
    const domain = getDomain(tab.url);
    if (!domain) return;
    
    console.log('Tab updated to:', tab.url);
    activeTab = tab;
    startTime = Date.now();
  } catch (error) {
    console.error('Error updating active tab:', error);
  }
}

// Save current activity before switching tabs/windows
async function saveCurrentActivity() {
  if (!activeTab || !startTime) return;
  
  const domain = getDomain(activeTab.url);
  if (!domain) return;
  
  const timeSpent = Date.now() - startTime;
  if (timeSpent < 1000) return; // Ignore very short activities
  
  await updateTrackingData(domain, timeSpent);
}

// Get domain from URL
function getDomain(url) {
  try {
    const urlObj = new URL(url);
    // Skip chrome://, about:, and other non-http(s) URLs
    if (!['http:', 'https:'].includes(urlObj.protocol)) return null;
    return urlObj.hostname.replace('www.', '');
  } catch (e) {
    return null;
  }
}

// Update tracking data
async function updateTrackingData(domain, timeSpent) {
  const today = new Date().toISOString().split('T')[0];
  
  if (!trackingData[today]) {
    trackingData[today] = {};
  }
  
  if (!trackingData[today][domain]) {
    trackingData[today][domain] = 0;
  }
  
  trackingData[today][domain] += timeSpent;
  
  // Notify popup to update
  try {
    await chrome.runtime.sendMessage({ type: 'dataUpdated' });
  } catch (error) {
    // Popup might be closed, which is fine
  }
}

// Handle messages from popup
function handleMessage(request, sender, sendResponse) {
  if (request.type === 'getTrackingData') {
    sendResponse({ trackingData });
  }
  return true; // Keep the message channel open for async response
}

// Initialize tracking when extension starts
initTracking().catch(console.error);

// Save data when extension is unloaded or updated
chrome.runtime.onSuspend.addListener(saveTrackingData);
chrome.runtime.onSuspendCanceled.addListener(initTracking);

// ===============================
// DOM Elements
// ===============================
const activityList = document.getElementById('activity-list');
const totalTimeElement = document.getElementById('total-time');
const donutChart = document.getElementById('donut-chart');
const legend = document.getElementById('legend');
const sortSelect = document.getElementById('sort-by');
const periodTabs = document.querySelectorAll('.period-tab');
const searchInput = document.getElementById('search-input');
const themeToggle = document.getElementById('theme-toggle');
const settingsButton = document.getElementById('settings-button');
const settingsModal = document.getElementById('settings-modal');
const closeButton = document.querySelector('.close-button');
const themeOptions = document.querySelectorAll('.theme-option');
const clearDataButton = document.getElementById('clear-data');
const exportDataButton = document.getElementById('export-data');
const lastUpdatedElement = document.querySelector('.last-updated');

// ===============================
// Global Variables
// ===============================
let activityData = [];
let filteredActivityData = [];
let currentPeriod = 'today';
let currentTheme = 'light';
const colors = [
  '#4F46E5', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6',
  '#EC4899', '#3B82F6', '#06B6D4', '#14B8A6', '#F97316'
];

// ===============================
// Theme Management
// ===============================
function setTheme(theme) {
  currentTheme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('theme', theme);
  updateThemeToggleIcon();
}

function updateThemeToggleIcon() {
  const icon = themeToggle.querySelector('i');
  if (currentTheme === 'dark') {
    icon.classList.remove('fa-moon');
    icon.classList.add('fa-sun');
  } else {
    icon.classList.remove('fa-sun');
    icon.classList.add('fa-moon');
  }
}

function toggleTheme() {
  const newTheme = currentTheme === 'light' ? 'dark' : 'light';
  setTheme(newTheme);
}

// Initialize theme from storage or system preference
function initTheme() {
  const savedTheme = localStorage.getItem('theme');
  const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const defaultTheme = systemPrefersDark ? 'dark' : 'light';
  setTheme(savedTheme || defaultTheme);
}

// ===============================
// Data Processing
// ===============================
function processTimeSpent(ms) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m`;
  } else if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  } else {
    return `${seconds}s`;
  }
}

function getDomainFromUrl(url) {
  try {
    const domain = new URL(url).hostname.replace('www.', '');
    return domain;
  } catch (e) {
    return '';
  }
}

// ===============================
// Data Fetching
// ===============================
function fetchTrackingData() {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ type: 'getTrackingData' }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('Error fetching tracking data:', chrome.runtime.lastError);
          resolve({});
          return;
        }
        // Ensure we always return a valid object
        const data = response?.trackingData || {};
        console.log('Fetched tracking data:', data);
        resolve(data);
      });
    } catch (error) {
      console.error('Error in fetchTrackingData:', error);
      resolve({});
    }
  });
}

// Process tracking data into activity data
async function processTrackingData() {
  try {
    const trackingData = await fetchTrackingData();
    console.log('Processing tracking data:', trackingData);
    
    const now = new Date();
    const today = now.toISOString().split('T')[0];
    
    // Update last updated time
    if (lastUpdatedElement) {
      lastUpdatedElement.innerHTML = `<i class="fas fa-sync-alt"></i> Updated ${formatTimeAgo(now)}`;
    }
    
    // Filter data based on selected period
    let filteredData = {};
    const currentData = trackingData[today] || {};
    
    if (currentPeriod === 'today') {
      filteredData = currentData;
    } else if (currentPeriod === 'yesterday') {
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toISOString().split('T')[0];
      filteredData = trackingData[yesterdayStr] || {};
    } else if (currentPeriod === 'week') {
      const oneWeekAgo = new Date(now);
      oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
      
      Object.entries(trackingData).forEach(([date, domains]) => {
        const entryDate = new Date(date);
        if (entryDate >= oneWeekAgo) {
          Object.entries(domains).forEach(([domain, timeSpent]) => {
            filteredData[domain] = (filteredData[domain] || 0) + timeSpent;
          });
        }
      });
    }
    
    // Process into activity data
    activityData = Object.entries(filteredData)
      .map(([domain, timeSpent], index) => {
        const timeInMs = typeof timeSpent === 'number' ? timeSpent : 0;
        return {
          domain,
          timeSpent: timeInMs,
          formattedTime: processTimeSpent(timeInMs),
          color: colors[index % colors.length],
          favicon: `https://www.google.com/s2/favicons?domain=${domain}`
        };
      })
      .filter(item => item.timeSpent > 0)
      .sort((a, b) => b.timeSpent - a.timeSpent); // Sort by time spent (descending)
    
    // Apply search filter if any
    filterActivityData();
    updateUI();
  } catch (error) {
    console.error('Error processing tracking data:', error);
  }
}

function formatTimeAgo(date) {
  const now = new Date();
  const seconds = Math.floor((now - date) / 1000);
  
  let interval = Math.floor(seconds / 31536000);
  if (interval >= 1) return `${interval} year${interval === 1 ? '' : 's'} ago`;
  
  interval = Math.floor(seconds / 2592000);
  if (interval >= 1) return `${interval} month${interval === 1 ? '' : 's'} ago`;
  
  interval = Math.floor(seconds / 86400);
  if (interval >= 1) return `${interval} day${interval === 1 ? '' : 's'} ago`;
  
  interval = Math.floor(seconds / 3600);
  if (interval >= 1) return `${interval} hour${interval === 1 ? '' : 's'} ago`;
  
  interval = Math.floor(seconds / 60);
  if (interval >= 1) return `${interval} minute${interval === 1 ? '' : 's'} ago`;
  
  return 'just now';
}

// Filter activity data based on search input
function filterActivityData() {
  const searchTerm = searchInput.value.toLowerCase();
  
  if (!searchTerm) {
    filteredActivityData = [...activityData];
  } else {
    filteredActivityData = activityData.filter(item => 
      item.domain.toLowerCase().includes(searchTerm)
    );
  }
  
  // Apply sorting
  sortActivityData();
}

// Sort activity data based on selected option
function sortActivityData() {
  const sortBy = sortSelect.value;
  
  filteredActivityData.sort((a, b) => {
    if (sortBy === 'time') {
      return b.timeSpent - a.timeSpent;
    } else {
      return a.domain.localeCompare(b.domain);
    }
  });
}

// Listen for data updates from background
chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'dataUpdated') {
    processTrackingData();
  }
  return true;
});

// ===============================
// Utilities
// ===============================
function formatTime(seconds) {
  if (typeof seconds !== 'number' || isNaN(seconds) || seconds < 0) {
    return '0s';
  }
  
  // Convert to seconds
  const totalSeconds = Math.floor(seconds / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.floor(totalSeconds % 60);
  
  if (h > 0) {
    return `${h}h ${m}m`;
  } else if (m > 0) {
    return `${m}m ${s}s`;
  } else {
    return `${s}s`;
  }
}

function getTotalTime() {
    return activityData.reduce((total, activity) => total + activity.timeSpent, 0);
}

// ===============================
// Donut Chart (CSS)
// ===============================
function renderDonutChart() {
    const totalTime = getTotalTime();
    if (totalTime === 0) {
        donutChart.innerHTML = '<div class="no-data">No data available</div>';
        return;
    }

    let offset = 0;
    const segments = activityData
        .sort((a, b) => b.timeSpent - a.timeSpent)
        .slice(0, 5) // Limit to top 5 for better visualization
        .map((activity) => {
            const percentage = (activity.timeSpent / totalTime) * 100;
            const segment = `
                <div class="segment" style="--offset: ${offset}%; --value: ${percentage}%; --bg: ${activity.color}">
                    <div class="segment-fill"></div>
                </div>`;
            offset += percentage;
            return segment;
        });

    donutChart.innerHTML = segments.join('');
}

// ===============================
// Legend
// ===============================
function renderLegend() {
    const totalTime = getTotalTime();
    if (totalTime === 0) {
        legend.innerHTML = '';
        return;
    }

    const sortedData = [...activityData].sort((a, b) => b.timeSpent - a.timeSpent);
    const legendItems = sortedData.map(activity => {
        const percentage = ((activity.timeSpent / totalTime) * 100).toFixed(1);
        return `
            <div class="legend-item">
                <span class="legend-color" style="background-color: ${activity.color}"></span>
                <span class="legend-label">${activity.domain}</span>
                <span class="legend-percentage">${percentage}%</span>
            </div>`;
    });

    legend.innerHTML = legendItems.join('');
}

// ===============================
// Activity List
// ===============================
function renderActivityList(sortBy = "time") {
    const sortedData = [...activityData].sort((a, b) => {
        if (sortBy === "time") return b.timeSpent - a.timeSpent;
        if (sortBy === "alphabetical") return a.domain.localeCompare(b.domain);
        return 0;
    });

    const totalTime = getTotalTime();
    const listItems = sortedData.map(activity => {
        const percentage = totalTime > 0 ? ((activity.timeSpent / totalTime) * 100).toFixed(1) : 0;
        return `
            <div class="activity-item">
                <div class="activity-info">
                    <img src="${activity.favicon}" alt="${activity.domain}" class="favicon">
                    <span class="domain">${activity.domain}</span>
                </div>
                <div class="activity-stats">
                    <div class="time-spent">${formatTime(activity.timeSpent * 60)}</div>
                    <div class="progress-bar">
                        <div class="progress" style="width: ${percentage}%; background-color: ${activity.color}"></div>
                    </div>
                    <div class="percentage">${percentage}%</div>
                </div>
            </div>`;
    });

    activityList.innerHTML = listItems.join('');
}

// ===============================
// Tabs
// ===============================
function setupTabs() {
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            // Remove active class from all tabs
            tabs.forEach(t => t.classList.remove('active'));
            // Add active class to clicked tab
            tab.classList.add('active');
            // Update content based on tab
            const tabId = tab.getAttribute('data-tab');
            document.querySelector('.tab-content').setAttribute('data-active-tab', tabId);
        });
    });
}

// ===============================
// Update UI
// ===============================
function updateUI() {
  try {
    console.log('Updating UI with data:', activityData);
    
    // Make sure elements exist before trying to update them
    if (!activityList || !totalTimeElement || !donutChart) {
      console.error('Required DOM elements not found');
      return;
    }
    
    renderActivityList(sortSelect ? sortSelect.value : 'time');
    renderDonutChart();
    renderLegend();
    
    // Update total time
    const totalMs = getTotalTime();
    if (totalTimeElement) {
      totalTimeElement.textContent = processTimeSpent(totalMs);
    }
    
    // Update chart center text if elements exist
    const chartValue = document.querySelector('.chart-value');
    const chartLabel = document.querySelector('.chart-label');
    
    if (activityData.length > 0 && chartValue && chartLabel) {
      const topSite = activityData[0];
      const percentage = totalMs > 0 ? Math.round((topSite.timeSpent / totalMs) * 100) : 0;
      chartValue.textContent = `${percentage}%`;
      chartLabel.textContent = topSite.domain.length > 15 ? 
        topSite.domain.substring(0, 12) + '...' : topSite.domain;
    } else if (chartValue && chartLabel) {
      chartValue.textContent = '0%';
      chartLabel.textContent = 'No data';
    }
  } catch (error) {
    console.error('Error updating UI:', error);
  }
}

// ===============================
// Event Listeners
// ===============================
if (sortSelect) {
    sortSelect.addEventListener('change', (e) => {
        renderActivityList(e.target.value);
    });
}

// ===============================
// Initialize
// ===============================
document.addEventListener('DOMContentLoaded', () => {
    // Initialize theme
    initTheme();
    
    // Set up event listeners
    setupTabs();
    setupEventListeners();
    
    // Initial data load
    processTrackingData().catch(console.error);
    
    // Update data every minute
    setInterval(() => {
        processTrackingData().catch(console.error);
    }, 60000);
});

// Set up all event listeners
function setupEventListeners() {
    // Theme toggle
    if (themeToggle) {
        themeToggle.addEventListener('click', toggleTheme);
    }
    
    // Search input
    if (searchInput) {
        searchInput.addEventListener('input', () => {
            filterActivityData();
            updateUI();
        });
    }
    
    // Sort select
    if (sortSelect) {
        sortSelect.addEventListener('change', () => {
            sortActivityData();
            updateUI();
        });
    }
    
    // Period tabs
    periodTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            periodTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentPeriod = tab.dataset.period;
            processTrackingData().catch(console.error);
        });
    });
    
    // Settings modal
    if (settingsButton && settingsModal && closeButton) {
        settingsButton.addEventListener('click', () => {
            settingsModal.style.display = 'flex';
        });
        
        closeButton.addEventListener('click', () => {
            settingsModal.style.display = 'none';
        });
        
        window.addEventListener('click', (e) => {
            if (e.target === settingsModal) {
                settingsModal.style.display = 'none';
            }
        });
    }
    
    // Theme options
    themeOptions.forEach(option => {
        option.addEventListener('click', () => {
            const theme = option.dataset.theme;
            setTheme(theme);
        });
    });
    
    // Clear data button
    if (clearDataButton) {
        clearDataButton.addEventListener('click', async () => {
            if (confirm('Are you sure you want to clear all tracking data? This cannot be undone.')) {
                await chrome.storage.local.remove('trackingData');
                await processTrackingData();
            }
        });
    }
    
    // Export data button
    if (exportDataButton) {
        exportDataButton.addEventListener('click', async () => {
            const data = await fetchTrackingData();
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `time-tracker-data-${new Date().toISOString().split('T')[0]}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        });
    }
}

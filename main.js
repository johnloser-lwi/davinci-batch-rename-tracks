// NOTE: Follow the security guide while implementing plugin app https://www.electronjs.org/docs/tutorial/security
const {app, BrowserWindow, ipcMain, shell, Menu} = require('electron')
const path = require('path');
const fs = require('fs');

// Must match the <Id> in manifest.xml.
const PLUGIN_ID = 'com.johnyang.batch_rename_tracks'

// Load the platform-specific Resolve native module. On macOS, install.sh copies
// the universal (Intel + Apple Silicon) binary that ships with DaVinci Resolve.
function loadWorkflowIntegration() {
    const candidates = process.platform === 'darwin'
        ? ['WorkflowIntegration_Mac.node', 'WorkflowIntegration.node']
        : ['WorkflowIntegration_Win.node', 'WorkflowIntegration.node'];

    for (const name of candidates) {
        const modulePath = path.join(__dirname, name);
        if (fs.existsSync(modulePath)) {
            return require(modulePath);
        }
    }

    throw new Error(`WorkflowIntegration module not found. Expected one of: ${candidates.join(', ')}`);
}

const WorkflowIntegration = loadWorkflowIntegration();

// Cached objects
let resolveObj = null;
let projectManagerObj = null;

// Initialize Resolve interface and returns Resolve object.
async function initResolveInterface() {
    // Initialize resolve interface
    const isSuccess = await WorkflowIntegration.Initialize(PLUGIN_ID);
    if (!isSuccess) {
        throw new Error('Error: Failed to initialize Resolve interface!');
        return null;
    }

    // Get resolve interface object
    resolveInterfacObj = await WorkflowIntegration.GetResolve();
    if (!resolveInterfacObj) {
        throw new Error('Error: Failed to get Resolve object!');
        return null;
    }

    return resolveInterfacObj
}

// Cleanup Resolve interface.
function cleanup() {
    // Don't throw here: this runs while the window is closing, and an exception
    // would stop app.quit() and leave the plugin process hanging.
    const isSuccess = WorkflowIntegration.CleanUp();
    if (!isSuccess) {
        console.error('Error: Failed to cleanup Resolve interface!');
    }

    resolveObj = null;
    projectManagerObj = null;
}

// Gets Resolve object.
async function getResolve() {
    if (!resolveObj) {
        resolveObj = await initResolveInterface();
    }

    return resolveObj;
}

// Gets project manager object.
async function getProjectManager() {
    if (!projectManagerObj) {
        resolve = await getResolve();
        if (resolve) {
            projectManagerObj = await resolve.GetProjectManager();
            if (!projectManagerObj) {
                throw new Error('Error: Failed to get ProjectManager object!');
            }
        }
    }

    return projectManagerObj;
}

// Gets current project object.
async function getCurrentProject() {
    curProjManager = await getProjectManager();
    if (curProjManager) {
        currentProject = await curProjManager.GetCurrentProject();
        if (!currentProject) {
            throw new Error('Error: Failed to get current project object!');
        }

        return currentProject;
    }

    return null;
}

// Gets media pool object.
async function getMediaPool() {
    currentProject = await getCurrentProject();
    if (currentProject) {
        mediaPool = await currentProject.GetMediaPool();
        if (!mediaPool) {
            throw new Error('Error: Failed to get MediaPool object!');
        }

        return mediaPool;
    }

    return null;
}

// Gets the current timeline object
async function getCurrentTimeline() {
    currentProject = await getCurrentProject();
    if (currentProject) {
        timeline = await currentProject.GetCurrentTimeline();
        if (!timeline) {
            throw new Error('Error: Failed to get Current Timeline object!')
        }

        return timeline;
    }

    return null;
}

// Gets the current timeline track count
async function getTrackCount(event, trackType) {
    if (typeof trackType !== "string" && trackType) {
        throw new Error("Track Type must be a string!")
        return null;
    } else if (!trackType) {
        throw new Error("Track Type must be provided!")
        return null;
    }
    timeline = await getCurrentTimeline()
    if (timeline) {
        return await timeline.GetTrackCount(trackType);
    }

    return null;
}

async function setTrackName(event, trackType, index, name) {
    if (typeof trackType !== "string" && trackType) {
        throw new Error("Track Type must be a string!")
        return null;
    } else if (!trackType) {
        throw new Error("Track Type must be provided!")
        return null;
    }

    if (typeof index !== "number" && index) {
        throw new Error("Track Index must be a number!")
        return null;
    } else if (!index) {
        throw new Error("Track Index must be provided!")
        return null;
    }

    if (typeof name !== "string" && name) {
        throw new Error("Track name must be a string!")
        return null;
    } else if (!name) {
        throw new Error("Track name must be provided!")
        return null;
    }

    timeline = await getCurrentTimeline();
    if (timeline) {
        return await timeline.SetTrackName(trackType, Number(index), name);
    }

    return null;
}

// Gets the tracks that hold the clips currently selected on the timeline,
// as [{ type, index }] sorted video > audio > subtitle, then by index.
async function getSelectedTracks() {
    const timeline = await getCurrentTimeline();
    if (!timeline) {
        return [];
    }

    if (typeof timeline.GetSelectedClips !== 'function') {
        throw new Error('Renaming by selection needs DaVinci Resolve 21.0.4 or later.');
    }

    let items = await timeline.GetSelectedClips();
    if (!items) {
        return [];
    }
    if (!Array.isArray(items)) {
        items = Object.values(items);
    }

    const tracks = new Map();
    for (const item of items) {
        const typeAndIndex = await item.GetTrackTypeAndIndex();
        if (!typeAndIndex) continue;

        const [type, index] = Array.isArray(typeAndIndex) ? typeAndIndex : Object.values(typeAndIndex);
        if (!type || !index) continue;

        tracks.set(`${type}:${index}`, { type: String(type), index: Number(index) });
    }

    const typeOrder = { video: 0, audio: 1, subtitle: 2 };
    return [...tracks.values()].sort((a, b) =>
        (typeOrder[a.type] ?? 3) - (typeOrder[b.type] ?? 3) || a.index - b.index);
}

// Gets every track of the given type on the current timeline as [{ index, name }].
async function getTrackNames(event, trackType) {
    if (typeof trackType !== 'string' || !trackType) {
        throw new Error('Track Type must be a string!');
    }

    const timeline = await getCurrentTimeline();
    if (!timeline) {
        return [];
    }

    const count = await timeline.GetTrackCount(trackType);
    const tracks = [];
    for (let index = 1; index <= count; index++) {
        tracks.push({ index, name: await timeline.GetTrackName(trackType, index) });
    }
    return tracks;
}

// Register resolve event handler functions.
function registerResolveEventHandlers() {
    // Resolve
    ipcMain.handle('resolve:trackCount', getTrackCount);
    ipcMain.handle('resolve:setTrackName', setTrackName);
    ipcMain.handle('resolve:selectedTracks', getSelectedTracks);
    ipcMain.handle('resolve:trackNames', getTrackNames);
}

const createWindow = () => {
    const win = new BrowserWindow ({
        height: 760,
        width: 680,
        minHeight: 480,
        minWidth: 480,
        resizable: true,
        useContentSize: true,
        show: false,
        icon: path.join(__dirname, 'img/logo.png'),
        webPreferences: {
            preload: path.join(__dirname, 'preload.js')
        }
    });

    // Show the main window once the content is ready and close the loading window
    win.once('ready-to-show', () => {
        win.show()
    })

    win.webContents.setWindowOpenHandler(({ url }) => {
        shell.openExternal(url);
        return { action: 'deny' };
      });
    
    // Hide the menu bar (enable below code to hide menu bar)
    //win.setMenu(null);

    win.on('close', function(e) {
        cleanup();
        app.quit();
    });

    // Load index.html on the window.
    win.loadFile('index.html');

    // Open the DevTools (enable below code to show DevTools)
    //win.webContents.openDevTools();
};

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
    registerResolveEventHandlers();
    createWindow();
});

// Quit when all windows are closed.
app.on('window-all-closed', function () {
    // On macOS it is common for applications and their menu bar
    // to stay active until the user quits explicitly with Cmd + Q
    if (process.platform !== 'darwin') {
        cleanup();
        app.quit();
    }
});

app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
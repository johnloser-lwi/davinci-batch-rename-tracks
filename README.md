# Batch Rename Tracks for Davinci Resolve
This script allows you to batch rename audio tracks in a Davinci Resolve project. It uses the `davinci-resolve-api` to interact with the project and perform the renaming operation.
## Usage
- **Picked tracks** (default): choose a track type, tick the tracks to rename in the list (shift-click ticks a run of tracks), type a name and click **Rename**. The list refreshes when you come back to the window; use **Refresh** if it doesn't. Resolve's scripting API can't read which tracks are selected in Resolve itself, so you pick them here.
- **Tracks of selected clips**: select one or more clips on the timeline, type a name and click **Rename**. Every track holding a selected clip is renamed. Needs DaVinci Resolve 21.0.4 or later.
- **Track range**: pick a track type and a start/end index to rename a range of tracks.

Turn on **Add Increment Number** to number the tracks (`01`, `02`, …) before or after the name. In selection mode, tracks are numbered video first, then audio, then subtitle, from the lowest index up.

## Requirements
- DaVinci Resolve **Studio** (Workflow Integration plugins aren't available in the free version)
- Windows or macOS (Intel or Apple Silicon)

## Setup

### macOS
1. Open Terminal in this folder and run:
   ```bash
   ./install.sh
   ```
   This copies the plugin to `/Library/Application Support/Blackmagic Design/DaVinci Resolve/Workflow Integration Plugins/john_batch_rename_tracks`, along with the macOS `WorkflowIntegration.node` module that ships with Resolve. It asks for your password only if that folder isn't writable.
2. Restart DaVinci Resolve.
3. Open **Workspace > Workflow Integrations > Batch Rename Tracks**.

To remove it, run `./install.sh --uninstall`.

### Windows
1. Run `deploy.bat`, or copy the folder to `C:\ProgramData\Blackmagic Design\DaVinci Resolve\Support\Workflow Integration Plugins`
2. Open Davinci Resolve and go to the "Workspace" menu.
3. Select "Workflow Integrations" and you will see the plugin.
4. Enjoy!

## Video Demenstration
[Watch the video here](https://youtu.be/jHs9MttBH8A?si=N6o3K76pKMwYKMl7)
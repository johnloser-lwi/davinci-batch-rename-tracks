#!/usr/bin/env bash
#
# Install "Batch Rename Tracks" as a DaVinci Resolve Workflow Integration plugin on macOS.
#
# Usage:
#   ./install.sh              Install (or update) the plugin
#   ./install.sh --uninstall  Remove the plugin
#
set -euo pipefail

PLUGIN_DIR_NAME="john_batch_rename_tracks"
RESOLVE_SUPPORT="/Library/Application Support/Blackmagic Design/DaVinci Resolve"
PLUGINS_ROOT="$RESOLVE_SUPPORT/Workflow Integration Plugins"
TARGET_DIR="$PLUGINS_ROOT/$PLUGIN_DIR_NAME"
SDK_EXAMPLES="$RESOLVE_SUPPORT/Developer/Workflow Integrations/Examples"

SOURCE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Files and folders the plugin needs at runtime.
PLUGIN_FILES=(manifest.xml package.json main.js preload.js renderer.js index.html css js)

info()  { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn()  { printf '\033[1;33mWarning:\033[0m %s\n' "$*" >&2; }
fail()  { printf '\033[1;31mError:\033[0m %s\n' "$*" >&2; exit 1; }

if [[ "$(uname -s)" != "Darwin" ]]; then
    fail "This script is for macOS. On Windows, run deploy.bat instead."
fi

# Use sudo only if the plugins folder isn't writable by the current user.
SUDO=""
ensure_writable() {
    local dir="$1"
    while [[ ! -d "$dir" ]]; do dir="$(dirname "$dir")"; done
    if [[ ! -w "$dir" ]]; then
        info "Administrator access is needed to write to: $dir"
        SUDO="sudo"
        sudo -v || fail "Could not get administrator access."
    fi
}

if [[ "${1:-}" == "--uninstall" ]]; then
    if [[ ! -d "$TARGET_DIR" ]]; then
        info "Nothing to remove: $TARGET_DIR does not exist."
        exit 0
    fi
    ensure_writable "$PLUGINS_ROOT"
    $SUDO rm -rf "$TARGET_DIR"
    info "Removed $TARGET_DIR"
    info "Restart DaVinci Resolve to update the Workflow Integrations menu."
    exit 0
elif [[ -n "${1:-}" ]]; then
    fail "Unknown option: $1 (use --uninstall to remove the plugin)"
fi

# --- Checks -----------------------------------------------------------------

if [[ ! -d "$RESOLVE_SUPPORT" ]]; then
    fail "DaVinci Resolve doesn't appear to be installed (missing \"$RESOLVE_SUPPORT\")."
fi

for f in "${PLUGIN_FILES[@]}"; do
    [[ -e "$SOURCE_DIR/$f" ]] || fail "Missing \"$f\" in $SOURCE_DIR. Run this script from the plugin folder."
done

# Find the macOS WorkflowIntegration native module. Resolve ships a universal
# (Intel + Apple Silicon) build with its developer samples; prefer that so the
# module always matches the installed Resolve version.
NATIVE_MODULE=""
for candidate in \
    "$SDK_EXAMPLES/SamplePlugin/WorkflowIntegration.node" \
    "$SDK_EXAMPLES/SamplePromisePlugin/WorkflowIntegration.node" \
    "$SDK_EXAMPLES/CompatibleSamplePlugin/WorkflowIntegration.node" \
    "$SOURCE_DIR/WorkflowIntegration_Mac.node"; do
    if [[ -f "$candidate" ]]; then
        NATIVE_MODULE="$candidate"
        break
    fi
done
[[ -n "$NATIVE_MODULE" ]] || fail "Could not find WorkflowIntegration.node for macOS.
       It normally ships with DaVinci Resolve Studio in:
       $SDK_EXAMPLES/SamplePlugin/
       Reinstall Resolve Studio, or copy that file here as WorkflowIntegration_Mac.node."

if ! file "$NATIVE_MODULE" | grep -q "Mach-O"; then
    fail "$NATIVE_MODULE is not a macOS binary."
fi

if pgrep -xq "Resolve"; then
    warn "DaVinci Resolve is running. Restart it after installing to load the plugin."
fi

# --- Install ----------------------------------------------------------------

ensure_writable "$PLUGINS_ROOT"

info "Installing to: $TARGET_DIR"
# Replace any previous install so removed files don't linger.
$SUDO rm -rf "$TARGET_DIR"
$SUDO mkdir -p "$TARGET_DIR"

for f in "${PLUGIN_FILES[@]}"; do
    $SUDO cp -R "$SOURCE_DIR/$f" "$TARGET_DIR/"
done
[[ -d "$SOURCE_DIR/img" ]] && $SUDO cp -R "$SOURCE_DIR/img" "$TARGET_DIR/"

info "Using native module: $NATIVE_MODULE"
$SUDO cp "$NATIVE_MODULE" "$TARGET_DIR/WorkflowIntegration_Mac.node"

# Strip macOS metadata that can block loading files downloaded from the web.
$SUDO xattr -cr "$TARGET_DIR" 2>/dev/null || true
$SUDO find "$TARGET_DIR" -name '.DS_Store' -delete

# Make the files readable by everyone (Resolve may run as a different user).
$SUDO chmod -R a+rX "$TARGET_DIR"

info "Installed Batch Rename Tracks."
echo
echo "Next steps:"
echo "  1. Restart DaVinci Resolve Studio."
echo "  2. Open Workspace > Workflow Integrations > Batch Rename Tracks."

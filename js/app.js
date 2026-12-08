const target = document.querySelector("#target");
const trackType = document.querySelector("#track-type");
const startIndex = document.querySelector("#start-index");
const endIndex = document.querySelector("#end-index");
const trackName = document.querySelector("#name");
const incrementNumber = document.querySelector("#increment-number");
const numberPosition = document.querySelector("#number-position");
const btn = document.querySelector("#rename");
const warning = document.querySelector(".warning");
const status = document.querySelector(".status");
const trackList = document.querySelector("#track-list");

const incrementNumberOptions = document.querySelector(".increment-number-options");
const modeElements = document.querySelectorAll("[data-modes]");

const TRACK_LABELS = { video: "V", audio: "A", subtitle: "S" };
const trackLabel = (type, index) => `${TRACK_LABELS[type] || type}${index}`;

const setStatus = (message, isError = false) => {
    status.textContent = message;
    status.classList.toggle("error", isError);
};

// Electron wraps errors from the main process as
// "Error invoking remote method '...': Error: <message>".
const errorMessage = (err) =>
    String(err && err.message ? err.message : err).replace(/^Error invoking remote method '[^']+': (Error: )?/, "");

// Builds the name for the n-th renamed track (1-based).
const buildName = (n) => {
    const base = trackName.value;
    if (!incrementNumber.checked) {
        return base;
    }

    const number = String(n).padStart(2, "0");
    return numberPosition.value == "before" ? `${number}${base}` : `${base}${number}`;
};

// ---- Track picker ---------------------------------------------------------

let lastClickedIndex = null;

const pickerCheckboxes = () => [...trackList.querySelectorAll("input[type=checkbox]")];

const pickedIndices = () => pickerCheckboxes()
    .filter((cb) => cb.checked)
    .map((cb) => Number(cb.value));

// Reloads the track list from Resolve, keeping ticks on tracks that still exist.
const loadTracks = async ({ keepPicks = true } = {}) => {
    const picked = new Set(keepPicks ? pickedIndices() : []);
    const type = trackType.value;

    try {
        const tracks = await window.appAPI.trackNames(type);

        trackList.replaceChildren(...tracks.map(({ index, name }) => {
            const li = document.createElement("li");
            const label = document.createElement("label");
            const cb = document.createElement("input");
            cb.type = "checkbox";
            cb.value = index;
            cb.checked = picked.has(index);

            const id = document.createElement("span");
            id.className = "track-id";
            id.textContent = trackLabel(type, index);

            const trackTitle = document.createElement("span");
            trackTitle.textContent = name;

            label.append(cb, id, trackTitle);
            li.append(label);
            return li;
        }));
        lastClickedIndex = null;
    } catch (err) {
        trackList.replaceChildren();
        setStatus(errorMessage(err), true);
    }
};

// Shift-click ticks (or unticks) every track between the last click and this one.
trackList.addEventListener("click", (e) => {
    const cb = e.target;
    if (!(cb instanceof HTMLInputElement) || cb.type != "checkbox") return;

    const boxes = pickerCheckboxes();
    const current = boxes.indexOf(cb);
    if (e.shiftKey && lastClickedIndex !== null) {
        const [from, to] = [lastClickedIndex, current].sort((a, b) => a - b);
        boxes.slice(from, to + 1).forEach((box) => { box.checked = cb.checked; });
    }
    lastClickedIndex = current;
});

document.querySelector("#pick-all").addEventListener("click", () =>
    pickerCheckboxes().forEach((cb) => { cb.checked = true; }));
document.querySelector("#pick-none").addEventListener("click", () =>
    pickerCheckboxes().forEach((cb) => { cb.checked = false; }));
document.querySelector("#pick-refresh").addEventListener("click", () => {
    setStatus("");
    loadTracks();
});

trackType.addEventListener("change", () => {
    if (target.value == "pick") loadTracks({ keepPicks: false });
});

// Pick up tracks added, removed or renamed in Resolve while the window was in the background.
window.addEventListener("focus", () => {
    if (target.value == "pick") loadTracks();
});

// ---- Rename ---------------------------------------------------------------

// Returns the tracks to rename as [{ type, index }].
const getTargetTracks = async () => {
    if (target.value == "selected") {
        return await window.appAPI.selectedTracks();
    }

    const type = trackType.value.toString();

    if (target.value == "pick") {
        return pickedIndices().map((index) => ({ type, index }));
    }

    const trackCount = await window.appAPI.trackCount(type);
    const start = Number(startIndex.value);
    const end = Math.min(Number(endIndex.value), trackCount);

    const tracks = [];
    for (let i = start; i <= end; i++) {
        tracks.push({ type, index: i });
    }
    return tracks;
};

const EMPTY_MESSAGES = {
    pick: "No tracks ticked. Tick the tracks to rename first.",
    selected: "No clips selected. Select clips on the timeline first.",
    range: "No tracks in that range.",
};

btn.addEventListener("click", async (e) => {
    e.preventDefault();
    btn.disabled = true;
    setStatus("");

    try {
        const tracks = await getTargetTracks();
        if (tracks.length == 0) {
            setStatus(EMPTY_MESSAGES[target.value], true);
            return;
        }

        const failed = [];
        for (let i = 0; i < tracks.length; i++) {
            const { type, index } = tracks[i];
            const ok = await window.appAPI.setTrackName(type, index, buildName(i + 1));
            if (!ok) {
                failed.push(trackLabel(type, index));
            }
        }

        const renamed = tracks.length - failed.length;
        const summary = `Renamed ${renamed} track${renamed == 1 ? "" : "s"}: ` +
            tracks.map(({ type, index }) => trackLabel(type, index)).join(", ");
        setStatus(failed.length ? `${summary}. Failed: ${failed.join(", ")}` : summary, failed.length > 0);

        if (target.value == "pick") {
            await loadTracks();
        }
    } catch (err) {
        setStatus(errorMessage(err), true);
    } finally {
        toggleWarning();
    }
});

// ---- Form state -----------------------------------------------------------

const toggleMode = () => {
    const mode = target.value;
    modeElements.forEach((el) =>
        el.classList.toggle("hide", !el.dataset.modes.split(" ").includes(mode)));
    setStatus("");

    if (mode == "pick") {
        loadTracks();
    }
};

target.addEventListener("change", toggleMode);

incrementNumber.addEventListener("click", () => {
    if (incrementNumber.checked) {
        incrementNumberOptions.classList.remove("hide")
    } else {
        incrementNumberOptions.classList.add("hide");
    }
});

const toggleWarning = () => {
    if (trackName.value != "") {
        btn.disabled = false;
        warning.classList.add("hide");
    } else {
        btn.disabled = true;
        warning.classList.remove("hide");
    }
}

trackName.addEventListener("input", toggleWarning);
trackName.addEventListener("blur", toggleWarning);

btn.disabled = true;
toggleMode();

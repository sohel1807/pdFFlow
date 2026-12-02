
const API_BASE_URL = window.PDF_API_BASE_URL || "";
const fileInput = document.getElementById("fileInput");
const addFilesInput = document.getElementById("addFiles");
const uploadSection = document.getElementById("uploadSection");
const startScreen = document.getElementById("startScreen");
const workspace = document.getElementById("workspace");
const pageGrid = document.getElementById("pageGrid");
const message = document.getElementById("message");
const outputNameInput = document.getElementById("outputName");
const documentList = document.getElementById("documentList");

let uploadedFiles = [];
let pdfDetails = [];
let fileOrder = [];
let pageOrder = [];
let history = [];
let historyIndex = -1;
let draggedIndex = null;
let suggestedOutputName = outputNameInput.value;
let workflowMode = "merge";

document.querySelectorAll('input[name="workflowMode"]').forEach(input => {
    input.addEventListener("change", () => {
        const pageMode = input.value === "pages";
        document.getElementById("uploadHint").textContent = pageMode
            ? "Choose pages to split, reorder, edit, or export into a new PDF"
            : "Add one or more files to merge them into one PDF";
    });
});

function showMessage(text, error = false) {
    message.textContent = text;
    message.className = "message" + (error ? " error" : "");
}

function clearMessage() {
    message.className = "message hidden";
}

function saveHistory() {
    history = history.slice(0, historyIndex + 1);
    history.push(JSON.stringify(pageOrder));
    if (history.length > 50) history.shift();
    historyIndex = history.length - 1;
    updateHistoryButtons();
}

function restoreHistory(index) {
    if (index < 0 || index >= history.length) return;
    historyIndex = index;
    pageOrder = JSON.parse(history[index]);
    renderPages();
    updateHistoryButtons();
}

function updateHistoryButtons() {
    document.getElementById("undoBtn").disabled = historyIndex <= 0;
    document.getElementById("redoBtn").disabled = historyIndex >= history.length - 1;
}

function getSelected() {
    return pageOrder.filter(page => page.selected);
}

function updateCount() {
    if (workflowMode === "merge") {
        const fileLabel = uploadedFiles.length === 1 ? "PDF" : "PDFs";
        const pageLabel = pageOrder.length === 1 ? "page" : "pages";
        document.getElementById("pageCount").textContent =
            `${uploadedFiles.length} ${fileLabel} · ${pageOrder.length} ${pageLabel} total`;
        return;
    }

    const pageLabel = pageOrder.length === 1 ? "page" : "pages";
    document.getElementById("pageCount").textContent =
        `${pageOrder.length} ${pageLabel} · ${getSelected().length} selected`;
}

function renderDocuments() {
    documentList.innerHTML = "";

    fileOrder.forEach((fileIndex, index) => {
        const details = pdfDetails[fileIndex];
        const item = document.createElement("li");
        item.className = "document-item";

        const order = document.createElement("span");
        order.className = "document-number";
        order.textContent = String(index + 1).padStart(2, "0");

        const info = document.createElement("div");
        info.className = "document-info";

        const name = document.createElement("strong");
        name.className = "document-name";
        name.textContent = details.filename;

        const pageCount = document.createElement("span");
        pageCount.textContent = `${details.page_count} ${details.page_count === 1 ? "page" : "pages"}`;
        info.append(name, pageCount);

        const controls = document.createElement("div");
        controls.className = "document-controls";

        [["↑", "up", index === 0], ["↓", "down", index === fileOrder.length - 1]].forEach(
            ([label, direction, disabled]) => {
                const button = document.createElement("button");
                button.type = "button";
                button.textContent = label;
                button.setAttribute("aria-label", `Move ${details.filename} ${direction}`);
                button.disabled = disabled;
                button.addEventListener("click", () => {
                    const targetIndex = direction === "up" ? index - 1 : index + 1;
                    [fileOrder[index], fileOrder[targetIndex]] =
                        [fileOrder[targetIndex], fileOrder[index]];
                    renderDocuments();
                });
                controls.appendChild(button);
            }
        );

        item.append(order, info, controls);
        documentList.appendChild(item);
    });
}

function updateExportMode() {
    const extracting = workflowMode === "pages" && uploadedFiles.length === 1;
    const quickMerge = workflowMode === "merge";
    const nextSuggestedName = quickMerge
        ? "merged_document"
        : extracting ? "split_pages" : "selected_pages";

    if (outputNameInput.value === suggestedOutputName || !outputNameInput.value.trim()) {
        outputNameInput.value = nextSuggestedName;
    }

    suggestedOutputName = nextSuggestedName;
    document.getElementById("downloadTitle").textContent =
        quickMerge
            ? uploadedFiles.length === 1 ? "Save your PDF" : "Merge your PDFs"
            : extracting ? "Split selected pages" : "Merge selected pages";
    document.getElementById("downloadDescription").textContent = extracting
        ? "Selected pages will be saved together as one new PDF."
        : quickMerge
            ? uploadedFiles.length === 1
                ? "Your complete PDF will be saved as a new file."
                : "Complete PDFs will be combined in the order shown."
            : "Selected pages from your PDFs will be combined in the order shown.";
    document.getElementById("mergeBtn").textContent =
        quickMerge
            ? uploadedFiles.length === 1 ? "Download PDF" : "Merge & download PDF"
            : extracting ? "Split & download PDF" : "Merge & download PDF";
}

function updateWorkflowView() {
    const quickMerge = workflowMode === "merge";
    document.getElementById("quickMergeView").classList.toggle("hidden", !quickMerge);
    document.getElementById("pageEditor").classList.toggle("hidden", quickMerge);
    document.getElementById("filesHeading").textContent =
        uploadedFiles.length === 1 ? "Your PDF" : "PDFs in your new file";
    document.querySelector("#quickMergeView .pages-heading p").textContent =
        uploadedFiles.length === 1
            ? "Add more PDFs if you want to combine files"
            : "Use the arrows to change the order";
    document.getElementById("previewBtn").classList.toggle("hidden", quickMerge);
    document.getElementById("editorEyebrow").textContent =
        quickMerge ? "QUICK MERGE" : "PAGE ORGANIZER";
    document.getElementById("editorTitle").textContent =
        quickMerge ? "Merge your PDFs" : "Organize your pages";
    document.getElementById("editorDescription").textContent = quickMerge
        ? "Complete documents, stacked in the order you choose."
        : "Select pages to split, then reorder or edit before exporting.";
    renderDocuments();
    updateCount();
}

function getOutputPages() {
    if (workflowMode !== "merge") {
        return pageOrder.filter(page => page.selected);
    }

    return fileOrder.flatMap(fileIndex =>
        pageOrder.filter(page => page.file_index === fileIndex && page.type !== "blank")
    );
}

async function addPDFs(files) {
    const validFiles = Array.from(files).filter(file =>
        file.name.toLowerCase().endsWith(".pdf") &&
        file.size <= 25 * 1024 * 1024
    );

    if (!validFiles.length) {
        showMessage("Please select valid PDF files under 25 MB.", true);
        return;
    }

    const totalSize = uploadedFiles.reduce((sum, file) => sum + file.size, 0)
        + validFiles.reduce((sum, file) => sum + file.size, 0);

    if (totalSize > 100 * 1024 * 1024) {
        showMessage("Total file size cannot exceed 100 MB.", true);
        return;
    }

    const fileOffset = uploadedFiles.length;
    const formData = new FormData();

    validFiles.forEach(file => formData.append("files", file));

    setLoading(true);
    clearMessage();

    try {
        const response = await fetch(`${API_BASE_URL}/inspect`, {
            method: "POST",
            body: formData
        });

        const data = await response.json();

        if (!response.ok) throw new Error(data.detail || "Unable to inspect PDFs.");

        if (pageOrder.length + data.total_pages > 300) {
            throw new Error("Maximum 300 pages allowed.");
        }

        data.files.forEach(pdf => {
            const uploadedIndex = fileOffset + pdf.file_index;
            pdfDetails[uploadedIndex] = {
                filename: pdf.filename,
                page_count: pdf.page_count
            };
            fileOrder.push(uploadedIndex);

            pdf.pages.forEach(page => {
                pageOrder.push({
                    file_index: uploadedIndex,
                    page_index: page.page_index,
                    filename: pdf.filename,
                    thumbnail: page.thumbnail,
                    rotation: 0,
                    selected: true
                });
            });
        });

        uploadedFiles.push(...validFiles);
        workflowMode = document.querySelector('input[name="workflowMode"]:checked').value;
        updateWorkflowView();
        updateExportMode();
        saveHistory();
        renderPages();

        startScreen.classList.add("hidden");
        workspace.classList.remove("hidden");
        showMessage(`${validFiles.length} PDF file(s) added successfully.`);
        workspace.scrollIntoView({ behavior: "smooth", block: "start" });

    } catch (error) {
        showMessage(error.message, true);
    } finally {
        setLoading(false);
        fileInput.value = "";
        addFilesInput.value = "";
    }
}

function setLoading(value) {
    document.getElementById("loading").classList.toggle("hidden", !value);
    document.getElementById("mergeBtn").disabled = value;
}

function renderPages() {
    pageGrid.innerHTML = "";

    pageOrder.forEach((page, index) => {
        const card = document.createElement("div");
        card.className = "page-card" + (page.selected ? " selected" : "");
        card.draggable = true;

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "page-checkbox";
        checkbox.checked = page.selected;
        checkbox.addEventListener("click", event => event.stopPropagation());
        checkbox.addEventListener("change", () => {
            page.selected = checkbox.checked;
            card.classList.toggle("selected", page.selected);
            updateCount();
        });

        const preview = document.createElement("div");
        preview.className = "page-preview";

        if (page.type === "blank") {
            const blankText = document.createElement("span");
            blankText.textContent = "Blank page";
            blankText.style.color = "#718096";
            preview.appendChild(blankText);
        } else {
            const image = document.createElement("img");
            image.src = page.thumbnail;
            image.style.transform = `rotate(${page.rotation}deg)`;
            preview.appendChild(image);
        }

        const info = document.createElement("div");
        info.className = "page-info";

        const number = document.createElement("strong");
        number.textContent = `Page ${index + 1}`;

        const name = document.createElement("span");
        name.className = "page-name";
        name.textContent = page.type === "blank" ? "Blank" : page.filename;

        info.append(number, name);

        const actions = document.createElement("div");
        actions.className = "page-actions";

        const rotate = document.createElement("button");
        rotate.textContent = "↻ Rotate";
        rotate.addEventListener("click", event => {
            event.stopPropagation();
            saveHistory();
            page.rotation = (page.rotation + 90) % 360;
            renderPages();
        });

        const duplicate = document.createElement("button");
        duplicate.textContent = "Copy";
        duplicate.addEventListener("click", event => {
            event.stopPropagation();
            saveHistory();
            pageOrder.splice(index + 1, 0, { ...page, selected: true });
            renderPages();
        });

        const remove = document.createElement("button");
        remove.textContent = "✕";
        remove.addEventListener("click", event => {
            event.stopPropagation();
            saveHistory();
            pageOrder.splice(index, 1);
            renderPages();
        });

        actions.append(rotate, duplicate, remove);
        card.append(checkbox, preview, info, actions);

        card.addEventListener("dragstart", () => {
            draggedIndex = index;
            card.classList.add("dragging");
        });

        card.addEventListener("dragend", () => {
            draggedIndex = null;
            card.classList.remove("dragging");
        });

        card.addEventListener("dragover", event => event.preventDefault());

        card.addEventListener("drop", event => {
            event.preventDefault();

            if (draggedIndex === null || draggedIndex === index) return;

            saveHistory();

            const moved = pageOrder.splice(draggedIndex, 1)[0];
            pageOrder.splice(index, 0, moved);

            renderPages();
        });

        pageGrid.appendChild(card);
    });

    updateCount();
}

document.getElementById("selectAllBtn").onclick = () => {
    pageOrder.forEach(page => page.selected = true);
    renderPages();
};

document.getElementById("deselectBtn").onclick = () => {
    pageOrder.forEach(page => page.selected = false);
    renderPages();
};

document.getElementById("duplicateBtn").onclick = () => {
    const selected = pageOrder
        .map((page, index) => ({ page, index }))
        .filter(item => item.page.selected);

    if (!selected.length) return showMessage("Select pages to duplicate.", true);
    if (pageOrder.length + selected.length > 300) return showMessage("Maximum 300 pages allowed.", true);

    saveHistory();

    selected.reverse().forEach(item => {
        pageOrder.splice(item.index + 1, 0, { ...item.page, selected: true });
    });

    renderPages();
};

document.getElementById("rotateBtn").onclick = () => {
    if (!getSelected().length) return showMessage("Select pages to rotate.", true);

    saveHistory();
    pageOrder.forEach(page => {
        if (page.selected) page.rotation = (page.rotation + 90) % 360;
    });
    renderPages();
};

document.getElementById("deleteBtn").onclick = () => {
    if (!getSelected().length) return showMessage("Select pages to delete.", true);

    saveHistory();
    pageOrder = pageOrder.filter(page => !page.selected);
    renderPages();
};

document.getElementById("reverseBtn").onclick = () => {
    saveHistory();
    pageOrder.reverse();
    renderPages();
};

document.getElementById("sortDocumentsBtn").onclick = () => {
    if (fileOrder.length < 2) return;

    fileOrder.sort((left, right) =>
        pdfDetails[left].filename.localeCompare(pdfDetails[right].filename, undefined, {
            sensitivity: "base"
        })
    );
    renderDocuments();
    showMessage("PDFs sorted alphabetically.");
};

document.getElementById("undoBtn").onclick = () => restoreHistory(historyIndex - 1);
document.getElementById("redoBtn").onclick = () => restoreHistory(historyIndex + 1);

document.getElementById("rangeBtn").onclick = () => {
    const value = document.getElementById("rangeInput").value.trim();

    if (!value) return showMessage("Enter a page range.", true);

    const selected = new Set();

    try {
        value.split(",").forEach(part => {
            const range = part.trim().split("-").map(Number);

            if (range.some(n => !Number.isInteger(n) || n < 1 || n > pageOrder.length)) {
                throw new Error();
            }

            if (range.length === 1) selected.add(range[0] - 1);
            else if (range.length === 2 && range[0] <= range[1]) {
                for (let i = range[0]; i <= range[1]; i++) selected.add(i - 1);
            } else {
                throw new Error();
            }
        });
    } catch {
        return showMessage("Invalid range. Example: 1-5, 8, 10-12", true);
    }

    pageOrder.forEach((page, index) => {
        page.selected = selected.has(index);
    });

    renderPages();
};

document.getElementById("clearBtn").onclick = () => {
    if (!confirm("Remove all PDFs and pages?")) return;

    uploadedFiles = [];
    pdfDetails = [];
    fileOrder = [];
    pageOrder = [];
    history = [];
    historyIndex = -1;
    outputNameInput.value = "merged_document";
    suggestedOutputName = "merged_document";
    updateExportMode();

    workspace.classList.add("hidden");
    startScreen.classList.remove("hidden");
    pageGrid.innerHTML = "";
    fileInput.value = "";
    addFilesInput.value = "";
    clearMessage();
    window.scrollTo({ top: 0, behavior: "smooth" });
};

document.getElementById("previewBtn").onclick = () => {
    const outputPages = getOutputPages();
    if (!outputPages.length) return showMessage("Add some pages first.", true);

    const previewBody = document.getElementById("previewBody");
    previewBody.innerHTML = "";

    outputPages.forEach((page, index) => {
        const item = document.createElement("div");
        item.className = "preview-page";

        const heading = document.createElement("h3");
        heading.textContent = `Page ${index + 1}`;

        item.appendChild(heading);

        if (page.type === "blank") {
            const blank = document.createElement("p");
            blank.textContent = "Blank page";
            item.appendChild(blank);
        } else {
            const image = document.createElement("img");
            image.src = page.thumbnail;
            image.style.transform = `rotate(${page.rotation}deg)`;
            item.appendChild(image);
        }

        previewBody.appendChild(item);
    });

    document.getElementById("previewModal").classList.remove("hidden");
};

document.getElementById("closePreview").onclick = () => {
    document.getElementById("previewModal").classList.add("hidden");
};

document.getElementById("previewModal").onclick = event => {
    if (event.target.id === "previewModal") {
        event.currentTarget.classList.add("hidden");
    }
};

document.getElementById("addBlankBtn")?.addEventListener("click", () => {
    if (pageOrder.length >= 300) return showMessage("Maximum 300 pages allowed.", true);
    saveHistory();
    pageOrder.push({ type: "blank", selected: true, rotation: 0 });
    renderPages();
});

document.getElementById("mergeBtn").onclick = async () => {
    if (!pageOrder.length) return showMessage("Add at least one PDF first.", true);

    const outputPages = getOutputPages();

    if (!outputPages.length) return showMessage("Select at least one page.", true);

    const formData = new FormData();

    uploadedFiles.forEach(file => formData.append("files", file));

    const order = outputPages.map(page => {
        if (page.type === "blank") return { type: "blank" };

        return {
            file_index: page.file_index,
            page_index: page.page_index,
            rotation: page.rotation
        };
    });

    formData.append("order", JSON.stringify(order));
    formData.append("filename", outputNameInput.value || "merged_document");

    setLoading(true);
    clearMessage();

    try {
        const response = await fetch(`${API_BASE_URL}/merge`, {
            method: "POST",
            body: formData
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || "Merge failed.");
        }

        const blob = await response.blob();
        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");
        link.href = url;
        link.download = (outputNameInput.value || "merged_document")
            .replace(/[^a-zA-Z0-9_-]+/g, "_") + ".pdf";

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);
        showMessage("Your merged PDF has been downloaded.");

    } catch (error) {
        showMessage(error.message, true);
    } finally {
        setLoading(false);
    }
};

fileInput.addEventListener("change", () => addPDFs(fileInput.files));
addFilesInput.addEventListener("change", () => addPDFs(addFilesInput.files));

uploadSection.addEventListener("dragover", event => {
    event.preventDefault();
    uploadSection.classList.add("drag-over");
});

uploadSection.addEventListener("dragleave", () => {
    uploadSection.classList.remove("drag-over");
});

uploadSection.addEventListener("drop", event => {
    event.preventDefault();
    uploadSection.classList.remove("drag-over");
    addPDFs(event.dataTransfer.files);
});

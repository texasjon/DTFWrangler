'use strict';

const $ = id => document.getElementById(id);

const state = {
    artwork: [],
    placements: [],
    nextId: 1
};

const canvas = $('sheetCanvas');
const ctx = canvas.getContext('2d');

function filmWidth() {
    return Number(
        $('filmWidth').value === 'custom'
            ? $('customWidth').value
            : $('filmWidth').value
    );
}

function sheetLength() {
    return Number($('sheetLength').value);
}

function artworkGap() {
    return Number($('artworkGap').value);
}

function formatNumber(value) {
    return Number(value.toFixed(3));
}

function requestedQuantity() {
    return state.artwork.reduce(
        (total, item) => total + item.quantity, 0
    );
}

function setStatus(id, message, type = '') {
    const element = $(id);
    element.textContent = message;
    element.className = type ? `status-${type}` : '';
}

function validSettings() {
    const w = filmWidth();
    const h = sheetLength();
    const gap = artworkGap();

    return Number.isFinite(w) &&
        Number.isFinite(h) &&
        Number.isFinite(gap) &&
        w >= 1 && w <= 60 &&
        h >= 1 && h <= 300 &&
        gap >= 0 && gap <= 5;
}

function invalidateLayout() {
    state.placements = [];

    setStatus(
        'layoutStatus',
        state.artwork.length
            ? 'Layout changed. Select Auto Nest.'
            : 'Add artwork to begin.'
    );

    updateSummary();
    drawSheet();
}

async function addArtwork(files) {
    let added = 0;
    const errors = [];

    for (const file of files) {
        if (
            file.type !== 'image/png' &&
            !file.name.toLowerCase().endsWith('.png')
        ) {
            errors.push(`${file.name}: PNG files only.`);
            continue;
        }

        if (file.size > 50 * 1024 * 1024) {
            errors.push(`${file.name}: exceeds 50 MB.`);
            continue;
        }

        const url = URL.createObjectURL(file);

        try {
            const img = new Image();
            img.src = url;
            await img.decode();

            if (
                img.naturalWidth * img.naturalHeight >
                40000000
            ) {
                throw new Error('Image exceeds pixel limit.');
            }

            state.artwork.push({
                id: state.nextId++,
                name: file.name,
                url,
                image: img,
                pixelWidth: img.naturalWidth,
                pixelHeight: img.naturalHeight,
                width: img.naturalWidth / 300,
                height: img.naturalHeight / 300,
                quantity: 1,
                rotation: 0
            });

            added++;

        } catch (error) {
            URL.revokeObjectURL(url);
            errors.push(`${file.name}: ${error.message}`);
        }
    }

    renderArtwork();
    invalidateLayout();

    setStatus(
        'uploadStatus',
        [
            added ? `${added} artwork file(s) added.` : '',
            ...errors
        ].filter(Boolean).join(' '),
        errors.length ? 'error' : 'success'
    );

    $('artworkUpload').value = '';
}

function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}

function createButton(text, callback, className = '') {
    const button = createElement(
        'button', className, text
    );

    button.type = 'button';
    button.addEventListener('click', callback);

    return button;
}

function dimensionControl(item, dimension) {
    const wrapper = createElement('div');
    const label = createElement(
        'label',
        '',
        dimension === 'width' ? 'Width (in)' : 'Height (in)'
    );

    const input = document.createElement('input');

    input.type = 'number';
    input.min = '0.01';
    input.step = '0.01';
    input.value = formatNumber(item[dimension]);

    input.setAttribute(
        'aria-label',
        `${item.name} ${dimension}`
    );

    input.addEventListener('change', () => {
        const value = Number(input.value);

        if (!Number.isFinite(value) || value <= 0) {
            input.value = formatNumber(item[dimension]);
            return;
        }

        const ratio = item.pixelWidth / item.pixelHeight;

        if (dimension === 'width') {
            item.width = value;
            item.height = value / ratio;
        } else {
            item.height = value;
            item.width = value * ratio;
        }

        renderArtwork();
        invalidateLayout();
    });

    wrapper.append(label, input);

    return wrapper;
}

function renderArtwork() {
    const list = $('artworkList');
    list.replaceChildren();

    if (!state.artwork.length) {
        list.append(
            createElement(
                'p',
                'empty-state',
                'No artwork added yet.'
            )
        );
    }

    for (const item of state.artwork) {
        const card = createElement('div', 'artwork-item');
        const top = createElement('div', 'artwork-top');

        const thumbnail = createElement(
            'img', 'artwork-thumbnail'
        );

        thumbnail.src = item.url;
        thumbnail.alt = item.name;

        const info = createElement('div', 'artwork-info');

        const name = createElement(
            'div', 'artwork-name', item.name
        );

        const dpi = Math.round(
            Math.min(
                item.pixelWidth / item.width,
                item.pixelHeight / item.height
            )
        );

        const meta = createElement(
            'div',
            'artwork-meta',
            `${item.pixelWidth} × ${item.pixelHeight} px`
        );

        const dpiLabel = createElement(
            'div',
            dpi < 300
                ? 'artwork-meta status-error'
                : 'artwork-meta',
            `${dpi} effective DPI`
        );

        info.append(name, meta, dpiLabel);
        top.append(thumbnail, info);

        const controls = createElement(
            'div', 'artwork-controls'
        );

        controls.append(
            dimensionControl(item, 'width'),
            dimensionControl(item, 'height')
        );

        const quantityLabel = createElement(
            'label', '', 'Quantity'
        );

        quantityLabel.style.marginTop = '8px';

        const quantity = createElement(
            'div', 'quantity-control'
        );

        const quantityInput = document.createElement('input');

        quantityInput.type = 'number';
        quantityInput.min = '1';
        quantityInput.max = '1000';
        quantityInput.step = '1';
        quantityInput.value = item.quantity;

        quantityInput.setAttribute(
            'aria-label', `${item.name} quantity`
        );

        function changeQuantity(value) {
            if (!Number.isFinite(value)) {
                quantityInput.value = item.quantity;
                return;
            }

            item.quantity = Math.max(
                1, Math.min(1000, Math.floor(value))
            );

            quantityInput.value = item.quantity;
            invalidateLayout();
        }

        quantityInput.addEventListener('change', () => {
            changeQuantity(Number(quantityInput.value));
        });

        const minus = createButton('−', () => {
            changeQuantity(item.quantity - 1);
        });

        const plus = createButton('+', () => {
            changeQuantity(item.quantity + 1);
        });

        quantity.append(minus, quantityInput, plus);

        const actions = createElement(
            'div', 'artwork-actions'
        );

        const rotate = createButton(
            `Rotate ${item.rotation}°`,
            () => {
                item.rotation = item.rotation === 0 ? 90 : 0;
                renderArtwork();
                invalidateLayout();
            }
        );

        const remove = createButton(
            'Remove',
            () => {
                URL.revokeObjectURL(item.url);

                state.artwork = state.artwork.filter(
                    artwork => artwork.id !== item.id
                );

                renderArtwork();
                invalidateLayout();
            },
            'remove-artwork'
        );

        actions.append(rotate, remove);

        card.append(
            top,
            controls,
            quantityLabel,
            quantity,
            actions
        );

        list.append(card);
    }

    $('artworkCount').textContent =
        `${state.artwork.length} designs`;

    updateSummary();
}

function autoNest() {
    if (!validSettings()) {
        setStatus(
            'layoutStatus',
            'Enter valid sheet dimensions and spacing.',
            'error'
        );
        return;
    }

    const width = filmWidth();
    const length = sheetLength();
    const gap = artworkGap();

    const pieces = [];

    for (const item of state.artwork) {
        for (let i = 0; i < item.quantity; i++) {
            pieces.push({
                item,
                width: item.rotation === 90
                    ? item.height : item.width,
                height: item.rotation === 90
                    ? item.width : item.height,
                rotation: item.rotation
            });
        }
    }

    pieces.sort((a, b) =>
        b.height - a.height || b.width - a.width
    );

    const placements = [];
    let x = gap;
    let y = gap;
    let rowHeight = 0;
    let unplaced = 0;

    for (const piece of pieces) {
        if (
            piece.width + gap * 2 > width ||
            piece.height + gap * 2 > length
        ) {
            unplaced++;
            continue;
        }

        if (x + piece.width + gap > width) {
            x = gap;
            y += rowHeight + gap;
            rowHeight = 0;
        }

        if (y + piece.height + gap > length) {
            unplaced++;
            continue;
        }

        placements.push({
            ...piece,
            x,
            y
        });

        x += piece.width + gap;
        rowHeight = Math.max(rowHeight, piece.height);
    }

    state.placements = placements;

    drawSheet();
    updateSummary();

    if (unplaced > 0) {
        setStatus(
            'layoutStatus',
            `${unplaced} requested transfer(s) did not fit. ` +
            'Increase sheet length or adjust artwork dimensions.',
            'error'
        );
    } else {
        setStatus(
            'layoutStatus',
            `All ${placements.length} requested transfers placed.`,
            'success'
        );
    }
}

function drawSheet() {
    if (!validSettings()) return;

    const width = filmWidth();
    const length = sheetLength();

    const scale = Math.min(
        30,
        1000 / width,
        4000 / length
    );

    canvas.width = Math.max(
        1, Math.round(width * scale)
    );

    canvas.height = Math.max(
        1, Math.round(length * scale)
    );

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (const piece of state.placements) {
        ctx.save();

        ctx.translate(
            piece.x * scale,
            piece.y * scale
        );

        if (piece.rotation === 90) {
            ctx.translate(piece.width * scale, 0);
            ctx.rotate(Math.PI / 2);

            ctx.drawImage(
                piece.item.image,
                0,
                0,
                piece.height * scale,
                piece.width * scale
            );
        } else {
            ctx.drawImage(
                piece.item.image,
                0,
                0,
                piece.width * scale,
                piece.height * scale
            );
        }

        ctx.restore();
    }
}

function updateSummary() {
    const requested = requestedQuantity();
    const placed = state.placements.length;
    const valid = validSettings();

    const area = valid
        ? filmWidth() * sheetLength()
        : 0;

    const usedArea = state.placements.reduce(
        (total, piece) =>
            total + piece.width * piece.height,
        0
    );

    $('totalTransfers').textContent = requested;
    $('summaryRequested').textContent = requested;
    $('summaryPlaced').textContent = placed;

    $('summaryArea').textContent =
        `${(area / 144).toFixed(2)} sq ft`;

    $('summaryUtilization').textContent =
        `${area ? (usedArea / area * 100).toFixed(1) : 0}%`;

    $('sheetDimensions').textContent = valid
        ? `${filmWidth()}" × ${sheetLength()}"`
        : 'Invalid dimensions';

    $('autoNest').disabled = !requested || !valid;
    $('clearSheet').disabled = !placed;

    // Production export is intentionally disabled
    // until full-resolution export is implemented.
    $('exportSheet').disabled = true;
}

function saveDraft() {
    const projectName = $('projectName').value.trim();

    if (!projectName) {
        alert('Please enter a project name.');
        $('projectName').focus();
        return;
    }

    if (!validSettings()) {
        alert('Please enter valid sheet settings.');
        return;
    }

    const tags = $('projectTags').value
        .split(',')
        .map(tag => tag.trim())
        .filter(Boolean);

    const draft = {
        projectName,
        tags,
        filmWidth: filmWidth(),
        sheetLength: sheetLength(),
        artworkGap: artworkGap(),
        savedAt: new Date().toISOString(),
        artwork: state.artwork.map(item => ({
            name: item.name,
            width: item.width,
            height: item.height,
            quantity: item.quantity,
            rotation: item.rotation
        }))
    };

    try {
        localStorage.setItem(
            'dtfwrangler-draft',
            JSON.stringify(draft)
        );

        alert(
            'Draft settings saved on this device. ' +
            'Artwork files are not saved in this version.'
        );

    } catch (error) {
        alert('Unable to save draft settings.');
    }
}

$('artworkUpload').addEventListener('change', event => {
    addArtwork(event.target.files);
});

const dropZone = $('dropZone');

dropZone.addEventListener('dragover', event => {
    event.preventDefault();
    dropZone.classList.add('dragover');
});

dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('dragover');
});

dropZone.addEventListener('drop', event => {
    event.preventDefault();
    dropZone.classList.remove('dragover');
    addArtwork(event.dataTransfer.files);
});

$('filmWidth').addEventListener('change', () => {
    $('customWidthGroup').hidden =
        $('filmWidth').value !== 'custom';

    invalidateLayout();
});

for (const id of [
    'customWidth',
    'sheetLength',
    'artworkGap'
]) {
    $(id).addEventListener('change', invalidateLayout);
}

$('autoNest').addEventListener('click', autoNest);

$('clearSheet').addEventListener('click', () => {
    invalidateLayout();
});

$('saveDraft').addEventListener('click', saveDraft);

renderArtwork();
drawSheet();
updateSummary();

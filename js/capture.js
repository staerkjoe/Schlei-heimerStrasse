
function handleImageSelected(file) {
  if (!file) return;

  const previewContainer = document.getElementById('previewContainer');
  const previewImg = document.getElementById('receiptPreviewImg');
  const compressionBadge = document.getElementById('compressionBadge');
  const btnAnalyze = document.getElementById('btnAnalyzeReceipt');

  // Bild mit Canvas auf max 1024px komprimieren (~80-150 KB für spürbar schnelleren Upload & KI-Verarbeitung)
  compressImage(file, 1024, 0.70).then(result => {
    appState.pendingCompressedImage = result.base64;
    previewImg.src = result.base64;
    previewContainer.style.display = 'block';
    compressionBadge.textContent = `Komprimiert: ~${Math.round(result.sizeKb)} KB`;
    btnAnalyze.disabled = false;
    showToast(`Bild bereit (${Math.round(result.sizeKb)} KB)`);
  }).catch(err => {
    console.error('Kompressionsfehler:', err);
    showToast('Konnte Bild nicht laden');
  });
}

function compressImage(file, maxDimension, quality) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = event => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const compressedBase64 = canvas.toDataURL('image/jpeg', quality);
        const sizeKb = (compressedBase64.length * 3 / 4) / 1024;
        resolve({ base64: compressedBase64, sizeKb: sizeKb });
      };
      img.onerror = reject;
      img.src = event.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function removeImagePreview() {
  appState.pendingCompressedImage = null;
  const previewContainer = document.getElementById('previewContainer');
  const btnAnalyze = document.getElementById('btnAnalyzeReceipt');
  const cameraInput = document.getElementById('cameraInput');
  const galleryInput = document.getElementById('galleryInput');

  if (previewContainer) previewContainer.style.display = 'none';
  if (btnAnalyze) btnAnalyze.disabled = true;
  if (cameraInput) cameraInput.value = '';
  if (galleryInput) galleryInput.value = '';
}

async function analyzeReceiptImage() {
  if (!appState.pendingCompressedImage) return;

  const btn = document.getElementById('btnAnalyzeReceipt');
  const btnText = document.getElementById('analyzeBtnText');
  const modeCamera = document.getElementById('mode-camera');

  btn.disabled = true;
  btnText.textContent = 'Gemini scannt Beleg...';
  if (modeCamera) modeCamera.classList.add('scanner-active');

  try {
    let result = null;

    if (appState.config.isDemo || !appState.config.scriptUrl) {
      // Mock AI Parse
      await sleep(1500);
      result = {
        merchant: 'Rewe City Schleißheimer',
        date: localDateStr(),
        totalAmount: 28.45,
        category: 'Lebensmittel',
        suggestedPayer: appState.config.activeUser,
        suggestedSplit: '50_50',
        items: [
          { name: 'Natives Olivenöl Extra 500ml', price: 7.49, quantity: 1, category: 'Lebensmittel' },
          { name: 'Bio-Hafermilch Barista', price: 2.19, quantity: 2, category: 'Lebensmittel' },
          { name: 'Toilettenpapier 3-lagig', price: 3.99, quantity: 1, category: 'Haushalt/Drogerie' },
          { name: 'Bio Bananen Fairtrade', price: 2.59, quantity: 1, category: 'Lebensmittel' }
        ]
      };
    } else {
      // Echter Backend Call
      const res = await callBackend('parseReceiptOrText', {
        image: appState.pendingCompressedImage
      });
      if (!res.success) throw new Error(res.error || 'Fehler bei der Analyse');
      result = res.data;
    }

    openReviewModal(result);

  } catch (err) {
    console.error('Scan-Fehler:', err);
    showToast('Fehler beim Scan: ' + err.message);
  } finally {
    btn.disabled = false;
    btnText.textContent = 'Kassenbon mit KI analysieren';
    if (modeCamera) modeCamera.classList.remove('scanner-active');
  }
}

async function analyzeFreeText() {
  const input = document.getElementById('freeTextInput');
  const text = input ? input.value.trim() : '';

  if (!text) {
    showToast('Bitte Text eingeben');
    return;
  }

  const btn = document.getElementById('btnAnalyzeText');
  const btnText = document.getElementById('analyzeTextBtnText');

  btn.disabled = true;
  btnText.textContent = 'Gemini analysiert...';

  try {
    let result = null;

    if (appState.config.isDemo || !appState.config.scriptUrl) {
      await sleep(1200);
      result = parseMockText(text);
    } else {
      const res = await callBackend('parseReceiptOrText', { text: text });
      if (!res.success) throw new Error(res.error || 'Fehler beim Parsen');
      result = res.data;
    }

    input.value = '';
    openReviewModal(result);

  } catch (err) {
    console.error('Freitext-Fehler:', err);
    showToast('Fehler: ' + err.message);
  } finally {
    btn.disabled = false;
    btnText.textContent = 'Mit Gemini erfassen';
  }
}

function parseMockText(text) {
  // Simples intelligentes Mock-Parsing für Demo-Zwecke
  const amountMatch = text.match(/(\d+[\.,]?\d*)\s*€/i) || text.match(/(\d+[\.,]\d{2})/);
  const amount = amountMatch ? parseFloat(amountMatch[1].replace(',', '.')) : 25.00;
  const userA = appState.config.userA;
  const userB = appState.config.userB;

  let payer = appState.config.activeUser;
  if (text.toLowerCase().includes(userA.toLowerCase())) payer = userA;
  if (text.toLowerCase().includes(userB.toLowerCase())) payer = userB;

  let category = 'Sonstiges';
  if (/thai|restaurant|ramen|pizza|café|döner|burger/i.test(text)) category = 'Restaurant/Café';
  else if (/rewe|edeka|aldi|lidl|supermarkt|lebensmittel/i.test(text)) category = 'Lebensmittel';
  else if (/bier|bar|späti|club|drinks/i.test(text)) category = 'Freizeit/Bar';
  else if (/drogerie|dm|müller|klopapier|spüli/i.test(text)) category = 'Haushalt/Drogerie';

  return {
    merchant: text.slice(0, 32),
    date: localDateStr(),
    totalAmount: amount,
    category: category,
    suggestedPayer: payer,
    suggestedSplit: '50_50',
    items: [
      { name: text.slice(0, 32), price: amount, quantity: 1, category: category }
    ]
  };
}

let manualSplitEditor = null;

async function handleSaveManual() {
  const title = document.getElementById('manualTitle').value.trim();
  const amount = parseFloat(document.getElementById('manualAmount').value);
  const date = document.getElementById('manualDate').value;
  const category = document.getElementById('manualCategory').value;
  const paidBy = document.getElementById('manualPayer').value;
  const split = readSplitMethod(manualSplitEditor);

  if (!title || isNaN(amount) || amount <= 0) {
    showToast('Bitte Titel und gültigen Betrag eingeben');
    return;
  }

  const { shareA, shareB } = computeShares(amount, paidBy, split);

  const txn = {
    id: 'txn_' + Date.now(),
    date: date || localDateStr(),
    description: title,
    category: category,
    paidBy: paidBy,
    amount: amount,
    splitMethod: split,
    shareA: shareA,
    shareB: shareB,
    type: 'EXPENSE',
    createdAt: new Date().toISOString()
  };

  const item = {
    id: 'item_' + Date.now(),
    transactionId: txn.id,
    name: title,
    quantity: 1,
    price: amount,
    assignedTo: 'GEMEINSAM',
    category: category,
    date: txn.date,
    paidBy: paidBy,
    store: title
  };

  const btn = document.getElementById('btnSaveManual');
  btn.disabled = true;
  const res = (await persistTransaction(txn, [item])) || { success: true };
  btn.disabled = false;
  if (!res.success) {
    showToast(res.error || 'Speichern fehlgeschlagen');
    return;
  }

  document.getElementById('manualTitle').value = '';
  document.getElementById('manualAmount').value = '';
  setTodayInDateFields(['manualDate']);
  applySplitMethod(manualSplitEditor, '50_50');
  switchTab('tab-saldo');
  showToast('Ausgabe gespeichert!');
}

function switchCaptureMode(mode) {
  appState.activeInputMode = mode;
  if (mode === 'manual') {
    setTodayInDateFields(['manualDate']);
    renderSplitEditor(manualSplitEditor);
  }
  document.querySelectorAll('.segmented-control .segment-btn[data-mode]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-mode') === mode);
  });
  ['camera', 'text', 'manual'].forEach(m => {
    const el = document.getElementById(`mode-${m}`);
    if (el) el.style.display = m === mode ? 'block' : 'none';
  });
}

function initCaptureListeners() {
  document.querySelectorAll('.segmented-control .segment-btn[data-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-mode');
      switchCaptureMode(mode);
    });
  });

  const btnTriggerCamera = document.getElementById('btnTriggerCamera');
  const btnTriggerGallery = document.getElementById('btnTriggerGallery');
  const cameraInput = document.getElementById('cameraInput');
  const galleryInput = document.getElementById('galleryInput');
  const dropZone = document.getElementById('dropZone');

  if (btnTriggerCamera && cameraInput) {
    btnTriggerCamera.addEventListener('click', e => {
      e.stopPropagation();
      cameraInput.click();
    });
    cameraInput.addEventListener('change', e => handleImageSelected(e.target.files[0]));
  }
  if (btnTriggerGallery && galleryInput) {
    btnTriggerGallery.addEventListener('click', e => {
      e.stopPropagation();
      galleryInput.click();
    });
    galleryInput.addEventListener('change', e => handleImageSelected(e.target.files[0]));
  }
  if (dropZone) {
    dropZone.addEventListener('click', () => {
      if (cameraInput) cameraInput.click();
    });
  }

  document.getElementById('btnRemovePreview').addEventListener('click', removeImagePreview);
  document.getElementById('btnAnalyzeReceipt').addEventListener('click', analyzeReceiptImage);

  document.querySelectorAll('#textChips .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const text = chip.getAttribute('data-text');
      const input = document.getElementById('freeTextInput');
      if (input) input.value = text;
    });
  });
  document.getElementById('btnAnalyzeText').addEventListener('click', analyzeFreeText);

  document.getElementById('btnSaveManual').addEventListener('click', handleSaveManual);
  manualSplitEditor = setupSplitEditor({ select: 'manualSplit', payer: 'manualPayer', amount: 'manualAmount', parts: 'manualParts' });
}

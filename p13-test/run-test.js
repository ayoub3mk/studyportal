const { chromium } = require('playwright');
const fs = require('fs');

(async () => {
  const results = [];
  const errors = [];
  const ok = (name, cond, info) => { results.push((cond ? 'PASS ' : 'FAIL ') + name + (info !== undefined && info !== '' ? ' — ' + info : '')); };
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 }, acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('dialog', d => d.accept().catch(() => {}));
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push('console.error: ' + m.text()); });
  const shot = async (n) => { fs.mkdirSync('p13-test/shots', { recursive: true }); await page.screenshot({ path: 'p13-test/shots/' + n + '.png', fullPage: true }); };
  const clickChip = async (cardSel, label) => {
    await page.evaluate(([sel, lbl]) => {
      const card = document.querySelector(sel);
      const chip = Array.from(card.querySelectorAll('.p13-folder-chip')).find(c => c.textContent.trim() === lbl);
      if (!chip) throw new Error('chip not found: ' + lbl);
      chip.click();
    }, [cardSel, label]);
    await page.waitForTimeout(150);
  };
  const pickFolder = async (label) => {
    await page.evaluate((lbl) => {
      const b = Array.from(document.querySelectorAll('#p13Modal .p13-folder-pick')).find(x => x.textContent.includes(lbl));
      if (!b) throw new Error('folder pick not found: ' + lbl);
      b.click();
    }, label);
    await page.waitForTimeout(150);
  };

  await page.goto(process.env.TEST_URL || 'http://127.0.0.1:8080/p13-test/test.html', { waitUntil: 'load', timeout: 30000 });
  await page.waitForSelector('.p13-folders', { timeout: 15000 });
  await page.waitForTimeout(800);

  const M = '[data-p13-subject="subj_math"]';
  const P = '[data-p13-subject="subj_phy"]';
  const cards = await page.locator('.wael-subject-card').count();
  const bars = await page.locator('.p13-folders').count();
  ok('folder bar on every subject card', cards > 0 && bars === cards, 'cards=' + cards + ', bars=' + bars);
  const rowsBefore = await page.locator(M + ' .subject-item-row').count();
  const folderBtns = await page.locator(M + ' .p13-row-folder').count();
  ok('folder button on every item row', rowsBefore > 0 && folderBtns === rowsBefore, 'rows=' + rowsBefore + ', btns=' + folderBtns);
  await shot('01-initial');

  // create parent folder
  await page.locator(M + ' .p13-folder-add').click();
  await page.waitForSelector('#p13Modal:not(.hidden)');
  await page.fill('#p13FolderName', 'الفصل 1');
  await page.locator('#p13Modal .p13-btn.primary').click();
  await page.waitForTimeout(200);
  ok('create folder adds chip', await page.locator(M + ' .p13-folder-chip', { hasText: 'الفصل 1' }).count() === 1);
  ok('saveState called on folder create', (await page.evaluate(() => p13stubSaves)) > 0);

  // create child folder
  await page.locator(M + ' .p13-folder-add').click();
  await page.waitForSelector('#p13Modal:not(.hidden)');
  await page.fill('#p13FolderName', 'الدروس');
  const parentVal = await page.evaluate(() => Array.from(document.querySelectorAll('#p13FolderParent option')).find(o => o.textContent.trim() === 'الفصل 1').value);
  await page.selectOption('#p13FolderParent', parentVal);
  await page.locator('#p13Modal .p13-btn.primary').click();
  await page.waitForTimeout(200);
  const childChip = await page.evaluate(() => Array.from(document.querySelectorAll('[data-p13-subject="subj_math"] .p13-folder-chip')).some(c => c.textContent.trim() === 'الفصل 1 / الدروس'));
  ok('child folder chip shows path', childChip);
  await shot('02-folders');

  // assign first row to child folder
  await page.locator(M + ' .p13-row-folder').first().click();
  await page.waitForSelector('#p13Modal:not(.hidden)');
  await pickFolder('الفصل 1 / الدروس');
  const firstRowBtn = (await page.locator(M + ' .p13-row-folder').first().textContent()) || '';
  ok('row folder label updates', firstRowBtn.includes('الدروس'), firstRowBtn.trim());

  // filter by parent folder
  await clickChip(M, 'الفصل 1');
  const parRows = await page.locator(M + ' .subject-item-row').count();
  ok('filter by parent shows descendant item', parRows === 1, 'rows=' + parRows);
  await clickChip(M, 'الفصل 1 / الدروس');
  const childRows = await page.locator(M + ' .subject-item-row').count();
  ok('filter by child shows item', childRows === 1, 'rows=' + childRows);
  const phyRows = await page.locator(P + ' .subject-item-row').count();
  ok('other subject unaffected by folder filter', phyRows > 0, 'rows=' + phyRows);
  await shot('03-filtered');
  await clickChip(M, 'الكل');
  const allRows = await page.locator(M + ' .subject-item-row').count();
  ok('clear filter restores all rows', allRows === rowsBefore, 'rows=' + allRows);

  // note [[note_id]] link
  await page.evaluate(() => switchTab('notes'));
  await page.waitForTimeout(200);
  const linkCount = await page.locator('[data-p13-note="note_1001"] button.p13-note-link').count();
  ok('note link rendered as button', linkCount === 1);
  await page.locator('[data-p13-note="note_1001"] button.p13-note-link').click();
  await page.waitForSelector('#noteModal:not(.hidden)');
  ok('linked note opens in modal', (await page.inputValue('#noteTitle')) === 'قوانين نيوتن', await page.inputValue('#noteTitle'));
  ok('note extras injected in modal', await page.locator('#p13NoteExtras').count() === 1 && await page.locator('#p13NoteTpl').count() === 1 && await page.locator('#p13InsertNoteLink').count() === 1);
  ok('link picker excludes current note', await page.evaluate(() => !Array.from(document.querySelectorAll('#p13InsertNoteLink option')).some(o => o.value === 'note_1002')));
  await shot('04-note-modal-linked');
  await page.locator('#noteModal button[onclick="closeNoteModal()"]').click();

  // templates
  await page.locator('#tab-notes button[onclick="openNoteModal()"]').click();
  await page.waitForSelector('#noteModal:not(.hidden)');
  await page.selectOption('#p13NoteTpl', '1');
  const tplContent = await page.inputValue('#noteContent');
  ok('template fills content', tplContent.startsWith('القانون:'), JSON.stringify(tplContent.slice(0, 25)));
  ok('template fills empty title', (await page.inputValue('#noteTitle')).startsWith('معادلة:'));
  await page.selectOption('#p13NoteTpl', '2');
  const tpl2 = await page.inputValue('#noteContent');
  ok('second template replaces content after confirm', tpl2.startsWith('الخصائص:'), JSON.stringify(tpl2.slice(0, 25)));
  await page.selectOption('#p13NoteTpl', '');
  const afterPlaceholder = await page.inputValue('#noteContent');
  ok('placeholder selection does not apply a template', afterPlaceholder.startsWith('الخصائص:'), JSON.stringify(afterPlaceholder.slice(0, 25)));
  await page.selectOption('#p13InsertNoteLink', 'note_1002');
  ok('[[note_id]] token inserted', (await page.inputValue('#noteContent')).includes('[[note_1002]]'));
  await shot('05-note-modal-template');

  // save note and PDF export
  await page.fill('#noteTitle', 'اختبار PDF');
  await page.fill('#noteContent', 'محتوى تجريبي\nسطر ثانٍ مع رابط [[note_1002]]');
  await page.locator('#noteModal button[onclick="saveNote()"]').click();
  await page.waitForTimeout(300);
  ok('saved note saved state', (await page.evaluate(() => appState.notes.length)) === 3);
  ok('notes list re-decorated after save', await page.locator('[data-p13-note] button.p13-note-link').count() === 1);
  const pdfBtn = page.locator('#p13NotesExportBtn');
  ok('PDF button present in notes tab', await pdfBtn.count() === 1);
  ok('PDF button placed in tab header', await page.evaluate(() => { const b = document.getElementById('p13NotesExportBtn'); return !!(b && b.closest('#tab-notes') && b.parentElement && b.parentElement.className.includes('flex')); }));
  await shot('06-notes-tab');

  const dlPromise = page.waitForEvent('download', { timeout: 60000 }).catch(e => null);
  await pdfBtn.click();
  const dl = await dlPromise;
  if (dl) {
    const fname = dl.suggestedFilename();
    const p = 'p13-test/shots/' + fname;
    await dl.saveAs(p);
    const size = fs.statSync(p).size;
    ok('PDF downloaded with expected filename', /^study-notes-\d{4}-\d{2}-\d{2}\.pdf$/.test(fname), fname);
    ok('PDF file non-trivial size', size > 5000, size + ' bytes');
  } else {
    ok('PDF download event fired', false, 'timeout');
  }
  await page.waitForTimeout(600);
  const toasts = await page.evaluate(() => p13stubToasts);
  ok('PDF success toast shown', toasts.some(t => t.includes('تم تصدير PDF')), toasts.join(' | '));
  ok('no PDF failure toast', !toasts.some(t => t.includes('تعذّر')), toasts.join(' | '));
  await shot('07-after-pdf');

  ok('no page/console errors', errors.length === 0, errors.join(' || '));
  fs.mkdirSync('p13-test/shots', { recursive: true });
  fs.writeFileSync('p13-test-result.txt', results.join('\n') + '\n\nERRORS:\n' + (errors.join('\n') || '(none)') + '\n');
  await browser.close();
})().catch(e => {
  fs.writeFileSync('p13-test-result.txt', 'TEST CRASH: ' + ((e && e.stack) || e) + '\n');
  process.exit(1);
});

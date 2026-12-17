/**
 * ============================================================================
 * AI 萬用年曆 (ai-art-calendar) — Google Apps Script 雲端同步與 Gemini Skill 寫入後端
 * ============================================================================
 * 綁定試算表結構：
 * 1. 工作表「每日記事」(Days)：
 *    A: 日期 (YYYY-MM-DD)
 *    B: 行事安排摘要 (可讀文字)
 *    C: 待辦事項摘要 (可讀文字)
 *    D: 註記與隨筆備忘 (純文字 Memo)
 *    E: 休假標記 (holiday / workday / 空)
 *    F: 結構化 JSON (保存完整 id, color, done, updatedAt 供無損雙向同步)
 *    G: 最後更新時間
 *
 * 2. 工作表「本週重點備忘」(WeekMemos)：
 *    A: 週次代碼 (如 2026-11-W2)
 *    B: 本週重點內容
 *    C: 最後更新時間
 */

const SHEET_DAYS = '每日記事';
const SHEET_WEEKS = '本週重點備忘';
const SHEET_ART = '月份畫作設定';
const SHEET_SETTINGS = '系統設定';
const VALID_COLORS = ['sky', 'emerald', 'amber', 'rose', 'violet'];
const ART_CHUNK_SIZE = 45000;
const ART_MAX_CHUNKS = 5;

/**
 * 🔑 首次啟用 Google 日曆同步授權專用（在 Apps Script 編輯器頂端直接點「▶ 執行」即可一鍵核准日曆權限）
 */
function authorizeGoogleCalendar() {
  const cal = CalendarApp.getDefaultCalendar();
  const { ss, daysSheet } = ensureSheets();
  const data = readAllCalendarData();
  const res = pullFromGoogleCalendar(daysSheet, data.days, true);
  Logger.log('✅ Google 日曆雙向橋接授權成功！日曆：' + (cal ? cal.getName() : '') + '，同步結果：' + JSON.stringify(res));
}

function ensureSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let daysSheet = ss.getSheetByName(SHEET_DAYS);
  if (!daysSheet) {
    // 若預設有「工作表1」或「Sheet1」且為空，直接改名使用
    const first = ss.getSheets()[0];
    if (first && first.getLastRow() === 0) {
      first.setName(SHEET_DAYS);
      daysSheet = first;
    } else {
      daysSheet = ss.insertSheet(SHEET_DAYS);
    }
    daysSheet.appendRow([
      '日期 (YYYY-MM-DD)',
      '🕒 行事安排',
      '☑️ 待辦事項',
      '📝 註記與隨筆備忘',
      '🏖️ 休假/補班',
      '結構化資料 (JSON)',
      '最後更新時間'
    ]);
    daysSheet.setFrozenRows(1);
    daysSheet.getRange('A1:G1').setFontWeight('bold').setBackground('#0f172a').setFontColor('#f8fafc');
    daysSheet.setColumnWidth(1, 120);
    daysSheet.setColumnWidth(2, 240);
    daysSheet.setColumnWidth(3, 220);
    daysSheet.setColumnWidth(4, 280);
    daysSheet.setColumnWidth(5, 100);
    daysSheet.setColumnWidth(6, 180);
    daysSheet.setColumnWidth(7, 160);
  }

  let weeksSheet = ss.getSheetByName(SHEET_WEEKS);
  if (!weeksSheet) {
    weeksSheet = ss.insertSheet(SHEET_WEEKS);
    weeksSheet.appendRow(['週次代碼 (YYYY-MM-W#)', '🎯 本週重點備忘', '最後更新時間']);
    weeksSheet.setFrozenRows(1);
    weeksSheet.getRange('A1:C1').setFontWeight('bold').setBackground('#0f172a').setFontColor('#f8fafc');
    weeksSheet.setColumnWidth(1, 150);
    weeksSheet.setColumnWidth(2, 400);
    weeksSheet.setColumnWidth(3, 160);
  }

  let artSheet = ss.getSheetByName(SHEET_ART);
  if (!artSheet) {
    artSheet = ss.insertSheet(SHEET_ART);
    artSheet.appendRow([
      '年月 (YYYY-MM)',
      '🎨 畫作題詞',
      '📐 顯示模式',
      '🎯 焦點位置 (posY)',
      '更新時間戳 (updatedAt)',
      '最後更新時間',
      '圖檔分段1',
      '圖檔分段2',
      '圖檔分段3',
      '圖檔分段4',
      '圖檔分段5'
    ]);
    artSheet.setFrozenRows(1);
    artSheet.getRange('A1:K1').setFontWeight('bold').setBackground('#0f172a').setFontColor('#f8fafc');
    artSheet.setColumnWidth(1, 120);
    artSheet.setColumnWidth(2, 220);
    artSheet.setColumnWidth(3, 100);
    artSheet.setColumnWidth(4, 120);
    artSheet.setColumnWidth(5, 140);
    artSheet.setColumnWidth(6, 160);
  }

  let settingsSheet = ss.getSheetByName(SHEET_SETTINGS);
  if (!settingsSheet) {
    settingsSheet = ss.insertSheet(SHEET_SETTINGS);
    populateSettingsSheet(settingsSheet);
  }

  return { ss, daysSheet, weeksSheet, artSheet, settingsSheet };
}

/**
 * 初始化「系統設定」分頁內容（供複製範本分享給親友時直接查看與記錄個人 Web App 網址）
 */
function populateSettingsSheet(sheet) {
  sheet.clear();
  const rows = [
    ['項目', '設定值 / 操作說明'],
    ['我的專屬 Web App 網址 (/exec)', '（部署完成後，請將產生的 https://script.google.com/macros/s/.../exec 網址貼到此處備忘）'],
    ['步驟 1：建立自己的副本', '點選 Google 試算表左上角「檔案」➔「建立副本」，存到您自己的 Google 雲端硬碟。'],
    ['步驟 2：設定 API 存取密鑰 (API_TOKEN)', '開啟「擴充功能」➔「Apps Script」➔ 選取函式「setupApiToken」執行一次產生密鑰（或於「專案設定 → 指令碼屬性」手動新增 API_TOKEN）。'],
    ['步驟 3：部署為網頁應用程式', '在 Apps Script 右上角「部署」➔「新增部署作業」➔ 類型選「網頁應用程式」、執行身分選「我」、誰可以存取選「所有人」。'],
    ['步驟 4：啟用 Google 日曆橋接（選用）', '在 Apps Script 編輯器上方函式選單選擇 authorizeGoogleCalendar，點「▶ 執行」並完成授權。'],
    ['步驟 5：連結到 AI 萬用年曆 PWA', '打開年曆網頁，點選頂部「⚙️」➔「🔗」或「☁️」，貼上您的 /exec 網址與 API_TOKEN 並儲存即可開始同步！']
  ];
  sheet.getRange(1, 1, rows.length, 2).setValues(rows);
  sheet.setFrozenRows(1);
  sheet.getRange('A1:B1').setFontWeight('bold').setBackground('#0f172a').setFontColor('#f8fafc');
  sheet.getRange('A2:B2').setBackground('#fef9c3').setFontWeight('bold');
  sheet.setColumnWidth(1, 240);
  sheet.setColumnWidth(2, 680);
  sheet.getRange('A1:B' + rows.length).setWrap(true);
}

/**
 * 🧹 一鍵清空試算表資料（僅保留標題列與「系統設定」導引分頁，方便製作乾淨副本分享給親友）
 */
function resetTemplateForSharing() {
  const { daysSheet, weeksSheet, artSheet, settingsSheet } = ensureSheets();
  [daysSheet, weeksSheet, artSheet].forEach((sh) => {
    const lastRow = sh.getLastRow();
    if (lastRow > 1) {
      sh.deleteRows(2, lastRow - 1);
    }
  });
  populateSettingsSheet(settingsSheet);
  Logger.log('✅ 已清空每日記事、本週重點備忘與月份畫作資料，並更新系統設定分頁，可安心分享此副本！');
}

function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function getTodayDateStr() {
  return Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd');
}

function getNowTimestampStr() {
  return Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd HH:mm:ss');
}

/**
 * 解析 Gemini Skill 連結或使用者輸入的行程字串
 * 支援格式：
 * - "09:00~10:30|門診會議|sky;14:00|準備簡報|emerald"
 * - "09:00 門診會議; 14:00~16:00 演講"
 * - JSON 陣列字串
 */
function parseSchedulesParam(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  const str = String(raw).trim();
  if (!str) return [];

  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return parsed;
    } catch (_) {}
  }

  const items = str.split(/[;\n]+/).map(s => s.trim()).filter(Boolean);
  const result = [];

  for (const item of items) {
    if (item.includes('|')) {
      const parts = item.split('|').map(p => p.trim());
      let timePart = parts[0] || '';
      let textPart = parts[1] || '';
      let colorPart = (parts[2] || 'sky').toLowerCase();

      // 若第一欄不是時間格式而是文字，自動對調
      if (timePart && !/^\d{1,2}:\d{2}/.test(timePart) && /^\d{1,2}:\d{2}/.test(textPart)) {
        const tmp = timePart;
        timePart = textPart;
        textPart = tmp;
      }
      if (!textPart && timePart && !/^\d{1,2}:\d{2}/.test(timePart)) {
        textPart = timePart;
        timePart = '';
      }
      if (!textPart) continue;

      let startTime = '';
      let endTime = '';
      if (timePart.includes('~') || timePart.includes('-')) {
        const [st, et] = timePart.split(/[~-]/).map(t => t.trim());
        startTime = normalizeTimeStr(st);
        endTime = normalizeTimeStr(et);
      } else {
        startTime = normalizeTimeStr(timePart);
      }

      if (!VALID_COLORS.includes(colorPart)) colorPart = 'sky';
      result.push({
        id: makeId(),
        time: startTime,
        endTime: endTime,
        text: textPart,
        color: colorPart
      });
    } else {
      // 支援 "09:00~10:30 門診會議" 或 "09:00 門診會議" 或純文字
      const m = item.match(/^(\d{1,2}:\d{2})(?:\s*[~-]\s*(\d{1,2}:\d{2}))?\s+(.+)$/);
      if (m) {
        result.push({
          id: makeId(),
          time: normalizeTimeStr(m[1]),
          endTime: m[2] ? normalizeTimeStr(m[2]) : '',
          text: m[3].trim(),
          color: 'sky'
        });
      } else {
        result.push({
          id: makeId(),
          time: '',
          endTime: '',
          text: item,
          color: 'sky'
        });
      }
    }
  }
  return result;
}

function normalizeTimeStr(t) {
  if (!t) return '';
  const m = String(t).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return '';
  return String(m[1]).padStart(2, '0') + ':' + m[2];
}

/**
 * 解析待辦事項參數
 * 支援格式：
 * - "準備簡報;買高鐵票;印講義"
 * - JSON 陣列字串
 */
function parseTodosParam(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  const str = String(raw).trim();
  if (!str) return [];

  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return parsed;
    } catch (_) {}
  }

  return str
    .split(/[;\n|]+/)
    .map(s => s.trim())
    .filter(Boolean)
    .map(text => {
      let done = false;
      let cleanText = text;
      if (/^(\[x\]|\[v\]|✓|✔)/i.test(cleanText)) {
        done = true;
        cleanText = cleanText.replace(/^(\[x\]|\[v\]|✓|✔)\s*/i, '');
      } else if (/^(\[\s*\])/.test(cleanText)) {
        cleanText = cleanText.replace(/^(\[\s*\])\s*/, '');
      }
      return {
        id: makeId(),
        text: cleanText,
        done: done
      };
    });
}

function formatSchedulesReadable(schedules) {
  if (!Array.isArray(schedules) || schedules.length === 0) return '';
  return schedules
    .map(s => {
      const t = s.time && s.endTime ? `${s.time}~${s.endTime}` : (s.time || '全天');
      return `${t} ${s.text} [${s.color || 'sky'}]`;
    })
    .join('\n');
}

function formatTodosReadable(todos) {
  if (!Array.isArray(todos) || todos.length === 0) return '';
  return todos
    .map(t => `${t.done ? '[✓]' : '[ ]'} ${t.text}`)
    .join('\n');
}

/**
 * 讀取試算表中所有的 days 與 weekMemos
 */
function readAllCalendarData() {
  const { daysSheet, weeksSheet, artSheet } = ensureSheets();
  const days = {};
  const weekMemos = {};
  const monthArt = {};

  const dLast = daysSheet.getLastRow();
  if (dLast >= 2) {
    const maxCols = Math.max(12, daysSheet.getLastColumn());
    const rows = daysSheet.getRange(2, 1, dLast - 1, Math.min(12, maxCols)).getValues();
    for (const row of rows) {
      let dateKey = row[0];
      if (dateKey instanceof Date) {
        dateKey = Utilities.formatDate(dateKey, 'Asia/Taipei', 'yyyy-MM-dd');
      } else {
        dateKey = String(dateKey || '').trim();
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;

      const memoCell = String(row[3] ?? '');
      const holidayCell = String(row[4] ?? '').trim() || null;
      const jsonCell = String(row[5] ?? '').trim();
      const memoImgJoined = [row[7], row[8], row[9], row[10], row[11]]
        .map(c => String(c || ''))
        .join('')
        .trim();
      let parsedMemoImages = [];
      if (memoImgJoined.startsWith('[')) {
        try {
          const arr = JSON.parse(memoImgJoined);
          if (Array.isArray(arr)) parsedMemoImages = arr;
        } catch (_) {}
      }

      let rec = {
        schedules: [],
        todos: [],
        memo: memoCell,
        memoImages: parsedMemoImages,
        customHoliday: holidayCell,
        syncedGcalIds: [],
        updatedAt: 0
      };

      if (jsonCell) {
        try {
          const parsed = JSON.parse(jsonCell);
          rec = {
            schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
            todos: Array.isArray(parsed.todos) ? parsed.todos : [],
            memo: memoCell !== '' ? memoCell : String(parsed.memo ?? ''),
            memoImages: parsedMemoImages.length > 0 ? parsedMemoImages : (Array.isArray(parsed.memoImages) ? parsed.memoImages : []),
            customHoliday: holidayCell || parsed.customHoliday || null,
            syncedGcalIds: Array.isArray(parsed.syncedGcalIds) ? parsed.syncedGcalIds : [],
            updatedAt: Number(parsed.updatedAt) || 0
          };
        } catch (_) {}
      }
      days[dateKey] = rec;
    }
  }

  const wLast = weeksSheet.getLastRow();
  if (wLast >= 2) {
    const wRows = weeksSheet.getRange(2, 1, wLast - 1, 3).getValues();
    for (const row of wRows) {
      const wKey = String(row[0] || '').trim();
      if (!wKey) continue;
      weekMemos[wKey] = String(row[1] ?? '');
    }
  }

  if (artSheet) {
    const aLast = artSheet.getLastRow();
    if (aLast >= 2) {
      const aRows = artSheet.getRange(2, 1, aLast - 1, 11).getValues();
      for (const row of aRows) {
        let ymKey = row[0];
        if (ymKey instanceof Date) {
          ymKey = Utilities.formatDate(ymKey, 'Asia/Taipei', 'yyyy-MM');
        } else {
          ymKey = String(ymKey || '').trim();
        }
        if (!/^\d{4}-\d{2}$/.test(ymKey)) continue;

        const caption = String(row[1] ?? '');
        const fitMode = String(row[2] || 'cover').trim() === 'contain' ? 'contain' : 'cover';
        const posY = row[3] !== '' && row[3] !== null && row[3] !== undefined ? Number(row[3]) : 50;
        const updatedAt = Number(row[4]) || 0;
        const joinedDataUrl = [row[6], row[7], row[8], row[9], row[10]]
          .map(c => String(c || ''))
          .join('');

        monthArt[ymKey] = {
          caption: caption,
          fitMode: fitMode,
          posY: Number.isFinite(posY) ? posY : 50,
          customDataUrl: joinedDataUrl.startsWith('data:image/') ? joinedDataUrl : null,
          updatedAt: updatedAt
        };
      }
    }
  }

  return { days, weekMemos, monthArt, serverTime: Date.now() };
}

/**
 * 將單日記錄寫回或更新至「每日記事」工作表
 */
function saveDayRecordToSheet(daysSheet, dateStr, dayRec) {
  const memoImages = Array.isArray(dayRec.memoImages) ? dayRec.memoImages : [];
  const cleanRec = {
    schedules: Array.isArray(dayRec.schedules) ? dayRec.schedules : [],
    todos: Array.isArray(dayRec.todos) ? dayRec.todos : [],
    memo: String(dayRec.memo ?? ''),
    customHoliday: dayRec.customHoliday || null,
    syncedGcalIds: Array.isArray(dayRec.syncedGcalIds) ? [...new Set(dayRec.syncedGcalIds)] : [],
    updatedAt: Number(dayRec.updatedAt) || Date.now()
  };

  cleanRec.schedules.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));

  const imgChunks = ['', '', '', '', ''];
  if (memoImages.length > 0) {
    const rawImgsJson = JSON.stringify(memoImages);
    if (rawImgsJson.length <= ART_CHUNK_SIZE * ART_MAX_CHUNKS) {
      for (let i = 0; i < ART_MAX_CHUNKS; i++) {
        imgChunks[i] = rawImgsJson.slice(i * ART_CHUNK_SIZE, (i + 1) * ART_CHUNK_SIZE);
      }
    }
  }

  const rowValues = [
    dateStr,
    formatSchedulesReadable(cleanRec.schedules),
    formatTodosReadable(cleanRec.todos),
    cleanRec.memo,
    cleanRec.customHoliday || '',
    JSON.stringify(cleanRec),
    getNowTimestampStr(),
    imgChunks[0],
    imgChunks[1],
    imgChunks[2],
    imgChunks[3],
    imgChunks[4]
  ];

  const fullRec = { ...cleanRec, memoImages: imgChunks[0] ? memoImages : [] };

  const lastRow = daysSheet.getLastRow();
  if (lastRow >= 2) {
    const dateCol = daysSheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < dateCol.length; i++) {
      let existingDate = dateCol[i][0];
      if (existingDate instanceof Date) {
        existingDate = Utilities.formatDate(existingDate, 'Asia/Taipei', 'yyyy-MM-dd');
      } else {
        existingDate = String(existingDate || '').trim();
      }
      if (existingDate === dateStr) {
        daysSheet.getRange(i + 2, 1, 1, 12).setValues([rowValues]);
        return fullRec;
      }
    }
  }

  daysSheet.appendRow(rowValues);
  return fullRec;
}

function saveWeekMemoToSheet(weeksSheet, weekKey, memoText) {
  const lastRow = weeksSheet.getLastRow();
  const rowValues = [weekKey, String(memoText ?? ''), getNowTimestampStr()];
  if (lastRow >= 2) {
    const keyCol = weeksSheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < keyCol.length; i++) {
      if (String(keyCol[i][0] || '').trim() === weekKey) {
        weeksSheet.getRange(i + 2, 1, 1, 3).setValues([rowValues]);
        return;
      }
    }
  }
  weeksSheet.appendRow(rowValues);
}

function saveMonthArtToSheet(artSheet, ymKey, artRec) {
  if (!artSheet || !/^\d{4}-\d{2}$/.test(ymKey)) return null;
  const rawUrl = String(artRec.customDataUrl || '');
  const chunks = ['', '', '', '', ''];
  if (rawUrl.startsWith('data:image/') && rawUrl.length <= ART_CHUNK_SIZE * ART_MAX_CHUNKS) {
    for (let i = 0; i < ART_MAX_CHUNKS; i++) {
      chunks[i] = rawUrl.slice(i * ART_CHUNK_SIZE, (i + 1) * ART_CHUNK_SIZE);
    }
  }

  const cleanArt = {
    caption: String(artRec.caption ?? ''),
    fitMode: artRec.fitMode === 'contain' ? 'contain' : 'cover',
    posY: Number.isFinite(Number(artRec.posY)) ? Number(artRec.posY) : 50,
    customDataUrl: chunks[0] ? chunks.join('') : null,
    updatedAt: Number(artRec.updatedAt) || Date.now()
  };

  const rowValues = [
    ymKey,
    cleanArt.caption,
    cleanArt.fitMode,
    cleanArt.posY,
    cleanArt.updatedAt,
    getNowTimestampStr(),
    chunks[0],
    chunks[1],
    chunks[2],
    chunks[3],
    chunks[4]
  ];

  const lastRow = artSheet.getLastRow();
  if (lastRow >= 2) {
    const keyCol = artSheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < keyCol.length; i++) {
      let existingKey = keyCol[i][0];
      if (existingKey instanceof Date) {
        existingKey = Utilities.formatDate(existingKey, 'Asia/Taipei', 'yyyy-MM');
      } else {
        existingKey = String(existingKey || '').trim();
      }
      if (existingKey === ymKey) {
        artSheet.getRange(i + 2, 1, 1, 11).setValues([rowValues]);
        return cleanArt;
      }
    }
  }
  artSheet.appendRow(rowValues);
  return cleanArt;
}

/**
 * ============================================================================
 * Google Calendar (Google 日曆) 智慧雙向橋接 (支援手機 Gemini 語音/文字免複製直寫)
 * ============================================================================
 */
function detectGcalColorAndCleanTitle(rawTitle) {
  let text = String(rawTitle || '').trim();
  let color = 'sky';

  const tagMatch = text.match(/\[(sky|rose|emerald|amber|violet)\]$/i);
  if (tagMatch) {
    color = tagMatch[1].toLowerCase();
    text = text.replace(/\s*\[(sky|rose|emerald|amber|violet)\]$/i, '').trim();
    return { text, color };
  }

  if (/重要|緊急|演講|截稿|發表|手術|急診|紅字/i.test(text)) {
    color = 'rose';
  } else if (/單車|騎車|環島|運動|跑步|登山|旅行|出遊|聚餐|家庭|休假/i.test(text)) {
    color = 'emerald';
  } else if (/AI|寫作|創作|靈感|閱讀|讀書|繪圖|研究/i.test(text)) {
    color = 'violet';
  } else if (/門診|看診|會議|開會|巡房|討論|教學/i.test(text)) {
    color = 'sky';
  }

  return { text, color };
}

/**
 * 從使用者的預設 Google 日曆拉取近期與未來活動 (-14 天 ~ +90 天) 並自動轉入萬用年曆
 * 支援標題或說明中包含 [待辦] / TODO: 與 [備忘] / MEMO: 自動分流至三欄
 */
function pullFromGoogleCalendar(daysSheet, currentDays, force = false) {
  try {
    const cache = CacheService.getScriptCache();
    if (!force && cache) {
      const lastPull = Number(cache.get('last_gcal_pull_ts') || 0);
      if (Date.now() - lastPull < 40000) {
        return false;
      }
    }

    const cal = CalendarApp.getDefaultCalendar();
    if (!cal) return false;

    const nowMs = Date.now();
    const startWin = new Date(nowMs - 14 * 86400000);
    const endWin = new Date(nowMs + 90 * 86400000);
    const events = cal.getEvents(startWin, endWin);
    const dirtyDates = new Set();

    for (const ev of events) {
      const gcalId = ev.getId();
      const rawTitle = String(ev.getTitle() || '').trim();
      if (!rawTitle) continue;

      const startDt = ev.getStartTime();
      const endDt = ev.getEndTime();
      const dateStr = Utilities.formatDate(startDt, 'Asia/Taipei', 'yyyy-MM-dd');

      if (!currentDays[dateStr]) {
        currentDays[dateStr] = {
          schedules: [],
          todos: [],
          memo: '',
          customHoliday: null,
          syncedGcalIds: [],
          updatedAt: 0
        };
      }
      const dayRec = currentDays[dateStr];
      if (!Array.isArray(dayRec.syncedGcalIds)) dayRec.syncedGcalIds = [];

      // 若此 Google Calendar Event ID 已經匯入過，不重複匯入（避免使用者在萬用年曆刪除後又復活）
      if (dayRec.syncedGcalIds.includes(gcalId) || dayRec.schedules.some(s => s.gcalId === gcalId)) {
        continue;
      }

      dayRec.syncedGcalIds.push(gcalId);
      let changed = true;

      // 1. 檢查標題是否為專門的 [待辦] / TODO: 或 [備忘] / MEMO:
      const todoTitleMatch = rawTitle.match(/^(?:\[待辦\]|\[TODO\]|TODO|待辦|待辦事項)\s*[:：]?\s*(.+)$/i);
      const memoTitleMatch = rawTitle.match(/^(?:\[備忘\]|\[註記\]|\[MEMO\]|MEMO|NOTE|備忘|註記)\s*[:：]?\s*(.+)$/i);

      if (todoTitleMatch) {
        const todoItems = parseTodosParam(todoTitleMatch[1]);
        for (const t of todoItems) {
          if (!dayRec.todos.some(ex => ex.text === t.text)) {
            dayRec.todos.push(t);
          }
        }
      } else if (memoTitleMatch) {
        const mText = memoTitleMatch[1].trim();
        if (mText && (!dayRec.memo || !dayRec.memo.includes(mText))) {
          dayRec.memo = dayRec.memo ? (dayRec.memo.trim() + '\n' + mText) : mText;
        }
      } else {
        // 一般日曆行程 -> 轉入「🕒 行事安排」
        let startTime = '';
        let endTime = '';
        if (!ev.isAllDayEvent()) {
          startTime = Utilities.formatDate(startDt, 'Asia/Taipei', 'HH:mm');
          endTime = Utilities.formatDate(endDt, 'Asia/Taipei', 'HH:mm');
          if (endTime === startTime) endTime = '';
        }
        const { text: cleanTitle, color } = detectGcalColorAndCleanTitle(rawTitle);
        const existingSched = dayRec.schedules.find(
          s => s.text === cleanTitle && (s.time === startTime || (!s.time && !startTime))
        );
        if (existingSched) {
          existingSched.gcalId = gcalId;
          if (!existingSched.endTime && endTime) existingSched.endTime = endTime;
        } else if (cleanTitle) {
          dayRec.schedules.push({
            id: makeId(),
            time: startTime,
            endTime: endTime,
            text: cleanTitle,
            color: color,
            gcalId: gcalId
          });
        }
      }

      // 2. 解析活動「說明 (Description)」：支援同時夾帶 TODO: 與 MEMO:
      const rawDesc = String(ev.getDescription() || '').trim();
      if (rawDesc && !rawDesc.includes('[AI萬用年曆自動同步]')) {
        const plainDesc = rawDesc
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<\/p>/gi, '\n')
          .replace(/<[^>]+>/g, '')
          .trim();

        for (const line of plainDesc.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          const tMatch = trimmed.match(/^(?:TODO|待辦|待辦事項)\s*[:：]\s*(.+)$/i);
          const mMatch = trimmed.match(/^(?:MEMO|NOTE|備忘|註記|註記備忘)\s*[:：]\s*(.+)$/i);
          if (tMatch) {
            for (const t of parseTodosParam(tMatch[1])) {
              if (!dayRec.todos.some(ex => ex.text === t.text)) {
                dayRec.todos.push(t);
              }
            }
          } else if (mMatch) {
            const mVal = mMatch[1].trim();
            if (mVal && (!dayRec.memo || !dayRec.memo.includes(mVal))) {
              dayRec.memo = dayRec.memo ? (dayRec.memo.trim() + '\n' + mVal) : mVal;
            }
          } else if (!dayRec.memo || !dayRec.memo.includes(trimmed)) {
            dayRec.memo = dayRec.memo ? (dayRec.memo.trim() + '\n' + trimmed) : trimmed;
          }
        }
      }

      if (changed) {
        dayRec.updatedAt = Date.now();
        dirtyDates.add(dateStr);
      }
    }

    for (const dStr of dirtyDates) {
      currentDays[dStr] = saveDayRecordToSheet(daysSheet, dStr, currentDays[dStr]);
    }

    if (cache) {
      cache.put('last_gcal_pull_ts', String(Date.now()), 120);
    }
    return { ok: true, importedDates: dirtyDates.size, totalEventsScanned: events.length };
  } catch (err) {
    console.warn('Google Calendar pull skipped:', err);
    return { ok: false, error: String(err.message || err) };
  }
}

/**
 * 將萬用年曆新增的行程同步寫回 Google 日曆 (避免重複建立)
 */
function pushDaySchedulesToGoogleCalendar(dateStr, dayRec) {
  try {
    if (!dayRec || !Array.isArray(dayRec.schedules) || dayRec.schedules.length === 0) return false;
    const unsynced = dayRec.schedules.filter(s => s && s.text && !s.gcalId);
    if (unsynced.length === 0) return false;

    const cal = CalendarApp.getDefaultCalendar();
    if (!cal) return false;

    const [y, m, d] = dateStr.split('-').map(Number);
    const dayStart = new Date(y, m - 1, d, 0, 0, 0);
    const dayEnd = new Date(y, m - 1, d, 23, 59, 59);
    const existingEvents = cal.getEvents(dayStart, dayEnd);
    if (!Array.isArray(dayRec.syncedGcalIds)) dayRec.syncedGcalIds = [];

    let modified = false;
    for (const s of unsynced) {
      const cleanText = String(s.text || '').trim();
      if (!cleanText) continue;

      const matchedEv = existingEvents.find(ev => String(ev.getTitle() || '').trim() === cleanText);
      if (matchedEv) {
        const evId = matchedEv.getId();
        s.gcalId = evId;
        if (!dayRec.syncedGcalIds.includes(evId)) dayRec.syncedGcalIds.push(evId);
        modified = true;
        continue;
      }

      let createdEv = null;
      const startMatch = String(s.time || '').trim().match(/^(\d{1,2}):(\d{2})$/);
      if (startMatch) {
        const sh = Number(startMatch[1]);
        const sm = Number(startMatch[2]);
        const startDt = new Date(y, m - 1, d, sh, sm, 0);
        let endDt = new Date(startDt.getTime() + 60 * 60 * 1000);
        const endMatch = String(s.endTime || '').trim().match(/^(\d{1,2}):(\d{2})$/);
        if (endMatch) {
          const candidateEnd = new Date(y, m - 1, d, Number(endMatch[1]), Number(endMatch[2]), 0);
          if (candidateEnd > startDt) endDt = candidateEnd;
        }
        createdEv = cal.createEvent(cleanText, startDt, endDt, {
          description: '[AI萬用年曆自動同步]'
        });
      } else {
        createdEv = cal.createAllDayEvent(cleanText, new Date(y, m - 1, d, 12, 0, 0), {
          description: '[AI萬用年曆自動同步]'
        });
      }

      if (createdEv) {
        const newId = createdEv.getId();
        s.gcalId = newId;
        if (!dayRec.syncedGcalIds.includes(newId)) dayRec.syncedGcalIds.push(newId);
        modified = true;
      }
    }
    return modified;
  } catch (err) {
    console.warn('Google Calendar push skipped:', err);
    return false;
  }
}

/**
 * 固定時間字串比對，降低時序側錄風險
 */
function _constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length === 0 || b.length === 0) return false;
  const maxLen = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < maxLen; i++) {
    const ca = i < a.length ? a.charCodeAt(i) : 0;
    const cb = i < b.length ? b.charCodeAt(i) : 0;
    diff |= ca ^ cb;
  }
  return diff === 0;
}

/**
 * 驗證請求帶入的 API_TOKEN（未設定伺服器密鑰時 fail-closed 拒絕存取）
 */
function _verifyApiToken(providedToken) {
  const expected = String(
    PropertiesService.getScriptProperties().getProperty('API_TOKEN') || ''
  ).trim();

  if (!expected) {
    return {
      ok: false,
      code: 503,
      error: '伺服器尚未設定 API_TOKEN，請先至 Apps Script「專案設定 → 指令碼屬性」新增 API_TOKEN（或執行一次 setupApiToken 自動產生）'
    };
  }

  if (typeof providedToken !== 'string' || !_constantTimeEqual(providedToken.trim(), expected)) {
    return {
      ok: false,
      code: 403,
      error: '未授權：API 密鑰無效或缺失'
    };
  }

  return { ok: true };
}

/**
 * 初次啟用時在 Apps Script 編輯器手動執行一次，自動產生高強度 API_TOKEN
 * （若已存在則不覆寫，避免誤鎖現有裝置）
 */
function setupApiToken() {
  const props = PropertiesService.getScriptProperties();
  const existing = String(props.getProperty('API_TOKEN') || '').trim();
  if (existing) {
    Logger.log('⚠️ 已存在 API_TOKEN，未進行覆寫。若需輪替請先至「專案設定 → 指令碼屬性」手動移除舊值後再執行。');
    return;
  }
  const seed = Utilities.getUuid() + ':' + Utilities.getUuid() + ':' + Date.now();
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed);
  const token = Utilities.base64EncodeWebSafe(digest).replace(/=+$/, '');
  props.setProperty('API_TOKEN', token);
  Logger.log('✅ 已產生並儲存新的 API_TOKEN（請妥善複製保存，勿寫入公開程式碼）：');
  Logger.log(token);
}

/**
 * 供 google.script.run 驗證密鑰
 */
function verifyCalendarToken(token) {
  const auth = _verifyApiToken(token);
  if (!auth.ok) {
    return { ok: false, code: auth.code, error: auth.error };
  }
  return { ok: true, message: '密鑰驗證成功' };
}

/**
 * 核心：增量寫入 (Upsert) 單日行程、待辦事項、備忘錄與本週重點
 * 供 Gemini Skill 一鍵連結、網頁表單 (google.script.run) 與 API 呼叫
 */
function upsertCalendarEntry(payload) {
  const auth = _verifyApiToken(payload?.token);
  if (!auth.ok) {
    return { ok: false, code: auth.code, error: auth.error };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const { daysSheet, weeksSheet } = ensureSheets();
    const allData = readAllCalendarData();

    const dateStr = (payload.date && /^\d{4}-\d{2}-\d{2}$/.test(String(payload.date).trim()))
      ? String(payload.date).trim()
      : getTodayDateStr();

    const existing = allData.days[dateStr] || {
      schedules: [],
      todos: [],
      memo: '',
      customHoliday: null,
      updatedAt: 0
    };

    // 1. 合併行事安排 (Schedules)
    const incomingSchedules = parseSchedulesParam(payload.schedules || payload.sched);
    if (payload.replaceSchedules === true) {
      existing.schedules = incomingSchedules;
    } else {
      for (const s of incomingSchedules) {
        const dup = existing.schedules.find(
          ex => (s.id && ex.id === s.id) || (ex.time === s.time && ex.text === s.text)
        );
        if (dup) {
          dup.endTime = s.endTime || dup.endTime || '';
          dup.color = s.color || dup.color || 'sky';
        } else {
          existing.schedules.push({
            id: s.id || makeId(),
            time: s.time || '',
            endTime: s.endTime || '',
            text: s.text,
            color: VALID_COLORS.includes(s.color) ? s.color : 'sky'
          });
        }
      }
    }

    // 2. 合併待辦事項 (Todos)
    const incomingTodos = parseTodosParam(payload.todos || payload.todo);
    if (payload.replaceTodos === true) {
      existing.todos = incomingTodos;
    } else {
      for (const t of incomingTodos) {
        const dup = existing.todos.find(
          ex => (t.id && ex.id === t.id) || ex.text === t.text
        );
        if (dup) {
          if (typeof t.done === 'boolean') dup.done = t.done;
        } else {
          existing.todos.push({
            id: t.id || makeId(),
            text: t.text,
            done: Boolean(t.done)
          });
        }
      }
    }

    // 3. 合併註記備忘 (Memo)
    if (payload.memo !== undefined && payload.memo !== null && String(payload.memo).trim() !== '') {
      const newMemo = String(payload.memo).trim();
      const memoMode = payload.memoMode || 'append';
      if (memoMode === 'overwrite' || !existing.memo) {
        existing.memo = newMemo;
      } else if (!existing.memo.includes(newMemo)) {
        existing.memo = existing.memo.trim() + '\n' + newMemo;
      }
    }

    // 4. 休假標記
    if (payload.customHoliday !== undefined) {
      existing.customHoliday = payload.customHoliday === 'reset' ? null : payload.customHoliday;
    }

    existing.updatedAt = Date.now();
    pushDaySchedulesToGoogleCalendar(dateStr, existing);
    const savedRec = saveDayRecordToSheet(daysSheet, dateStr, existing);

    // 5. 若有傳入本週重點備忘 (weekKey + weekMemo)
    if (payload.weekKey && payload.weekMemo !== undefined) {
      saveWeekMemoToSheet(weeksSheet, String(payload.weekKey).trim(), String(payload.weekMemo));
    }

    return {
      ok: true,
      date: dateStr,
      record: savedRec,
      updatedAt: savedRec.updatedAt
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 批次同步 (供 AI 萬用年曆前端雙向同步呼叫)
 */
function syncCalendarBatch(payload) {
  const auth = _verifyApiToken(payload?.token);
  if (!auth.ok) {
    return { ok: false, code: auth.code, error: auth.error };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const { daysSheet, weeksSheet, artSheet } = ensureSheets();
    const current = readAllCalendarData();

    const incomingDays = payload.days || {};
    const replaceDayKeys = new Set(Array.isArray(payload.replaceDates) ? payload.replaceDates : []);

    for (const [dateStr, inRec] of Object.entries(incomingDays)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !inRec) continue;
      const hasContent =
        (Array.isArray(inRec.schedules) && inRec.schedules.length > 0) ||
        (Array.isArray(inRec.todos) && inRec.todos.length > 0) ||
        Boolean(inRec.memo && String(inRec.memo).trim()) ||
        (Array.isArray(inRec.memoImages) && inRec.memoImages.length > 0) ||
        Boolean(inRec.customHoliday);

      const cloudRec = current.days[dateStr];
      const isExplicitReplace = replaceDayKeys.has(dateStr);
      if (!cloudRec && !hasContent && !isExplicitReplace) continue;

      const inUpdated = Number(inRec.updatedAt) || 0;
      const cloudUpdated = Number(cloudRec?.updatedAt) || 0;
      const combinedGcalIds = [
        ...new Set([...(cloudRec?.syncedGcalIds || []), ...(inRec.syncedGcalIds || [])])
      ];

      // 嚴格以最新編輯時間戳 (inUpdated > cloudUpdated) 或明確操作變更 (replaceDates) 為準，絕不把舊裝置已刪除的項目合併復活
      if (!cloudRec || isExplicitReplace || (inUpdated > 0 && inUpdated > cloudUpdated) || (cloudUpdated === 0 && inUpdated === 0 && hasContent)) {
        const mergedMemoImages = Array.isArray(inRec.memoImages)
          ? inRec.memoImages
          : (Array.isArray(cloudRec?.memoImages) ? cloudRec.memoImages : []);
        const merged = {
          schedules: Array.isArray(inRec.schedules) ? inRec.schedules : [],
          todos: Array.isArray(inRec.todos) ? inRec.todos : [],
          memo: String(inRec.memo ?? ''),
          memoImages: mergedMemoImages,
          customHoliday: inRec.customHoliday || null,
          syncedGcalIds: combinedGcalIds,
          updatedAt: isExplicitReplace ? Math.max(inUpdated, cloudUpdated + 1, Date.now()) : (inUpdated || Date.now())
        };
        if (isExplicitReplace || inUpdated > cloudUpdated) {
          pushDaySchedulesToGoogleCalendar(dateStr, merged);
        }
        current.days[dateStr] = saveDayRecordToSheet(daysSheet, dateStr, merged);
      }
    }

    // 從 Google Calendar 拉取最新活動（自動轉為萬用年曆的行程 / 待辦 / 備忘）
    pullFromGoogleCalendar(daysSheet, current.days, Boolean(payload.forceGcal));

    const incomingWeeks = payload.weekMemos || {};
    for (const [wKey, wVal] of Object.entries(incomingWeeks)) {
      if (!wKey) continue;
      const text = String(wVal ?? '').trim();
      if (!text && !current.weekMemos[wKey]) continue;
      saveWeekMemoToSheet(weeksSheet, wKey, text);
      current.weekMemos[wKey] = text;
    }

    const incomingMonthArt = payload.monthArt || {};
    for (const [ymKey, inArt] of Object.entries(incomingMonthArt)) {
      if (!/^\d{4}-\d{2}$/.test(ymKey) || !inArt) continue;
      const cloudArt = current.monthArt[ymKey];
      const inUpdated = Number(inArt.updatedAt) || 0;
      const cloudUpdated = Number(cloudArt?.updatedAt) || 0;
      if (!cloudArt || inUpdated >= cloudUpdated) {
        const mergedArt = {
          caption: inArt.caption !== undefined ? String(inArt.caption) : (cloudArt?.caption || ''),
          fitMode: inArt.fitMode || cloudArt?.fitMode || 'cover',
          posY: inArt.posY !== undefined ? Number(inArt.posY) : (cloudArt?.posY ?? 50),
          customDataUrl: inArt.customDataUrl !== undefined ? inArt.customDataUrl : (cloudArt?.customDataUrl || null),
          updatedAt: Math.max(inUpdated, cloudUpdated + 1, Date.now())
        };
        const savedArt = saveMonthArtToSheet(artSheet, ymKey, mergedArt);
        if (savedArt) {
          current.monthArt[ymKey] = savedArt;
        }
      }
    }

    return {
      ok: true,
      days: current.days,
      weekMemos: current.weekMemos,
      monthArt: current.monthArt,
      serverTime: Date.now()
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 處理 HTTP GET：
 * 1. action=status -> 僅回傳公開健康檢查狀態
 * 2. 其他 -> 渲染不含既有行事曆機密資料的雲端快寫確認頁面 (實際送出仍需驗證 API_TOKEN)
 */
function doGet(e) {
  const params = (e && e.parameter) ? e.parameter : {};
  const action = params.action || '';

  if (action === 'status') {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, status: 'Calendar API is running', authRequired: true }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  const initialPayload = {
    date: params.date || getTodayDateStr(),
    schedules: parseSchedulesParam(params.sched || params.schedules || ''),
    todos: parseTodosParam(params.todo || params.todos || ''),
    memo: params.memo || '',
    memoMode: params.memoMode || 'append',
    weekKey: params.weekKey || '',
    weekMemo: params.weekMemo || '',
    autoWrite: params.auto !== '0' && Boolean(params.sched || params.schedules || params.todo || params.todos || params.memo || params.weekMemo)
  };

  const tpl = HtmlService.createTemplateFromFile('index');
  tpl.initialPayloadJson = JSON.stringify(initialPayload);
  return tpl
    .evaluate()
    .setTitle('AI 萬用年曆 — 雲端快寫與同步中心')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
}

/**
 * 處理 HTTP POST：
 * 強制驗證 body.token，支援 text/plain JSON body 以避開瀏覽器 CORS OPTIONS 預檢請求
 */
function doPost(e) {
  try {
    const rawBody = e?.postData?.contents || '{}';
    const body = JSON.parse(rawBody);
    const auth = _verifyApiToken(body?.token);
    if (!auth.ok) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, code: auth.code, error: auth.error }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const action = body.action || 'upsert';

    if (action === 'verifyToken') {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: true, message: '密鑰驗證成功' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'sync_pull' || action === 'sync' || action === 'get') {
      const { daysSheet } = ensureSheets();
      const data = readAllCalendarData();
      const gcalStatus = pullFromGoogleCalendar(daysSheet, data.days, Boolean(body.forceGcal));
      return ContentService
        .createTextOutput(JSON.stringify({ ok: true, gcalStatus, ...data }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'sync_batch' || action === 'sync_push') {
      const res = syncCalendarBatch(body);
      return ContentService
        .createTextOutput(JSON.stringify(res))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const res = upsertCalendarEntry(body);
    return ContentService
      .createTextOutput(JSON.stringify(res))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err.message || err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

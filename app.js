// ============================================================================
// AI 繪圖橫式萬年桌面月曆 (萬用年曆 + 每年獨立 12 月份畫作 + IndexedDB + PWA 支援)
// ============================================================================

const MONTH_THEMES = {
  1:  { en: 'JANUARY',   poetic: '端月', defaultTitle: '晨光破曉 · 迎向嶄新的一年',   theme: ['#0f172a', '#1e3a8a', '#38bdf8'] },
  2:  { en: 'FEBRUARY',  poetic: '花月', defaultTitle: '春櫻漫舞 · 溫暖團圓時節',     theme: ['#2e1065', '#831843', '#fb7185'] },
  3:  { en: 'MARCH',     poetic: '桐月', defaultTitle: '春風拂翠 · 萬物甦醒之詩',     theme: ['#064e3b', '#0f766e', '#34d399'] },
  4:  { en: 'APRIL',     poetic: '梅月', defaultTitle: '煙雨微醺 · 山林間的呼吸',     theme: ['#1e1b4b', '#312e81', '#818cf8'] },
  5:  { en: 'MAY',       poetic: '蒲月', defaultTitle: '初夏光影 · 迎風馳騁的公路',   theme: ['#14532d', '#15803d', '#86efac'] },
  6:  { en: 'JUNE',      poetic: '荔月', defaultTitle: '仲夏蔚藍 · 海岸線的微風',     theme: ['#0c4a6e', '#0284c7', '#7dd3fc'] },
  7:  { en: 'JULY',      poetic: '瓜月', defaultTitle: '盛夏璀璨 · 星空下的奇想',     theme: ['#3b0764', '#6d28d9', '#c084fc'] },
  8:  { en: 'AUGUST',    poetic: '桂月', defaultTitle: '流金歲月 · 午後的山城雲海',   theme: ['#451a03', '#b45309', '#fbbf24'] },
  9:  { en: 'SEPTEMBER', poetic: '菊月', defaultTitle: '秋高氣爽 · 銀白月光與桂花香', theme: ['#1e293b', '#334155', '#f8fafc'] },
  10: { en: 'OCTOBER',   poetic: '陽月', defaultTitle: '楓紅層林 · 雙輪踏過的秋色',   theme: ['#431407', '#9a3412', '#fb923c'] },
  11: { en: 'NOVEMBER',  poetic: '葭月', defaultTitle: '薄霧山嵐 · 靜謐深秋的思索',   theme: ['#111827', '#374151', '#9ca3af'] },
  12: { en: 'DECEMBER',  poetic: '臘月', defaultTitle: '冬日暖陽 · 歲末星河的祝福',   theme: ['#090d16', '#1e3a8a', '#f43f5e'] }
};

// 天干、地支、生肖萬年推算
const HEAVENLY_STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const EARTHLY_BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const ZODIAC_ANIMALS = ['鼠', '牛', '虎', '兔', '龍', '蛇', '馬', '羊', '猴', '雞', '狗', '豬'];

function getYearGanZhiZodiac(year) {
  const idx10 = ((year - 4) % 10 + 10) % 10;
  const idx12 = ((year - 4) % 12 + 12) % 12;
  return `${HEAVENLY_STEMS[idx10]}${EARTHLY_BRANCHES[idx12]}${ZODIAC_ANIMALS[idx12]}年`;
}

function getMonthMeta(year, month) {
  const base = MONTH_THEMES[month] || MONTH_THEMES[1];
  return {
    en: `${base.en} ${year}`,
    lunar: `${getYearGanZhiZodiac(year)} · ${base.poetic}`,
    defaultTitle: month === 1 ? `晨光破曉 · 迎向嶄新的 ${year}` : base.defaultTitle,
    theme: base.theme
  };
}

function getYearMonthKey(year, month) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

// ============================================================================
// 萬年曆核心演算法：農曆換算、二十四節氣、台灣國定假日與自動補假推算
// ============================================================================
const lunarFormatter = (() => {
  try {
    return new Intl.DateTimeFormat('zh-TW-u-ca-chinese', { month: 'numeric', day: 'numeric' });
  } catch (_) {
    return null;
  }
})();

// 1900-2100 年農曆月大小與閏月編碼表（已對照香港天文台 HKO 1901-2100 官方 UTC+8 曆表逐日驗證 0 誤差）
const LUNAR_INFO = [
  0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2, // 1900-1909
  0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977, // 1910-1919
  0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970, // 1920-1929
  0x06566, 0x0d4a0, 0x0ea50, 0x16a95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950, // 1930-1939
  0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557, // 1940-1949
  0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5b0, 0x14573, 0x052b0, 0x0a9a8, 0x0e950, 0x06aa0, // 1950-1959
  0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0, // 1960-1969
  0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b6a0, 0x195a6, // 1970-1979
  0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570, // 1980-1989
  0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x05ac0, 0x0ab60, 0x096d5, 0x092e0, // 1990-1999
  0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5, // 2000-2009
  0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930, // 2010-2019
  0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530, // 2020-2029
  0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45, // 2030-2039
  0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0, // 2040-2049
  0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0, 0x168a6, 0x0ea50, 0x06aa0, 0x1a6c4, 0x0aae0, // 2050-2059
  0x092e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0, 0x0a6d0, 0x055d4, // 2060-2069
  0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0b6a6, 0x0ad50, 0x055a0, 0x0aba4, 0x0a5b0, 0x052b0, // 2070-2079
  0x0b273, 0x06930, 0x07337, 0x06aa0, 0x0ad50, 0x14b55, 0x04b60, 0x0a570, 0x054e4, 0x0d160, // 2080-2089
  0x0e968, 0x0d520, 0x0daa0, 0x16aa6, 0x056d0, 0x04ae0, 0x0a9d4, 0x0a2d0, 0x0d150, 0x0f252, // 2090-2099
  0x0d520 // 2100
];

const CN_MONTH_NAMES = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '臘'];
const CN_DAY_NAMES = [
  '', '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'
];

function getLunarLeapMonth(y) {
  return LUNAR_INFO[y - 1900] & 0xf;
}

function getLunarLeapDays(y) {
  return getLunarLeapMonth(y) ? ((LUNAR_INFO[y - 1900] & 0x10000) ? 30 : 29) : 0;
}

function getLunarMonthDays(y, m) {
  return (LUNAR_INFO[y - 1900] & (0x10000 >> m)) ? 30 : 29;
}

function getLunarYearDays(y) {
  let sum = 348;
  for (let i = 0x8000; i > 0x8; i >>= 1) {
    sum += (LUNAR_INFO[y - 1900] & i) ? 1 : 0;
  }
  return sum + getLunarLeapDays(y);
}

/**
 * 依據 HKO 驗證農曆查表將國曆 (y, m, d) 換算為農曆月日（涵蓋農曆 1900-2100 年）
 */
function solarToLunarFromTable(y, m, d) {
  let offset = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1900, 0, 31)) / 86400000);
  if (offset < 0) return null;

  let i, temp = 0;
  for (i = 1900; i < 2101 && offset > 0; i++) {
    temp = getLunarYearDays(i);
    offset -= temp;
  }
  if (offset < 0) {
    offset += temp;
    i--;
  }
  const year = i;
  if (year > 2100) return null;

  const leap = getLunarLeapMonth(year);
  let isLeap = false;
  for (i = 1; i < 13 && offset > 0; i++) {
    if (leap > 0 && i === (leap + 1) && !isLeap) {
      --i;
      isLeap = true;
      temp = getLunarLeapDays(year);
    } else {
      temp = getLunarMonthDays(year, i);
    }
    if (isLeap && i === (leap + 1)) isLeap = false;
    offset -= temp;
  }
  if (offset === 0 && leap > 0 && i === leap + 1) {
    if (isLeap) isLeap = false;
    else { isLeap = true; --i; }
  }
  if (offset < 0) {
    offset += temp;
    --i;
  }
  return { month: i, day: offset + 1, isLeap };
}

function formatLunarPartsResult(month, day, isLeap) {
  const mLabel = `${isLeap ? '閏' : ''}${CN_MONTH_NAMES[month - 1] || month}月`;
  const dLabel = CN_DAY_NAMES[day] || `${day}日`;
  return { month, day, isLeap, label: `農曆${mLabel}${dLabel}`, shortDay: day === 1 ? mLabel : dLabel };
}

function getLunarParts(dateObj) {
  const tableRes = solarToLunarFromTable(dateObj.getFullYear(), dateObj.getMonth() + 1, dateObj.getDate());
  if (tableRes) {
    return formatLunarPartsResult(tableRes.month, tableRes.day, tableRes.isLeap);
  }
  if (!lunarFormatter) return null;
  try {
    const parts = lunarFormatter.formatToParts(dateObj);
    const mPart = parts.find(p => p.type === 'month')?.value || '';
    const dPart = parts.find(p => p.type === 'day')?.value || '';
    const isLeap = mPart.includes('閏') || mPart.includes('bis');
    const mNum = parseInt(mPart.replace(/[^\d]/g, ''), 10);
    const dNum = parseInt(dPart.replace(/[^\d]/g, ''), 10);
    if (!mNum || !dNum) return null;
    return formatLunarPartsResult(mNum, dNum, isLeap);
  } catch (_) {
    return null;
  }
}

// 21世紀與20世紀二十四節氣 C 值常數表 (壽星萬年曆天文公式)
const SOLAR_TERMS_DEF = [
  { name: '小寒', month: 1,  c21: 5.4055,  c20: 6.11 },
  { name: '大寒', month: 1,  c21: 20.12,   c20: 20.84 },
  { name: '立春', month: 2,  c21: 3.87,    c20: 4.6295 },
  { name: '雨水', month: 2,  c21: 18.73,   c20: 19.4599 },
  { name: '驚蟄', month: 3,  c21: 5.63,    c20: 6.3826 },
  { name: '春分', month: 3,  c21: 20.646,  c20: 21.4155 },
  { name: '清明', month: 4,  c21: 4.81,    c20: 5.59 },
  { name: '穀雨', month: 4,  c21: 20.1,    c20: 20.888 },
  { name: '立夏', month: 5,  c21: 5.52,    c20: 6.318 },
  { name: '小滿', month: 5,  c21: 21.04,   c20: 21.86 },
  { name: '芒種', month: 6,  c21: 5.678,   c20: 6.5 },
  { name: '夏至', month: 6,  c21: 21.37,   c20: 22.2 },
  { name: '小暑', month: 7,  c21: 7.108,   c20: 7.928 },
  { name: '大暑', month: 7,  c21: 22.83,   c20: 23.65 },
  { name: '立秋', month: 8,  c21: 7.5,     c20: 8.35 },
  { name: '處暑', month: 8,  c21: 23.13,   c20: 23.95 },
  { name: '白露', month: 9,  c21: 7.646,   c20: 8.44 },
  { name: '秋分', month: 9,  c21: 23.042,  c20: 23.822 },
  { name: '寒露', month: 10, c21: 8.318,   c20: 9.098 },
  { name: '霜降', month: 10, c21: 23.438,  c20: 24.218 },
  { name: '立冬', month: 11, c21: 7.438,   c20: 8.218 },
  { name: '小雪', month: 11, c21: 22.36,   c20: 23.08 },
  { name: '大雪', month: 12, c21: 7.18,    c20: 7.9 },
  { name: '冬至', month: 12, c21: 21.94,   c20: 22.6 }
];

// 固定國曆紀念日與節日 (不放假之傳統/現代節日)
const FIXED_SOLAR_FESTIVALS = {
  '01-15': '藥師節',
  '02-14': '情人節',
  '03-08': '婦女節',
  '03-12': '植樹節',
  '04-22': '世界地球日',
  '05-12': '護師節',
  '08-08': '父親節',
  '09-28': '教師節',
  '10-31': '萬聖節',
  '11-12': '醫師節',
  '12-24': '平安夜',
  '12-31': '跨年夜'
};

// 每年快取：避免重複計算同一年的 365 天農曆與假日
const yearCalendarCache = new Map();

function buildYearCalendarCache(year) {
  if (yearCalendarCache.has(year)) return yearCalendarCache.get(year);

  const holidays = {};  // 'YYYY-MM-DD' -> { name, isHoliday: true }
  const festivals = {}; // 'YYYY-MM-DD' -> string
  const lunarMap = {};  // 'YYYY-MM-DD' -> { month, day, isLeap, label, shortDay }

  const addFestival = (dateStr, name) => {
    if (!festivals[dateStr]) festivals[dateStr] = name;
    else if (!festivals[dateStr].includes(name)) festivals[dateStr] += `·${name}`;
  };

  // 1. 計算 24 節氣
  const yMod = year % 100;
  const is20th = year < 2000;
  let qingmingDateStr = `${year}-04-05`;

  for (const st of SOLAR_TERMS_DEF) {
    const c = is20th ? st.c20 : st.c21;
    let leapCount = Math.floor((yMod - 1) / 4);
    if (st.month <= 2) leapCount = Math.floor(yMod / 4);
    let day = Math.floor(yMod * 0.2422 + c) - leapCount;
    // 個別年份微調
    if (year === 2026 && st.name === '春分') day = 20;
    const dStr = formatDateStr(year, st.month, day);
    if (st.name === '清明') {
      qingmingDateStr = dStr;
    } else {
      addFestival(dStr, st.name);
    }
  }

  // 2. 固定國曆節日與母親節 (5月第2個週日)
  for (const [mmdd, fName] of Object.entries(FIXED_SOLAR_FESTIVALS)) {
    addFestival(`${year}-${mmdd}`, fName);
  }
  // 計算 5 月第 2 個週日 (母親節)
  const may1Dow = new Date(year, 4, 1).getDay();
  const firstSun = may1Dow === 0 ? 1 : (8 - may1Dow);
  const mothersDay = firstSun + 7;
  addFestival(formatDateStr(year, 5, mothersDay), '母親節');

  // 3. 逐日掃描全年農曆日期與傳統農曆節慶
  const startDay = new Date(year, 0, 1, 12, 0, 0);
  const endDay = new Date(year, 11, 31, 12, 0, 0);
  const lunarNewYearDates = [];

  for (let d = new Date(startDay); d <= endDay; d.setDate(d.getDate() + 1)) {
    const dStr = formatDateStr(d.getFullYear(), d.getMonth() + 1, d.getDate());
    const lp = getLunarParts(d);
    if (!lp) continue;
    lunarMap[dStr] = lp;

    if (!lp.isLeap) {
      if (lp.month === 1 && lp.day === 1) {
        holidays[dStr] = { name: '春節初一', isHoliday: true };
        lunarNewYearDates.push(new Date(d));
      } else if (lp.month === 1 && lp.day === 2) {
        holidays[dStr] = { name: '春節初二', isHoliday: true };
      } else if (lp.month === 1 && lp.day === 3) {
        holidays[dStr] = { name: '春節初三', isHoliday: true };
      } else if (lp.month === 1 && lp.day === 15) {
        addFestival(dStr, '元宵節');
      } else if (lp.month === 5 && lp.day === 5) {
        holidays[dStr] = { name: '端午節', isHoliday: true };
      } else if (lp.month === 7 && lp.day === 7) {
        addFestival(dStr, '七夕情人節');
      } else if (lp.month === 7 && lp.day === 15) {
        addFestival(dStr, '中元節');
      } else if (lp.month === 8 && lp.day === 15) {
        holidays[dStr] = { name: '中秋節', isHoliday: true };
      } else if (lp.month === 9 && lp.day === 9) {
        addFestival(dStr, '重陽節');
      } else if (lp.month === 12 && lp.day === 8) {
        addFestival(dStr, '臘八節');
      }
    }
  }

  // 根據大年初一反推「除夕」與「小年夜」，以及春節遇週末自動補假
  for (const cnyDate of lunarNewYearDates) {
    const chuxi = new Date(cnyDate);
    chuxi.setDate(chuxi.getDate() - 1);
    if (chuxi.getFullYear() === year) {
      holidays[formatDateStr(year, chuxi.getMonth() + 1, chuxi.getDate())] = { name: '除夕', isHoliday: true };
    }
    const xiaonian = new Date(cnyDate);
    xiaonian.setDate(xiaonian.getDate() - 2);
    if (xiaonian.getFullYear() === year) {
      holidays[formatDateStr(year, xiaonian.getMonth() + 1, xiaonian.getDate())] = { name: '小年夜', isHoliday: true };
    }

    // 計算除夕 ~ 初三 (4天核心春節假期) 中有幾天落在週六或週日，於初四起依序補假
    let weekendOverlap = 0;
    for (let offset = -1; offset <= 2; offset++) {
      const checkD = new Date(cnyDate);
      checkD.setDate(checkD.getDate() + offset);
      const dow = checkD.getDay();
      if (dow === 0 || dow === 6) weekendOverlap++;
    }
    let compCursor = new Date(cnyDate);
    compCursor.setDate(compCursor.getDate() + 3); // 從初四開始補假
    while (weekendOverlap > 0) {
      const dow = compCursor.getDay();
      if (dow !== 0 && dow !== 6) {
        const compStr = formatDateStr(compCursor.getFullYear(), compCursor.getMonth() + 1, compCursor.getDate());
        if (compCursor.getFullYear() === year && !holidays[compStr]) {
          holidays[compStr] = { name: '春節補假', isHoliday: true };
        }
        weekendOverlap--;
      }
      compCursor.setDate(compCursor.getDate() + 1);
    }
  }

  // 4. 固定國曆國定假日 + 逢週末補假規則 (週六補週五、週日補週一)
  const addNationalHolidayWithComp = (month, day, name, compName) => {
    const dObj = new Date(year, month - 1, day, 12, 0, 0);
    const dStr = formatDateStr(year, month, day);
    holidays[dStr] = { name, isHoliday: true };
    const dow = dObj.getDay();
    if (dow === 6) {
      const fri = new Date(dObj);
      fri.setDate(fri.getDate() - 1);
      if (fri.getFullYear() === year) {
        const fStr = formatDateStr(year, fri.getMonth() + 1, fri.getDate());
        if (!holidays[fStr]) holidays[fStr] = { name: compName || `${name}補假`, isHoliday: true };
      }
    } else if (dow === 0) {
      const mon = new Date(dObj);
      mon.setDate(mon.getDate() + 1);
      if (mon.getFullYear() === year) {
        const mStr = formatDateStr(year, mon.getMonth() + 1, mon.getDate());
        if (!holidays[mStr]) holidays[mStr] = { name: compName || `${name}補假`, isHoliday: true };
      }
    }
  };

  addNationalHolidayWithComp(1, 1, '元旦', '元旦補假');
  addNationalHolidayWithComp(2, 28, '和平紀念日', '228補假');
  addNationalHolidayWithComp(5, 1, '勞動節', '勞動節補假');
  addNationalHolidayWithComp(10, 10, '國慶日', '國慶補假');
  addNationalHolidayWithComp(12, 25, '行憲紀念日', '行憲補假');

  // 兒童節 (4/4) 與 清明節 (4/4 或 4/5) 連假補假處理
  const qmDay = Number(qingmingDateStr.slice(-2));
  if (qmDay === 4) {
    // 兒童節與清明節同一天 (4/4)
    holidays[`${year}-04-04`] = { name: '兒童·清明節', isHoliday: true };
    const dow4 = new Date(year, 3, 4).getDay();
    if (dow4 === 0) {
      holidays[`${year}-04-05`] = { name: '清明補假', isHoliday: true };
      holidays[`${year}-04-03`] = { name: '兒童節補假', isHoliday: true };
    } else if (dow4 === 6) {
      holidays[`${year}-04-03`] = { name: '兒童節補假', isHoliday: true };
      holidays[`${year}-04-06`] = { name: '清明補假', isHoliday: true };
    } else {
      holidays[`${year}-04-05`] = { name: '兒童節補假', isHoliday: true };
    }
  } else {
    addNationalHolidayWithComp(4, 4, '兒童節', '兒童節補假');
    const qmDow = new Date(year, 3, qmDay).getDay();
    holidays[qingmingDateStr] = { name: '清明節', isHoliday: true };
    if (qmDow === 6) {
      const prevStr = formatDateStr(year, 4, qmDay - 1);
      if (!holidays[prevStr]) holidays[prevStr] = { name: '清明補假', isHoliday: true };
      else holidays[formatDateStr(year, 4, qmDay - 2)] = { name: '兒童節補假', isHoliday: true };
    } else if (qmDow === 0) {
      const nextStr = formatDateStr(year, 4, qmDay + 1);
      if (!holidays[nextStr]) holidays[nextStr] = { name: '清明補假', isHoliday: true };
    }
  }

  // 端午節與中秋節逢週末補假
  for (const [hDateStr, hInfo] of Object.entries({ ...holidays })) {
    if (hInfo.name === '端午節' || hInfo.name === '中秋節') {
      const dObj = parseDateStr(hDateStr);
      const dow = dObj.getDay();
      if (dow === 6) {
        const fri = new Date(dObj);
        fri.setDate(fri.getDate() - 1);
        const fStr = formatDateStr(fri.getFullYear(), fri.getMonth() + 1, fri.getDate());
        if (!holidays[fStr]) holidays[fStr] = { name: `${hInfo.name}補假`, isHoliday: true };
      } else if (dow === 0) {
        const mon = new Date(dObj);
        mon.setDate(mon.getDate() + 1);
        const mStr = formatDateStr(mon.getFullYear(), mon.getMonth() + 1, mon.getDate());
        if (!holidays[mStr]) holidays[mStr] = { name: `${hInfo.name}補假`, isHoliday: true };
      }
    }
  }

  const result = { holidays, festivals, lunarMap };
  yearCalendarCache.set(year, result);
  return result;
}

// ============================================================================
// 預設狀態結構 (萬年曆 + 每年獨立 12 個月自訂畫作)
// ============================================================================
const nowInit = new Date();
const INIT_YEAR = nowInit.getFullYear();
const INIT_MONTH = nowInit.getMonth() + 1;

const state = {
  currentView: 'month', // 'month' | 'week' | 'day'
  currentYear: INIT_YEAR,
  currentMonth: INIT_MONTH, // 1 ~ 12
  currentWeekIndex: 0,      // 0 ~ weeks.length-1 within currentMonth
  currentDateStr: formatDateStr(INIT_YEAR, INIT_MONTH, nowInit.getDate()),
  selectedColor: 'sky',
  editingScheduleId: null,  // 正在編輯中的行程 ID (null 代表新增模式)
  editingTodoId: null,      // 正在編輯中的待辦事項 ID (null 代表新增模式)
  folderImages: {},         // 從 /api/images 掃描到的 { "2027-01": "/images/2027-01.png", ... }
  data: {
    settings: {
      startOnMonday: false, // false = 週日始, true = 週一始
      opacity: 98,
      lastViewedYear: INIT_YEAR,
      lastViewedMonth: INIT_MONTH
    },
    monthArt: {
      // 以 "YYYY-MM" 為 key 分年獨立儲存：
      // "2027-01": { customDataUrl, caption, posY: 50, fitMode: 'cover' }
    },
    weekMemos: {
      // '2027-01-W1': '本週重點目標...'
    },
    days: {
      // '2027-01-01': { schedules: [{id, time, text, color}], todos: [{id, text, done}], memo: '', customHoliday: null | 'holiday' | 'workday' }
    }
  }
};

function ensureMonthArtConfig(year, month) {
  const ymKey = getYearMonthKey(year, month);
  if (!state.data.monthArt[ymKey]) {
    const meta = getMonthMeta(year, month);
    state.data.monthArt[ymKey] = {
      customDataUrl: null,
      caption: meta.defaultTitle,
      posY: 50,
      fitMode: 'cover'
    };
  }
  return state.data.monthArt[ymKey];
}

// ============================================================================
// 工具函式：日期處理與預設藝術畫布生成
// ============================================================================
function formatDateStr(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseDateStr(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

const WEEKDAY_NAMES_SUN = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
const WEEKDAY_NAMES_MON = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'];

function getDayMeta(dateObj) {
  const y = dateObj.getFullYear();
  const m = dateObj.getMonth() + 1;
  const d = dateObj.getDate();
  const dateStr = formatDateStr(y, m, d);
  const dow = dateObj.getDay(); // 0(Sun) .. 6(Sat)
  const isWeekend = dow === 0 || dow === 6;

  const yearCal = buildYearCalendarCache(y);
  const autoHoliday = yearCal.holidays[dateStr] || null;
  const solarOrFest = yearCal.festivals[dateStr] || null;
  const lunarInfo = yearCal.lunarMap[dateStr] || null;

  // 檢查使用者是否對此日設定了手動「休假紅字 / 補班日」覆蓋
  const dayRec = state.data.days[dateStr];
  const customOverride = dayRec?.customHoliday || null; // 'holiday' | 'workday' | null

  let isHoliday = Boolean(autoHoliday?.isHoliday);
  let holidayName = autoHoliday?.name || null;

  if (customOverride === 'holiday') {
    isHoliday = true;
    if (!holidayName) holidayName = '自訂休假';
  } else if (customOverride === 'workday') {
    isHoliday = false;
    holidayName = '補班日';
  }

  // 決定是否顯示為紅字 (國定假日、自訂休假、或未被設為補班日的週末)
  const isRedDay = customOverride === 'workday' ? false : (isHoliday || isWeekend);

  return {
    year: y,
    month: m,
    day: d,
    dateStr,
    dow,
    weekdayName: WEEKDAY_NAMES_SUN[dow],
    isWeekend,
    isHoliday,
    isRedDay,
    customOverride,
    holidayName,
    solarName: solarOrFest,
    lunarLabel: lunarInfo?.label || '',
    lunarShort: lunarInfo?.shortDay || ''
  };
}

/**
 * 計算指定年份、月份 (1~12) 的所有週次陣列
 * 每一週包含 7 個 Date 物件
 */
function getMonthWeeks(year, month, startOnMonday = false) {
  const firstDay = new Date(year, month - 1, 1, 12, 0, 0);
  const lastDay = new Date(year, month, 0, 12, 0, 0);

  let firstDow = firstDay.getDay(); // 0..6
  let offset = startOnMonday ? (firstDow === 0 ? 6 : firstDow - 1) : firstDow;

  const startDate = new Date(year, month - 1, 1 - offset, 12, 0, 0);
  const weeks = [];
  let cursor = new Date(startDate);

  while (true) {
    const week = [];
    for (let i = 0; i < 7; i++) {
      week.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
    if (cursor > lastDay && weeks.length >= 5) break;
    if (weeks.length >= 6) break;
  }
  return weeks;
}

/**
 * 當使用者尚未放入該年該月 AI 繪圖時，自動生成極具藝術感的 SVG 漸層星雲風景預設圖
 */
function generateDefaultArtworkSVG(year, month) {
  const meta = getMonthMeta(year, month);
  const [c1, c2, c3] = meta.theme;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${c1}" />
        <stop offset="55%" stop-color="${c2}" />
        <stop offset="100%" stop-color="${c3}" />
      </linearGradient>
      <radialGradient id="glow" cx="72%" cy="32%" r="45%">
        <stop offset="0%" stop-color="${c3}" stop-opacity="0.55" />
        <stop offset="100%" stop-color="${c1}" stop-opacity="0" />
      </radialGradient>
    </defs>
    <rect width="1600" height="900" fill="url(#bg)" />
    <rect width="1600" height="900" fill="url(#glow)" />
    <circle cx="1180" cy="260" r="130" fill="#ffffff" fill-opacity="0.12" />
    <circle cx="1180" cy="260" r="85" fill="#ffffff" fill-opacity="0.22" />
    <path d="M0,680 Q360,510 760,640 T1600,560 L1600,900 L0,900 Z" fill="${c1}" fill-opacity="0.45" />
    <path d="M0,740 Q520,600 980,720 T1600,670 L1600,900 L0,900 Z" fill="#090d16" fill-opacity="0.68" />
    <text x="800" y="390" text-anchor="middle" fill="#ffffff" fill-opacity="0.24" font-family="sans-serif" font-size="25" letter-spacing="5">
      ${year} / ${String(month).padStart(2, '0')} · 將您的 AI 繪圖拖曳至此處或點右上角「換圖」（各年份獨立保存）
    </text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function ensureDayRecord(dateStr) {
  if (!state.data.days[dateStr]) {
    state.data.days[dateStr] = {
      schedules: [],
      todos: [],
      memo: '',
      memoImages: [],
      customHoliday: null
    };
  }
  if (!Array.isArray(state.data.days[dateStr].memoImages)) {
    state.data.days[dateStr].memoImages = [];
  }
  return state.data.days[dateStr];
}

let supportsDisplayTransition;
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  supportsDisplayTransition = getComputedStyle(probe).display === 'block';
  probe.remove();
  return supportsDisplayTransition;
}

function supportsTopLayerExit() {
  return window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay();
}

function openDialog(dialog) {
  if (!dialog) return;
  dialog.removeAttribute('data-closing');
  if (!dialog.open) {
    dialog.showModal();
  }
}

async function closeDialog(dialog) {
  if (!dialog || !dialog.open) return;
  if (!supportsTopLayerExit()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 400)),
      ]);
    }
    if (!dialog.hasAttribute('data-closing')) return;
    dialog.removeAttribute('data-closing');
  }
  dialog.close();
}

function initCalDialogs() {
  const dialogs = document.querySelectorAll('dialog.cal-dialog');
  const needsClosedByFallback = !('closedBy' in HTMLDialogElement.prototype);
  const isOutsideDialog = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  dialogs.forEach((dialog) => {
    dialog.addEventListener('cancel', (event) => {
      if (!supportsTopLayerExit()) {
        event.preventDefault();
        closeDialog(dialog);
      }
    });

    if (needsClosedByFallback && dialog.getAttribute('closedby') === 'any') {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutsideDialog(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutsideDialog(e, dialog)) {
          closeDialog(dialog);
        }
        pressedOutside = false;
      });
    }
  });

  const lb = document.getElementById('memo-img-lightbox');
  lb?.addEventListener('close', () => {
    const lbImg = document.getElementById('memo-lightbox-img');
    if (lbImg) lbImg.src = '';
  });
}

function openMemoLightbox(imgSrc) {
  if (!imgSrc) return;
  const lb = document.getElementById('memo-img-lightbox');
  const lbImg = document.getElementById('memo-lightbox-img');
  if (lb && lbImg) {
    lbImg.src = imgSrc;
    openDialog(lb);
  }
}

function closeMemoLightbox() {
  const lb = document.getElementById('memo-img-lightbox');
  if (lb) closeDialog(lb);
}

function compressImageBlobToDataUrl(blob, maxDim = 1600) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (w <= maxDim && h <= maxDim && blob.size <= 380 * 1024) {
          resolve(rawDataUrl);
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/webp', 0.88);
        resolve(compressed.startsWith('data:image/webp') ? compressed : canvas.toDataURL('image/jpeg', 0.88));
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(blob);
  });
}

async function addMemoImageFromBlob(blob, targetDateStr = state.currentDateStr) {
  if (!blob || !blob.type?.startsWith('image/')) return false;
  setSaveStatus('⏳ 正在處理並同步貼圖...');
  try {
    const rawDataUrl = await compressImageBlobToDataUrl(blob);
    const cloudReadyUrl = (await compressArtworkDataUrl(rawDataUrl, 960, 0.72)) || rawDataUrl;
    const dayRec = ensureDayRecord(targetDateStr);
    dayRec.memoImages.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      dataUrl: cloudReadyUrl,
      createdAt: new Date().toISOString()
    });
    triggerAutoSave(targetDateStr);
    if (state.currentView === 'day') renderDayView();
    else if (state.currentView === 'week') renderWeekView();
    else if (state.currentView === 'month') renderMonthView();
    setSaveStatus('✓ 已貼上圖片至備忘錄並排入雲端同步');
    return true;
  } catch (err) {
    console.warn('Add memo image failed:', err);
    setSaveStatus('⚠️ 圖片處理失敗');
    return false;
  }
}

function formatScheduleTimeLabel(item, fallback = '') {
  const start = (item?.time || '').trim();
  const end = (item?.endTime || '').trim();
  if (start && end) return `${start}~${end}`;
  if (start) return start;
  if (end) return `~${end}`;
  return fallback;
}

function setColorPickerSelection(colorName) {
  const targetColor = colorName || 'sky';
  state.selectedColor = targetColor;
  document.querySelectorAll('#sched-color-picker .color-dot').forEach(b => {
    b.classList.toggle('active', b.dataset.color === targetColor);
  });
}

function setMobileScheduleFormExpanded(expanded) {
  const formEl = document.getElementById('form-add-schedule');
  const toggleBtn = document.getElementById('btn-toggle-add-schedule');
  if (!formEl) return;
  formEl.classList.toggle('mobile-expanded', Boolean(expanded));
  if (toggleBtn) {
    toggleBtn.classList.toggle('active', Boolean(expanded));
    toggleBtn.textContent = expanded ? '▲ 收合面板' : '＋ 新增行事';
  }
}

function startEditSchedule(item) {
  if (!item) return;
  state.editingScheduleId = item.id;
  setMobileScheduleFormExpanded(true);
  const startInput = document.getElementById('sched-time-input');
  const endInput = document.getElementById('sched-end-time-input');
  const textInput = document.getElementById('sched-text-input');
  const submitBtn = document.getElementById('btn-submit-schedule');
  const cancelBtn = document.getElementById('btn-cancel-edit-schedule');
  const repeatSelect = document.getElementById('sched-repeat-select');

  if (startInput) startInput.value = item.time || '';
  if (endInput) endInput.value = item.endTime || '';
  if (textInput) textInput.value = item.text || '';
  setColorPickerSelection(item.color || 'sky');

  if (submitBtn) submitBtn.textContent = '✓ 儲存';
  if (cancelBtn) cancelBtn.classList.remove('hidden');
  if (repeatSelect) repeatSelect.classList.add('hidden');

  renderDayView();
  if (endInput && !item.endTime) {
    endInput.focus();
  } else if (textInput) {
    textInput.focus();
  }
}

function cancelEditSchedule(skipRender = false) {
  state.editingScheduleId = null;
  setMobileScheduleFormExpanded(false);
  const startInput = document.getElementById('sched-time-input');
  const endInput = document.getElementById('sched-end-time-input');
  const textInput = document.getElementById('sched-text-input');
  const submitBtn = document.getElementById('btn-submit-schedule');
  const cancelBtn = document.getElementById('btn-cancel-edit-schedule');
  const repeatSelect = document.getElementById('sched-repeat-select');

  if (startInput && !startInput.value) startInput.value = '09:00';
  if (endInput) endInput.value = '';
  if (textInput) textInput.value = '';
  if (submitBtn) submitBtn.textContent = '＋ 新增';
  if (cancelBtn) cancelBtn.classList.add('hidden');
  if (repeatSelect) {
    repeatSelect.value = 'none';
    repeatSelect.classList.remove('hidden');
  }
  if (!skipRender && state.currentView === 'day') {
    renderDayView();
  }
}

function startEditTodo(item) {
  if (!item) return;
  state.editingTodoId = item.id;
  const textInput = document.getElementById('todo-text-input');
  const submitBtn = document.getElementById('btn-submit-todo');
  const cancelBtn = document.getElementById('btn-cancel-edit-todo');

  if (textInput) {
    textInput.value = item.text || '';
    textInput.placeholder = '修改待辦事項內容，按 Enter 儲存...';
  }
  if (submitBtn) submitBtn.textContent = '✓ 儲存';
  if (cancelBtn) cancelBtn.classList.remove('hidden');

  renderDayView();
  if (textInput) {
    textInput.focus();
    const len = textInput.value.length;
    textInput.setSelectionRange(len, len);
  }
}

function cancelEditTodo(skipRender = false) {
  state.editingTodoId = null;
  const textInput = document.getElementById('todo-text-input');
  const submitBtn = document.getElementById('btn-submit-todo');
  const cancelBtn = document.getElementById('btn-cancel-edit-todo');

  if (textInput) {
    textInput.value = '';
    textInput.placeholder = '新增今日待辦事項，按 Enter 新增...';
  }
  if (submitBtn) submitBtn.textContent = '＋ 新增';
  if (cancelBtn) cancelBtn.classList.add('hidden');

  if (!skipRender && state.currentView === 'day') {
    renderDayView();
  }
}

// ============================================================================
// 資料讀取與自動儲存 (IndexedDB 大容量資料庫 + 本機 Node API + localStorage 三重保障)
// ============================================================================
const STORAGE_KEY = 'antigravity_calendar_universal_v2';
const LEGACY_STORAGE_KEY = 'antigravity_calendar_2027_v1';
const IDB_NAME = 'ArtCalendarUniversalDB';
const IDB_STORE = 'appStateStore';
const IDB_KEY = 'universal_calendar_data';
const CLOUD_SYNC_URL_KEY = 'antigravity_cloud_sync_url_v1';
const CLOUD_SYNC_TOKEN_KEY = 'antigravity_cloud_sync_token_v1';
const PENDING_DATES_KEY = 'antigravity_pending_replace_dates_v1';
const PENDING_ART_KEY = 'antigravity_pending_month_art_v1';

function isValidCloudSyncUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec(\?.*)?$/i.test(trimmed);
}

function getCloudSyncUrl() {
  try {
    const saved = localStorage.getItem(CLOUD_SYNC_URL_KEY) || '';
    return isValidCloudSyncUrl(saved) ? saved.trim() : '';
  } catch {
    return '';
  }
}

function setCloudSyncUrl(url) {
  const trimmed = (url || '').trim();
  try {
    if (!trimmed) {
      localStorage.removeItem(CLOUD_SYNC_URL_KEY);
      return '';
    }
    localStorage.setItem(CLOUD_SYNC_URL_KEY, trimmed);
    return trimmed;
  } catch {
    return '';
  }
}

function getCloudSyncToken() {
  try {
    return (localStorage.getItem(CLOUD_SYNC_TOKEN_KEY) || '').trim();
  } catch {
    return '';
  }
}

function setCloudSyncToken(token) {
  const trimmed = (token || '').trim();
  try {
    if (!trimmed) {
      localStorage.removeItem(CLOUD_SYNC_TOKEN_KEY);
      return '';
    }
    localStorage.setItem(CLOUD_SYNC_TOKEN_KEY, trimmed);
    return trimmed;
  } catch {
    return '';
  }
}

function applyCloudSyncUrlFromQuery() {
  try {
    const params = new URLSearchParams(window.location.search);
    const paramUrl = params.get('syncUrl') || params.get('cloudUrl');
    if (paramUrl && isValidCloudSyncUrl(paramUrl)) {
      setCloudSyncUrl(paramUrl);
      params.delete('syncUrl');
      params.delete('cloudUrl');
      const remaining = params.toString();
      const cleanUrl = window.location.pathname + (remaining ? `?${remaining}` : '') + window.location.hash;
      window.history.replaceState({}, document.title, cleanUrl);
    }
  } catch {
    // 忽略網址參數解析失敗
  }
}
let saveTimer = null;
let cloudSyncInFlight = false;
let pendingCloudSyncOptions = null;
let lastCloudPullTime = 0;
const pendingCloudReplaceDates = new Set(
  (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PENDING_DATES_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch (_) {
      return [];
    }
  })()
);
const pendingCloudMonthArtKeys = new Set(
  (() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PENDING_ART_KEY) || '[]');
      return Array.isArray(saved) ? saved : [];
    } catch (_) {
      return [];
    }
  })()
);

function persistPendingReplaceDates() {
  try {
    localStorage.setItem(PENDING_DATES_KEY, JSON.stringify([...pendingCloudReplaceDates]));
  } catch (_) {}
}

function persistPendingMonthArtKeys() {
  try {
    localStorage.setItem(PENDING_ART_KEY, JSON.stringify([...pendingCloudMonthArtKeys]));
  } catch (_) {}
}

function markDayUpdated(dateStr = state.currentDateStr) {
  if (!dateStr) return;
  const rec = ensureDayRecord(dateStr);
  rec.updatedAt = Date.now();
  pendingCloudReplaceDates.add(dateStr);
  persistPendingReplaceDates();
}

function markMonthArtUpdated(ymKey = getYearMonthKey(state.currentYear, state.currentMonth)) {
  if (!ymKey || !/^\d{4}-\d{2}$/.test(ymKey)) return;
  const [y, m] = ymKey.split('-').map(Number);
  const cfg = ensureMonthArtConfig(y, m);
  cfg.updatedAt = Date.now();
  pendingCloudMonthArtKeys.add(ymKey);
  persistPendingMonthArtKeys();
}

async function compressArtworkDataUrl(dataUrl, maxDim = 1280, quality = 0.80) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      let out = canvas.toDataURL('image/jpeg', quality);
      if (out.length > 180000) {
        out = canvas.toDataURL('image/jpeg', 0.65);
      }
      if (out.length > 210000) {
        const canvas2 = document.createElement('canvas');
        canvas2.width = Math.round(width * 0.72);
        canvas2.height = Math.round(height * 0.72);
        canvas2.getContext('2d').drawImage(img, 0, 0, canvas2.width, canvas2.height);
        out = canvas2.toDataURL('image/jpeg', 0.62);
      }
      resolve(out);
    };
    img.onerror = () => resolve(dataUrl.length <= 210000 ? dataUrl : null);
    img.src = dataUrl;
  });
}

function openCalendarDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      resolve(null);
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetData() {
  try {
    const db = await openCalendarDB();
    if (!db) return null;
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('IndexedDB read warning:', e);
    return null;
  }
}

async function idbSetData(dataObj) {
  try {
    const db = await openCalendarDB();
    if (!db) return false;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.put(dataObj, IDB_KEY);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
    return true;
  } catch (e) {
    console.warn('IndexedDB write warning:', e);
    return false;
  }
}

function setSaveStatus(text) {
  const el = document.getElementById('save-status');
  if (el) el.textContent = text;
}

async function loadAllData() {
  // 1. 先從舊版或新版 localStorage 讀取輕量快取
  try {
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      mergeLoadedData(JSON.parse(legacyRaw));
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      mergeLoadedData(JSON.parse(raw));
    }
  } catch (e) {
    console.warn('localStorage load failed:', e);
  }

  // 2. 從大容量 IndexedDB 載入完整資料 (包含親友在 PWA 中上傳的高畫質跨年份圖片)
  const idbData = await idbGetData();
  if (idbData) {
    mergeLoadedData(idbData);
  }

  // 3. 嘗試向本機伺服器 /api/data 取得最新 JSON 與 images 資料夾圖片
  try {
    const res = await fetch('/api/data');
    if (res.ok) {
      const payload = await res.json();
      if (payload.folderImages) {
        state.folderImages = payload.folderImages;
      }
      if (payload.data) {
        mergeLoadedData(payload.data);
      }
      return;
    }
  } catch (_) {}

  // 4. 若在純靜態網頁 / PWA 託管模式執行（如 GitHub Pages，無 server.mjs），自動讀取靜態 images/manifest.json 與預設畫作設定
  try {
    const res = await fetch('./images/manifest.json');
    if (res.ok) {
      const staticImages = await res.json();
      if (staticImages && typeof staticImages === 'object') {
        state.folderImages = staticImages;
      }
    }
  } catch (_) {}

  if (!idbData) {
    try {
      const resData = await fetch('./data/calendar-data.json');
      if (resData.ok) {
        const defaultData = await resData.json();
        if (defaultData?.monthArt) {
          mergeLoadedData({ monthArt: defaultData.monthArt });
        }
      }
    } catch (_) {}
  }
}

function mergeLoadedData(incoming) {
  if (!incoming || typeof incoming !== 'object') return;
  if (incoming.settings) {
    state.data.settings = { ...state.data.settings, ...incoming.settings };
  }
  if (incoming.monthArt && typeof incoming.monthArt === 'object') {
    for (const [k, val] of Object.entries(incoming.monthArt)) {
      if (!val || typeof val !== 'object') continue;
      let ymKey = k;
      if (/^\d{1,2}$/.test(k)) {
        ymKey = getYearMonthKey(2027, Number(k));
      }
      if (!/^\d{4}-\d{2}$/.test(ymKey)) continue;
      const [y, m] = ymKey.split('-').map(Number);
      const curArt = state.data.monthArt[ymKey] || ensureMonthArtConfig(y, m);
      const curTime = Number(curArt.updatedAt) || 0;
      const inTime = Number(val.updatedAt) || 0;

      if (!pendingCloudMonthArtKeys.has(ymKey) && (inTime > curTime || (curTime === 0 && inTime === 0))) {
        state.data.monthArt[ymKey] = {
          ...curArt,
          ...val,
          customDataUrl: val.customDataUrl !== undefined ? val.customDataUrl : (curArt.customDataUrl || null),
          updatedAt: Math.max(curTime, inTime)
        };
      } else if (!curArt.customDataUrl && val.customDataUrl) {
        curArt.customDataUrl = val.customDataUrl;
      }
    }
  }
  if (incoming.weekMemos) {
    state.data.weekMemos = { ...state.data.weekMemos, ...incoming.weekMemos };
  }
  if (incoming.days && typeof incoming.days === 'object') {
    for (const [dateStr, inDay] of Object.entries(incoming.days)) {
      if (!inDay || typeof inDay !== 'object') continue;
      const curDay = state.data.days[dateStr];
      if (!curDay) {
        state.data.days[dateStr] = {
          schedules: Array.isArray(inDay.schedules) ? inDay.schedules : [],
          todos: Array.isArray(inDay.todos) ? inDay.todos : [],
          memo: String(inDay.memo ?? ''),
          memoImages: Array.isArray(inDay.memoImages) ? inDay.memoImages : [],
          customHoliday: inDay.customHoliday || null,
          syncedGcalIds: Array.isArray(inDay.syncedGcalIds) ? inDay.syncedGcalIds : [],
          updatedAt: Number(inDay.updatedAt) || 0
        };
      } else {
        const curTime = Number(curDay.updatedAt) || 0;
        const inTime = Number(inDay.updatedAt) || 0;
        const preservedImages = (Array.isArray(inDay.memoImages) && inDay.memoImages.length > 0)
          ? inDay.memoImages
          : (Array.isArray(curDay.memoImages) ? curDay.memoImages : []);
        const mergedGcalIds = [
          ...new Set([...(curDay.syncedGcalIds || []), ...(inDay.syncedGcalIds || [])])
        ];

        if (inTime > curTime && !pendingCloudReplaceDates.has(dateStr)) {
          state.data.days[dateStr] = {
            schedules: Array.isArray(inDay.schedules) ? inDay.schedules : [],
            todos: Array.isArray(inDay.todos) ? inDay.todos : [],
            memo: String(inDay.memo ?? ''),
            memoImages: Array.isArray(inDay.memoImages) ? inDay.memoImages : preservedImages,
            customHoliday: inDay.customHoliday ?? curDay.customHoliday ?? null,
            syncedGcalIds: mergedGcalIds,
            updatedAt: inTime
          };
        } else if (curTime === 0 && inTime === 0) {
          state.data.days[dateStr] = {
            ...curDay,
            ...inDay,
            syncedGcalIds: mergedGcalIds,
            memoImages: preservedImages
          };
        } else {
          curDay.syncedGcalIds = mergedGcalIds;
          curDay.memoImages = preservedImages;
        }
      }
    }
  }
}

async function persistLocalStateOnly() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data));
  } catch (_) {
    try {
      const lightCopy = {
        ...state.data,
        monthArt: Object.fromEntries(
          Object.entries(state.data.monthArt).map(([k, v]) => [k, { ...v, customDataUrl: null }])
        ),
        days: Object.fromEntries(
          Object.entries(state.data.days).map(([k, v]) => [k, { ...v, memoImages: [] }])
        )
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lightCopy));
    } catch (_) {}
  }
  await idbSetData(state.data);
  try {
    await fetch('/api/data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state.data)
    });
  } catch (_) {}
}

/**
 * 與 Google Apps Script 雲端試算表雙向同步 (支援手機 Gemini Skill 寫入與跨裝置同步)
 */
async function syncWithCloud({ pushLocal = true, quiet = false } = {}) {
  const cloudSyncUrl = getCloudSyncUrl();
  if (!cloudSyncUrl) return false;
  const cloudSyncToken = getCloudSyncToken();
  if (!cloudSyncToken) {
    setSaveStatus('🔒 尚未設定雲端密鑰');
    if (!quiet) {
      document.getElementById('btn-cloud-config')?.click();
    }
    return false;
  }
  if (cloudSyncInFlight) {
    pendingCloudSyncOptions = {
      pushLocal: Boolean(pendingCloudSyncOptions?.pushLocal || pushLocal),
      quiet: Boolean((pendingCloudSyncOptions ? pendingCloudSyncOptions.quiet : true) && quiet)
    };
    return false;
  }
  cloudSyncInFlight = true;
  if (!quiet) setSaveStatus('☁️ 雲端同步中...');

  try {
    let cloudPayload = null;
    if (pushLocal) {
      // 準備不含大型 Base64 圖片的輕量 days 結構上傳同步
      // 若有明確待同步異動日期 (pendingCloudReplaceDates)，僅精準推送異動日期，避免背景未編輯的舊資料干擾雲端
      const lightDays = {};
      const onlyDirty = pendingCloudReplaceDates.size > 0;
      const targetEntries = onlyDirty
        ? [...pendingCloudReplaceDates].map(k => [k, state.data.days[k] || { schedules: [], todos: [], memo: '', customHoliday: null, updatedAt: Date.now() }])
        : Object.entries(state.data.days || {});

      for (const [dKey, dVal] of targetEntries) {
        if (!dVal) continue;
        const hasData =
          (Array.isArray(dVal.schedules) && dVal.schedules.length > 0) ||
          (Array.isArray(dVal.todos) && dVal.todos.length > 0) ||
          Boolean(dVal.memo && String(dVal.memo).trim()) ||
          (Array.isArray(dVal.memoImages) && dVal.memoImages.length > 0) ||
          Boolean(dVal.customHoliday) ||
          Number(dVal.updatedAt) > 0 ||
          pendingCloudReplaceDates.has(dKey);
        if (!hasData) continue;

        let cloudMemoImages = [];
        if (Array.isArray(dVal.memoImages) && dVal.memoImages.length > 0) {
          for (const imgObj of dVal.memoImages) {
            if (!imgObj?.dataUrl) continue;
            let cUrl = imgObj.dataUrl;
            if (cUrl.length > 85000) {
              cUrl = (await compressArtworkDataUrl(cUrl, 960, 0.7)) || cUrl;
              imgObj.dataUrl = cUrl;
            }
            cloudMemoImages.push({
              id: imgObj.id || Date.now().toString(36),
              dataUrl: cUrl,
              createdAt: imgObj.createdAt || ''
            });
          }
          if (JSON.stringify(cloudMemoImages).length > 210000) {
            cloudMemoImages = cloudMemoImages.slice(0, 3);
          }
        }

        lightDays[dKey] = {
          schedules: dVal.schedules || [],
          todos: dVal.todos || [],
          memo: dVal.memo || '',
          memoImages: cloudMemoImages,
          customHoliday: dVal.customHoliday || null,
          syncedGcalIds: dVal.syncedGcalIds || [],
          updatedAt: Number(dVal.updatedAt) || 0
        };
      }

      const replaceDates = [...pendingCloudReplaceDates];
      const artKeysToPush = [...pendingCloudMonthArtKeys];
      const monthArtPayload = {};
      for (const ymKey of artKeysToPush) {
        const artCfg = state.data.monthArt[ymKey];
        if (!artCfg) continue;
        let cloudDataUrl = artCfg.customDataUrl || null;
        if (cloudDataUrl && cloudDataUrl.length > 210000) {
          cloudDataUrl = await compressArtworkDataUrl(cloudDataUrl);
          if (cloudDataUrl) artCfg.customDataUrl = cloudDataUrl;
        }
        monthArtPayload[ymKey] = {
          caption: artCfg.caption ?? '',
          fitMode: artCfg.fitMode || 'cover',
          posY: artCfg.posY ?? 50,
          customDataUrl: cloudDataUrl,
          updatedAt: Number(artCfg.updatedAt) || Date.now()
        };
      }

      const res = await fetch(cloudSyncUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'sync_batch',
          token: cloudSyncToken,
          days: lightDays,
          weekMemos: state.data.weekMemos || {},
          monthArt: monthArtPayload,
          replaceDates,
          forceGcal: !quiet
        })
      });
      if (res.ok) {
        cloudPayload = await res.json();
        if (cloudPayload && cloudPayload.ok) {
          for (const d of replaceDates) {
            pendingCloudReplaceDates.delete(d);
          }
          persistPendingReplaceDates();
          for (const k of artKeysToPush) {
            pendingCloudMonthArtKeys.delete(k);
          }
          persistPendingMonthArtKeys();
        }
      }
    } else {
      const res = await fetch(cloudSyncUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'sync_pull',
          token: cloudSyncToken,
          forceGcal: !quiet
        })
      });
      if (res.ok) {
        cloudPayload = await res.json();
      }
    }

    if (cloudPayload && (cloudPayload.code === 403 || cloudPayload.code === 503)) {
      setSaveStatus('🔒 雲端驗證失敗，請檢查密鑰');
      if (cloudPayload.code === 403 && !quiet) {
        window.dispatchEvent(new CustomEvent('cloud-auth-failed', { detail: { message: cloudPayload.error || '未授權：API 密鑰無效' } }));
      }
      return false;
    }

    if (cloudPayload && cloudPayload.ok) {
      lastCloudPullTime = Date.now();
      const cloudMonthArt = cloudPayload.monthArt || {};

      // 自動偵測本機已有自訂圖片 (例如先前在瀏覽器上傳的 2026-12 圖檔或單日備忘附圖) 但雲端尚未建立紀錄的項目，自動排入雲端上傳
      let foundUnsyncedLocalArt = false;
      for (const [ymKey, localArt] of Object.entries(state.data.monthArt || {})) {
        if (
          /^\d{4}-\d{2}$/.test(ymKey) &&
          localArt?.customDataUrl &&
          !cloudMonthArt[ymKey]?.customDataUrl &&
          !pendingCloudMonthArtKeys.has(ymKey)
        ) {
          markMonthArtUpdated(ymKey);
          foundUnsyncedLocalArt = true;
        }
      }
      const cloudDays = cloudPayload.days || {};
      for (const [dKey, localDay] of Object.entries(state.data.days || {})) {
        if (
          /^\d{4}-\d{2}-\d{2}$/.test(dKey) &&
          Array.isArray(localDay?.memoImages) &&
          localDay.memoImages.length > 0 &&
          (!Array.isArray(cloudDays[dKey]?.memoImages) || cloudDays[dKey].memoImages.length === 0) &&
          !pendingCloudReplaceDates.has(dKey)
        ) {
          markDayUpdated(dKey);
          foundUnsyncedLocalArt = true;
        }
      }

      mergeLoadedData({
        days: cloudPayload.days || {},
        weekMemos: cloudPayload.weekMemos || {},
        monthArt: cloudMonthArt
      });

      // 若在 .vbs 本機伺服器環境下收到雲端同步來的新月份圖片，順便存一份至本機 images/ 資料夾
      for (const [ymKey, cArt] of Object.entries(cloudMonthArt)) {
        if (cArt?.customDataUrl && !state.folderImages[ymKey]) {
          const [y, m] = ymKey.split('-').map(Number);
          fetch('/api/upload-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              year: y,
              month: m,
              filename: `${ymKey}.jpg`,
              dataUrl: cArt.customDataUrl
            })
          })
            .then(r => (r.ok ? r.json() : null))
            .then(out => {
              if (out?.ok && out.imageUrl) {
                state.folderImages[ymKey] = out.imageUrl;
              }
            })
            .catch(() => {});
        }
      }

      await persistLocalStateOnly();
      renderArtworkSection();
      if (state.currentView === 'month') renderMonthView();
      else if (state.currentView === 'week') renderWeekView();
      else if (state.currentView === 'day') renderDayView();
      setSaveStatus('☁️ 已雲端同步');

      if (foundUnsyncedLocalArt) {
        pendingCloudSyncOptions = { pushLocal: true, quiet: true };
      }
      return true;
    }
  } catch (err) {
    console.warn('Cloud sync skipped:', err);
  } finally {
    cloudSyncInFlight = false;
    if (pendingCloudSyncOptions) {
      const nextOpts = pendingCloudSyncOptions;
      pendingCloudSyncOptions = null;
      syncWithCloud(nextOpts);
    }
  }
  return false;
}

function triggerAutoSave(changedDateStr = null) {
  if (changedDateStr && typeof changedDateStr === 'string') {
    markDayUpdated(changedDateStr);
  }
  setSaveStatus('⏳ 儲存中...');
  state.data.settings.lastViewedYear = state.currentYear;
  state.data.settings.lastViewedMonth = state.currentMonth;

  // 1. 嘗試寫入輕量設定至 localStorage (若含大型 base64 圖檔超過 5MB 則只存非圖檔結構，完整圖檔交給 IndexedDB)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data));
  } catch (_) {
    try {
      const lightCopy = {
        ...state.data,
        monthArt: Object.fromEntries(
          Object.entries(state.data.monthArt).map(([k, v]) => [k, { ...v, customDataUrl: null }])
        ),
        days: Object.fromEntries(
          Object.entries(state.data.days).map(([k, v]) => [k, { ...v, memoImages: [] }])
        )
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lightCopy));
    } catch (_) {}
  }

  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    // 2. 寫入大容量 IndexedDB (PWA 與跨年份高畫質圖片主力儲存)
    await idbSetData(state.data);

    // 3. 若有啟動本機 server.mjs，同步寫入硬碟 data/calendar-data.json
    let savedToServer = false;
    try {
      const res = await fetch('/api/data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state.data)
      });
      if (res.ok) {
        savedToServer = true;
      }
    } catch (_) {}

    // 4. 同步推送至 Google 雲端試算表 (GAS)
    const syncedCloud = await syncWithCloud({ pushLocal: true, quiet: true });
    if (syncedCloud) {
      setSaveStatus('☁️ 已雲端同步');
    } else if (savedToServer) {
      setSaveStatus('✓ 已自動存檔');
    } else {
      setSaveStatus('✓ 已存於裝置');
    }
  }, 100);
}

// ============================================================================
// 年份選擇器動態生成
// ============================================================================
function populateYearSelector(centerYear) {
  const yearSelect = document.getElementById('year-select');
  if (!yearSelect) return;
  const minYear = Math.min(2020, centerYear - 10);
  const maxYear = Math.max(2038, centerYear + 10);

  yearSelect.replaceChildren();
  for (let y = minYear; y <= maxYear; y++) {
    const opt = document.createElement('option');
    opt.value = String(y);
    opt.textContent = `${y} 年`;
    if (y === state.currentYear) opt.selected = true;
    yearSelect.appendChild(opt);
  }
}

// ============================================================================
// 畫面渲染：上半部 AI 繪圖展示區 (每年 12 個月各自獨立)
// ============================================================================
function renderArtworkSection() {
  const y = state.currentYear;
  const m = state.currentMonth;
  const ymKey = getYearMonthKey(y, m);
  const meta = getMonthMeta(y, m);
  const artCfg = ensureMonthArtConfig(y, m);

  // 決定圖片順序：
  // 1. 使用者在裝置上自訂上傳的 customDataUrl 或本機對應年月的實體圖檔
  // 2. 預設藝術漸層星雲圖
  const folderImg = state.folderImages[ymKey] || null;
  const hasCustomArt = Boolean(artCfg.customDataUrl || folderImg);
  const imgUrl = artCfg.customDataUrl || folderImg || generateDefaultArtworkSVG(y, m);

  const imgEl = document.getElementById('artwork-img');
  const blurBgEl = document.getElementById('artwork-ZeroBg');
  imgEl.src = imgUrl;
  imgEl.style.objectPosition = `50% ${artCfg.posY ?? 50}%`;
  imgEl.classList.toggle('fit-contain', artCfg.fitMode === 'contain');
  blurBgEl.style.backgroundImage = `url("${imgUrl}")`;

  // 更新頂部年份徽章與選擇器
  const badgeEl = document.getElementById('app-badge-year');
  if (badgeEl) badgeEl.textContent = `${y} ART CALENDAR`;

  populateYearSelector(y);
  document.getElementById('month-select').value = String(m);
  document.getElementById('art-pos-slider').value = String(artCfg.posY ?? 50);
  document.getElementById('btn-fit-mode').textContent = artCfg.fitMode === 'contain' ? '🖼️ 完整' : '📐 滿版';
  document.getElementById('drop-month-label').textContent = `${y}年 ${m}月`;

  // 顯示或隱藏「還原預設圖」按鈕
  const resetBtn = document.getElementById('btn-reset-art');
  if (resetBtn) {
    resetBtn.classList.toggle('hidden', !hasCustomArt);
  }

  // 更新左下角月份英雄字與畫作題詞
  document.getElementById('hero-month-num').textContent = String(m).padStart(2, '0');
  document.getElementById('hero-month-en').textContent = meta.en;
  document.getElementById('hero-month-lunar').textContent = meta.lunar;

  const captionInput = document.getElementById('artwork-caption-input');
  if (document.activeElement !== captionInput) {
    captionInput.value = artCfg.caption ?? meta.defaultTitle;
  }

  // 更新起始星期按鈕文字
  const startBtn = document.getElementById('btn-toggle-startday');
  startBtn.textContent = state.data.settings.startOnMonday ? '📅 週一始' : '📅 週日始';
}

// ============================================================================
// 畫面渲染：1. 月曆視圖 (Month View)
// ============================================================================
function renderMonthView() {
  const y = state.currentYear;
  const m = state.currentMonth;
  const startMon = state.data.settings.startOnMonday;
  const weeks = getMonthWeeks(y, m, startMon);

  // 1. 渲染星期標題列 (最左側固定為「週曆選單」)
  const headerEl = document.getElementById('month-weekday-header');
  const names = startMon ? WEEKDAY_NAMES_MON : WEEKDAY_NAMES_SUN;
  headerEl.innerHTML = `<div class="week-menu-col-header" title="點擊下方 W1~W6 按鈕進入該週的週曆">週曆選單</div>` +
    names.map((name, idx) => {
      const isWeekendCol = startMon ? (idx === 5 || idx === 6) : (idx === 0 || idx === 6);
      return `<div class="weekday-header-cell ${isWeekendCol ? 'weekend' : ''}">${name}</div>`;
    }).join('');

  // 2. 渲染每一週列：[左側週選單按鈕] + [7個日期格]
  const bodyEl = document.getElementById('month-grid-body');
  bodyEl.replaceChildren();

  const now = new Date();
  const todayStr = formatDateStr(now.getFullYear(), now.getMonth() + 1, now.getDate());

  weeks.forEach((weekDays, wIdx) => {
    const rowEl = document.createElement('div');
    rowEl.className = 'month-week-row';

    const firstMeta = getDayMeta(weekDays[0]);
    const lastMeta = getDayMeta(weekDays[6]);

    // 左側週選單按鈕
    const weekBtn = document.createElement('button');
    weekBtn.type = 'button';
    weekBtn.className = 'week-menu-btn';
    weekBtn.title = `點擊進入 ${y}年 ${m}月 第 ${wIdx + 1} 週 (${firstMeta.month}/${firstMeta.day} ~ ${lastMeta.month}/${lastMeta.day}) 的週曆`;
    weekBtn.innerHTML = `
      <span class="week-code">W${wIdx + 1} ▸</span>
      <span class="week-sub">${firstMeta.month}/${firstMeta.day}~${lastMeta.day}</span>
    `;
    weekBtn.addEventListener('mouseenter', () => rowEl.classList.add('row-hover'));
    weekBtn.addEventListener('mouseleave', () => rowEl.classList.remove('row-hover'));
    weekBtn.addEventListener('click', () => {
      openWeekView(y, m, wIdx);
    });
    rowEl.appendChild(weekBtn);

    // 7 個日期格
    weekDays.forEach((dObj) => {
      const meta = getDayMeta(dObj);
      const isOtherMonth = meta.month !== m || meta.year !== y;
      const dayRec = state.data.days[meta.dateStr];

      const cell = document.createElement('div');
      cell.className = [
        'day-cell',
        isOtherMonth ? 'other-month' : '',
        meta.isRedDay ? 'is-holiday' : '',
        meta.dateStr === todayStr ? 'is-today' : ''
      ].filter(Boolean).join(' ');

      // 右上角標籤優先顯示：國定/自訂假日 > 節氣/節日 > 農曆初一/十五或日期
      let tagHtml = '';
      if (meta.holidayName) {
        const cls = meta.customOverride === 'workday' ? 'workday-tag' : 'holiday-tag';
        tagHtml = `<span class="day-tag ${cls}">${escapeHtml(meta.holidayName)}</span>`;
      } else if (meta.solarName) {
        tagHtml = `<span class="day-tag solar-tag">${escapeHtml(meta.solarName)}</span>`;
      } else if (meta.lunarShort) {
        tagHtml = `<span class="day-tag lunar-tag">${escapeHtml(meta.lunarShort)}</span>`;
      }

      // 下方行程膠囊預覽（支援拉大月曆高度時自動展開顯示第 2、3 筆行程與全寬排版）
      let previewHtml = '';
      const schedules = dayRec?.schedules || [];
      const todos = dayRec?.todos || [];
      const memoImgsCount = dayRec?.memoImages?.length || 0;
      const hasMemo = Boolean((dayRec?.memo && dayRec.memo.trim().length > 0) || memoImgsCount > 0);

      if (schedules.length > 0) {
        const pillItems = schedules.slice(0, 3).map((item, idx) => {
          const tLabel = formatScheduleTimeLabel(item);
          const label = tLabel ? `${tLabel} ${item.text}` : item.text;
          const extraCls = idx === 0 ? '' : ` extra-event-pill pill-idx-${idx + 1}`;
          return `<span class="mini-event-pill pill-${item.color || 'sky'}${extraCls}">${escapeHtml(label)}</span>`;
        });
        previewHtml = `<div class="day-events-list">${pillItems.join('')}</div>`;
      }

      const indicators = [];
      if (schedules.length > 1) {
        indicators.push(`<span class="ind-dot ind-more-compact" title="共 ${schedules.length} 筆行程">+${schedules.length - 1}</span>`);
      }
      if (schedules.length > 2) {
        indicators.push(`<span class="ind-dot ind-more-expanded" title="共 ${schedules.length} 筆行程">+${schedules.length - 2}</span>`);
      }
      if (schedules.length > 3) {
        indicators.push(`<span class="ind-dot ind-more-tall" title="共 ${schedules.length} 筆行程">+${schedules.length - 3}</span>`);
      }
      if (todos.length > 0) {
        const doneCount = todos.filter(t => t.done).length;
        indicators.push(`<span class="ind-dot" title="待辦事項 ${doneCount}/${todos.length}">☑${doneCount}/${todos.length}</span>`);
      }
      if (hasMemo) {
        const memoTitle = memoImgsCount > 0 ? `有隨筆備忘（含 ${memoImgsCount} 張圖片）` : '有填寫隨筆備忘';
        indicators.push(`<span class="ind-dot" title="${memoTitle}">${memoImgsCount > 0 ? '🖼️' : '📝'}</span>`);
      }

      cell.innerHTML = `
        <div class="day-cell-top">
          <span class="day-num">${meta.day}</span>
          ${tagHtml}
        </div>
        <div class="day-cell-Previews">
          ${previewHtml}
          <div class="day-indicators">${indicators.join('')}</div>
        </div>
      `;

      cell.addEventListener('click', () => {
        openDayView(meta.dateStr);
      });

      rowEl.appendChild(cell);
    });

    bodyEl.appendChild(rowEl);
  });
}

// ============================================================================
// 畫面渲染：2. 週曆視圖 (Week View)
// ============================================================================
function renderWeekView() {
  const y = state.currentYear;
  const m = state.currentMonth;
  const startMon = state.data.settings.startOnMonday;
  const weeks = getMonthWeeks(y, m, startMon);
  if (state.currentWeekIndex >= weeks.length) state.currentWeekIndex = 0;

  const weekDays = weeks[state.currentWeekIndex];
  const firstMeta = getDayMeta(weekDays[0]);
  const lastMeta = getDayMeta(weekDays[6]);

  document.getElementById('week-view-title').textContent =
    `${y}年 ${m}月 · 第 ${state.currentWeekIndex + 1} 週 (${firstMeta.month}/${firstMeta.day} ~ ${lastMeta.month}/${lastMeta.day})`;

  const weekKey = `${y}-${String(m).padStart(2, '0')}-W${state.currentWeekIndex + 1}`;
  const weekMemoInput = document.getElementById('week-memo-input');
  if (document.activeElement !== weekMemoInput) {
    weekMemoInput.value = state.data.weekMemos[weekKey] || '';
  }
  weekMemoInput.dataset.weekKey = weekKey;

  const container = document.getElementById('week-days-container');
  container.replaceChildren();

  weekDays.forEach((dObj) => {
    const meta = getDayMeta(dObj);
    const dayRec = ensureDayRecord(meta.dateStr);
    const isOtherMonth = meta.month !== m || meta.year !== y;

    const col = document.createElement('div');
    col.className = [
      'week-day-col',
      isOtherMonth ? 'other-month' : '',
      meta.isRedDay ? 'is-holiday' : ''
    ].filter(Boolean).join(' ');

    const subTag = [meta.holidayName, meta.solarName, meta.lunarShort].filter(Boolean).slice(0, 2).join(' · ');

    // 頂部標題 (點擊進入該日日曆)
    const header = document.createElement('div');
    header.className = 'week-day-col-header';
    header.dataset.date = meta.dateStr;
    header.title = '點擊進入當日日曆詳細編輯';
    header.innerHTML = `
      <div class="week-day-title-row">
        <span class="week-day-name">${meta.weekdayName}</span>
        <span class="week-day-date">${meta.month}/${meta.day}</span>
      </div>
      <div class="week-day-subtag">
        <span class="week-day-subtag-text">${escapeHtml(subTag)}</span>
        <span class="week-day-weather">${escapeHtml(getWeekDayWeatherText(meta.dateStr))}</span>
      </div>
    `;
    header.addEventListener('click', () => openDayView(meta.dateStr));
    col.appendChild(header);

    // 內容區：行程、待辦、備忘預覽
    const body = document.createElement('div');
    body.className = 'week-day-body';

    const hasMemoText = Boolean(dayRec.memo && dayRec.memo.trim());
    const hasMemoImgs = Boolean(dayRec.memoImages && dayRec.memoImages.length > 0);

    if (dayRec.schedules.length === 0 && dayRec.todos.length === 0 && !hasMemoText && !hasMemoImgs) {
      body.innerHTML = `<div class="empty-hint">尚無記事<br/>點擊下方按鈕新增</div>`;
    } else {
      if (dayRec.schedules.length > 0) {
        const sLabel = document.createElement('div');
        sLabel.className = 'week-section-label';
        sLabel.textContent = '🕒 行程';
        body.appendChild(sLabel);

        dayRec.schedules.forEach(s => {
          const item = document.createElement('div');
          item.className = `week-sched-item pill-${s.color || 'sky'}`;
          const tLabel = formatScheduleTimeLabel(s);
          item.textContent = tLabel ? `${tLabel} ${s.text}` : s.text;
          body.appendChild(item);
        });
      }

      if (dayRec.todos.length > 0) {
        const tLabel = document.createElement('div');
        tLabel.className = 'week-section-label';
        tLabel.textContent = '☑️ 待辦';
        body.appendChild(tLabel);

        dayRec.todos.forEach(t => {
          const item = document.createElement('div');
          item.className = `week-todo-item ${t.done ? 'done' : ''}`;
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.checked = Boolean(t.done);
          checkbox.setAttribute('aria-label', '切換待辦完成狀態');
          const textSpan = document.createElement('span');
          appendLinkifiedText(textSpan, t.text);
          checkbox.addEventListener('change', (e) => {
            t.done = e.target.checked;
            triggerAutoSave();
            renderWeekView();
          });
          textSpan.addEventListener('click', (e) => {
            if (e.target instanceof Element && e.target.closest('a.inline-url-link')) return;
            t.done = !checkbox.checked;
            triggerAutoSave();
            renderWeekView();
          });
          item.appendChild(checkbox);
          item.appendChild(textSpan);
          body.appendChild(item);
        });
      }

      if (hasMemoText || hasMemoImgs) {
        const mLabel = document.createElement('div');
        mLabel.className = 'week-section-label';
        mLabel.textContent = '📝 備忘';
        body.appendChild(mLabel);

        const memoDiv = document.createElement('div');
        memoDiv.className = 'week-memo-preview';
        if (hasMemoText) {
          const txtEl = document.createElement('div');
          appendLinkifiedText(txtEl, dayRec.memo.trim());
          memoDiv.appendChild(txtEl);
        }
        if (hasMemoImgs) {
          const imgWrap = document.createElement('div');
          imgWrap.className = 'week-memo-imgs';
          dayRec.memoImages.forEach((imgObj) => {
            const thumb = document.createElement('img');
            thumb.className = 'week-memo-img-thumb';
            thumb.src = imgObj.dataUrl;
            thumb.alt = '備忘圖片';
            thumb.title = '點擊放大檢視備忘圖片';
            thumb.addEventListener('click', (e) => {
              e.stopPropagation();
              openMemoLightbox(imgObj.dataUrl);
            });
            imgWrap.appendChild(thumb);
          });
          memoDiv.appendChild(imgWrap);
        }
        body.appendChild(memoDiv);
      }
    }
    col.appendChild(body);

    // 底部進入日曆按鈕
    const footer = document.createElement('div');
    footer.className = 'week-day-footer';
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'open-day-btn';
    openBtn.textContent = '✎ 編輯當日日曆';
    openBtn.addEventListener('click', () => openDayView(meta.dateStr));
    footer.appendChild(openBtn);
    col.appendChild(footer);

    container.appendChild(col);
  });
}

// ============================================================================
// 畫面渲染：3. 日曆視圖 (Day View)
// ============================================================================
function renderDayView() {
  const dateObj = parseDateStr(state.currentDateStr);
  const meta = getDayMeta(dateObj);
  const dayRec = ensureDayRecord(meta.dateStr);

  // 標題與農曆/假日徽章
  document.getElementById('day-view-title').textContent =
    `${meta.year}年 ${meta.month}月 ${meta.day}日 (${meta.weekdayName})`;

  const badgesEl = document.getElementById('day-holiday-badges');
  badgesEl.replaceChildren();
  if (meta.lunarLabel) {
    badgesEl.innerHTML += `<span class="lunar-badge">🌙 ${escapeHtml(meta.lunarLabel)}</span>`;
  }
  if (meta.holidayName) {
    badgesEl.innerHTML += `<span class="holiday-badge">🎉 ${escapeHtml(meta.holidayName)}</span>`;
  }
  if (meta.solarName) {
    badgesEl.innerHTML += `<span class="solar-badge">🌿 ${escapeHtml(meta.solarName)}</span>`;
  }
  appendDayWeatherBadge(badgesEl, meta.dateStr);
  appendDayHourlyPill(badgesEl, meta.dateStr);

  // 更新「自訂休假紅字 / 補班日」切換按鈕狀態
  const toggleHolBtn = document.getElementById('btn-toggle-day-holiday');
  if (toggleHolBtn) {
    if (dayRec.customHoliday === 'holiday') {
      toggleHolBtn.textContent = '🏖️ 已設休假 (點此改補班)';
      toggleHolBtn.classList.add('active');
    } else if (dayRec.customHoliday === 'workday') {
      toggleHolBtn.textContent = '💼 已設補班 (點此還原)';
      toggleHolBtn.classList.add('active');
    } else {
      toggleHolBtn.textContent = '🏖️ 調整休假/補班';
      toggleHolBtn.classList.remove('active');
    }
  }

  // 該週 7 天快速切換列
  const weeks = getMonthWeeks(state.currentYear, state.currentMonth, state.data.settings.startOnMonday);
  let foundWeekIdx = weeks.findIndex(w => w.some(d => formatDateStr(d.getFullYear(), d.getMonth() + 1, d.getDate()) === meta.dateStr));
  if (foundWeekIdx === -1) foundWeekIdx = 0;
  state.currentWeekIndex = foundWeekIdx;

  const quickBar = document.getElementById('day-quick-weekbar');
  quickBar.replaceChildren();
  if (weeks[foundWeekIdx]) {
    weeks[foundWeekIdx].forEach(d => {
      const dm = getDayMeta(d);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `quick-day-pill ${dm.dateStr === meta.dateStr ? 'active' : ''}`;
      btn.textContent = `${dm.month}/${dm.day} ${dm.weekdayName.replace('週', '')}`;
      btn.addEventListener('click', () => openDayView(dm.dateStr));
      quickBar.appendChild(btn);
    });
  }

  // 1. 渲染當日行程 (Schedules)
  document.getElementById('schedule-count').textContent = String(dayRec.schedules.length);
  const schedList = document.getElementById('day-schedule-list');
  schedList.replaceChildren();
  if (dayRec.schedules.length === 0) {
    schedList.innerHTML = `<li class="empty-hint">今日尚無排定行程，可於上方輸入開始與結束時間、內容後新增。</li>`;
  } else {
    dayRec.schedules.forEach((item) => {
      const li = document.createElement('li');
      const isEditing = state.editingScheduleId === item.id;
      li.className = `list-item pill-${item.color || 'sky'} ${isEditing ? 'is-editing' : ''}`;
      li.dataset.time = item.time || '';
      li.dataset.endTime = item.endTime || '';
      const timeBadgeText = formatScheduleTimeLabel(item, '全天');
      li.innerHTML = `
        <div class="list-item-left sched-editable" title="點擊可修改此行程的開始/結束時間或內容">
          <span class="sched-time-badge">${escapeHtml(timeBadgeText)}</span>
          <span class="item-text">${escapeHtml(item.text)}</span>
        </div>
        <div class="item-actions">
          <button type="button" class="edit-item-btn" title="編輯此行程（設定結束時間或修改內容）">✎</button>
          <button type="button" class="delete-item-btn" title="刪除此行程">✕</button>
        </div>
      `;
      li.querySelector('.sched-editable').addEventListener('click', () => {
        startEditSchedule(item);
      });
      li.querySelector('.edit-item-btn').addEventListener('click', () => {
        startEditSchedule(item);
      });
      li.querySelector('.delete-item-btn').addEventListener('click', () => {
        if (state.editingScheduleId === item.id) {
          cancelEditSchedule(true);
        }
        dayRec.schedules = dayRec.schedules.filter(s => s.id !== item.id);
        triggerAutoSave(state.currentDateStr);
        renderDayView();
      });
      schedList.appendChild(li);
    });
  }
  decorateScheduleWeatherChips(meta.dateStr);

  // 2. 渲染待辦事項 (To-Dos - 支援拖曳排序、一鍵順延與過期未完成提醒)
  const nowDt = new Date();
  const todayStr = formatDateStr(nowDt.getFullYear(), nowDt.getMonth() + 1, nowDt.getDate());
  const overdueBanner = document.getElementById('overdue-todo-banner');
  if (overdueBanner) {
    overdueBanner.replaceChildren();
    overdueBanner.classList.add('hidden');
    if (meta.dateStr === todayStr) {
      const overdueEntries = [];
      for (let i = 1; i <= 30; i++) {
        const pastD = new Date(nowDt.getFullYear(), nowDt.getMonth(), nowDt.getDate() - i);
        const pastStr = formatDateStr(pastD.getFullYear(), pastD.getMonth() + 1, pastD.getDate());
        const pastRec = state.data.days[pastStr];
        if (Array.isArray(pastRec?.todos)) {
          const unfinished = pastRec.todos.filter(t => t && !t.done && t.text);
          if (unfinished.length > 0) {
            overdueEntries.push({ dateStr: pastStr, items: unfinished });
          }
        }
      }
      const totalOverdue = overdueEntries.reduce((acc, cur) => acc + cur.items.length, 0);
      if (totalOverdue > 0) {
        overdueBanner.classList.remove('hidden');
        overdueBanner.innerHTML = `
          <span>⏳ 過去 30 天內有 <strong>${totalOverdue}</strong> 項未完成待辦</span>
          <button type="button" id="btn-carryover-all" class="carryover-btn" title="將過去未完成的待辦事項全部順延至今日">↪ 一鍵移至今日</button>
        `;
        overdueBanner.querySelector('#btn-carryover-all')?.addEventListener('click', () => {
          for (const entry of overdueEntries) {
            const pRec = ensureDayRecord(entry.dateStr);
            for (const item of entry.items) {
              if (!dayRec.todos.some(t => t.text === item.text && !t.done)) {
                dayRec.todos.push({
                  id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                  text: item.text,
                  done: false
                });
              }
            }
            pRec.todos = pRec.todos.filter(t => t.done);
            markDayUpdated(entry.dateStr);
          }
          triggerAutoSave(todayStr);
          renderDayView();
          setSaveStatus(`↪ 已將 ${totalOverdue} 項未完成待辦順延至今日`);
        });
      }
    }
  }

  const doneCount = dayRec.todos.filter(t => t.done).length;
  document.getElementById('todo-count').textContent = `${doneCount}/${dayRec.todos.length}`;
  const todoList = document.getElementById('day-todo-list');
  todoList.replaceChildren();
  if (dayRec.todos.length === 0) {
    todoList.innerHTML = `<li class="empty-hint">今日尚無待辦事項。</li>`;
  } else {
    dayRec.todos.forEach((item) => {
      const li = document.createElement('li');
      const isEditing = state.editingTodoId === item.id;
      li.className = `list-item todo-sortable-item ${item.done ? 'done' : ''} ${isEditing ? 'is-editing' : ''}`;
      li.draggable = true;
      li.dataset.todoId = item.id;
      const deferLabel = meta.dateStr < todayStr ? '↪ 移至今日' : '↪ 順延明日';
      const deferBtnHtml = !item.done
        ? `<button type="button" class="defer-item-btn" title="將此未完成待辦順延至${meta.dateStr < todayStr ? '今日' : '明天'}">${deferLabel}</button>`
        : '';
      li.innerHTML = `
        <div class="list-item-left">
          <span class="todo-drag-handle" title="按住上下拖曳可調整順序">⠿</span>
          <input type="checkbox" class="todo-checkbox" aria-label="切換待辦完成狀態" ${item.done ? 'checked' : ''} />
          <span class="item-text todo-editable" title="雙擊文字或點擊右側 ✎ 可編輯此待辦"></span>
        </div>
        <div class="item-actions">
          ${deferBtnHtml}
          <button type="button" class="edit-item-btn" title="編輯此待辦事項" aria-label="編輯此待辦事項">✎</button>
          <button type="button" class="delete-item-btn" title="刪除此待辦" aria-label="刪除此待辦">✕</button>
        </div>
      `;
      const todoTextSpan = li.querySelector('.todo-editable');
      appendLinkifiedText(todoTextSpan, item.text);
      li.addEventListener('dragstart', (e) => {
        if (e.target instanceof Element && e.target.closest('a.inline-url-link')) {
          e.preventDefault();
          return;
        }
        e.stopPropagation();
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', item.id);
        requestAnimationFrame(() => li.classList.add('is-dragging'));
      });
      li.addEventListener('dragend', () => {
        li.classList.remove('is-dragging');
        syncTodoOrderFromDOM(dayRec, todoList);
      });
      li.querySelector('.todo-checkbox').addEventListener('change', (e) => {
        item.done = e.target.checked;
        triggerAutoSave(state.currentDateStr);
        renderDayView();
      });
      todoTextSpan.addEventListener('dblclick', (e) => {
        if (e.target instanceof Element && e.target.closest('a.inline-url-link')) return;
        startEditTodo(item);
      });
      li.querySelector('.edit-item-btn').addEventListener('click', () => {
        startEditTodo(item);
      });
      li.querySelector('.defer-item-btn')?.addEventListener('click', () => {
        if (state.editingTodoId === item.id) {
          cancelEditTodo(true);
        }
        let targetDateStr = todayStr;
        if (meta.dateStr >= todayStr) {
          const nextD = parseDateStr(meta.dateStr);
          nextD.setDate(nextD.getDate() + 1);
          targetDateStr = formatDateStr(nextD.getFullYear(), nextD.getMonth() + 1, nextD.getDate());
        }
        const targetRec = ensureDayRecord(targetDateStr);
        if (!targetRec.todos.some(t => t.text === item.text && !t.done)) {
          targetRec.todos.push({
            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            text: item.text,
            done: false
          });
        }
        dayRec.todos = dayRec.todos.filter(t => t.id !== item.id);
        markDayUpdated(targetDateStr);
        triggerAutoSave(state.currentDateStr);
        renderDayView();
        setSaveStatus(`↪ 已順延至 ${targetDateStr}`);
      });
      li.querySelector('.delete-item-btn').addEventListener('click', () => {
        if (state.editingTodoId === item.id) {
          cancelEditTodo(true);
        }
        dayRec.todos = dayRec.todos.filter(t => t.id !== item.id);
        triggerAutoSave(state.currentDateStr);
        renderDayView();
      });
      todoList.appendChild(li);
    });
  }

  // 3. 渲染自由備忘錄與貼圖 (Memo & Pasted Images)
  const memoEl = document.getElementById('day-memo-textarea');
  if (document.activeElement !== memoEl) {
    memoEl.value = dayRec.memo || '';
    syncMemoDisplayMode(memoEl.value);
  }

  const memoImgs = dayRec.memoImages || [];
  const memoImgCountBadge = document.getElementById('memo-img-count');
  if (memoImgCountBadge) {
    memoImgCountBadge.textContent = `${memoImgs.length} 圖`;
    memoImgCountBadge.classList.toggle('hidden', memoImgs.length === 0);
  }

  const memoImgsGrid = document.getElementById('day-memo-images');
  if (memoImgsGrid) {
    memoImgsGrid.replaceChildren();
    memoImgsGrid.classList.toggle('hidden', memoImgs.length === 0);
    memoImgs.forEach((imgObj) => {
      const card = document.createElement('div');
      card.className = 'memo-img-item';
      card.title = '點擊放大檢視圖片';
      card.innerHTML = `
        <img class="memo-img-thumb" src="${imgObj.dataUrl}" alt="備忘錄貼圖" />
        <button type="button" class="memo-img-del-btn" title="移除此張圖片">✕</button>
      `;
      card.querySelector('.memo-img-thumb').addEventListener('click', () => {
        openMemoLightbox(imgObj.dataUrl);
      });
      card.querySelector('.memo-img-del-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        dayRec.memoImages = dayRec.memoImages.filter(img => img.id !== imgObj.id);
        triggerAutoSave(state.currentDateStr);
        renderDayView();
        setSaveStatus('✓ 已移除備忘錄圖片');
      });
      memoImgsGrid.appendChild(card);
    });
  }
}

function getTodoDragAfterElement(container, y) {
  const draggableElements = [...container.querySelectorAll('.todo-sortable-item:not(.is-dragging)')];
  return draggableElements.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) {
      return { offset, element: child };
    }
    return closest;
  }, { offset: Number.NEGATIVE_INFINITY, element: null }).element;
}

function syncTodoOrderFromDOM(dayRec, todoList) {
  if (!dayRec || !todoList) return;
  const domIds = [...todoList.querySelectorAll('.todo-sortable-item')].map(el => el.dataset.todoId);
  if (domIds.length !== dayRec.todos.length) return;
  const prevOrder = dayRec.todos.map(t => t.id).join(',');
  const nextOrder = domIds.join(',');
  if (prevOrder === nextOrder) return;

  const mapById = new Map(dayRec.todos.map(t => [t.id, t]));
  const reordered = domIds.map(id => mapById.get(id)).filter(Boolean);
  if (reordered.length === dayRec.todos.length) {
    dayRec.todos = reordered;
    triggerAutoSave(state.currentDateStr);
    setSaveStatus('✓ 已更新待辦事項順序');
  }
}

// ============================================================================
// 視圖切換控制 (Month <-> Week <-> Day)
// ============================================================================
function switchViewMode(mode) {
  if (mode !== 'day') {
    if (state.editingScheduleId) cancelEditSchedule(true);
    if (state.editingTodoId) cancelEditTodo(true);
  }
  state.currentView = mode;
  const container = document.getElementById('widget-container');
  container.classList.remove('view-month', 'view-week', 'view-day');
  container.classList.add(`view-${mode}`);

  document.getElementById('month-view').classList.toggle('active', mode === 'month');
  document.getElementById('week-view').classList.toggle('active', mode === 'week');
  document.getElementById('day-view').classList.toggle('active', mode === 'day');

  renderArtworkSection();
  if (mode === 'month') renderMonthView();
  else if (mode === 'week') renderWeekView();
  else if (mode === 'day') renderDayView();
}

function openMonthView(year = state.currentYear, month = state.currentMonth) {
  state.currentYear = year;
  state.currentMonth = Math.max(1, Math.min(12, month));
  switchViewMode('month');
}

function openWeekView(year, month, weekIndex) {
  state.currentYear = year;
  state.currentMonth = Math.max(1, Math.min(12, month));
  state.currentWeekIndex = weekIndex;
  switchViewMode('week');
}

function openDayView(dateStr) {
  if (state.currentDateStr !== dateStr) {
    if (state.editingScheduleId) cancelEditSchedule(true);
    if (state.editingTodoId) cancelEditTodo(true);
  }
  state.currentDateStr = dateStr;
  const d = parseDateStr(dateStr);
  state.currentYear = d.getFullYear();
  state.currentMonth = d.getMonth() + 1;
  switchViewMode('day');
}

function stepMonth(delta) {
  let y = state.currentYear;
  let m = state.currentMonth + delta;
  if (m < 1) {
    m = 12;
    y--;
  } else if (m > 12) {
    m = 1;
    y++;
  }
  state.currentYear = y;
  state.currentMonth = m;
  state.currentWeekIndex = 0;
  state.currentDateStr = formatDateStr(y, m, 1);
  triggerAutoSave();
  switchViewMode(state.currentView);
}

// ============================================================================
// 圖片上傳與拖曳換圖處理 (每年 12 個月各自獨立儲存)
// ============================================================================
async function handleArtworkFile(file) {
  if (!file || !file.type.startsWith('image/')) return;
  const y = state.currentYear;
  const m = state.currentMonth;
  const ymKey = getYearMonthKey(y, m);
  const artCfg = ensureMonthArtConfig(y, m);
  setSaveStatus('⏳ 正在處理並同步本月圖片...');

  const reader = new FileReader();
  reader.onload = async () => {
    const rawDataUrl = reader.result;
    // 1. 壓縮成高畫質跨裝置雲端同步格式，同時保留於 IndexedDB 與雲端試算表，讓電腦、VBS、手機三端自動同步圖片
    const compressedDataUrl = await compressArtworkDataUrl(rawDataUrl);
    artCfg.customDataUrl = compressedDataUrl || rawDataUrl;
    markMonthArtUpdated(ymKey);

    // 2. 若本機有啟動 server.mjs (.vbs 模式)，同步存成實體圖檔 images/YYYY-MM
    try {
      const res = await fetch('/api/upload-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          year: y,
          month: m,
          filename: file.name,
          dataUrl: rawDataUrl
        })
      });
      if (res.ok) {
        const out = await res.json();
        if (out.ok && out.imageUrl) {
          state.folderImages[ymKey] = out.imageUrl;
        }
      }
    } catch (_) {}

    // 3. 立即渲染並觸發自動存檔與雲端圖片同步
    renderArtworkSection();
    triggerAutoSave();
  };
  reader.readAsDataURL(file);
}

async function resetCurrentMonthArtwork() {
  const y = state.currentYear;
  const m = state.currentMonth;
  const ymKey = getYearMonthKey(y, m);
  const artCfg = ensureMonthArtConfig(y, m);

  artCfg.customDataUrl = null;
  delete state.folderImages[ymKey];
  markMonthArtUpdated(ymKey);

  try {
    await fetch('/api/delete-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ year: y, month: m })
    });
  } catch (_) {}

  renderArtworkSection();
  triggerAutoSave();
  setSaveStatus(`✓ 已還原 ${ymKey} 預設畫布`);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const URL_CANDIDATE_REGEX = /(?:https?:\/\/|www\.)[^\s<>"'`\u3000\u3001-\u3003\u3008-\u3011\u3014-\u301f\uff01-\uff03\uff08\uff09\uff0c\uff0e\uff1a\uff1b\uff1f\uff3b\uff3d\uff5b\uff5d]+/gi;
const URL_BRACKET_PAIRS = new Map([
  [')', '('],
  [']', '['],
  ['}', '{']
]);

function trimTrailingUrlPunctuation(candidate) {
  let clean = candidate;
  while (clean.length > 0) {
    const lastChar = clean[clean.length - 1];
    if ('.,;:!?\'"'.includes(lastChar)) {
      clean = clean.slice(0, -1);
      continue;
    }
    const opener = URL_BRACKET_PAIRS.get(lastChar);
    if (opener) {
      let openCount = 0;
      let closeCount = 0;
      for (const ch of clean) {
        if (ch === opener) openCount += 1;
        else if (ch === lastChar) closeCount += 1;
      }
      if (closeCount > openCount) {
        clean = clean.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return clean;
}

function normalizeSafeHttpUrl(rawUrl) {
  if (!rawUrl) return null;
  const candidate = /^www\./i.test(rawUrl) ? `https://${rawUrl}` : rawUrl;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    if (/^www\./i.test(rawUrl) && !parsed.hostname.split('.').every(Boolean)) return null;
    return parsed.toString();
  } catch (_) {
    return null;
  }
}

function tokenizeTextWithUrls(text) {
  const source = String(text ?? '');
  if (!source) return [];
  const tokens = [];
  let lastIndex = 0;
  URL_CANDIDATE_REGEX.lastIndex = 0;
  let match;
  while ((match = URL_CANDIDATE_REGEX.exec(source)) !== null) {
    const start = match.index;
    if (start > lastIndex) {
      tokens.push({ type: 'text', value: source.slice(lastIndex, start) });
    }
    const rawMatch = match[0];
    const cleanUrl = trimTrailingUrlPunctuation(rawMatch);
    const trailing = rawMatch.slice(cleanUrl.length);
    const safeHref = normalizeSafeHttpUrl(cleanUrl);
    if (safeHref && cleanUrl) {
      tokens.push({ type: 'url', value: cleanUrl, href: safeHref });
      if (trailing) {
        tokens.push({ type: 'text', value: trailing });
      }
    } else {
      tokens.push({ type: 'text', value: rawMatch });
    }
    lastIndex = start + rawMatch.length;
  }
  if (lastIndex < source.length) {
    tokens.push({ type: 'text', value: source.slice(lastIndex) });
  }
  return tokens;
}

function hasUrlInText(text) {
  return tokenizeTextWithUrls(text).some(t => t.type === 'url');
}

function appendLinkifiedText(container, text) {
  if (!container) return;
  const tokens = tokenizeTextWithUrls(text);
  const frag = document.createDocumentFragment();
  for (const token of tokens) {
    if (token.type === 'url') {
      const a = document.createElement('a');
      a.className = 'inline-url-link';
      a.href = token.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.draggable = false;
      a.textContent = token.value;
      a.title = `點擊開啟連結：${token.href}`;
      a.addEventListener('click', (e) => {
        e.stopPropagation();
      });
      a.addEventListener('dblclick', (e) => {
        e.stopPropagation();
      });
      a.addEventListener('dragstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      frag.appendChild(a);
    } else {
      frag.appendChild(document.createTextNode(token.value));
    }
  }
  container.appendChild(frag);
}

function syncMemoDisplayMode(memoText) {
  const memoEl = document.getElementById('day-memo-textarea');
  const displayEl = document.getElementById('day-memo-display');
  const editBtn = document.getElementById('btn-edit-memo');
  if (!memoEl || !displayEl) return;

  const text = String(memoText ?? memoEl.value ?? '');
  if (document.activeElement !== memoEl && hasUrlInText(text)) {
    displayEl.replaceChildren();
    appendLinkifiedText(displayEl, text);
    memoEl.classList.add('hidden');
    displayEl.classList.remove('hidden');
    editBtn?.classList.remove('hidden');
  } else {
    displayEl.classList.add('hidden');
    editBtn?.classList.add('hidden');
    memoEl.classList.remove('hidden');
  }
}

function enterMemoEditMode() {
  const memoEl = document.getElementById('day-memo-textarea');
  const displayEl = document.getElementById('day-memo-display');
  const editBtn = document.getElementById('btn-edit-memo');
  if (!memoEl) return;
  displayEl?.classList.add('hidden');
  editBtn?.classList.add('hidden');
  memoEl.classList.remove('hidden');
  memoEl.focus();
}

// ============================================================================
// PWA Service Worker 註冊與安裝提示整合
// ============================================================================
let deferredInstallPrompt = null;

function setupPWA() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      reg.update().catch(() => {});
    }).catch((err) => {
      console.warn('ServiceWorker registration skipped:', err);
    });
  }

  const installBtn = document.getElementById('btn-install-pwa');
  if (!installBtn) return;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    // 在一般瀏覽器分頁開啟時顯示「📲 安裝 App」按鈕
    if (!window.desktopWidget?.isElectron) {
      installBtn.classList.remove('hidden');
    }
  });

  installBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      installBtn.classList.add('hidden');
    }
    deferredInstallPrompt = null;
  });

  window.addEventListener('appinstalled', () => {
    installBtn.classList.add('hidden');
    deferredInstallPrompt = null;
    setSaveStatus('✓ 已成功安裝為桌面/手機 App');
  });
}

// ============================================================================
// 事件綁定與初始化
// ============================================================================
async function initApp() {
  applyCloudSyncUrlFromQuery();
  setupPWA();
  await loadAllData();

  // 預設每次啟動皆定位到當日的年、月、日，並預設顯示當日的「日曆」頁面
  const now = new Date();
  const todayDateStr = formatDateStr(now.getFullYear(), now.getMonth() + 1, now.getDate());
  state.currentYear = now.getFullYear();
  state.currentMonth = now.getMonth() + 1;
  state.currentDateStr = todayDateStr;

  // 上個月 / 下個月 (自動跨年)
  document.getElementById('btn-prev-month').addEventListener('click', () => stepMonth(-1));
  document.getElementById('btn-next-month').addEventListener('click', () => stepMonth(1));

  // 年份切換
  document.getElementById('year-select').addEventListener('change', (e) => {
    state.currentYear = Number(e.target.value);
    state.currentWeekIndex = 0;
    state.currentDateStr = formatDateStr(state.currentYear, state.currentMonth, 1);
    triggerAutoSave();
    switchViewMode(state.currentView);
  });

  // 月份切換
  document.getElementById('month-select').addEventListener('change', (e) => {
    state.currentMonth = Number(e.target.value);
    state.currentWeekIndex = 0;
    state.currentDateStr = formatDateStr(state.currentYear, state.currentMonth, 1);
    triggerAutoSave();
    switchViewMode(state.currentView);
  });

  // 「📍 今日」快速跳轉按鈕
  document.getElementById('btn-go-today').addEventListener('click', () => {
    const today = new Date();
    state.currentYear = today.getFullYear();
    state.currentMonth = today.getMonth() + 1;
    state.currentDateStr = formatDateStr(state.currentYear, state.currentMonth, today.getDate());
    state.currentWeekIndex = 0;
    triggerAutoSave();
    if (state.currentView === 'day') {
      openDayView(state.currentDateStr);
    } else {
      switchViewMode(state.currentView);
    }
  });

  // 換圖按鈕、還原預設圖與拖曳上傳
  const fileUploadArt = document.getElementById('file-upload-art');
  document.getElementById('btn-change-art').addEventListener('click', () => {
    fileUploadArt.value = '';
    fileUploadArt.click();
  });
  fileUploadArt.addEventListener('change', (e) => {
    if (e.target.files?.[0]) handleArtworkFile(e.target.files[0]);
  });

  document.getElementById('btn-reset-art')?.addEventListener('click', () => {
    if (confirm(`確定要移除 ${state.currentYear}年 ${state.currentMonth}月 的自訂圖片，還原為預設星雲背景嗎？`)) {
      resetCurrentMonthArtwork();
    }
  });

  const artSection = document.getElementById('artwork-section');
  const dropOverlay = document.getElementById('drop-overlay');

  artSection.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropOverlay.classList.remove('hidden');
  });
  artSection.addEventListener('dragleave', (e) => {
    if (!artSection.contains(e.relatedTarget)) {
      dropOverlay.classList.add('hidden');
    }
  });
  artSection.addEventListener('drop', (e) => {
    e.preventDefault();
    dropOverlay.classList.add('hidden');
    const file = e.dataTransfer?.files?.[0];
    if (file) handleArtworkFile(file);
  });

  // 圖片滿版/完整顯示與焦點位置調整
  document.getElementById('btn-fit-mode').addEventListener('click', () => {
    const cfg = ensureMonthArtConfig(state.currentYear, state.currentMonth);
    cfg.fitMode = cfg.fitMode === 'contain' ? 'cover' : 'contain';
    markMonthArtUpdated();
    renderArtworkSection();
    triggerAutoSave();
  });

  document.getElementById('art-pos-slider').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    const cfg = ensureMonthArtConfig(state.currentYear, state.currentMonth);
    cfg.posY = val;
    document.getElementById('artwork-img').style.objectPosition = `50% ${val}%`;
    markMonthArtUpdated();
    triggerAutoSave();
  });

  // 畫作題詞編輯 (依年份-月份獨立保存)
  document.getElementById('artwork-caption-input').addEventListener('input', (e) => {
    const cfg = ensureMonthArtConfig(state.currentYear, state.currentMonth);
    cfg.caption = e.target.value;
    markMonthArtUpdated();
    triggerAutoSave();
  });

  // 起始星期切換 (週日始 / 週一始)
  document.getElementById('btn-toggle-startday').addEventListener('click', () => {
    state.data.settings.startOnMonday = !state.data.settings.startOnMonday;
    triggerAutoSave();
    switchViewMode(state.currentView);
  });

  // 匯出與匯入備份 JSON
  document.getElementById('btn-export-data').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `art-calendar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  const fileImportJson = document.getElementById('file-import-json');
  document.getElementById('btn-import-data').addEventListener('click', () => {
    fileImportJson.value = '';
    fileImportJson.click();
  });
  fileImportJson.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        mergeLoadedData(parsed);
        triggerAutoSave();
        switchViewMode(state.currentView);
        setSaveStatus('✓ 備份已成功還原');
      } catch (err) {
        alert('JSON 檔案格式不正確：' + err.message);
      }
    };
    reader.readAsText(file);
  });

  // 週曆視圖導覽 (支援自動跨月與跨年)
  document.getElementById('btn-week-back-month').addEventListener('click', () => openMonthView());
  document.getElementById('btn-prev-week').addEventListener('click', () => {
    if (state.currentWeekIndex > 0) {
      state.currentWeekIndex--;
    } else {
      if (state.currentMonth > 1) {
        state.currentMonth--;
      } else {
        state.currentMonth = 12;
        state.currentYear--;
      }
      const prevWeeks = getMonthWeeks(state.currentYear, state.currentMonth, state.data.settings.startOnMonday);
      state.currentWeekIndex = prevWeeks.length - 1;
    }
    renderArtworkSection();
    renderWeekView();
  });
  document.getElementById('btn-next-week').addEventListener('click', () => {
    const weeks = getMonthWeeks(state.currentYear, state.currentMonth, state.data.settings.startOnMonday);
    if (state.currentWeekIndex < weeks.length - 1) {
      state.currentWeekIndex++;
    } else {
      if (state.currentMonth < 12) {
        state.currentMonth++;
      } else {
        state.currentMonth = 1;
        state.currentYear++;
      }
      state.currentWeekIndex = 0;
    }
    renderArtworkSection();
    renderWeekView();
  });
  document.getElementById('week-memo-input').addEventListener('input', (e) => {
    const key = e.target.dataset.weekKey;
    if (key) {
      state.data.weekMemos[key] = e.target.value;
      triggerAutoSave();
    }
  });

  // 日曆視圖導覽與互動 (支援自動跨月與跨年)
  document.getElementById('btn-day-back-month').addEventListener('click', () => openMonthView());
  document.getElementById('btn-day-to-week').addEventListener('click', () => switchViewMode('week'));

  document.getElementById('btn-prev-day').addEventListener('click', () => {
    const d = parseDateStr(state.currentDateStr);
    d.setDate(d.getDate() - 1);
    openDayView(formatDateStr(d.getFullYear(), d.getMonth() + 1, d.getDate()));
  });

  document.getElementById('btn-next-day').addEventListener('click', () => {
    const d = parseDateStr(state.currentDateStr);
    d.setDate(d.getDate() + 1);
    openDayView(formatDateStr(d.getFullYear(), d.getMonth() + 1, d.getDate()));
  });

  // 手動切換當日「休假紅字 / 補班日 / 依預設曆法」
  document.getElementById('btn-toggle-day-holiday')?.addEventListener('click', () => {
    const dayRec = ensureDayRecord(state.currentDateStr);
    if (!dayRec.customHoliday) {
      dayRec.customHoliday = 'holiday';
    } else if (dayRec.customHoliday === 'holiday') {
      dayRec.customHoliday = 'workday';
    } else {
      dayRec.customHoliday = null;
    }
    triggerAutoSave(state.currentDateStr);
    renderDayView();
  });

  // 顏色選擇器
  document.querySelectorAll('#sched-color-picker .color-dot').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#sched-color-picker .color-dot').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.selectedColor = btn.dataset.color;
    });
  });

  // 新增或更新當日行程 (支援單次與週期重複例行行程建立)
  document.getElementById('form-add-schedule').addEventListener('submit', (e) => {
    e.preventDefault();
    const timeVal = document.getElementById('sched-time-input').value;
    const endTimeInput = document.getElementById('sched-end-time-input');
    const endTimeVal = endTimeInput ? endTimeInput.value : '';
    const textInput = document.getElementById('sched-text-input');
    const textVal = textInput.value.trim();
    const repeatSelect = document.getElementById('sched-repeat-select');
    const repeatMode = repeatSelect ? repeatSelect.value : 'none';
    if (!textVal) return;

    const dayRec = ensureDayRecord(state.currentDateStr);
    if (state.editingScheduleId) {
      const target = dayRec.schedules.find(s => s.id === state.editingScheduleId);
      if (target) {
        target.time = timeVal || '';
        target.endTime = endTimeVal || '';
        target.text = textVal;
        target.color = state.selectedColor;
      } else {
        dayRec.schedules.push({
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          time: timeVal || '',
          endTime: endTimeVal || '',
          text: textVal,
          color: state.selectedColor
        });
      }
      dayRec.schedules.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
      cancelEditSchedule(true);
      triggerAutoSave(state.currentDateStr);
      renderDayView();
      return;
    }

    // 計算週期重複的目標日期清單
    const baseDate = parseDateStr(state.currentDateStr);
    const targetDates = [];
    if (repeatMode === 'daily_7') {
      for (let i = 0; i < 7; i++) {
        const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + i);
        targetDates.push(formatDateStr(d.getFullYear(), d.getMonth() + 1, d.getDate()));
      }
    } else if (repeatMode === 'weekly_12') {
      for (let i = 0; i < 12; i++) {
        const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + i * 7);
        targetDates.push(formatDateStr(d.getFullYear(), d.getMonth() + 1, d.getDate()));
      }
    } else if (repeatMode === 'biweekly_6') {
      for (let i = 0; i < 6; i++) {
        const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + i * 14);
        targetDates.push(formatDateStr(d.getFullYear(), d.getMonth() + 1, d.getDate()));
      }
    } else if (repeatMode === 'monthly_12') {
      for (let i = 0; i < 12; i++) {
        const d = new Date(baseDate.getFullYear(), baseDate.getMonth() + i, baseDate.getDate());
        targetDates.push(formatDateStr(d.getFullYear(), d.getMonth() + 1, d.getDate()));
      }
    } else if (repeatMode === 'yearly_5') {
      for (let i = 0; i < 5; i++) {
        const d = new Date(baseDate.getFullYear() + i, baseDate.getMonth(), baseDate.getDate());
        targetDates.push(formatDateStr(d.getFullYear(), d.getMonth() + 1, d.getDate()));
      }
    } else {
      targetDates.push(state.currentDateStr);
    }

    for (const dStr of targetDates) {
      const rec = ensureDayRecord(dStr);
      if (!rec.schedules.some(s => s.time === (timeVal || '') && s.text === textVal)) {
        rec.schedules.push({
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          time: timeVal || '',
          endTime: endTimeVal || '',
          text: textVal,
          color: state.selectedColor
        });
        rec.schedules.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
      }
      markDayUpdated(dStr);
    }

    textInput.value = '';
    if (endTimeInput) endTimeInput.value = '';
    if (repeatSelect) repeatSelect.value = 'none';
    setMobileScheduleFormExpanded(false);
    triggerAutoSave(state.currentDateStr);
    renderDayView();
    if (targetDates.length > 1) {
      setSaveStatus(`🔁 已建立週期例行行程（共 ${targetDates.length} 筆）`);
    }
  });

  document.getElementById('btn-toggle-add-schedule')?.addEventListener('click', () => {
    const formEl = document.getElementById('form-add-schedule');
    const isExpanded = formEl?.classList.contains('mobile-expanded');
    if (isExpanded) {
      if (state.editingScheduleId) {
        cancelEditSchedule();
      } else {
        setMobileScheduleFormExpanded(false);
      }
    } else {
      setMobileScheduleFormExpanded(true);
      document.getElementById('sched-text-input')?.focus();
    }
  });

  document.getElementById('btn-cancel-edit-schedule')?.addEventListener('click', () => {
    cancelEditSchedule();
  });

  // 新增或更新待辦事項
  document.getElementById('form-add-todo').addEventListener('submit', (e) => {
    e.preventDefault();
    const textInput = document.getElementById('todo-text-input');
    const textVal = textInput.value.trim();
    if (!textVal) return;

    const dayRec = ensureDayRecord(state.currentDateStr);
    if (state.editingTodoId) {
      const target = dayRec.todos.find(t => t.id === state.editingTodoId);
      if (target) {
        target.text = textVal;
      } else {
        dayRec.todos.push({
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          text: textVal,
          done: false
        });
      }
      cancelEditTodo(true);
      triggerAutoSave(state.currentDateStr);
      renderDayView();
      setSaveStatus('✓ 已更新待辦事項');
      return;
    }

    dayRec.todos.push({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      text: textVal,
      done: false
    });
    textInput.value = '';
    triggerAutoSave(state.currentDateStr);
    renderDayView();
  });

  document.getElementById('btn-cancel-edit-todo')?.addEventListener('click', () => {
    cancelEditTodo();
  });

  document.getElementById('todo-text-input')?.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape' && state.editingTodoId) {
      e.preventDefault();
      cancelEditTodo();
    }
  });

  // 待辦事項清單拖曳排序 (Drag & Drop Sorting)
  const dayTodoList = document.getElementById('day-todo-list');
  if (dayTodoList) {
    dayTodoList.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      const draggingEl = dayTodoList.querySelector('.todo-sortable-item.is-dragging');
      if (!draggingEl) return;
      const afterElement = getTodoDragAfterElement(dayTodoList, e.clientY);
      if (!afterElement) {
        dayTodoList.appendChild(draggingEl);
      } else if (afterElement !== draggingEl) {
        dayTodoList.insertBefore(draggingEl, afterElement);
      }
    });

    dayTodoList.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const dayRec = ensureDayRecord(state.currentDateStr);
      syncTodoOrderFromDOM(dayRec, dayTodoList);
    });
  }

  // 備忘錄即時自動存檔與貼上截圖/圖片支援
  const dayMemoTextarea = document.getElementById('day-memo-textarea');
  const dayMemoDisplay = document.getElementById('day-memo-display');
  const btnEditMemo = document.getElementById('btn-edit-memo');

  dayMemoTextarea.addEventListener('input', (e) => {
    const dayRec = ensureDayRecord(state.currentDateStr);
    dayRec.memo = e.target.value;
    triggerAutoSave(state.currentDateStr);
  });

  dayMemoTextarea.addEventListener('blur', () => {
    syncMemoDisplayMode(dayMemoTextarea.value);
  });

  dayMemoTextarea.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape' && hasUrlInText(dayMemoTextarea.value)) {
      e.preventDefault();
      dayMemoTextarea.blur();
    }
  });

  dayMemoDisplay?.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('a.inline-url-link')) return;
    if (window.getSelection()?.toString().length > 0) return;
    enterMemoEditMode();
  });

  dayMemoDisplay?.addEventListener('keydown', (e) => {
    if (e.target === dayMemoDisplay && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      enterMemoEditMode();
    }
  });

  btnEditMemo?.addEventListener('click', () => {
    enterMemoEditMode();
  });

  // 在日曆視圖中支援直接按 Ctrl+V 貼上截圖或複製的圖片
  document.addEventListener('paste', async (e) => {
    if (state.currentView !== 'day') return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageBlobs = [];
    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) imageBlobs.push(blob);
      }
    }
    if (imageBlobs.length > 0) {
      e.preventDefault();
      for (const blob of imageBlobs) {
        await addMemoImageFromBlob(blob, state.currentDateStr);
      }
    }
  });

  // 點擊「📋 貼圖」按鈕從系統剪貼簿讀取圖片
  document.getElementById('btn-paste-memo-img')?.addEventListener('click', async () => {
    if (navigator.clipboard?.read) {
      try {
        const clipItems = await navigator.clipboard.read();
        let foundImage = false;
        for (const clipItem of clipItems) {
          const imgType = clipItem.types.find(t => t.startsWith('image/'));
          if (imgType) {
            const blob = await clipItem.getType(imgType);
            if (blob) {
              await addMemoImageFromBlob(blob, state.currentDateStr);
              foundImage = true;
            }
          }
        }
        if (foundImage) return;
        alert('目前剪貼簿中沒有圖片或截圖。\n您可以先按 Win + Shift + S 截圖，再點此按鈕或直接按 Ctrl + V 貼上！');
        return;
      } catch (_) {}
    }
    enterMemoEditMode();
    setSaveStatus('💡 請直接按 Ctrl+V 貼上剪貼簿截圖');
  });

  // 點擊「🖼️ 加圖」按鈕選擇圖檔加入備忘錄
  const fileUploadMemoImg = document.getElementById('file-upload-memo-img');
  document.getElementById('btn-upload-memo-img')?.addEventListener('click', () => {
    if (!fileUploadMemoImg) return;
    fileUploadMemoImg.value = '';
    fileUploadMemoImg.click();
  });
  fileUploadMemoImg?.addEventListener('change', async (e) => {
    const files = [...(e.target.files || [])];
    for (const f of files) {
      await addMemoImageFromBlob(f, state.currentDateStr);
    }
  });

  // 支援將圖片直接拖曳至「註記與隨筆備忘」卡片中
  const dayMemoCard = document.getElementById('day-memo-card');
  const dayMemoBox = document.getElementById('day-memo-box');
  if (dayMemoCard && dayMemoBox) {
    dayMemoCard.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        e.stopPropagation();
        dayMemoBox.classList.add('drag-over');
      }
    });
    dayMemoCard.addEventListener('dragleave', (e) => {
      if (!dayMemoCard.contains(e.relatedTarget)) {
        dayMemoBox.classList.remove('drag-over');
      }
    });
    dayMemoCard.addEventListener('drop', async (e) => {
      dayMemoBox.classList.remove('drag-over');
      const files = [...(e.dataTransfer?.files || [])].filter(f => f.type.startsWith('image/'));
      if (files.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        for (const f of files) {
          await addMemoImageFromBlob(f, state.currentDateStr);
        }
      }
    });
  }

  // 備忘錄圖片放大檢視燈箱 (Lightbox) 與原生 <dialog> 初始化
  initCalDialogs();
  document.getElementById('btn-close-lightbox')?.addEventListener('click', closeMemoLightbox);

  // 字級縮放控制 (A- / A+，自動記憶並針對網頁/PWA版最佳化預設大小)
  const isElectronEnv = Boolean(window.desktopWidget?.isElectron);
  const defaultFontScale = isElectronEnv ? 1.0 : 1.08;
  const applyFontScale = (scale) => {
    const clamped = Math.max(0.8, Math.min(1.45, Math.round(scale * 100) / 100));
    state.data.settings.fontScale = clamped;
    document.documentElement.style.setProperty('--ui-font-scale', String(clamped));
    try { localStorage.setItem('art_calendar_font_scale', String(clamped)); } catch (_) {}
    return clamped;
  };

  const savedFontScale = Number(localStorage.getItem('art_calendar_font_scale')) || state.data.settings.fontScale || defaultFontScale;
  applyFontScale(savedFontScale);

  document.getElementById('btn-font-dec')?.addEventListener('click', () => {
    const next = applyFontScale((state.data.settings.fontScale || defaultFontScale) - 0.06);
    setSaveStatus(`✓ 字體比例 ${Math.round(next * 100)}%`);
    triggerAutoSave();
  });

  document.getElementById('btn-font-inc')?.addEventListener('click', () => {
    const next = applyFontScale((state.data.settings.fontScale || defaultFontScale) + 0.06);
    setSaveStatus(`✓ 字體比例 ${Math.round(next * 100)}%`);
    triggerAutoSave();
  });

  // ============================================================================
  // ↕ 圖片與下方日期格上下拖拉分隔線控制 (支援滑鼠拖拉、手機觸控拖拉、自動記憶與雙擊還原)
  // ============================================================================
  const SPLIT_MONTH_KEY = 'art_calendar_month_art_pct';
  const SPLIT_SUBVIEW_KEY = 'art_calendar_subview_art_pct';

  const savedMonthArtPct = Number(localStorage.getItem(SPLIT_MONTH_KEY));
  if (Number.isFinite(savedMonthArtPct) && savedMonthArtPct >= 18 && savedMonthArtPct <= 78) {
    state.data.settings.monthArtHeightPct = savedMonthArtPct;
  }
  const savedSubviewArtPct = Number(localStorage.getItem(SPLIT_SUBVIEW_KEY));
  if (Number.isFinite(savedSubviewArtPct) && savedSubviewArtPct >= 16 && savedSubviewArtPct <= 68) {
    state.data.settings.subviewArtHeightPct = savedSubviewArtPct;
  }

  function applySplitRatioStyles() {
    const containerEl = document.getElementById('widget-container');
    if (!containerEl) return;

    const mPct = Number(state.data.settings?.monthArtHeightPct);
    const hasCustomMonth = Number.isFinite(mPct) && mPct >= 18 && mPct <= 78;
    const effectiveMonthPct = hasCustomMonth ? mPct : 66.6667;

    if (hasCustomMonth) {
      containerEl.style.setProperty('--month-art-height', `${mPct}%`);
    } else {
      containerEl.style.removeProperty('--month-art-height');
    }

    // 當月曆區高度佔比擴大（畫布 <= 56% / <= 42%）時，自動啟用日期格全寬多行清晰佈局
    containerEl.classList.toggle('month-grid-expanded', effectiveMonthPct <= 56);
    containerEl.classList.toggle('month-grid-tall', effectiveMonthPct <= 42);

    const sPct = Number(state.data.settings?.subviewArtHeightPct);
    const hasCustomSub = Number.isFinite(sPct) && sPct >= 16 && sPct <= 68;
    if (hasCustomSub) {
      containerEl.style.setProperty('--subview-art-height', `${sPct}%`);
    } else {
      containerEl.style.removeProperty('--subview-art-height');
    }
  }

  applySplitRatioStyles();

  let splitResizerEl = document.getElementById('split-resizer');
  if (!splitResizerEl) {
    const calSecEl = document.getElementById('calendar-section');
    if (calSecEl?.parentNode) {
      splitResizerEl = document.createElement('div');
      splitResizerEl.id = 'split-resizer';
      splitResizerEl.className = 'split-resizer no-drag';
      splitResizerEl.setAttribute('role', 'separator');
      splitResizerEl.setAttribute('aria-orientation', 'horizontal');
      splitResizerEl.title = '上下拖拉可調整圖片與下方日曆顯示佔比（雙擊還原預設比例）';
      splitResizerEl.innerHTML = `<div class="split-resizer-grip"><span class="split-resizer-pill"></span></div>`;
      calSecEl.parentNode.insertBefore(splitResizerEl, calSecEl);
    }
  }

  function resetCurrentSplitRatio() {
    if (state.currentView === 'month') {
      delete state.data.settings.monthArtHeightPct;
      try { localStorage.removeItem(SPLIT_MONTH_KEY); } catch (_) {}
    } else {
      delete state.data.settings.subviewArtHeightPct;
      try { localStorage.removeItem(SPLIT_SUBVIEW_KEY); } catch (_) {}
    }
    applySplitRatioStyles();
    triggerAutoSave();
    setSaveStatus('✓ 已還原預設圖片與日曆顯示佔比');
  }

  if (splitResizerEl) {
    const containerEl = document.getElementById('widget-container');
    const artSecEl = document.getElementById('artwork-section');
    const monthHeaderEl = document.getElementById('month-weekday-header');

    let isDraggingSplit = false;
    let dragPendingThreshold = false;
    let dragStartY = 0;
    let dragStartArtHeightPx = 0;
    let containerHeightPx = 0;
    let hasMovedSplit = false;
    let lastTapTime = 0;

    const beginSplitDrag = (clientY, requireThreshold = false) => {
      if (!containerEl || !artSecEl) return;
      const cRect = containerEl.getBoundingClientRect();
      const aRect = artSecEl.getBoundingClientRect();
      if (cRect.height <= 0) return;
      dragStartY = clientY;
      dragStartArtHeightPx = aRect.height;
      containerHeightPx = cRect.height;
      hasMovedSplit = false;
      dragPendingThreshold = requireThreshold;
      isDraggingSplit = !requireThreshold;
      if (isDraggingSplit) {
        containerEl.classList.add('is-resizing-split');
      }
    };

    const updateSplitDrag = (clientY) => {
      if (!isDraggingSplit && !dragPendingThreshold) return false;
      const dy = clientY - dragStartY;
      if (dragPendingThreshold) {
        if (Math.abs(dy) < 5) return false;
        dragPendingThreshold = false;
        isDraggingSplit = true;
        containerEl?.classList.add('is-resizing-split');
      }
      hasMovedSplit = true;
      const nextArtPx = dragStartArtHeightPx + dy;
      const rawPct = (nextArtPx / containerHeightPx) * 100;

      if (state.currentView === 'month') {
        const clamped = Math.max(18, Math.min(78, Math.round(rawPct * 10) / 10));
        state.data.settings.monthArtHeightPct = clamped;
        applySplitRatioStyles();
        const artRound = Math.round(clamped);
        setSaveStatus(`↕ 圖片 ${artRound}% · 月曆格 ${100 - artRound}%`);
      } else {
        const clamped = Math.max(16, Math.min(68, Math.round(rawPct * 10) / 10));
        state.data.settings.subviewArtHeightPct = clamped;
        applySplitRatioStyles();
        const artRound = Math.round(clamped);
        setSaveStatus(`↕ 圖片 ${artRound}% · 日曆區 ${100 - artRound}%`);
      }
      return true;
    };

    const endSplitDrag = () => {
      const wasActive = isDraggingSplit;
      isDraggingSplit = false;
      dragPendingThreshold = false;
      containerEl?.classList.remove('is-resizing-split');
      if (wasActive && hasMovedSplit) {
        try {
          if (state.currentView === 'month' && state.data.settings.monthArtHeightPct != null) {
            localStorage.setItem(SPLIT_MONTH_KEY, String(state.data.settings.monthArtHeightPct));
          } else if (state.currentView !== 'month' && state.data.settings.subviewArtHeightPct != null) {
            localStorage.setItem(SPLIT_SUBVIEW_KEY, String(state.data.settings.subviewArtHeightPct));
          }
        } catch (_) {}
        triggerAutoSave();
      }
    };

    // 滑鼠拖拉事件 (電腦版)
    splitResizerEl.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      beginSplitDrag(e.clientY, false);
    });

    if (monthHeaderEl) {
      monthHeaderEl.style.cursor = 'ns-resize';
      monthHeaderEl.addEventListener('mousedown', (e) => {
        if (e.button !== 0 || state.currentView !== 'month') return;
        beginSplitDrag(e.clientY, true);
      });
    }

    window.addEventListener('mousemove', (e) => {
      if (!isDraggingSplit && !dragPendingThreshold) return;
      updateSplitDrag(e.clientY);
    });

    window.addEventListener('mouseup', () => {
      if (isDraggingSplit || dragPendingThreshold) {
        endSplitDrag();
      }
    });

    // 雙擊還原預設比例 (電腦版)
    splitResizerEl.addEventListener('dblclick', (e) => {
      e.preventDefault();
      resetCurrentSplitRatio();
    });

    // 觸控拖拉與雙擊還原事件 (手機與平板版)
    splitResizerEl.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      e.preventDefault();
      const nowTap = Date.now();
      if (nowTap - lastTapTime < 320) {
        lastTapTime = 0;
        resetCurrentSplitRatio();
        return;
      }
      lastTapTime = nowTap;
      beginSplitDrag(e.touches[0].clientY, false);
    }, { passive: false });

    if (monthHeaderEl) {
      monthHeaderEl.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1 || state.currentView !== 'month') return;
        beginSplitDrag(e.touches[0].clientY, true);
      }, { passive: true });
    }

    window.addEventListener('touchmove', (e) => {
      if (!isDraggingSplit && !dragPendingThreshold) return;
      if (!e.touches || e.touches.length !== 1) return;
      if (updateSplitDrag(e.touches[0].clientY) && e.cancelable) {
        e.preventDefault();
      }
    }, { passive: false });

    window.addEventListener('touchend', () => {
      if (isDraggingSplit || dragPendingThreshold) {
        endSplitDrag();
      }
    });

    window.addEventListener('touchcancel', () => {
      if (isDraggingSplit || dragPendingThreshold) {
        endSplitDrag();
      }
    });
  }

  // Electron 桌面視窗控制整合 (透明度、置頂、最小化、關閉)
  const opacitySlider = document.getElementById('window-opacity-slider');
  const pinBtn = document.getElementById('btn-pin-top');

  if (window.desktopWidget?.isElectron) {
    const winState = await window.desktopWidget.getState();
    pinBtn.classList.toggle('active', Boolean(winState.alwaysOnTop));
    opacitySlider.value = String(Math.round((winState.opacity || 0.98) * 100));

    pinBtn.addEventListener('click', async () => {
      const pinned = await window.desktopWidget.togglePin();
      pinBtn.classList.toggle('active', pinned);
    });
    opacitySlider.addEventListener('input', (e) => {
      const val = Number(e.target.value) / 100;
      window.desktopWidget.setOpacity(val);
    });
    document.getElementById('btn-win-min').addEventListener('click', () => window.desktopWidget.minimize());
    document.getElementById('btn-win-close').addEventListener('click', () => window.desktopWidget.close());
  } else {
    // 瀏覽器或 Edge App / PWA 獨立視窗模式時，隱藏純 Electron 專屬關閉鈕，並用 CSS 透明度模擬滑桿
    document.querySelectorAll('.electron-only').forEach(el => el.classList.add('hidden'));
    pinBtn.classList.add('hidden');
    opacitySlider.addEventListener('input', (e) => {
      const val = Number(e.target.value) / 100;
      document.getElementById('widget-container').style.opacity = String(val);
    });
  }

  // 雲端同步按鈕、個人雲端設定彈窗與自動焦點同步
  const cloudConfigModal = document.getElementById('cloud-config-modal');
  const cloudUrlInput = document.getElementById('cloud-sync-url-input');
  const cloudTokenInput = document.getElementById('cloud-sync-token-input');
  const toggleTokenBtn = document.getElementById('btn-toggle-cloud-token');
  const cloudConfigStatus = document.getElementById('cloud-config-status');
  const saveCloudBtn = document.getElementById('btn-save-cloud-url');

  function openCloudConfigModal(customErrorMsg = '') {
    if (!cloudConfigModal) return;
    const currentUrl = getCloudSyncUrl();
    const currentToken = getCloudSyncToken();
    if (cloudUrlInput) cloudUrlInput.value = currentUrl;
    if (cloudTokenInput) {
      cloudTokenInput.value = currentToken;
      cloudTokenInput.type = 'password';
    }
    if (toggleTokenBtn) {
      toggleTokenBtn.setAttribute('aria-pressed', 'false');
      toggleTokenBtn.setAttribute('aria-label', '顯示密鑰');
      toggleTokenBtn.textContent = '👁️';
    }
    if (cloudConfigStatus) {
      if (customErrorMsg) {
        cloudConfigStatus.textContent = `⚠️ ${customErrorMsg}`;
        cloudConfigStatus.style.color = 'var(--accent-rose)';
      } else if (currentUrl && currentToken) {
        cloudConfigStatus.textContent = '目前狀態：已綁定個人雲端資料庫（含密鑰驗證）';
        cloudConfigStatus.style.color = 'var(--accent-emerald)';
      } else if (currentUrl && !currentToken) {
        cloudConfigStatus.textContent = '🔐 已填寫雲端網址，請輸入 API_TOKEN 以啟用同步';
        cloudConfigStatus.style.color = 'var(--accent-amber)';
      } else {
        cloudConfigStatus.textContent = '目前狀態：純本機離線模式（未連結雲端）';
        cloudConfigStatus.style.color = 'var(--text-secondary)';
      }
    }
    openDialog(cloudConfigModal);
    if (currentUrl && !currentToken && cloudTokenInput) {
      cloudTokenInput.focus();
    } else {
      cloudUrlInput?.focus();
    }
  }

  function closeCloudConfigModal() {
    closeDialog(cloudConfigModal);
  }

  window.addEventListener('cloud-auth-failed', (ev) => {
    openCloudConfigModal(ev?.detail?.message || '未授權：API 密鑰無效，請重新確認');
  });

  toggleTokenBtn?.addEventListener('click', () => {
    if (!cloudTokenInput) return;
    const isMasked = cloudTokenInput.type === 'password';
    cloudTokenInput.type = isMasked ? 'text' : 'password';
    toggleTokenBtn.setAttribute('aria-pressed', isMasked ? 'true' : 'false');
    toggleTokenBtn.setAttribute('aria-label', isMasked ? '隱藏密鑰' : '顯示密鑰');
    toggleTokenBtn.textContent = isMasked ? '🙈' : '👁️';
  });

  document.getElementById('btn-cloud-sync')?.addEventListener('click', () => {
    if (!getCloudSyncUrl() || !getCloudSyncToken()) {
      openCloudConfigModal(getCloudSyncUrl() && !getCloudSyncToken() ? '請先輸入雲端 API 密鑰 (API_TOKEN)' : '');
      return;
    }
    syncWithCloud({ pushLocal: true, quiet: false });
  });

  document.getElementById('btn-cloud-config')?.addEventListener('click', () => openCloudConfigModal(''));
  document.getElementById('btn-close-cloud-config')?.addEventListener('click', closeCloudConfigModal);

  saveCloudBtn?.addEventListener('click', async () => {
    const raw = (cloudUrlInput?.value || '').trim();
    const rawToken = (cloudTokenInput?.value || '').trim();
    if (!raw) {
      setCloudSyncUrl('');
      setCloudSyncToken('');
      closeCloudConfigModal();
      setSaveStatus('🔒 已切換為純本機模式');
      return;
    }
    if (!isValidCloudSyncUrl(raw)) {
      if (cloudConfigStatus) {
        cloudConfigStatus.textContent = '⚠️ 網址格式不正確，請確認為 https://script.google.com/macros/s/.../exec';
        cloudConfigStatus.style.color = 'var(--accent-rose)';
      }
      cloudUrlInput?.focus();
      return;
    }
    if (!rawToken) {
      if (cloudConfigStatus) {
        cloudConfigStatus.textContent = '🔐 請輸入 Apps Script 設定的 API_TOKEN';
        cloudConfigStatus.style.color = 'var(--accent-rose)';
      }
      cloudTokenInput?.focus();
      return;
    }

    const origText = saveCloudBtn.textContent;
    saveCloudBtn.disabled = true;
    saveCloudBtn.textContent = '⏳ 驗證密鑰中...';
    if (cloudConfigStatus) {
      cloudConfigStatus.textContent = '⏳ 正在向雲端驗證 API_TOKEN...';
      cloudConfigStatus.style.color = 'var(--text-secondary)';
    }

    try {
      const verifyRes = await fetch(raw, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'verifyToken', token: rawToken })
      });
      const verifyJson = await verifyRes.json();
      if (!verifyJson || !verifyJson.ok) {
        if (cloudConfigStatus) {
          cloudConfigStatus.textContent = '⚠️ ' + (verifyJson?.error || '密鑰驗證失敗，請確認 API_TOKEN 是否正確');
          cloudConfigStatus.style.color = 'var(--accent-rose)';
        }
        cloudTokenInput?.focus();
        return;
      }

      setCloudSyncUrl(raw);
      setCloudSyncToken(rawToken);
      closeCloudConfigModal();
      setSaveStatus('☁️ 已綁定個人雲端，正在同步...');
      await syncWithCloud({ pushLocal: true, quiet: false });
    } catch (err) {
      if (cloudConfigStatus) {
        cloudConfigStatus.textContent = '⚠️ 雲端連線驗證失敗，請檢查網址與網路連線';
        cloudConfigStatus.style.color = 'var(--accent-rose)';
      }
    } finally {
      saveCloudBtn.disabled = false;
      saveCloudBtn.textContent = origText;
    }
  });

  document.getElementById('btn-clear-cloud-url')?.addEventListener('click', () => {
    setCloudSyncUrl('');
    setCloudSyncToken('');
    if (cloudUrlInput) cloudUrlInput.value = '';
    if (cloudTokenInput) cloudTokenInput.value = '';
    if (cloudConfigStatus) {
      cloudConfigStatus.textContent = '🔒 已清除雲端連結與密鑰，切回純本機離線模式';
      cloudConfigStatus.style.color = 'var(--text-secondary)';
    }
    setSaveStatus('🔒 已切換為純本機模式');
  });

  // 全螢幕無網址列切換按鈕 (支援手機與電腦瀏覽器)
  document.getElementById('btn-fullscreen')?.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  window.addEventListener('focus', () => {
    if (Date.now() - lastCloudPullTime > 5000) {
      syncWithCloud({ pushLocal: pendingCloudReplaceDates.size > 0, quiet: true });
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastCloudPullTime > 5000) {
      syncWithCloud({ pushLocal: pendingCloudReplaceDates.size > 0 || pendingCloudMonthArtKeys.size > 0, quiet: true });
    }
  });

  // 背景定時自動同步：當電腦版或手機版開著時，每 20 秒自動從雲端拉取最新異動（若有尚未上傳的本機修改則一併推送）
  setInterval(() => {
    if (document.visibilityState === 'visible' && !cloudSyncInFlight && Date.now() - lastCloudPullTime > 18000) {
      syncWithCloud({ pushLocal: pendingCloudReplaceDates.size > 0 || pendingCloudMonthArtKeys.size > 0, quiet: true });
    }
  }, 20000);

  function applyExternalPayload({ date, sched = '', todo = '', memo = '', weekKey = '', weekMemo = '' }) {
    const targetDate = (date && /^\d{4}-\d{2}-\d{2}$/.test(date.trim()))
      ? date.trim()
      : formatDateStr(now.getFullYear(), now.getMonth() + 1, now.getDate());
    const dayRec = ensureDayRecord(targetDate);
    const validColors = ['sky', 'emerald', 'amber', 'rose', 'violet'];
    let addedCount = 0;

    if (sched) {
      const items = String(sched).split(/[;\n]+/).map(s => s.trim()).filter(Boolean);
      for (const item of items) {
        let time = '';
        let endTime = '';
        let text = '';
        let color = 'sky';
        if (item.includes('|')) {
          const parts = item.split('|').map(p => p.trim());
          const tPart = parts[0] || '';
          text = parts[1] || '';
          color = (parts[2] || 'sky').toLowerCase();
          if (tPart.includes('~') || tPart.includes('-')) {
            const [st, et] = tPart.split(/[~-]/).map(x => x.trim());
            time = st;
            endTime = et;
          } else {
            time = tPart;
          }
        } else {
          const m = item.match(/^(\d{1,2}:\d{2})(?:\s*[~-]\s*(\d{1,2}:\d{2}))?\s+(.+)$/);
          if (m) {
            time = m[1];
            endTime = m[2] || '';
            text = m[3].trim();
          } else {
            text = item;
          }
        }
        if (!validColors.includes(color)) color = 'sky';
        if (text && !dayRec.schedules.some(s => s.time === time && s.text === text)) {
          dayRec.schedules.push({
            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            time,
            endTime,
            text,
            color
          });
          addedCount++;
        }
      }
      dayRec.schedules.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
    }

    if (todo) {
      const todos = String(todo).split(/[;\n|]+/).map(s => s.trim()).filter(Boolean);
      for (const tText of todos) {
        if (!dayRec.todos.some(t => t.text === tText)) {
          dayRec.todos.push({
            id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
            text: tText,
            done: false
          });
          addedCount++;
        }
      }
    }

    if (memo) {
      const cleanMemo = String(memo).trim();
      if (cleanMemo) {
        if (!dayRec.memo) {
          dayRec.memo = cleanMemo;
        } else if (!dayRec.memo.includes(cleanMemo)) {
          dayRec.memo = dayRec.memo.trim() + '\n' + cleanMemo;
        }
        addedCount++;
      }
    }

    if (weekKey && weekMemo) {
      state.data.weekMemos[weekKey.trim()] = String(weekMemo).trim();
      addedCount++;
    }

    openDayView(targetDate);
    triggerAutoSave(targetDate);
    setSaveStatus(`✅ 已寫入 ${targetDate} 並同步雲端`);
    return { ok: addedCount > 0, targetDate };
  }

  function parseAndApplyAiText(rawText) {
    if (!rawText || !String(rawText).trim()) return false;
    const text = String(rawText).trim();

    // 1. 若貼上的是包含 ?date=... 的網址
    if (text.includes('date=') || text.includes('sched=') || text.includes('todo=') || text.includes('memo=')) {
      const qIdx = text.indexOf('?');
      const qs = qIdx >= 0 ? text.slice(qIdx + 1).split(/\s/)[0] : text;
      const p = new URLSearchParams(qs);
      if (p.get('date') || p.get('sched') || p.get('todo') || p.get('memo')) {
        applyExternalPayload({
          date: p.get('date') || '',
          sched: p.get('sched') || p.get('schedules') || '',
          todo: p.get('todo') || p.get('todos') || '',
          memo: p.get('memo') || '',
          weekKey: p.get('weekKey') || '',
          weekMemo: p.get('weekMemo') || ''
        });
        return true;
      }
    }

    // 2. 若貼上的是 DATE: / SCHED: / TODO: / MEMO: 結構化文字區塊
    let date = '';
    const schedList = [];
    const todoList = [];
    const memoList = [];
    let weekKey = '';
    let weekMemo = '';

    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('```')) continue;
      const m = trimmed.match(/^(DATE|日期|SCHED|SCHEDULE|行程|行事安排|TODO|待辦|待辦事項|MEMO|NOTE|備忘|註記備忘|WEEK|本週重點)\s*[:：]\s*(.+)$/i);
      if (m) {
        const key = m[1].toUpperCase();
        const val = m[2].trim();
        if (!val || val === '無' || val === 'None' || val === '-') continue;
        if (key === 'DATE' || key === '日期') {
          const dm = val.match(/\d{4}-\d{2}-\d{2}/);
          if (dm) date = dm[0];
        } else if (['SCHED', 'SCHEDULE', '行程', '行事安排'].includes(key)) {
          schedList.push(val);
        } else if (['TODO', '待辦', '待辦事項'].includes(key)) {
          todoList.push(val);
        } else if (['MEMO', 'NOTE', '備忘', '註記備忘'].includes(key)) {
          memoList.push(val);
        } else if (['WEEK', '本週重點'].includes(key)) {
          const parts = val.split('|');
          if (parts.length >= 2) {
            weekKey = parts[0].trim();
            weekMemo = parts.slice(1).join('|').trim();
          }
        }
      }
    }

    if (date || schedList.length > 0 || todoList.length > 0 || memoList.length > 0) {
      applyExternalPayload({
        date: date || state.currentDateStr,
        sched: schedList.join('; '),
        todo: todoList.join('; '),
        memo: memoList.join('\n'),
        weekKey,
        weekMemo
      });
      return true;
    }

    return false;
  }

  // 「✨ AI貼上」按鈕：一鍵讀取從 Gemini Skill 複製的行程/待辦/備忘代碼區塊或網址
  document.getElementById('btn-ai-paste')?.addEventListener('click', async () => {
    let clipText = '';
    if (navigator.clipboard?.readText) {
      try {
        clipText = await navigator.clipboard.readText();
      } catch (_) {}
    }
    if (!clipText || !parseAndApplyAiText(clipText)) {
      const manual = prompt(
        '請長按貼上從 Gemini 複製的「萬用年曆快寫區塊」或連結：',
        clipText || 'DATE: 2026-11-14\nSCHED: 10:00~11:30|門診會議|sky\nTODO: 確認簡報\nMEMO: 隨筆備忘'
      );
      if (manual && !parseAndApplyAiText(manual)) {
        alert('未偵測到標準格式（請包含 DATE: / SCHED: / TODO: / MEMO: 或萬用年曆連結）。');
      }
    }
  });

  // 「⚙️」展開/收合進階設定與圖片調整工具列
  const btnToggleTools = document.getElementById('btn-toggle-tools');
  const widgetTopbar = document.querySelector('.widget-topbar');
  if (btnToggleTools && widgetTopbar) {
    btnToggleTools.addEventListener('click', () => {
      const expanded = widgetTopbar.classList.toggle('tools-expanded');
      btnToggleTools.classList.toggle('active', expanded);
    });
  }

  // ============================================================================
  // 🔍 全域關鍵字搜尋功能 (支援跨年份搜尋行程、待辦、備忘與本週重點，快捷鍵 Ctrl+K)
  // ============================================================================
  const searchModal = document.getElementById('search-modal');
  const searchInput = document.getElementById('search-keyword-input');
  const searchResultsEl = document.getElementById('search-results-list');
  let currentSearchFilter = 'all';

  function highlightKeywordHtml(text, kw) {
    const safe = escapeHtml(text);
    if (!kw) return safe;
    const escapedKw = escapeHtml(kw).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return safe.replace(new RegExp(`(${escapedKw})`, 'gi'), '<mark class="search-highlight">$1</mark>');
  }

  function renderSearchResults() {
    if (!searchResultsEl) return;
    const kw = (searchInput?.value || '').trim().toLowerCase();
    const results = [];

    for (const [dateStr, dayRec] of Object.entries(state.data.days || {})) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !dayRec) continue;

      if (currentSearchFilter === 'all' || currentSearchFilter === 'schedule') {
        for (const s of dayRec.schedules || []) {
          if (!s?.text) continue;
          const full = `${formatScheduleTimeLabel(s, '全天')} ${s.text}`;
          if (!kw || full.toLowerCase().includes(kw) || dateStr.includes(kw)) {
            results.push({
              dateStr,
              type: 'schedule',
              badge: '🕒 行程',
              text: full
            });
          }
        }
      }

      if (currentSearchFilter === 'all' || currentSearchFilter === 'todo') {
        for (const t of dayRec.todos || []) {
          if (!t?.text) continue;
          const prefix = t.done ? '[已完成] ' : '[待辦] ';
          if (!kw || t.text.toLowerCase().includes(kw) || dateStr.includes(kw)) {
            results.push({
              dateStr,
              type: 'todo',
              badge: t.done ? '✅ 已完成' : '☑️ 待辦',
              text: prefix + t.text
            });
          }
        }
      }

      if (currentSearchFilter === 'all' || currentSearchFilter === 'memo') {
        const memoText = String(dayRec.memo || '').trim();
        if (memoText && (!kw || memoText.toLowerCase().includes(kw) || dateStr.includes(kw))) {
          results.push({
            dateStr,
            type: 'memo',
            badge: '📝 備忘',
            text: memoText.length > 110 ? memoText.slice(0, 110) + '...' : memoText
          });
        }
      }
    }

    if (currentSearchFilter === 'all' || currentSearchFilter === 'week') {
      for (const [wKey, wMemo] of Object.entries(state.data.weekMemos || {})) {
        const cleanW = String(wMemo || '').trim();
        if (!cleanW) continue;
        if (!kw || cleanW.toLowerCase().includes(kw) || wKey.toLowerCase().includes(kw)) {
          results.push({
            dateStr: wKey,
            weekKey: wKey,
            type: 'week',
            badge: '🎯 週重點',
            text: cleanW
          });
        }
      }
    }

    results.sort((a, b) => b.dateStr.localeCompare(a.dateStr));
    const limited = results.slice(0, 60);

    if (limited.length === 0) {
      searchResultsEl.innerHTML = `<div class="search-empty-hint">${kw ? '找不到符合「' + escapeHtml(searchInput.value) + '」的紀錄' : '目前尚無任何行程、待辦或備忘紀錄'}</div>`;
      return;
    }

    searchResultsEl.replaceChildren();
    limited.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'search-result-item';
      row.innerHTML = `
        <div class="search-result-left">
          <div class="search-result-meta">
            <span>📅 ${escapeHtml(item.dateStr)}</span>
            <span class="search-type-badge">${item.badge}</span>
          </div>
          <div class="search-result-text">${highlightKeywordHtml(item.text, searchInput?.value?.trim() || '')}</div>
        </div>
      `;
      row.addEventListener('click', () => {
        closeSearchModal();
        if (item.type === 'week' && item.weekKey) {
          const m = item.weekKey.match(/^(\d{4})-(\d{2})-W(\d+)$/);
          if (m) {
            openWeekView(Number(m[1]), Number(m[2]), Math.max(0, Number(m[3]) - 1));
            return;
          }
        }
        openDayView(item.dateStr);
      });
      searchResultsEl.appendChild(row);
    });
  }

  function openSearchModal() {
    if (!searchModal) return;
    openDialog(searchModal);
    renderSearchResults();
    setTimeout(() => searchInput?.focus(), 30);
  }

  function closeSearchModal() {
    closeDialog(searchModal);
  }

  document.getElementById('btn-open-search')?.addEventListener('click', openSearchModal);
  document.getElementById('btn-close-search')?.addEventListener('click', closeSearchModal);
  searchInput?.addEventListener('input', renderSearchResults);

  document.querySelectorAll('.search-filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.search-filter-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentSearchFilter = btn.dataset.filter || 'all';
      renderSearchResults();
    });
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (!searchModal?.open) openSearchModal();
      else closeSearchModal();
    }
  });

  // ============================================================================
  // 📱 手機版左右滑動手勢 (Swipe Left / Right 切換前一天/後一天、上個月/下個月)
  // ============================================================================
  const calSection = document.getElementById('calendar-section');
  if (calSection) {
    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;
    let ignoreSwipe = false;

    calSection.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      const target = e.target;
      // 若在週曆橫向捲動容器或表單輸入框內滑動，不觸發整頁翻頁手勢
      if (target && target.closest('.week-days-container, input, textarea, select, button, .memo-images-grid')) {
        ignoreSwipe = true;
        return;
      }
      ignoreSwipe = false;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchStartTime = Date.now();
    }, { passive: true });

    calSection.addEventListener('touchend', (e) => {
      if (ignoreSwipe || !e.changedTouches || e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      const dt = Date.now() - touchStartTime;

      if (dt < 550 && Math.abs(dx) > 58 && Math.abs(dx) > Math.abs(dy) * 1.85) {
        if (state.currentView === 'day') {
          const d = parseDateStr(state.currentDateStr);
          d.setDate(d.getDate() + (dx < 0 ? 1 : -1));
          openDayView(formatDateStr(d.getFullYear(), d.getMonth() + 1, d.getDate()));
        } else if (state.currentView === 'month') {
          stepMonth(dx < 0 ? 1 : -1);
        }
      }
    }, { passive: true });
  }

  // 啟動當地即時氣象、PM2.5 與未來 7 天預報模組
  initWeatherWidget();

  // 檢查網址是否帶有 ?date=YYYY-MM-DD 與快速寫入參數 (sched / todo / memo / weekMemo)
  const urlParams = new URLSearchParams(window.location.search);
  const jumpDate = urlParams.get('date');
  const urlSched = urlParams.get('sched') || urlParams.get('schedules') || '';
  const urlTodo = urlParams.get('todo') || urlParams.get('todos') || '';
  const urlMemo = urlParams.get('memo') || '';
  const urlWeekKey = urlParams.get('weekKey') || '';
  const urlWeekMemo = urlParams.get('weekMemo') || '';

  const targetWriteDate = (jumpDate && /^\d{4}-\d{2}-\d{2}$/.test(jumpDate))
    ? jumpDate
    : todayDateStr;

  const hasUrlWrite = Boolean(urlSched || urlTodo || urlMemo || (urlWeekKey && urlWeekMemo));
  if (hasUrlWrite) {
    applyExternalPayload({
      date: targetWriteDate,
      sched: urlSched,
      todo: urlTodo,
      memo: urlMemo,
      weekKey: urlWeekKey,
      weekMemo: urlWeekMemo
    });
    // 清除網址列上的單次寫入參數，避免重新整理頁面時重複觸發
    try {
      const cleanUrl = `${window.location.pathname}?date=${encodeURIComponent(targetWriteDate)}`;
      window.history.replaceState({}, '', cleanUrl);
    } catch (_) {}
  } else if (jumpDate && /^\d{4}-\d{2}-\d{2}$/.test(jumpDate)) {
    openDayView(jumpDate);
    syncWithCloud({ pushLocal: pendingCloudReplaceDates.size > 0 || pendingCloudMonthArtKeys.size > 0, quiet: false });
  } else {
    // 預設顯示當日的日曆頁面 (Day View)
    openDayView(todayDateStr);
    // 啟動後自動與 Google 雲端試算表同步（若有未上傳異動則先推後拉，否則直接拉取雲端最新狀態）
    syncWithCloud({ pushLocal: pendingCloudReplaceDates.size > 0 || pendingCloudMonthArtKeys.size > 0, quiet: false });
  }
}

// ============================================================================
// 🌤️ 當地即時氣溫、天候、PM2.5 與未來 7 天預報模組 (Open-Meteo 免費方案)
// ============================================================================
const WEATHER_LOC_STORAGE_KEY = 'artCalendarWeatherLocation_v1';
const WEATHER_CACHE_STORAGE_KEY = 'artCalendarWeatherCache_v1';
const WEATHER_REFRESH_MS = 20 * 60 * 1000;
const WEATHER_STALE_MS = 15 * 60 * 1000;
const DEFAULT_FALLBACK_LOC = {
  name: '台中市',
  lat: 24.1477,
  lon: 120.6736,
  mode: 'auto',
  source: 'fallback'
};

const TW_CITY_ZH_MAP = {
  'taipei': '台北市',
  'taipei city': '台北市',
  'new taipei': '新北市',
  'new taipei city': '新北市',
  'keelung': '基隆市',
  'taoyuan': '桃園市',
  'taoyuan city': '桃園市',
  'hsinchu': '新竹市',
  'hsinchu city': '新竹市',
  'hsinchu county': '新竹縣',
  'miaoli': '苗栗縣',
  'taichung': '台中市',
  'taichung city': '台中市',
  'changhua': '彰化縣',
  'nantou': '南投縣',
  'yunlin': '雲林縣',
  'chiayi': '嘉義市',
  'tainan': '台南市',
  'tainan city': '台南市',
  'kaohsiung': '高雄市',
  'kaohsiung city': '高雄市',
  'pingtung': '屏東縣',
  'yilan': '宜蘭縣',
  'hualien': '花蓮縣',
  'taitung': '台東縣',
  'penghu': '澎湖縣',
  'kinmen': '金門縣',
  'lienchiang': '連江縣'
};

const weatherState = {
  location: { ...DEFAULT_FALLBACK_LOC },
  current: null,
  air: null,
  daily: [],
  dailyByDate: new Map(),
  hourly: [],
  hourlyByDate: new Map(),
  fetchedAt: 0,
  loading: false,
  error: ''
};

function normalizeCityNameToZh(rawName) {
  const clean = String(rawName || '').trim();
  if (!clean) return '';
  const mapped = TW_CITY_ZH_MAP[clean.toLowerCase()];
  if (mapped) return mapped;
  return clean.replace(/臺/g, '台');
}

function getWmoWeatherInfo(code, isDay = 1) {
  const c = Number(code);
  const day = Number(isDay) !== 0;
  if (c === 0) return { icon: day ? '☀️' : '🌙', label: day ? '晴朗' : '晴夜' };
  if (c === 1) return { icon: day ? '🌤️' : '🌙', label: '大致晴朗' };
  if (c === 2) return { icon: day ? '⛅' : '☁️', label: '多雲時晴' };
  if (c === 3) return { icon: '☁️', label: '陰天' };
  if (c === 45 || c === 48) return { icon: '🌫️', label: '有霧' };
  if (c === 51 || c === 53 || c === 55) return { icon: '🌦️', label: '毛毛雨' };
  if (c === 56 || c === 57) return { icon: '🌧️', label: '凍毛雨' };
  if (c === 61) return { icon: '🌦️', label: '小雨' };
  if (c === 63) return { icon: '🌧️', label: '中雨' };
  if (c === 65) return { icon: '🌧️', label: '大雨' };
  if (c === 66 || c === 67) return { icon: '🌧️', label: '凍雨' };
  if (c === 71 || c === 73 || c === 75 || c === 77) return { icon: '❄️', label: '降雪' };
  if (c === 80) return { icon: '🌦️', label: '短暫陣雨' };
  if (c === 81 || c === 82) return { icon: '🌧️', label: '陣雨' };
  if (c === 85 || c === 86) return { icon: '🌨️', label: '陣雪' };
  if (c === 95) return { icon: '⛈️', label: '雷陣雨' };
  if (c === 96 || c === 99) return { icon: '⛈️', label: '強雷雨' };
  return { icon: '☁️', label: '多雲' };
}

function getPm25LevelInfo(pm25) {
  if (pm25 === null || pm25 === undefined || Number.isNaN(Number(pm25))) {
    return { cls: 'pm-unknown', label: '尚無數值', advice: '目前未能取得 PM2.5 即時資料。' };
  }
  const v = Number(pm25);
  if (v <= 15.4) {
    return { cls: 'pm-good', label: '良好', advice: '空氣品質優良，適合戶外運動、散步與單車騎乘。' };
  }
  if (v <= 35.4) {
    return { cls: 'pm-moderate', label: '普通', advice: '空氣品質尚可，一般民眾可正常戶外活動；極敏感族群留意身體狀況。' };
  }
  if (v <= 54.4) {
    return { cls: 'pm-sensitive', label: '對敏感族群不健康', advice: '敏感族群、長者及呼吸道疾病患者建議減少劇烈戶外活動並配戴口罩。' };
  }
  if (v <= 150.4) {
    return { cls: 'pm-unhealthy', label: '不健康', advice: '空氣品質不佳，建議減少外出與戶外運動，必要時配戴口罩並開啟清淨機。' };
  }
  if (v <= 250.4) {
    return { cls: 'pm-very-unhealthy', label: '非常不健康', advice: '應避免戶外活動，緊閉門窗並使用空氣清淨設備。' };
  }
  return { cls: 'pm-hazardous', label: '危害', advice: '空氣品質嚴重惡化，請避免所有非必要外出。' };
}

async function fetchJsonWithTimeout(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function getSavedWeatherLocation() {
  try {
    const raw = localStorage.getItem(WEATHER_LOC_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.lat === 'number' && typeof parsed?.lon === 'number' && parsed?.name) {
      return parsed;
    }
  } catch (_) {}
  return null;
}

function saveWeatherLocation(loc) {
  try {
    localStorage.setItem(WEATHER_LOC_STORAGE_KEY, JSON.stringify(loc));
  } catch (_) {}
}

function rebuildWeatherDailyMap(dailyList) {
  const map = new Map();
  if (Array.isArray(dailyList)) {
    dailyList.forEach((item) => {
      if (item?.dateStr) map.set(item.dateStr, item);
    });
  }
  weatherState.dailyByDate = map;
}

function rebuildWeatherHourlyMap(hourlyList) {
  const map = new Map();
  if (Array.isArray(hourlyList)) {
    hourlyList.forEach((h) => {
      if (!h?.time) return;
      const dateStr = h.time.slice(0, 10);
      if (!map.has(dateStr)) map.set(dateStr, []);
      map.get(dateStr).push(h);
    });
  }
  weatherState.hourlyByDate = map;
}

function saveWeatherCache() {
  try {
    localStorage.setItem(WEATHER_CACHE_STORAGE_KEY, JSON.stringify({
      location: weatherState.location,
      current: weatherState.current,
      air: weatherState.air,
      daily: weatherState.daily,
      hourly: weatherState.hourly,
      fetchedAt: weatherState.fetchedAt
    }));
  } catch (_) {}
}

function loadWeatherCache() {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_STORAGE_KEY);
    if (!raw) return false;
    const cached = JSON.parse(raw);
    if (!cached?.current || !cached?.location) return false;
    weatherState.location = cached.location;
    weatherState.current = cached.current;
    weatherState.air = cached.air || null;
    weatherState.daily = Array.isArray(cached.daily) ? cached.daily : [];
    weatherState.hourly = Array.isArray(cached.hourly) ? cached.hourly : [];
    weatherState.fetchedAt = Number(cached.fetchedAt) || 0;
    rebuildWeatherDailyMap(weatherState.daily);
    rebuildWeatherHourlyMap(weatherState.hourly);
    return true;
  } catch (_) {
    return false;
  }
}

function getCurrentPositionPromise(timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation unavailable'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => reject(err),
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 10 * 60 * 1000 }
    );
  });
}

async function reverseGeocodeZh(lat, lon) {
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&localityLanguage=zh-Hant`;
    const data = await fetchJsonWithTimeout(url, 5000);
    const city = normalizeCityNameToZh(data?.city || data?.principalSubdivision || '');
    const locality = normalizeCityNameToZh(data?.locality || '');
    if (city && locality && !city.includes(locality) && !locality.includes(city)) {
      return `${city}${locality}`;
    }
    return city || locality || '目前位置';
  } catch (_) {
    return '目前位置';
  }
}

async function detectIpLocation() {
  try {
    const g = await fetchJsonWithTimeout('https://get.geojs.io/v1/ip/geo.json', 5000);
    const lat = Number(g?.latitude);
    const lon = Number(g?.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      const name = normalizeCityNameToZh(g.city || g.region || g.country) || '目前地區';
      return { name, lat, lon, mode: 'auto', source: 'ip' };
    }
  } catch (_) {}

  try {
    const w = await fetchJsonWithTimeout('https://ipwho.is/', 5000);
    const lat = Number(w?.latitude);
    const lon = Number(w?.longitude);
    if (w?.success !== false && Number.isFinite(lat) && Number.isFinite(lon)) {
      const name = normalizeCityNameToZh(w.city || w.region || w.country) || '目前地區';
      return { name, lat, lon, mode: 'auto', source: 'ip' };
    }
  } catch (_) {}

  return null;
}

async function resolveWeatherLocation({ forceAuto = false } = {}) {
  if (!forceAuto) {
    const saved = getSavedWeatherLocation();
    if (saved && saved.mode === 'manual') {
      return saved;
    }
  }

  try {
    const coords = await getCurrentPositionPromise(6000);
    const name = await reverseGeocodeZh(coords.lat, coords.lon);
    const loc = { name, lat: coords.lat, lon: coords.lon, mode: 'auto', source: 'gps' };
    saveWeatherLocation(loc);
    return loc;
  } catch (_) {}

  const ipLoc = await detectIpLocation();
  if (ipLoc) {
    saveWeatherLocation(ipLoc);
    return ipLoc;
  }

  const prev = getSavedWeatherLocation();
  if (prev) return prev;
  return { ...DEFAULT_FALLBACK_LOC };
}

async function fetchOpenMeteoBundle(lat, lon) {
  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
    `&hourly=temperature_2m,precipitation_probability,weather_code,is_day` +
    `&timezone=auto&forecast_days=7`;
  const airUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}` +
    `&current=pm2_5,us_aqi&timezone=auto`;

  const [forecastRes, airRes] = await Promise.allSettled([
    fetchJsonWithTimeout(forecastUrl, 7500),
    fetchJsonWithTimeout(airUrl, 7500)
  ]);

  if (forecastRes.status !== 'fulfilled' || !forecastRes.value?.current) {
    throw new Error('無法取得即時氣象資料');
  }

  const f = forecastRes.value;
  const cur = f.current;
  const d = f.daily || {};
  const times = Array.isArray(d.time) ? d.time : [];
  const daily = times.map((dateStr, idx) => ({
    dateStr,
    weatherCode: Number(d.weather_code?.[idx] ?? 2),
    tMax: d.temperature_2m_max?.[idx] !== undefined ? Math.round(Number(d.temperature_2m_max[idx])) : null,
    tMin: d.temperature_2m_min?.[idx] !== undefined ? Math.round(Number(d.temperature_2m_min[idx])) : null,
    precipProb: d.precipitation_probability_max?.[idx] !== undefined ? Math.round(Number(d.precipitation_probability_max[idx])) : null
  }));

  const hr = f.hourly || {};
  const hTimes = Array.isArray(hr.time) ? hr.time : [];
  const numOrNull = (v) => (v === null || v === undefined || Number.isNaN(Number(v)) ? null : Math.round(Number(v)));
  const hourly = hTimes.map((time, idx) => ({
    time, // 'YYYY-MM-DDTHH:00' (當地時區)
    temp: numOrNull(hr.temperature_2m?.[idx]),
    pop: numOrNull(hr.precipitation_probability?.[idx]),
    code: Number(hr.weather_code?.[idx] ?? 2),
    isDay: Number(hr.is_day?.[idx] ?? 1)
  }));

  let air = { pm25: null, usAqi: null };
  if (airRes.status === 'fulfilled' && airRes.value?.current) {
    const ac = airRes.value.current;
    air = {
      pm25: ac.pm2_5 !== null && ac.pm2_5 !== undefined ? Math.round(Number(ac.pm2_5) * 10) / 10 : null,
      usAqi: ac.us_aqi !== null && ac.us_aqi !== undefined ? Math.round(Number(ac.us_aqi)) : null
    };
  }

  return {
    current: {
      temp: Math.round(Number(cur.temperature_2m)),
      apparentTemp: cur.apparent_temperature !== undefined ? Math.round(Number(cur.apparent_temperature)) : null,
      humidity: cur.relative_humidity_2m !== undefined ? Math.round(Number(cur.relative_humidity_2m)) : null,
      windSpeed: cur.wind_speed_10m !== undefined ? Math.round(Number(cur.wind_speed_10m)) : null,
      weatherCode: Number(cur.weather_code ?? 2),
      isDay: Number(cur.is_day ?? 1)
    },
    air,
    daily,
    hourly
  };
}

function getLocationSourceLabel(source) {
  if (source === 'gps') return 'GPS 定位';
  if (source === 'ip') return 'IP 定位';
  if (source === 'manual') return '自訂地點';
  return '預設地點';
}

function getWeekDayWeatherText(dateStr) {
  const rec = weatherState.dailyByDate.get(dateStr);
  if (!rec) return '';
  const w = getWmoWeatherInfo(rec.weatherCode, 1);
  if (rec.tMin !== null && rec.tMax !== null) {
    return `${w.icon} ${rec.tMin}~${rec.tMax}°`;
  }
  return w.icon;
}

function appendDayWeatherBadge(badgesEl, dateStr) {
  if (!badgesEl) return;
  badgesEl.querySelectorAll('.day-weather-badge').forEach((el) => el.remove());
  const rec = weatherState.dailyByDate.get(dateStr);
  if (!rec) return;

  const w = getWmoWeatherInfo(rec.weatherCode, 1);
  const now = new Date();
  const todayStr = formatDateStr(now.getFullYear(), now.getMonth() + 1, now.getDate());
  let text = `${w.icon} ${w.label}`;
  if (dateStr === todayStr && weatherState.current) {
    text = `${w.icon} 即時 ${weatherState.current.temp}°C (${rec.tMin ?? '--'}~${rec.tMax ?? '--'}°)`;
  } else if (rec.tMin !== null && rec.tMax !== null) {
    text = `${w.icon} 預報 ${rec.tMin}~${rec.tMax}°C`;
  }
  if (rec.precipProb !== null && rec.precipProb > 0) {
    text += ` · 💧${rec.precipProb}%`;
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'day-weather-badge';
  btn.title = `${weatherState.location?.name || '當地'}氣象預報，點擊開啟 7 日預報與 PM2.5 詳情`;
  btn.textContent = text;
  btn.addEventListener('click', () => openWeatherModal());
  badgesEl.appendChild(btn);
}

function refreshVisibleWeatherBadges() {
  if (state.currentView === 'day') {
    const badges = document.getElementById('day-holiday-badges');
    appendDayWeatherBadge(badges, state.currentDateStr);
    appendDayHourlyPill(badges, state.currentDateStr);
    decorateScheduleWeatherChips(state.currentDateStr);
  }
  renderHourlyModalIfOpen();
  if (state.currentView === 'week') {
    document.querySelectorAll('.week-day-col-header[data-date]').forEach((header) => {
      const wSpan = header.querySelector('.week-day-weather');
      if (wSpan) {
        wSpan.textContent = getWeekDayWeatherText(header.dataset.date);
      }
    });
  }
}

// ---------------------------------------------------------------------------
// ⏰ 日曆：當日逐時氣溫 / 降雨機率條 + 行程時段天氣小標籤
// ---------------------------------------------------------------------------
function getRainLevelClass(pop) {
  if (pop === null || pop === undefined) return 'rain-none';
  if (pop >= 70) return 'rain-high';
  if (pop >= 40) return 'rain-mid';
  if (pop >= 10) return 'rain-low';
  return 'rain-none';
}

function parseHourFromTimeStr(t) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  return h >= 0 && h <= 23 ? h : null;
}

function getCurrentLocalHourInfo() {
  const now = new Date();
  return {
    todayStr: formatDateStr(now.getFullYear(), now.getMonth() + 1, now.getDate()),
    hour: now.getHours()
  };
}

function renderDayHourlyWeather(dateStr) {
  const wrap = document.getElementById('day-hourly-weather');
  if (!wrap) return;
  const hours = weatherState.hourlyByDate.get(dateStr);
  if (!hours || !hours.length) {
    wrap.classList.add('hidden');
    wrap.replaceChildren();
    return;
  }

  const { todayStr, hour: nowHour } = getCurrentLocalHourInfo();
  const isToday = dateStr === todayStr;
  const temps = hours.map(h => h.temp).filter(v => v !== null);
  const tMin = temps.length ? Math.min(...temps) : 0;
  const tMax = temps.length ? Math.max(...temps) : 0;
  const tSpan = Math.max(1, tMax - tMin);
  const maxPop = Math.max(0, ...hours.map(h => h.pop ?? 0));

  const cells = hours.map((h) => {
    const hh = Number(h.time.slice(11, 13));
    const w = getWmoWeatherInfo(h.code, h.isDay);
    const pop = h.pop ?? 0;
    const isPast = isToday && hh < nowHour;
    const isNow = isToday && hh === nowHour;
    // 溫度點高度：以當日最低~最高溫映射至 0~100%
    const tPct = h.temp !== null ? ((h.temp - tMin) / tSpan) * 100 : 0;
    return `
      <div class="hw-cell ${isPast ? 'is-past' : ''} ${isNow ? 'is-now' : ''}" data-hour="${hh}"
           title="${String(hh).padStart(2, '0')}:00 ${escapeHtml(w.label)}｜${h.temp ?? '--'}°C｜降雨機率 ${h.pop ?? '--'}%">
        <span class="hw-hour">${isNow ? '現在' : `${String(hh).padStart(2, '0')}時`}</span>
        <span class="hw-icon">${w.icon}</span>
        <span class="hw-temp" style="--t-pct:${tPct.toFixed(0)}">${h.temp ?? '--'}°</span>
        <span class="hw-rain-bar ${getRainLevelClass(h.pop)}" aria-hidden="true"><span style="height:${pop}%"></span></span>
        <span class="hw-pop ${getRainLevelClass(h.pop)}">💧${h.pop ?? '--'}%</span>
      </div>`;
  }).join('');

  // 燈窗內以「上午 00~11 時 / 下午 12~23 時」兩列呈現，不需橫向捲動
  wrap.innerHTML = `<div class="hw-grid">${cells}</div>`;
  wrap.classList.remove('hidden');

  const titleEl = document.getElementById('hourly-weather-title');
  const subEl = document.getElementById('hourly-weather-sub');
  if (titleEl) {
    const d = parseDateStr(dateStr);
    const dow = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
    titleEl.textContent = `⏰ ${d.getMonth() + 1}/${d.getDate()} (週${dow}) 逐時天氣`;
  }
  if (subEl) {
    subEl.textContent = `📍 ${weatherState.location?.name || '當地'} · ${tMin}°~${tMax}°C · 最高降雨 ${maxPop}%`;
  }
}

// 依逐時預報產生膠囊上的降雨提示：今天從現在起算，其他日從 06 時起算
function getHourlyRainHint(dateStr) {
  const hours = weatherState.hourlyByDate.get(dateStr);
  if (!hours || !hours.length) return '';
  const { todayStr, hour: nowHour } = getCurrentLocalHourInfo();
  const isToday = dateStr === todayStr;
  const fromHour = isToday ? nowHour : 6;
  const hit = hours.find(h => Number(h.time.slice(11, 13)) >= fromHour && (h.pop ?? 0) >= 50);
  if (!hit) return '';
  const hh = Number(hit.time.slice(11, 13));
  if (isToday && hh === nowHour) return `☔ 現在 ${hit.pop}%`;
  return `☔ ${hh}時起 ${hit.pop}%`;
}

function appendDayHourlyPill(badgesEl, dateStr) {
  if (!badgesEl) return;
  badgesEl.querySelectorAll('.day-hourly-pill').forEach(el => el.remove());
  const hours = weatherState.hourlyByDate.get(dateStr);
  if (!hours || !hours.length) return;
  const hint = getHourlyRainHint(dateStr);
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `day-hourly-pill ${hint ? 'has-rain' : ''}`;
  btn.textContent = hint ? `⏰ 逐時 · ${hint}` : '⏰ 逐時';
  btn.title = '點擊查看當日 0~23 時逐時氣溫與降雨機率';
  btn.addEventListener('click', () => openHourlyWeatherModal(dateStr));
  badgesEl.appendChild(btn);
}

function ensureHourlyWeatherModal() {
  let modal = document.getElementById('hourly-weather-modal');
  if (modal) return modal;
  modal = document.createElement('dialog');
  modal.id = 'hourly-weather-modal';
  modal.className = 'cal-dialog hourly-weather-dialog';
  modal.setAttribute('closedby', 'any');
  modal.setAttribute('aria-labelledby', 'hourly-weather-title');
  modal.innerHTML = `
    <div class="search-modal-panel hourly-weather-panel">
      <div class="search-modal-header weather-modal-header">
        <div class="weather-modal-title-wrap">
          <h2 id="hourly-weather-title" class="weather-modal-title">⏰ 逐時天氣</h2>
          <span id="hourly-weather-sub" class="weather-updated-label"></span>
        </div>
        <div class="weather-header-actions">
          <button id="btn-hourly-open-7day" type="button" class="pill-btn" title="開啟 7 日預報與 PM2.5 詳情">🌤️ 7 日預報</button>
          <button id="btn-close-hourly-weather" type="button" class="icon-btn" title="關閉 (Esc)" aria-label="關閉逐時天氣">✕</button>
        </div>
      </div>
      <div id="day-hourly-weather" class="day-hourly-weather" aria-label="當日逐時氣溫與降雨機率"></div>
    </div>`;
  document.body.appendChild(modal);
  modal.querySelector('#btn-close-hourly-weather')?.addEventListener('click', () => closeDialog(modal));
  modal.querySelector('#btn-hourly-open-7day')?.addEventListener('click', async () => {
    await closeDialog(modal);
    openWeatherModal();
  });
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeDialog(modal);
  });
  return modal;
}

function openHourlyWeatherModal(dateStr = state.currentDateStr) {
  const modal = ensureHourlyWeatherModal();
  if (!modal) return;
  modal.dataset.date = dateStr;
  renderDayHourlyWeather(dateStr);
  openDialog(modal);
}

function renderHourlyModalIfOpen() {
  const modal = document.getElementById('hourly-weather-modal');
  if (modal?.open && modal.dataset.date) renderDayHourlyWeather(modal.dataset.date);
}

function getScheduleWeatherSummary(dateStr, startTime, endTime) {
  const hours = weatherState.hourlyByDate.get(dateStr);
  if (!hours || !hours.length) return null;
  const sh = parseHourFromTimeStr(startTime);
  if (sh === null) return null;
  let eh = parseHourFromTimeStr(endTime);
  if (eh === null || eh < sh) eh = sh;
  // 結束時間剛好整點（如 12:00）時不納入該小時
  if (eh > sh && /:00$/.test(String(endTime).trim())) eh -= 1;
  const slice = hours.filter((h) => {
    const hh = Number(h.time.slice(11, 13));
    return hh >= sh && hh <= eh;
  });
  if (!slice.length) return null;
  const temps = slice.map(h => h.temp).filter(v => v !== null);
  const pops = slice.map(h => h.pop).filter(v => v !== null);
  // 以降雨機率最高的時段代表天氣圖示
  const rep = slice.reduce((a, b) => ((b.pop ?? 0) > (a.pop ?? 0) ? b : a), slice[0]);
  return {
    icon: getWmoWeatherInfo(rep.code, rep.isDay).icon,
    label: getWmoWeatherInfo(rep.code, rep.isDay).label,
    tMin: temps.length ? Math.min(...temps) : null,
    tMax: temps.length ? Math.max(...temps) : null,
    pop: pops.length ? Math.max(...pops) : null
  };
}

function decorateScheduleWeatherChips(dateStr) {
  document.querySelectorAll('#day-schedule-list > li.list-item').forEach((li) => {
    li.querySelectorAll('.sched-weather-chip').forEach(el => el.remove());
    const sum = getScheduleWeatherSummary(dateStr, li.dataset.time, li.dataset.endTime);
    if (!sum) return;
    const chip = document.createElement('span');
    chip.className = `sched-weather-chip ${getRainLevelClass(sum.pop)}`;
    const tText = sum.tMin === null ? '--°' : (sum.tMin === sum.tMax ? `${sum.tMin}°` : `${sum.tMin}~${sum.tMax}°`);
    chip.textContent = `${sum.icon} ${tText}${sum.pop !== null ? ` 💧${sum.pop}%` : ''}`;
    chip.title = `此時段預報：${sum.label}，氣溫 ${tText}C，降雨機率最高 ${sum.pop ?? '--'}%${sum.pop >= 40 ? '（建議攜帶雨具）' : ''}`;
    const timeBadge = li.querySelector('.sched-time-badge');
    if (timeBadge) timeBadge.after(chip);
  });
}

function renderWeatherCapsule() {
  const capEl = document.getElementById('weather-capsule');
  const locEl = document.getElementById('weather-cap-loc');
  const mainEl = document.getElementById('weather-cap-main');
  const pmWrap = document.getElementById('weather-cap-pm');
  const pmText = document.getElementById('weather-cap-pm-text');
  if (!capEl || !locEl || !mainEl || !pmWrap || !pmText) return;

  const locName = weatherState.location?.name || '定位中';
  locEl.textContent = `📍 ${locName}`;

  if (weatherState.current) {
    const w = getWmoWeatherInfo(weatherState.current.weatherCode, weatherState.current.isDay);
    mainEl.textContent = `${w.icon} ${weatherState.current.temp}°C ${w.label}`;
  } else {
    mainEl.textContent = weatherState.loading ? '☁️ 更新中…' : '☁️ --°C';
  }

  const pmVal = weatherState.air?.pm25;
  const pmInfo = getPm25LevelInfo(pmVal);
  pmWrap.className = `weather-cap-pm ${pmInfo.cls}`;
  pmText.textContent = pmVal !== null && pmVal !== undefined ? `PM2.5 ${Math.round(pmVal)}` : 'PM2.5 --';

  if (weatherState.current) {
    const w = getWmoWeatherInfo(weatherState.current.weatherCode, weatherState.current.isDay);
    capEl.title = `${locName}｜${w.label} ${weatherState.current.temp}°C｜PM2.5 ${pmVal ?? '--'} (${pmInfo.label}) — 點擊查看詳情與未來 7 天預報`;
  }
}

function formatForecastDateLabel(dateStr, idx) {
  if (idx === 0) return '今天';
  if (idx === 1) return '明天';
  const d = parseDateStr(dateStr);
  const dow = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
  return `${d.getMonth() + 1}/${d.getDate()} (${dow})`;
}

function renderWeatherModal() {
  const modal = document.getElementById('weather-modal');
  const updatedEl = document.getElementById('weather-updated-label');
  const cardsEl = document.getElementById('weather-current-cards');
  const forecastEl = document.getElementById('weather-forecast-list');
  if (!modal || !cardsEl || !forecastEl) return;

  if (updatedEl) {
    if (weatherState.loading) {
      updatedEl.textContent = '正在更新最新氣象與空氣品質…';
    } else if (weatherState.fetchedAt) {
      const dt = new Date(weatherState.fetchedAt);
      const hh = String(dt.getHours()).padStart(2, '0');
      const mm = String(dt.getMinutes()).padStart(2, '0');
      updatedEl.textContent = `最後更新：${hh}:${mm}${weatherState.error ? `（${weatherState.error}）` : ''}`;
    } else {
      updatedEl.textContent = weatherState.error || '尚未取得資料';
    }
  }

  // 高亮常用城市 chip
  document.querySelectorAll('.weather-city-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.name === weatherState.location?.name);
  });

  if (!weatherState.current) {
    cardsEl.innerHTML = `<div class="weather-summary-card"><div class="weather-pm-advice">${weatherState.loading ? '正在載入即時氣溫與天候資料…' : '暫時無法取得即時氣象，請檢查網路後點右上角 🔄 重試。'}</div></div>`;
  } else {
    const cur = weatherState.current;
    const w = getWmoWeatherInfo(cur.weatherCode, cur.isDay);
    const todayRec = weatherState.daily[0];
    const pmVal = weatherState.air?.pm25;
    const pmInfo = getPm25LevelInfo(pmVal);
    const aqiText = weatherState.air?.usAqi !== null && weatherState.air?.usAqi !== undefined
      ? `US AQI ${weatherState.air.usAqi}`
      : 'US AQI --';

    cardsEl.innerHTML = `
      <div class="weather-summary-card">
        <div class="weather-card-top">
          <span class="weather-card-loc">📍 ${escapeHtml(weatherState.location?.name || '目前位置')}</span>
          <span class="weather-source-tag">${escapeHtml(getLocationSourceLabel(weatherState.location?.source))}</span>
        </div>
        <div class="weather-now-hero">
          <span class="weather-now-icon">${w.icon}</span>
          <span class="weather-now-temp">${cur.temp}°C</span>
          <span class="weather-now-desc">${escapeHtml(w.label)}</span>
        </div>
        <div class="weather-now-metrics">
          <span>體感 ${cur.apparentTemp ?? '--'}°C</span>
          <span>濕度 ${cur.humidity ?? '--'}%</span>
          <span>風速 ${cur.windSpeed ?? '--'} km/h</span>
          ${todayRec ? `<span>今日 ${todayRec.tMin ?? '--'}° ~ ${todayRec.tMax ?? '--'}°</span>` : ''}
        </div>
      </div>
      <div class="weather-summary-card">
        <div class="weather-card-top">
          <span class="weather-card-loc">🌬️ 空氣品質 (PM2.5)</span>
          <span class="weather-source-tag">${escapeHtml(aqiText)}</span>
        </div>
        <div class="weather-pm-hero ${pmInfo.cls}">
          <span class="weather-pm-value">${pmVal !== null && pmVal !== undefined ? pmVal : '--'}</span>
          <span class="weather-pm-unit">µg/m³</span>
          <span class="weather-pm-badge ${pmInfo.cls}">
            <span class="pm-dot"></span>${escapeHtml(pmInfo.label)}
          </span>
        </div>
        <div class="weather-pm-advice">${escapeHtml(pmInfo.advice)}</div>
      </div>
    `;
  }

  forecastEl.replaceChildren();
  if (!weatherState.daily.length) {
    forecastEl.innerHTML = `<div class="search-empty-hint">尚無未來 7 天預報資料</div>`;
    return;
  }

  const mins = weatherState.daily.map(d => d.tMin).filter(v => v !== null);
  const maxs = weatherState.daily.map(d => d.tMax).filter(v => v !== null);
  const weekMin = mins.length ? Math.min(...mins) : 0;
  const weekMax = maxs.length ? Math.max(...maxs) : 35;
  const span = Math.max(1, weekMax - weekMin);

  weatherState.daily.forEach((day, idx) => {
    const w = getWmoWeatherInfo(day.weatherCode, 1);
    const leftPct = day.tMin !== null ? Math.max(0, Math.min(100, ((day.tMin - weekMin) / span) * 100)) : 0;
    const rightPct = day.tMax !== null ? Math.max(0, Math.min(100, ((day.tMax - weekMin) / span) * 100)) : 100;
    const widthPct = Math.max(10, rightPct - leftPct);

    const row = document.createElement('button');
    row.type = 'button';
    row.className = `weather-forecast-row ${idx === 0 ? 'is-today' : ''}`;
    row.title = `點擊切換至 ${day.dateStr} 日曆頁面`;
    row.innerHTML = `
      <span class="wf-date">${escapeHtml(formatForecastDateLabel(day.dateStr, idx))}</span>
      <span class="wf-cond"><span>${w.icon}</span><span>${escapeHtml(w.label)}</span></span>
      <span class="wf-rain">${day.precipProb !== null ? `💧${day.precipProb}%` : ''}</span>
      <span class="wf-tmin">${day.tMin !== null ? `${day.tMin}°` : '--'}</span>
      <div class="wf-bar-track" aria-hidden="true">
        <div class="wf-bar-fill" style="left:${leftPct.toFixed(1)}%;width:${widthPct.toFixed(1)}%"></div>
      </div>
      <span class="wf-tmax">${day.tMax !== null ? `${day.tMax}°` : '--'}</span>
    `;
    row.addEventListener('click', () => {
      closeDialog(modal);
      openDayView(day.dateStr);
    });
    forecastEl.appendChild(row);
  });
}

function renderWeatherModalIfOpen() {
  const modal = document.getElementById('weather-modal');
  if (modal?.open) {
    renderWeatherModal();
  }
}

function openWeatherModal() {
  const modal = document.getElementById('weather-modal');
  if (!modal) return;
  renderWeatherModal();
  openDialog(modal);
}

async function refreshWeatherData({ forceAutoLoc = false, overrideLoc = null } = {}) {
  if (weatherState.loading) return;
  weatherState.loading = true;
  weatherState.error = '';
  renderWeatherCapsule();
  renderWeatherModalIfOpen();

  try {
    let loc = overrideLoc;
    if (!loc) {
      loc = await resolveWeatherLocation({ forceAuto: forceAutoLoc });
    } else {
      saveWeatherLocation(loc);
    }
    weatherState.location = loc;
    const bundle = await fetchOpenMeteoBundle(loc.lat, loc.lon);
    weatherState.current = bundle.current;
    weatherState.air = bundle.air;
    weatherState.daily = bundle.daily;
    weatherState.hourly = bundle.hourly || [];
    weatherState.fetchedAt = Date.now();
    rebuildWeatherDailyMap(weatherState.daily);
    rebuildWeatherHourlyMap(weatherState.hourly);
    saveWeatherCache();
  } catch (err) {
    weatherState.error = err?.message || '更新失敗，顯示快取資料';
  } finally {
    weatherState.loading = false;
    renderWeatherCapsule();
    renderWeatherModalIfOpen();
    refreshVisibleWeatherBadges();
  }
}

async function searchWeatherCities(query) {
  const q = String(query || '').trim();
  const resultsEl = document.getElementById('weather-city-results');
  if (!resultsEl) return;
  if (!q) {
    resultsEl.classList.add('hidden');
    resultsEl.replaceChildren();
    return;
  }

  resultsEl.classList.remove('hidden');
  resultsEl.innerHTML = `<div class="weather-city-result-sub" style="padding:4px 6px;">搜尋「${escapeHtml(q)}」中…</div>`;

  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=zh&format=json`;
    const data = await fetchJsonWithTimeout(url, 6000);
    const list = Array.isArray(data?.results) ? data.results : [];
    resultsEl.replaceChildren();

    if (!list.length) {
      resultsEl.innerHTML = `<div class="weather-city-result-sub" style="padding:4px 6px;">找不到符合「${escapeHtml(q)}」的城市，可嘗試輸入英文或簡稱（如 Taipei、Taichung、Tokyo）。</div>`;
      return;
    }

    list.forEach((item) => {
      const displayName = normalizeCityNameToZh(item.name);
      const subParts = [item.admin1, item.country].filter(Boolean).map(normalizeCityNameToZh);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'weather-city-result-item';
      btn.innerHTML = `
        <span>📍 ${escapeHtml(displayName)}</span>
        <span class="weather-city-result-sub">${escapeHtml(subParts.join(' · '))}</span>
      `;
      btn.addEventListener('click', () => {
        resultsEl.classList.add('hidden');
        resultsEl.replaceChildren();
        const input = document.getElementById('weather-city-input');
        if (input) input.value = '';
        refreshWeatherData({
          overrideLoc: {
            name: displayName,
            lat: Number(item.latitude),
            lon: Number(item.longitude),
            mode: 'manual',
            source: 'manual'
          }
        });
      });
      resultsEl.appendChild(btn);
    });
  } catch (_) {
    resultsEl.innerHTML = `<div class="weather-city-result-sub" style="padding:4px 6px;">城市搜尋連線失敗，請稍後再試或點選下方快速城市。</div>`;
  }
}

function initWeatherWidget() {
  const hasCache = loadWeatherCache();
  if (hasCache) {
    renderWeatherCapsule();
    refreshVisibleWeatherBadges();
  }

  document.getElementById('weather-capsule')?.addEventListener('click', openWeatherModal);
  document.getElementById('btn-close-hourly-weather')?.addEventListener('click', () => {
    closeDialog(document.getElementById('hourly-weather-modal'));
  });
  document.getElementById('btn-hourly-open-7day')?.addEventListener('click', async () => {
    await closeDialog(document.getElementById('hourly-weather-modal'));
    openWeatherModal();
  });
  document.getElementById('btn-close-weather')?.addEventListener('click', () => {
    closeDialog(document.getElementById('weather-modal'));
  });
  document.getElementById('btn-weather-refresh')?.addEventListener('click', () => {
    refreshWeatherData({ forceAutoLoc: false, overrideLoc: weatherState.location?.mode === 'manual' ? weatherState.location : null });
  });
  document.getElementById('btn-weather-auto-loc')?.addEventListener('click', () => {
    const resultsEl = document.getElementById('weather-city-results');
    if (resultsEl) resultsEl.classList.add('hidden');
    refreshWeatherData({ forceAutoLoc: true });
  });

  const cityInput = document.getElementById('weather-city-input');
  document.getElementById('btn-weather-search-city')?.addEventListener('click', () => {
    searchWeatherCities(cityInput?.value || '');
  });
  cityInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      searchWeatherCities(cityInput.value);
    }
  });

  document.querySelectorAll('.weather-city-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const resultsEl = document.getElementById('weather-city-results');
      if (resultsEl) resultsEl.classList.add('hidden');
      refreshWeatherData({
        overrideLoc: {
          name: chip.dataset.name,
          lat: Number(chip.dataset.lat),
          lon: Number(chip.dataset.lon),
          mode: 'manual',
          source: 'manual'
        }
      });
    });
  });

  const isStale = !weatherState.fetchedAt || (Date.now() - weatherState.fetchedAt) > WEATHER_STALE_MS;
  if (!hasCache || isStale) {
    refreshWeatherData();
  }

  setInterval(() => {
    if (document.visibilityState === 'visible') {
      refreshWeatherData({ overrideLoc: weatherState.location?.mode === 'manual' ? weatherState.location : null });
    }
  }, WEATHER_REFRESH_MS);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      const staleNow = !weatherState.fetchedAt || (Date.now() - weatherState.fetchedAt) > WEATHER_STALE_MS;
      if (staleNow) {
        refreshWeatherData({ overrideLoc: weatherState.location?.mode === 'manual' ? weatherState.location : null });
      }
    }
  });
}

initApp();

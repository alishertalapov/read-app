// Turns the book PDF into chapters of clean paragraphs. Runs in the browser and in node tests.
function parseBookPDF(pdfjsLib, data, onProgress) {
  return (async () => {
    const doc = await pdfjsLib.getDocument({ data }).promise;
    const TITLES = ['Takdim','Döl Yatağındaki Dünya','Yeryüzü Mirasçıları','Çizgimizi Bulma Yolunda','Yarınki Dünyaya Doğru','Kendi Dünyamıza Doğru','Ruhumuzun Heykelini İkâme Ederken','Şûrâ','Aksiyon ve Düşünce','Düşünce ve Aksiyon İnsanı','Bizim Dünyamıza Doğru','Ruh Mimarları Rabbânîler','Sorumluluk Şuuru','Kargaşadan Nizama','Milletimizin Ana Davası','İdeal Nesiller','Bir Yere Kadar Muayyeniyet','Hayat Felsefemiz','Ümit Nesilleri','Kendimize Yönelirken'];
    const norm = s => s.toLocaleLowerCase('tr').replace(/[^a-zçğıöşüâîû]/g, '');
    const titleSet = new Map(TITLES.map(t => [norm(t), t]));
    const GARBLE = /[\u0600-\u06FF\uFB50-\uFEFF\u0590-\u05FF\u064B-\u065F]|[\u0100-\u011D\u0120-\u012F\u0132-\u015D\u0160-\u017F]/;
    const chapters = [];
    // book page printed on the page = PDF page - 1 for this edition
    let cur = null, para = null, paraPg = 0, stop = false, pg = 0, newPage = false;
    const MK = '\uE000';
    const flushPara = () => {
      if (cur && para && para.trim()) {
        let t = para.replace(/\s+/g, ' ').replace(/([a-zçğıöşüâîû”])\d{1,2}(?=[’'\s,.;:)\uE000]|$)/g, '$1').trim();
        const br = [], pages = para.match(/\uE000(\d+)\uE001/g) || [];
        let clean = '', i = 0;
        for (const part of t.split(/\s*\uE000\d+\uE001\s*/)) {
          if (i > 0) { const n = +pages[i - 1].slice(1, -1); if (clean.length) { clean += ' '; br.push([clean.length, n]); } }
          clean += part; i++;
        }
        clean = clean.trim();
        if (/[A-Za-zÇĞİÖŞÜçğıöşü]{2}/.test(clean)) cur.paras.push(br.length ? { t: clean, pg: paraPg, br } : { t: clean, pg: paraPg });
      }
      para = null;
    };
    const addLine = (txt, isStart) => {
      if (isStart) flushPara();
      let mark = '';
      if (newPage) { newPage = false; if (para !== null) mark = MK + pg + '\uE001'; }
      if (para === null) { para = txt; paraPg = pg; return; }
      if (/[A-Za-zÇĞİÖŞÜçğıöşüâîûÂÎÛ]-$/.test(para) && /^[a-zçğıöşüâîû0-9]/.test(txt)) {
        if (mark) { const sp = txt.indexOf(' '); txt = sp < 0 ? txt + ' ' + mark : txt.slice(0, sp) + ' ' + mark + txt.slice(sp); }
        para = para.slice(0, -1) + txt;
      } else para += ' ' + (mark ? mark + ' ' : '') + txt;
    };
    for (let p = 1; p <= doc.numPages && !stop; p++) {
      const page = await doc.getPage(p);
      pg = p - 1; newPage = true;
      const tc = await page.getTextContent();
      // group items into lines by y
      const lines = [];
      for (const it of tc.items) {
        if (!it.str || GARBLE.test(it.str)) continue;
        const size = Math.abs(it.transform[0]), x = it.transform[4], y = it.transform[5];
        let ln = lines.find(l => Math.abs(l.y - y) < 2.5);
        if (!ln) { ln = { y, items: [] }; lines.push(ln); }
        ln.items.push({ s: it.str, x, w: it.width, size });
      }
      lines.sort((a, b) => b.y - a.y);
      for (const ln of lines) {
        ln.items.sort((a, b) => a.x - b.x);
        let txt = '', endX = null;
        const big = Math.max(...ln.items.map(i => i.size));
        for (const it of ln.items) {
          if (endX !== null && it.x - endX > it.size * 0.18 && !txt.endsWith(' ') && !it.s.startsWith(' ')) txt += ' ';
          txt += it.s;
          endX = it.x + it.w;
        }
        txt = txt.replace(/\s+/g, ' ').trim();
        if (!txt) continue;
        const x0 = ln.items[0].x;
        if (big >= 13.5) { // chapter title
          const key = norm(txt);
          if (key === norm('Karma İndeks') && cur) { stop = true; break; }
          const title = titleSet.get(key);
          if (!title) { if (cur) addLine(txt, false); continue; }
          flushPara();
          cur = { title, pg, paras: [] };
          chapters.push(cur);
          continue;
        }
        if (!cur) continue;
        if (big < 10.5 || big > 12.5) continue; // running heads, page numbers, footnotes
        if (/\.{8,}/.test(txt)) continue;
        addLine(txt, x0 > 58);
      }
      if (onProgress) onProgress(p, doc.numPages);
    }
    flushPara();
    return chapters.filter(c => c.paras.length);
  })();
}
if (typeof module !== 'undefined') module.exports = { parseBookPDF };

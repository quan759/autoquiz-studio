/* ==========================================================================
   AutoQuiz Studio — Smart Multi-Format Quiz Parser Engine
   Supports: .PDF (tables, split matrices, yellow/color highlights, figures),
             .DOCX (OOXML tables, highlights, shading, colored text, images),
             .TXT / .MD (numbered, decimal 1.2, Aiken, answer keys),
             .JSON (AutoQuiz exported format)
   ========================================================================== */

(function (global) {
  'use strict';

  const PDF_CDN_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ------------------------------------------------------------------------
     1. ENTRY POINT: DISPATCH BY FILE EXTENSION
     ------------------------------------------------------------------------ */
  async function parseQuizFile(file, onProgress) {
    const report = typeof onProgress === 'function' ? onProgress : function () {};
    const name = file.name || 'De-trac-nghiem';
    const baseTitle = name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const ext = (name.split('.').pop() || '').toLowerCase();

    if (ext === 'json') {
      report(30, 'Đang đọc file bộ đề JSON...');
      const text = await file.text();
      const parsed = parseJsonQuiz(text, baseTitle);
      report(100, 'Hoàn tất!');
      return parsed;
    }

    if (ext === 'pdf') {
      return await parsePdfQuiz(file, baseTitle, report);
    }

    if (ext === 'docx') {
      return await parseDocxQuiz(file, baseTitle, report);
    }

    if (ext === 'txt' || ext === 'md') {
      report(25, 'Đang đọc nội dung văn bản...');
      const text = await file.text();
      const result = parsePlainTextQuiz(text, baseTitle, ext.toUpperCase());
      report(100, 'Hoàn tất!');
      return result;
    }

    throw new Error('Định dạng .' + ext + ' chưa được hỗ trợ. Vui lòng chọn file .PDF, .DOCX, .TXT, .MD hoặc .JSON.');
  }

  /* ------------------------------------------------------------------------
     2. JSON QUIZ PARSER
     ------------------------------------------------------------------------ */
  function parseJsonQuiz(jsonText, fallbackTitle) {
    let data;
    try {
      data = JSON.parse(jsonText);
    } catch (e) {
      throw new Error('File JSON không hợp lệ.');
    }
    const rawList = Array.isArray(data) ? data : (data.questions || []);
    if (!rawList.length) {
      throw new Error('Không tìm thấy danh sách câu hỏi trong file JSON.');
    }
    const questions = rawList.map(function (q, idx) {
      const opts = (q.options || []).map(function (o) {
        return typeof o === 'string' ? { text: o } : { text: String(o.text || '') };
      });
      return {
        id: q.id || ('q_' + (idx + 1) + '_' + Date.now()),
        code: q.code || String(idx + 1),
        stemText: q.stemText || q.question || '',
        stemHtml: q.stemHtml || ('<p>' + escapeHtml(q.stemText || q.question || '') + '</p>'),
        hasTable: Boolean(q.hasTable || (q.stemHtml && q.stemHtml.indexOf('<table') !== -1)),
        options: opts,
        correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : -1,
        answerSource: q.answerSource || (typeof q.correctIndex === 'number' && q.correctIndex >= 0 ? 'json' : 'none'),
        explanation: q.explanation || ''
      };
    });

    return {
      title: (data && data.title) || fallbackTitle || 'Đề trắc nghiệm JSON',
      sourceType: 'JSON',
      questions: questions
    };
  }

  /* ------------------------------------------------------------------------
     3. PDF PARSER (Canvas Highlight Detection + Table Reconstruction)
     ------------------------------------------------------------------------ */
  function configurePdfWorker(forceDisableWorker) {
    if (!global.pdfjsLib) {
      throw new Error('Không thể tải thư viện PDF.js. Hãy kiểm tra kết nối Internet của bạn.');
    }
    if (forceDisableWorker) {
      return;
    }
    if (!global.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      try {
        const blob = new Blob(['importScripts("' + PDF_CDN_WORKER + '");'], {
          type: 'application/javascript'
        });
        global.pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
      } catch (err) {
        global.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_CDN_WORKER;
      }
    }
  }

  async function loadPdfDocument(arrayBuffer) {
    configurePdfWorker(false);
    try {
      return await global.pdfjsLib.getDocument({ data: arrayBuffer.slice(0) }).promise;
    } catch (firstErr) {
      // Fallback without Web Worker for strict file:// environments
      await loadScriptOnce(PDF_CDN_WORKER);
      return await global.pdfjsLib.getDocument({
        data: arrayBuffer.slice(0),
        disableWorker: true
      }).promise;
    }
  }

  function loadScriptOnce(src) {
    return new Promise(function (resolve, reject) {
      if (document.querySelector('script[src="' + src + '"]')) {
        resolve();
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function inspectSpanColors(imgData, canvasW, canvasH, left, top, right, bottom, highlightRects) {
    const x0 = Math.max(0, Math.floor(left));
    const y0 = Math.max(0, Math.floor(top));
    const x1 = Math.min(canvasW - 1, Math.ceil(right));
    const y1 = Math.min(canvasH - 1, Math.ceil(bottom));

    let intersectsAnnot = false;
    for (let i = 0; i < highlightRects.length; i++) {
      const hr = highlightRects[i];
      const overlapW = Math.min(x1, hr.x1) - Math.max(x0, hr.x0);
      const overlapH = Math.min(y1, hr.y1) - Math.max(y0, hr.y0);
      if (overlapW > 4 && overlapH > 3) {
        intersectsAnnot = true;
        break;
      }
    }

    if (x1 <= x0 || y1 <= y0) {
      return { isHighlighted: intersectsAnnot, isColoredText: false };
    }

    const data = imgData.data;
    let totalSamples = 0;
    let brightChromaCount = 0;
    let nonWhiteCount = 0;
    let coloredInkCount = 0;

    const stepX = Math.max(1, Math.floor((x1 - x0) / 140));
    const stepY = 2;

    for (let y = y0; y <= y1; y += stepY) {
      const rowOffset = y * canvasW;
      for (let x = x0; x <= x1; x += stepX) {
        const idx = (rowOffset + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
        const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
        const chroma = maxC - minC;

        totalSamples++;

        // Bright saturated background highlight (yellow, green, cyan, orange, pink...)
        if (chroma >= 45 && maxC >= 165 && (r + g + b) >= 340) {
          brightChromaCount++;
        }

        // Non-white ink pixels
        if (minC < 220) {
          nonWhiteCount++;
          if (chroma >= 52) {
            coloredInkCount++;
          }
        }
      }
    }

    const highlightRatio = totalSamples > 0 ? brightChromaCount / totalSamples : 0;
    const isHighlighted = intersectsAnnot || highlightRatio >= 0.22;
    const isColoredText = !isHighlighted && nonWhiteCount >= 5 && (coloredInkCount / nonWhiteCount) >= 0.42;

    return {
      isHighlighted: isHighlighted,
      isColoredText: isColoredText
    };
  }

  function hasNonWhiteGraphicsInBand(imgData, canvasW, canvasH, topY, bottomY, marginX) {
    const y0 = Math.max(0, Math.floor(topY + 6));
    const y1 = Math.min(canvasH - 1, Math.ceil(bottomY - 6));
    const x0 = Math.max(0, Math.floor(marginX));
    const x1 = Math.min(canvasW - 1, Math.ceil(canvasW - marginX));
    if (y1 - y0 < 36 || x1 <= x0) return false;

    const data = imgData.data;
    let total = 0;
    let ink = 0;
    for (let y = y0; y <= y1; y += 3) {
      const rowOff = y * canvasW;
      for (let x = x0; x <= x1; x += 4) {
        const idx = (rowOff + x) * 4;
        total++;
        if (data[idx] < 225 || data[idx + 1] < 225 || data[idx + 2] < 225) {
          ink++;
        }
      }
    }
    return total > 0 && (ink / total) >= 0.012;
  }

  function cropCanvasRegion(pageCanvas, topY, bottomY, padY) {
    const pad = typeof padY === 'number' ? padY : 14;
    const y0 = Math.max(0, Math.floor(topY - pad));
    const y1 = Math.min(pageCanvas.height, Math.ceil(bottomY + pad));
    const h = y1 - y0;
    if (h < 18) return null;

    // Trim left/right margins slightly (keep 6% margin)
    const x0 = Math.floor(pageCanvas.width * 0.06);
    const w = Math.ceil(pageCanvas.width * 0.88);

    const targetScale = 0.72; // Downscale from 2.0x to ~1.44x for crisp & compact images
    const out = document.createElement('canvas');
    out.width = Math.round(w * targetScale);
    out.height = Math.round(h * targetScale);
    const octx = out.getContext('2d');
    octx.fillStyle = '#ffffff';
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(pageCanvas, x0, y0, w, h, 0, 0, out.width, out.height);
    return out.toDataURL('image/jpeg', 0.86);
  }

  async function parsePdfQuiz(file, baseTitle, report) {
    report(5, 'Đang mở tài liệu PDF...');
    const arrayBuffer = await file.arrayBuffer();
    const pdfDoc = await loadPdfDocument(arrayBuffer);
    const numPages = pdfDoc.numPages;

    const scale = 2.0;
    const pageAssets = [];
    const rawBlocks = [];

    for (let p = 1; p <= numPages; p++) {
      const pct = Math.round(8 + (p / numPages) * 74);
      report(pct, 'Đang phân tích trang ' + p + '/' + numPages + ' (nhận diện bảng & highlight đáp án)...');

      const page = await pdfDoc.getPage(p);
      const viewport = page.getViewport({ scale: scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport: viewport }).promise;
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);

      // Extract highlight annotations if any
      const annots = await page.getAnnotations().catch(function () { return []; });
      const highlightRects = [];
      annots.forEach(function (a) {
        if ((a.subtype === 'Highlight' || a.subtype === 'Underline') && a.rect) {
          const vr = viewport.convertToViewportRectangle(a.rect);
          highlightRects.push({
            x0: Math.min(vr[0], vr[2]),
            y0: Math.min(vr[1], vr[3]),
            x1: Math.max(vr[0], vr[2]),
            y1: Math.max(vr[1], vr[3])
          });
        }
      });

      const textContent = await page.getTextContent();
      const styles = textContent.styles || {};
      const spans = [];

      for (let i = 0; i < textContent.items.length; i++) {
        const item = textContent.items[i];
        if (!item.str || !item.str.trim()) continue;

        const tx = global.pdfjsLib.Util.transform(viewport.transform, item.transform);
        const x = tx[4];
        const baselineY = tx[5];
        const fontH = Math.max(11, Math.hypot(tx[2], tx[3]));
        const w = Math.max(4, (item.width || 0) * scale);

        const top = baselineY - fontH * 0.86;
        const bottom = baselineY + fontH * 0.22;

        const fontMeta = (item.fontName || '') + ' ' + ((styles[item.fontName] && styles[item.fontName].fontFamily) || '');
        const isBold = /bold|bd|black|heavy|demi|medi|-b\b/i.test(fontMeta);

        const colorInfo = inspectSpanColors(
          imgData,
          canvas.width,
          canvas.height,
          x,
          top,
          x + w,
          bottom,
          highlightRects
        );

        spans.push({
          text: item.str,
          x: x,
          endX: x + w,
          baselineY: baselineY,
          topY: top,
          bottomY: bottom,
          height: fontH,
          isBold: isBold,
          isHighlighted: colorInfo.isHighlighted,
          isColoredText: colorInfo.isColoredText
        });
      }

      // Group spans into horizontal visual rows
      spans.sort(function (a, b) {
        if (Math.abs(a.baselineY - b.baselineY) > Math.min(a.height, b.height) * 0.45) {
          return a.baselineY - b.baselineY;
        }
        return a.x - b.x;
      });

      const rows = [];
      for (let i = 0; i < spans.length; i++) {
        const sp = spans[i];
        let matchedRow = null;
        for (let r = rows.length - 1; r >= Math.max(0, rows.length - 3); r--) {
          const candidate = rows[r];
          if (Math.abs(sp.baselineY - candidate.avgY) <= Math.max(sp.height, candidate.avgH) * 0.46) {
            matchedRow = candidate;
            break;
          }
        }
        if (matchedRow) {
          matchedRow.spans.push(sp);
          const n = matchedRow.spans.length;
          matchedRow.avgY = (matchedRow.avgY * (n - 1) + sp.baselineY) / n;
          matchedRow.avgH = (matchedRow.avgH * (n - 1) + sp.height) / n;
          matchedRow.topY = Math.min(matchedRow.topY, sp.topY);
          matchedRow.bottomY = Math.max(matchedRow.bottomY, sp.bottomY);
        } else {
          rows.push({
            page: p,
            avgY: sp.baselineY,
            avgH: sp.height,
            topY: sp.topY,
            bottomY: sp.bottomY,
            spans: [sp]
          });
        }
      }

      rows.sort(function (a, b) { return a.avgY - b.avgY; });

      // Process rows on this page: strip headers/footers, detect figure gaps, segment cells
      let prevContentBottomY = null;

      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        const row = rows[rIdx];
        row.spans.sort(function (a, b) { return a.x - b.x; });

        // Build cells based on horizontal gaps
        const rawCells = [];
        let curCell = null;
        const cellGapThreshold = Math.max(row.avgH * 1.75, 22);

        for (let s = 0; s < row.spans.length; s++) {
          const sp = row.spans[s];
          if (!curCell) {
            curCell = {
              text: sp.text,
              x: sp.x,
              endX: sp.endX,
              charCount: sp.text.trim().length,
              hlChars: sp.isHighlighted ? sp.text.trim().length : 0,
              colorChars: sp.isColoredText ? sp.text.trim().length : 0,
              boldChars: sp.isBold ? sp.text.trim().length : 0
            };
          } else {
            const gap = sp.x - curCell.endX;
            if (gap > cellGapThreshold) {
              rawCells.push(finalizeCell(curCell));
              curCell = {
                text: sp.text,
                x: sp.x,
                endX: sp.endX,
                charCount: sp.text.trim().length,
                hlChars: sp.isHighlighted ? sp.text.trim().length : 0,
                colorChars: sp.isColoredText ? sp.text.trim().length : 0,
                boldChars: sp.isBold ? sp.text.trim().length : 0
              };
            } else {
              const needSpace = gap > row.avgH * 0.17 && !/\s$/.test(curCell.text) && !/^\s/.test(sp.text);
              curCell.text += (needSpace ? ' ' : '') + sp.text;
              curCell.endX = Math.max(curCell.endX, sp.endX);
              const cLen = sp.text.trim().length;
              curCell.charCount += cLen;
              if (sp.isHighlighted) curCell.hlChars += cLen;
              if (sp.isColoredText) curCell.colorChars += cLen;
              if (sp.isBold) curCell.boldChars += cLen;
            }
          }
        }
        if (curCell) rawCells.push(finalizeCell(curCell));

        // Merge standalone prefix cells (e.g. "A." + tab + "option text" or "1.2." + tab + "Cho...")
        const cells = [];
        for (let c = 0; c < rawCells.length; c++) {
          const cell = rawCells[c];
          if (
            c + 1 < rawCells.length &&
            (/^(?:\*|\[\s*x\s*\])?\s*[A-H][\.\)\:]$/i.test(cell.text) ||
             (/^(?:(?:Câu|Bài|Question)\s*\d+(?:\.\d+)?[\.\)\:]?|\d+(?:\.\d+)?[\.\)\:])$/i.test(cell.text) && rawCells.length === 2))
          ) {
            const next = rawCells[c + 1];
            next.text = cell.text + ' ' + next.text;
            next.x = cell.x;
            next.isHighlighted = cell.isHighlighted || next.isHighlighted;
            next.isColoredText = cell.isColoredText || next.isColoredText;
            next.labelBold = cell.isBold;
          } else {
            cells.push(cell);
          }
        }

        const joinedRowText = cells.map(function (c) { return c.text; }).join(' ').trim();
        if (!joinedRowText) continue;

        // Strip standalone page number header/footer
        const isTopOrBottomMargin = row.avgY > canvas.height * 0.85 || row.avgY < canvas.height * 0.08;
        if (isTopOrBottomMargin && /^(?:trang|page)?\s*\d{1,4}(?:\s*\/\s*\d{1,4})?$/i.test(joinedRowText)) {
          continue;
        }

        // Detect embedded non-text diagram/figure in large vertical gap on same page
        if (prevContentBottomY !== null && (row.topY - prevContentBottomY) > Math.max(row.avgH * 3.1, 78)) {
          if (hasNonWhiteGraphicsInBand(imgData, canvas.width, canvas.height, prevContentBottomY, row.topY, canvas.width * 0.08)) {
            const figUrl = cropCanvasRegion(canvas, prevContentBottomY + 4, row.topY - 4, 6);
            if (figUrl) {
              rawBlocks.push({
                type: 'figure',
                src: figUrl,
                page: p,
                topY: prevContentBottomY,
                bottomY: row.topY
              });
            }
          }
        }
        prevContentBottomY = row.bottomY;

        // Classify row: Multi-option inline row vs Table row vs Standard paragraph line
        const optionLikeCells = cells.filter(function (c) {
          return /^(?:\*|\[\s*x\s*\])?\s*[A-H][\.\)\:]\s*\S+/i.test(c.text);
        });

        if (cells.length >= 2 && optionLikeCells.length >= 2 && optionLikeCells.length === cells.length) {
          // Inline options on same horizontal line: A. ...   B. ...   C. ...   D. ...
          for (let c = 0; c < cells.length; c++) {
            rawBlocks.push({
              type: 'line',
              text: cells[c].text,
              isHighlighted: cells[c].isHighlighted,
              isColoredText: cells[c].isColoredText,
              isBold: cells[c].isBold,
              page: p,
              topY: row.topY,
              bottomY: row.bottomY
            });
          }
        } else if (
          cells.length >= 2 &&
          !isOptionLineText(cells[0].text) &&
          !isExplicitQuestionHeader(joinedRowText)
        ) {
          rawBlocks.push({
            type: 'table_row',
            cells: cells,
            page: p,
            topY: row.topY,
            bottomY: row.bottomY
          });
        } else {
          // Single paragraph line
          const totalChars = cells.reduce(function (acc, c) { return acc + Math.max(1, c.text.length); }, 0);
          const hlChars = cells.reduce(function (acc, c) { return acc + (c.isHighlighted ? c.text.length : 0); }, 0);
          const colChars = cells.reduce(function (acc, c) { return acc + (c.isColoredText ? c.text.length : 0); }, 0);
          const boldChars = cells.reduce(function (acc, c) { return acc + (c.isBold ? c.text.length : 0); }, 0);

          rawBlocks.push({
            type: 'line',
            text: joinedRowText,
            isHighlighted: (hlChars / totalChars) >= 0.35 || (cells[0].isHighlighted && isOptionLineText(joinedRowText)),
            isColoredText: (colChars / totalChars) >= 0.35 || (cells[0].isColoredText && isOptionLineText(joinedRowText)),
            isBold: (boldChars / totalChars) >= 0.55,
            labelBold: Boolean(cells[0].labelBold || cells[0].isBold),
            page: p,
            topY: row.topY,
            bottomY: row.bottomY
          });
        }
      }

      pageAssets[p] = canvas;
    }

    if (!rawBlocks.length) {
      throw new Error('File PDF này không có lớp văn bản (có thể là ảnh scan). Vui lòng dùng file PDF xuất từ Word/Docs hoặc chuyển sang .DOCX/.TXT.');
    }

    report(88, 'Đang khôi phục bảng biểu, ma trận & ghép câu hỏi...');
    const normalizedBlocks = consolidateTableBlocks(rawBlocks);
    const questions = buildQuestionsFromBlocks(normalizedBlocks, pageAssets);

    if (!questions.length) {
      throw new Error('Không nhận diện được cấu trúc câu hỏi trắc nghiệm (A, B, C, D...) trong file PDF này.');
    }

    report(100, 'Đã trích xuất thành công ' + questions.length + ' câu hỏi!');
    return {
      title: baseTitle || 'Đề trắc nghiệm PDF',
      sourceType: 'PDF',
      questions: questions
    };
  }

  function finalizeCell(c) {
    const len = Math.max(1, c.charCount);
    const text = c.text.replace(/\s+/g, ' ').trim();
    return {
      text: text,
      x: c.x,
      endX: c.endX,
      centerX: (c.x + c.endX) / 2,
      isHighlighted: (c.hlChars / len) >= 0.28,
      isColoredText: (c.colorChars / len) >= 0.32,
      isBold: (c.boldChars / len) >= 0.55
    };
  }

  /* Merge consecutive table_row blocks (even across page breaks!) into HTML <table> */
  function consolidateTableBlocks(blocks) {
    const out = [];
    let i = 0;

    while (i < blocks.length) {
      if (blocks[i].type !== 'table_row') {
        out.push(blocks[i]);
        i++;
        continue;
      }

      const group = [blocks[i]];
      let j = i + 1;
      while (j < blocks.length && blocks[j].type === 'table_row') {
        // Check column compatibility so two unrelated tables don't merge improperly
        const prevCols = group[0].cells.length;
        const nextCols = blocks[j].cells.length;
        if (Math.abs(prevCols - nextCols) <= 1) {
          group.push(blocks[j]);
          j++;
        } else {
          break;
        }
      }

      // Single 2-cell row that isn't aligned like a matrix might still be a valid 1-row table,
      // or if >= 2 rows / >= 3 cols -> definitely a table!
      if (group.length >= 2 || group[0].cells.length >= 3) {
        out.push({
          type: 'html',
          html: renderReconstructedTableHtml(group),
          isTable: true,
          page: group[0].page,
          topY: group[0].topY,
          endPage: group[group.length - 1].page,
          bottomY: group[group.length - 1].bottomY
        });
      } else {
        // 1 row with 2 cells -> render as a 1-row 2-col table if wide gap, else line
        const row = group[0];
        out.push({
          type: 'html',
          html: renderReconstructedTableHtml(group),
          isTable: true,
          page: row.page,
          topY: row.topY,
          endPage: row.page,
          bottomY: row.bottomY
        });
      }
      i = j;
    }

    return out;
  }

  function renderReconstructedTableHtml(rowGroup) {
    // Cluster column centers across all rows in group
    const colAnchors = [];
    const tolerance = 48;

    // Prefer rows with maximum cell count to seed anchors
    const sortedByCount = rowGroup.slice().sort(function (a, b) {
      return b.cells.length - a.cells.length;
    });

    sortedByCount.forEach(function (r) {
      r.cells.forEach(function (cell) {
        let bestIdx = -1;
        let bestDist = Infinity;
        for (let k = 0; k < colAnchors.length; k++) {
          const dist = Math.abs(cell.centerX - colAnchors[k].center) ;
          const leftDist = Math.abs(cell.x - colAnchors[k].left);
          const d = Math.min(dist, leftDist);
          if (d <= tolerance && d < bestDist) {
            bestDist = d;
            bestIdx = k;
          }
        }
        if (bestIdx === -1) {
          colAnchors.push({ center: cell.centerX, left: cell.x, count: 1 });
        } else {
          const a = colAnchors[bestIdx];
          a.center = (a.center * a.count + cell.centerX) / (a.count + 1);
          a.left = (a.left * a.count + cell.x) / (a.count + 1);
          a.count++;
        }
      });
    });

    colAnchors.sort(function (a, b) { return a.left - b.left; });
    const numCols = colAnchors.length;

    const grid = rowGroup.map(function (r) {
      if (r.cells.length === numCols) {
        return r.cells.map(function (c) { return c; });
      }
      const mapped = new Array(numCols).fill(null);
      r.cells.forEach(function (c) {
        let bestK = 0;
        let bestD = Infinity;
        for (let k = 0; k < numCols; k++) {
          const d = Math.min(Math.abs(c.centerX - colAnchors[k].center), Math.abs(c.x - colAnchors[k].left));
          if (d < bestD) {
            bestD = d;
            bestK = k;
          }
        }
        if (mapped[bestK]) {
          mapped[bestK].text += ' ' + c.text;
        } else {
          mapped[bestK] = { text: c.text, isBold: c.isBold };
        }
      });
      return mapped;
    });

    // Check if first row is a bold header row (e.g. "Đỉnh đầu | Đỉnh cuối")
    const firstRowAllBold = grid.length >= 2 &&
      grid[0].every(function (c) { return c && c.isBold && !/^\d+$/.test(c.text); }) &&
      !grid[1].every(function (c) { return c && c.isBold && !/^\d+$/.test(c.text); });

    // Check if matrix style (short numeric/symbol entries) or long adjacency expressions
    let allShort = true;
    let hasLongBraces = false;
    grid.forEach(function (row, rIdx) {
      if (firstRowAllBold && rIdx === 0) return;
      row.forEach(function (c) {
        const t = c ? c.text : '';
        if (t.length > 5) allShort = false;
        if (t.length > 14 || /\{.*\}/.test(t)) hasLongBraces = true;
      });
    });

    const extraClass = allShort ? ' is-matrix' : (hasLongBraces ? ' is-left-aligned' : '');
    let html = '<div class="table-scroll-wrap"><table class="quiz-data-table' + extraClass + '">';

    grid.forEach(function (row, rIdx) {
      const tag = (firstRowAllBold && rIdx === 0) ? 'th' : 'td';
      html += '<tr>';
      for (let c = 0; c < numCols; c++) {
        const val = row[c] ? escapeHtml(row[c].text) : '';
        html += '<' + tag + '>' + val + '</' + tag + '>';
      }
      html += '</tr>';
    });

    html += '</table></div>';
    return html;
  }

  /* ------------------------------------------------------------------------
     4. WORD (.DOCX) PARSER VIA JSZIP + OOXML
     ------------------------------------------------------------------------ */
  async function parseDocxQuiz(file, baseTitle, report) {
    if (!global.JSZip) {
      throw new Error('Không tải được thư viện đọc Word (JSZip). Vui lòng kiểm tra kết nối mạng.');
    }
    report(15, 'Đang giải nén tài liệu Word (.DOCX)...');
    const arrayBuffer = await file.arrayBuffer();
    const zip = await global.JSZip.loadAsync(arrayBuffer);

    const docXmlFile = zip.file('word/document.xml');
    if (!docXmlFile) {
      throw new Error('File .DOCX không hợp lệ (thiếu word/document.xml).');
    }

    report(40, 'Đang trích xuất định dạng, bảng biểu, hình ảnh & highlight đáp án...');

    // Load relationship map for embedded images
    const relsMap = {};
    const relsFile = zip.file('word/_rels/document.xml.rels');
    if (relsFile) {
      const relsXml = await relsFile.async('string');
      const relsDom = new DOMParser().parseFromString(relsXml, 'application/xml');
      const relNodes = relsDom.getElementsByTagName('Relationship');
      for (let i = 0; i < relNodes.length; i++) {
        const id = relNodes[i].getAttribute('Id');
        const target = relNodes[i].getAttribute('Target');
        if (id && target) {
          relsMap[id] = target.replace(/^\/+/, '');
        }
      }
    }

    const imageCache = {};
    async function getDocxImageDataUrl(rId) {
      if (!rId || !relsMap[rId]) return null;
      if (imageCache[rId]) return imageCache[rId];
      let path = relsMap[rId];
      if (path.indexOf('word/') !== 0) {
        path = 'word/' + path.replace(/^\.\.\//, '');
      }
      const imgEntry = zip.file(path);
      if (!imgEntry) return null;
      const base64 = await imgEntry.async('base64');
      const ext = (path.split('.').pop() || 'png').toLowerCase();
      const mime = ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : (ext === 'gif' ? 'image/gif' : 'image/png');
      const url = 'data:' + mime + ';base64,' + base64;
      imageCache[rId] = url;
      return url;
    }

    const xmlStr = await docXmlFile.async('string');
    const xmlDom = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const body = xmlDom.getElementsByTagNameNS('*', 'body')[0];
    if (!body) {
      throw new Error('Không đọc được nội dung văn bản trong file .DOCX.');
    }

    const blocks = [];

    async function extractParagraphInfo(pNode) {
      let fullText = '';
      let totalChars = 0;
      let hlChars = 0;
      let colorChars = 0;
      let boldChars = 0;
      let ulChars = 0;
      const images = [];

      // Paragraph-level shading
      let pHasHighlight = false;
      const pPr = directChildByLocalName(pNode, 'pPr');
      if (pPr) {
        const pShd = directChildByLocalName(pPr, 'shd');
        if (pShd && isHighlightColorHex(pShd.getAttribute('w:fill') || pShd.getAttribute('fill'))) {
          pHasHighlight = true;
        }
      }

      async function walkNode(node) {
        const ln = node.localName;
        if (ln === 'r') {
          const rPr = directChildByLocalName(node, 'rPr');
          let rHl = pHasHighlight;
          let rColor = false;
          let rBold = false;
          let rUl = false;

          if (rPr) {
            const hlNode = directChildByLocalName(rPr, 'highlight');
            if (hlNode) {
              const val = (hlNode.getAttribute('w:val') || hlNode.getAttribute('val') || '').toLowerCase();
              if (val && val !== 'none' && val !== 'white') rHl = true;
            }
            const shdNode = directChildByLocalName(rPr, 'shd');
            if (shdNode && isHighlightColorHex(shdNode.getAttribute('w:fill') || shdNode.getAttribute('fill'))) {
              rHl = true;
            }
            const colNode = directChildByLocalName(rPr, 'color');
            if (colNode && isColoredInkHex(colNode.getAttribute('w:val') || colNode.getAttribute('val'))) {
              rColor = true;
            }
            const bNode = directChildByLocalName(rPr, 'b');
            if (bNode) {
              const bVal = (bNode.getAttribute('w:val') || bNode.getAttribute('val') || 'true').toLowerCase();
              if (bVal !== '0' && bVal !== 'false') rBold = true;
            }
            const uNode = directChildByLocalName(rPr, 'u');
            if (uNode) {
              const uVal = (uNode.getAttribute('w:val') || uNode.getAttribute('val') || 'single').toLowerCase();
              if (uVal !== 'none') rUl = true;
            }
          }

          let runText = '';
          for (let c = 0; c < node.childNodes.length; c++) {
            const ch = node.childNodes[c];
            if (ch.localName === 't') {
              runText += ch.textContent || '';
            } else if (ch.localName === 'tab') {
              runText += '\t';
            } else if (ch.localName === 'br' || ch.localName === 'cr') {
              runText += '\n';
            } else if (ch.localName === 'drawing' || ch.localName === 'pict') {
              const blips = ch.getElementsByTagNameNS('*', 'blip');
              for (let b = 0; b < blips.length; b++) {
                const embedId = blips[b].getAttribute('r:embed') || blips[b].getAttribute('embed');
                const dataUrl = await getDocxImageDataUrl(embedId);
                if (dataUrl) images.push(dataUrl);
              }
            }
          }

          fullText += runText;
          const tLen = runText.trim().length;
          totalChars += tLen;
          if (rHl) hlChars += tLen;
          if (rColor) colorChars += tLen;
          if (rBold) boldChars += tLen;
          if (rUl) ulChars += tLen;
        } else if (ln === 'oMath' || ln === 'oMathPara') {
          fullText += ' ' + (node.textContent || '').trim() + ' ';
        } else if (node.childNodes && node.childNodes.length) {
          for (let c = 0; c < node.childNodes.length; c++) {
            await walkNode(node.childNodes[c]);
          }
        }
      }

      await walkNode(pNode);
      const len = Math.max(1, totalChars);
      return {
        text: fullText,
        images: images,
        isHighlighted: pHasHighlight || (hlChars / len) >= 0.25,
        isColoredText: (colorChars / len) >= 0.3,
        isBold: (boldChars / len) >= 0.55,
        isUnderlined: (ulChars / len) >= 0.45 || (ulChars >= 1 && isOptionLineText(fullText.trim()))
      };
    }

    for (let i = 0; i < body.childNodes.length; i++) {
      const node = body.childNodes[i];
      if (node.localName === 'p') {
        const pInfo = await extractParagraphInfo(node);
        const subLines = pInfo.text.split(/\n+/);
        for (let s = 0; s < subLines.length; s++) {
          const line = subLines[s].trim();
          if (!line) continue;
          // Split inline tab-separated options if multiple options on one line
          const inlineParts = splitInlineOptionsFromText(line);
          if (inlineParts.length > 1) {
            inlineParts.forEach(function (part) {
              blocks.push({
                type: 'line',
                text: part,
                isHighlighted: false,
                isColoredText: false,
                isBold: pInfo.isBold,
                isUnderlined: false
              });
            });
          } else {
            blocks.push({
              type: 'line',
              text: line.replace(/\t+/g, ' '),
              isHighlighted: pInfo.isHighlighted,
              isColoredText: pInfo.isColoredText,
              isBold: pInfo.isBold,
              isUnderlined: pInfo.isUnderlined
            });
          }
        }
        for (let im = 0; im < pInfo.images.length; im++) {
          blocks.push({ type: 'figure', src: pInfo.images[im] });
        }
      } else if (node.localName === 'tbl') {
        // Parse Word table: check if it's an option layout table (2x2 A/B/C/D) or a data/matrix table
        const trNodes = directChildrenByLocalName(node, 'tr');
        const tableRows = [];
        let allCellsAreOptions = true;
        let optionCellsFlat = [];

        for (let r = 0; r < trNodes.length; r++) {
          const tcNodes = directChildrenByLocalName(trNodes[r], 'tc');
          const rowCells = [];
          for (let c = 0; c < tcNodes.length; c++) {
            const pNodes = tcNodes[c].getElementsByTagNameNS('*', 'p');
            let cellTexts = [];
            let cellHl = false;
            let cellCol = false;
            let cellBold = false;
            let cellUl = false;

            const tcPr = directChildByLocalName(tcNodes[c], 'tcPr');
            if (tcPr) {
              const shd = directChildByLocalName(tcPr, 'shd');
              if (shd && isHighlightColorHex(shd.getAttribute('w:fill') || shd.getAttribute('fill'))) {
                cellHl = true;
              }
            }

            for (let p = 0; p < pNodes.length; p++) {
              const pi = await extractParagraphInfo(pNodes[p]);
              if (pi.text.trim()) {
                cellTexts.push(pi.text.trim());
                if (pi.isHighlighted) cellHl = true;
                if (pi.isColoredText) cellCol = true;
                if (pi.isBold) cellBold = true;
                if (pi.isUnderlined) cellUl = true;
              }
            }
            const combined = cellTexts.join(' ').trim();
            rowCells.push({
              text: combined,
              isHighlighted: cellHl,
              isColoredText: cellCol,
              isBold: cellBold,
              isUnderlined: cellUl
            });
            if (combined) {
              if (!isOptionLineText(combined)) allCellsAreOptions = false;
              optionCellsFlat.push({
                text: combined,
                isHighlighted: cellHl,
                isColoredText: cellCol,
                isBold: cellBold,
                isUnderlined: cellUl
              });
            }
          }
          if (rowCells.length) tableRows.push(rowCells);
        }

        if (allCellsAreOptions && optionCellsFlat.length >= 2) {
          optionCellsFlat.forEach(function (oc) {
            blocks.push({
              type: 'line',
              text: oc.text,
              isHighlighted: oc.isHighlighted,
              isColoredText: oc.isColoredText,
              isBold: oc.isBold,
              isUnderlined: oc.isUnderlined
            });
          });
        } else if (tableRows.length) {
          let allShort = true;
          tableRows.forEach(function (r) {
            r.forEach(function (c) {
              if (c.text.length > 5) allShort = false;
            });
          });
          let html = '<div class="table-scroll-wrap"><table class="quiz-data-table' + (allShort ? ' is-matrix' : '') + '">';
          tableRows.forEach(function (r, rIdx) {
            const isHeader = rIdx === 0 && tableRows.length >= 2 && r.every(function (c) { return c.isBold && !/^\d+$/.test(c.text); });
            const tag = isHeader ? 'th' : 'td';
            html += '<tr>';
            r.forEach(function (c) {
              html += '<' + tag + '>' + escapeHtml(c.text) + '</' + tag + '>';
            });
            html += '</tr>';
          });
          html += '</table></div>';
          blocks.push({ type: 'html', html: html, isTable: true });
        }
      }
    }

    report(85, 'Đang phân tách câu hỏi và đối chiếu đáp án...');
    const questions = buildQuestionsFromBlocks(blocks, null);
    if (!questions.length) {
      throw new Error('Không tìm thấy câu hỏi trắc nghiệm nào trong file Word (.DOCX) này.');
    }

    report(100, 'Hoàn tất!');
    return {
      title: baseTitle || 'Đề trắc nghiệm Word',
      sourceType: 'DOCX',
      questions: questions
    };
  }

  function directChildByLocalName(parent, localName) {
    if (!parent || !parent.childNodes) return null;
    for (let i = 0; i < parent.childNodes.length; i++) {
      if (parent.childNodes[i].localName === localName) return parent.childNodes[i];
    }
    return null;
  }

  function directChildrenByLocalName(parent, localName) {
    const res = [];
    if (!parent || !parent.childNodes) return res;
    for (let i = 0; i < parent.childNodes.length; i++) {
      if (parent.childNodes[i].localName === localName) res.push(parent.childNodes[i]);
    }
    return res;
  }

  function isHighlightColorHex(hex) {
    if (!hex) return false;
    const clean = hex.replace(/^#/, '').trim().toUpperCase();
    if (clean === 'AUTO' || clean === 'FFFFFF' || clean === '000000' || clean.length !== 6) return false;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return (maxC - minC) >= 35 && maxC >= 160;
  }

  function isColoredInkHex(hex) {
    if (!hex) return false;
    const clean = hex.replace(/^#/, '').trim().toUpperCase();
    if (clean === 'AUTO' || clean === '000000' || clean === 'FFFFFF' || clean.length !== 6) return false;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return (Math.max(r, g, b) - Math.min(r, g, b)) >= 55;
  }

  /* ------------------------------------------------------------------------
     5. PLAIN TEXT / MARKDOWN PARSER
     ------------------------------------------------------------------------ */
  function parsePlainTextQuiz(rawText, baseTitle, sourceLabel) {
    const lines = String(rawText || '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let mdTableBuffer = [];

    function flushMdTable() {
      if (mdTableBuffer.length >= 2) {
        const cleanRows = mdTableBuffer.filter(function (row) {
          return !/^\|?[\s\-:|]+\|?$/.test(row);
        });
        if (cleanRows.length) {
          let html = '<div class="table-scroll-wrap"><table class="quiz-data-table">';
          cleanRows.forEach(function (r, idx) {
            const cells = r.replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
            const tag = idx === 0 && cleanRows.length > 1 && isNaN(Number(cells[0])) ? 'th' : 'td';
            html += '<tr>' + cells.map(function (c) { return '<' + tag + '>' + escapeHtml(c) + '</' + tag + '>'; }).join('') + '</tr>';
          });
          html += '</table></div>';
          blocks.push({ type: 'html', html: html, isTable: true });
        }
      }
      mdTableBuffer = [];
    }

    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed) {
        flushMdTable();
        continue;
      }

      // Markdown pipe table detection
      if (/^\|.+\|$/.test(trimmed)) {
        mdTableBuffer.push(trimmed);
        continue;
      } else {
        flushMdTable();
      }

      // Tab-separated matrix line (e.g., pasted from Word/Excel: "0\t1\t0\t0\t0\t1")
      if (trimmed.indexOf('\t') !== -1 && !isOptionLineText(trimmed) && !isExplicitQuestionHeader(trimmed)) {
        const tabCells = trimmed.split(/\t+/).map(function (s) { return s.trim(); }).filter(Boolean);
        if (tabCells.length >= 2) {
          blocks.push({
            type: 'table_row',
            cells: tabCells.map(function (t, idx) {
              return { text: t, x: idx * 80, centerX: idx * 80 + 30, isBold: false };
            })
          });
          continue;
        }
      }

      const inlineOpts = splitInlineOptionsFromText(trimmed);
      if (inlineOpts.length > 1) {
        inlineOpts.forEach(function (part) {
          blocks.push({ type: 'line', text: part });
        });
      } else {
        blocks.push({ type: 'line', text: trimmed });
      }
    }
    flushMdTable();

    const normalized = consolidateTableBlocks(blocks);
    const questions = buildQuestionsFromBlocks(normalized, null);
    if (!questions.length) {
      throw new Error('Không nhận diện được câu hỏi trắc nghiệm. Hãy đảm bảo mỗi câu có các đáp án A., B., C., D...');
    }

    return {
      title: baseTitle || 'Đề trắc nghiệm văn bản',
      sourceType: sourceLabel || 'TXT',
      questions: questions
    };
  }

  /* ------------------------------------------------------------------------
     6. UNIFIED QUESTION & ANSWER SEGMENTATION STATE MACHINE
     ------------------------------------------------------------------------ */
  function isExplicitQuestionHeader(text) {
    const t = String(text || '').trim();
    // "Câu 1:", "Câu 01.", "Question 2.", "Bài 3:"
    if (/^(?:Câu(?:\s+hỏi)?|Bài|Question|Quiz)\s*\d+(?:[\.\-]\d+)?[\s\.\:\)\-]+/i.test(t)) return true;
    // Decimal chapter.question like "1.2 Cho đơn đồ thị...", "1.40 Cho..."
    if (/^\d{1,2}\.\d{1,3}(?:\.\d{1,2})?\s*[\.\:\)\-]?\s+[A-ZÀ-ỸĐa-zà-ỹđ\(]/.test(t)) return true;
    return false;
  }

  function matchQuestionStart(text, canAcceptSimpleInteger) {
    const t = String(text || '').trim();

    // 1. Explicit keyword: Câu 1:, Question 1., Bài 1.2:
    let m = t.match(/^(?:Câu(?:\s+hỏi)?|Bài|Question|Quiz)\s*(\d+(?:[\.\-]\d+)?)\s*[\.\:\)\-]?\s*(.*)$/i);
    if (m) {
      return { code: m[1], rest: m[2].trim(), explicit: true };
    }

    // 2. Decimal numbering: "1.2 Cho đơn đồ thị...", "2.15 Tìm..."
    m = t.match(/^(\d{1,2}\.\d{1,3}(?:\.\d{1,2})?)\s*[\.\:\)\-]?\s+([A-ZÀ-ỸĐa-zà-ỹđ\(].*)$/);
    if (m) {
      return { code: m[1], rest: m[2].trim(), explicit: true };
    }

    // 3. Integer numbering: "1. Cho...", "2) Tìm..." (only when not mid-stem before options)
    if (canAcceptSimpleInteger) {
      m = t.match(/^(\d{1,4})\s*[\.\)\:]\s+(\S.*)$/);
      if (m) {
        return { code: m[1], rest: m[2].trim(), explicit: false };
      }
    }

    return null;
  }

  function isOptionLineText(text) {
    return /^(?:\*+|\[\s*[xX✓]\s*\]|\(\s*[xX✓]\s*\)|✓)?\s*(?:\*\*)?[A-H](?:\*\*)?\s*[\.\)\:]\s*\S*/.test(String(text || '').trim());
  }

  function parseOptionPrefix(text) {
    const t = String(text || '').trim();
    // Matches: "*A. text", "**A.** text", "[x] B) text", "C: text"
    const m = t.match(/^(\*+|\[\s*[xX✓]\s*\]|\(\s*[xX✓]\s*\)|✓)?\s*(\*\*)?([A-H])(?:\*\*)?\s*[\.\)\:]\s*(.*)$/);
    if (!m) return null;
    let body = m[4].trim();
    let wrappedBold = Boolean(m[2]);
    if (wrappedBold && /\*\*$/.test(body)) {
      body = body.replace(/\*\*$/, '').trim();
    }
    return {
      starred: Boolean(m[1]),
      wrappedBold: wrappedBold,
      letter: m[3].toUpperCase(),
      text: body
    };
  }

  function splitInlineOptionsFromText(line) {
    // Splits "A. 12   B. 15   C. 18   D. 20" or "A. deg(1)=2 \t B. deg(1)=3"
    const t = String(line || '').trim();
    if (!isOptionLineText(t)) return [t];
    const parts = t.split(/(?:\s{2,}|\t+)(?=(?:\*+|\[\s*[xX✓]\s*\])?\s*[B-H][\.\)\:]\s+)/);
    return parts.length > 1 ? parts.map(function (p) { return p.trim(); }) : [t];
  }

  function isAnswerKeySectionHeader(text) {
    return /^(?:BẢNG\s+ĐÁP\s+ÁN|ĐÁP\s+ÁN(?:\s+THAM\s+KHẢO)?|ANSWER\s+KEY|ANSWERS)\s*[:\-]?$/i.test(String(text || '').trim());
  }

  function matchInlineAnswerDirective(text) {
    const t = String(text || '').trim();
    const m = t.match(/^(?:Đáp\s*án(?:\s*đúng)?|ANSWER|Ans|Đ\.?A)\s*[\:\=\-]\s*([A-H])\b(?:\s*[\.\-\–\:]\s*(.*))?$/i);
    if (!m) return null;
    return {
      letter: m[1].toUpperCase(),
      explanation: (m[2] || '').trim()
    };
  }

  function matchExplanationDirective(text) {
    const t = String(text || '').trim();
    const m = t.match(/^(?:Lời\s*giải|Giải\s*thích|Hướng\s*dẫn(?:\s*giải)?|Explanation)\s*[\:\-]\s*(.*)$/i);
    if (!m) return null;
    return m[1].trim();
  }

  function buildQuestionsFromBlocks(blocks, pageAssets) {
    const questions = [];
    const endAnswerKeyLines = [];
    let inEndAnswerSection = false;
    let current = null;
    let inExplanation = false;

    function startNewQuestion(code, firstText, blockMeta) {
      if (current) finalizeCurrentQuestion();
      current = {
        code: code || String(questions.length + 1),
        stemParts: [],
        hasTable: false,
        options: [],
        explicitAnswerLetter: null,
        explanationParts: [],
        startPage: blockMeta && blockMeta.page ? blockMeta.page : null,
        startTopY: blockMeta && typeof blockMeta.topY === 'number' ? blockMeta.topY : null,
        stemEndPage: blockMeta && blockMeta.page ? blockMeta.page : null,
        stemBottomY: blockMeta && typeof blockMeta.bottomY === 'number' ? blockMeta.bottomY : null
      };
      inExplanation = false;
      if (firstText) {
        current.stemParts.push({ type: 'text', text: firstText });
      }
    }

    function updateStemBounds(block) {
      if (!current || current.options.length > 0 || !block || !block.page) return;
      if (!current.startPage) {
        current.startPage = block.page;
        current.startTopY = block.topY;
      }
      current.stemEndPage = block.endPage || block.page;
      current.stemBottomY = block.bottomY;
    }

    function finalizeCurrentQuestion() {
      if (!current) return;
      if (current.options.length < 2) {
        current = null;
        return;
      }

      // Build stemText and stemHtml
      const textParagraphs = [];
      let stemHtml = '';
      let textBuf = [];

      function flushTextBuf() {
        if (!textBuf.length) return;
        const joined = textBuf.join(' ').replace(/\s+/g, ' ').trim();
        if (joined) {
          textParagraphs.push(joined);
          stemHtml += '<p>' + escapeHtml(joined) + '</p>';
        }
        textBuf = [];
      }

      current.stemParts.forEach(function (part) {
        if (part.type === 'text') {
          textBuf.push(part.text);
        } else if (part.type === 'html') {
          flushTextBuf();
          stemHtml += part.html;
        } else if (part.type === 'figure') {
          flushTextBuf();
          stemHtml += '<img class="quiz-figure" src="' + part.src + '" alt="Hình minh họa câu hỏi" />';
        }
      });
      flushTextBuf();

      // Resolve correct option using multi-signal priority
      let correctIndex = -1;
      let answerSource = 'none';

      // Signal 1: Explicit "Đáp án: X" or "ANSWER: X"
      if (current.explicitAnswerLetter) {
        const idx = current.options.findIndex(function (o) { return o.letter === current.explicitAnswerLetter; });
        if (idx !== -1) {
          correctIndex = idx;
          answerSource = 'explicit_key';
        }
      }

      // Signal 2: Starred option "*A." / "[x] A."
      if (correctIndex === -1) {
        const starredIdx = current.options.findIndex(function (o) { return o.starred; });
        if (starredIdx !== -1) {
          correctIndex = starredIdx;
          answerSource = 'star_marker';
        }
      }

      // Signal 3: Background highlight (e.g. Yellow highlight in PDF or Word!)
      if (correctIndex === -1) {
        const hlIndices = [];
        current.options.forEach(function (o, idx) {
          if (o.isHighlighted) hlIndices.push(idx);
        });
        if (hlIndices.length === 1) {
          correctIndex = hlIndices[0];
          answerSource = 'highlight';
        }
      }

      // Signal 4: Colored ink text (e.g. Red/Blue text answer in PDF or Word)
      if (correctIndex === -1) {
        const colIndices = [];
        current.options.forEach(function (o, idx) {
          if (o.isColoredText) colIndices.push(idx);
        });
        if (colIndices.length === 1) {
          correctIndex = colIndices[0];
          answerSource = 'color_text';
        }
      }

      // Signal 5: Uniquely underlined or uniquely bolded among sibling options
      if (correctIndex === -1) {
        const ulIndices = [];
        const boldIndices = [];
        current.options.forEach(function (o, idx) {
          if (o.isUnderlined) ulIndices.push(idx);
          if (o.isBold || o.wrappedBold) boldIndices.push(idx);
        });
        if (ulIndices.length === 1) {
          correctIndex = ulIndices[0];
          answerSource = 'underline';
        } else if (boldIndices.length === 1) {
          correctIndex = boldIndices[0];
          answerSource = 'bold';
        }
      }

      // Optional: Crop stem-only PDF snapshot (never includes options, so it won't leak yellow highlight!)
      const pdfStemSnapshots = [];
      if (pageAssets && current.startPage && current.stemEndPage && current.startTopY !== null && current.stemBottomY !== null) {
        if (current.startPage === current.stemEndPage) {
          const canvas = pageAssets[current.startPage];
          if (canvas) {
            const snap = cropCanvasRegion(canvas, current.startTopY, current.stemBottomY, 12);
            if (snap) pdfStemSnapshots.push(snap);
          }
        } else if (current.stemEndPage - current.startPage === 1) {
          const c1 = pageAssets[current.startPage];
          const c2 = pageAssets[current.stemEndPage];
          if (c1) {
            const s1 = cropCanvasRegion(c1, current.startTopY, c1.height * 0.87, 10);
            if (s1) pdfStemSnapshots.push(s1);
          }
          if (c2) {
            const s2 = cropCanvasRegion(c2, c2.height * 0.07, current.stemBottomY, 10);
            if (s2) pdfStemSnapshots.push(s2);
          }
        }
      }

      questions.push({
        id: 'q_' + (questions.length + 1) + '_' + Math.random().toString(36).slice(2, 7),
        code: current.code,
        stemText: textParagraphs.join('\n'),
        stemHtml: stemHtml || '<p>(Câu hỏi hình ảnh / bảng)</p>',
        hasTable: current.hasTable,
        options: current.options.map(function (o) {
          return { text: o.text.trim() };
        }),
        correctIndex: correctIndex,
        answerSource: answerSource,
        explanation: current.explanationParts.join(' ').trim(),
        pdfStemSnapshots: pdfStemSnapshots
      });

      current = null;
    }

    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];

      if (b.type === 'line' && isAnswerKeySectionHeader(b.text) && (questions.length >= 1 || (current && current.options.length >= 2))) {
        finalizeCurrentQuestion();
        inEndAnswerSection = true;
        continue;
      }

      if (inEndAnswerSection) {
        if (b.type === 'line') {
          endAnswerKeyLines.push(b.text);
        } else if (b.type === 'html' && b.html) {
          // Strip HTML tags from answer table at end of document
          const plain = b.html.replace(/<\/t[dh]>/gi, ' ').replace(/<\/tr>/gi, '\n').replace(/<[^>]+>/g, ' ');
          endAnswerKeyLines.push(plain);
        }
        continue;
      }

      if (b.type === 'html') {
        if (!current) {
          startNewQuestion(String(questions.length + 1), '', b);
        }
        current.stemParts.push({ type: 'html', html: b.html });
        if (b.isTable) current.hasTable = true;
        updateStemBounds(b);
        continue;
      }

      if (b.type === 'figure') {
        if (!current) {
          startNewQuestion(String(questions.length + 1), '', b);
        }
        current.stemParts.push({ type: 'figure', src: b.src });
        updateStemBounds(b);
        continue;
      }

      // Standard text line
      const text = b.text.trim();
      if (!text) continue;

      // Check inline answer directive ("Đáp án: B", "ANSWER: B")
      const ansDir = matchInlineAnswerDirective(text);
      if (ansDir && current && current.options.length >= 2) {
        current.explicitAnswerLetter = ansDir.letter;
        if (ansDir.explanation) current.explanationParts.push(ansDir.explanation);
        inExplanation = true;
        continue;
      }

      // Check explanation directive ("Lời giải: ...")
      const expDir = matchExplanationDirective(text);
      if (expDir !== null && current && current.options.length >= 2) {
        if (expDir) current.explanationParts.push(expDir);
        // Also check if explanation says "Chọn B" / "Đáp án B"
        const pickMatch = expDir.match(/(?:Chọn(?:\s+đáp\s+án)?|Đáp\s+án(?:\s+đúng\s+là)?)\s+([A-H])\b/i);
        if (pickMatch && !current.explicitAnswerLetter) {
          current.explicitAnswerLetter = pickMatch[1].toUpperCase();
        }
        inExplanation = true;
        continue;
      }

      // Check question header
      const canAcceptSimpleInt = !current || current.options.length >= 2;
      const qStart = matchQuestionStart(text, canAcceptSimpleInt);
      if (qStart && (!current || current.options.length >= 2 || qStart.explicit)) {
        startNewQuestion(qStart.code, qStart.rest, b);
        continue;
      }

      // Check option line ("A. ...", "B. ...", "*C. ...")
      const opt = parseOptionPrefix(text);
      if (opt) {
        if (!current) {
          startNewQuestion(String(questions.length + 1), '', b);
        }
        // Verify option sequence plausibility (e.g. A starts options, or sequential letter)
        const expectedNextCode = current.options.length === 0 ? 'A' : String.fromCharCode(65 + current.options.length);
        if (current.options.length === 0 ? (opt.letter === 'A' || opt.letter === 'B') : opt.letter >= 'B') {
          inExplanation = false;
          current.options.push({
            letter: opt.letter || expectedNextCode,
            text: opt.text,
            starred: opt.starred,
            wrappedBold: opt.wrappedBold,
            isHighlighted: Boolean(b.isHighlighted),
            isColoredText: Boolean(b.isColoredText),
            isBold: Boolean(b.isBold),
            isUnderlined: Boolean(b.isUnderlined)
          });
          continue;
        }
      }

      // Unnumbered Aiken-style next question detection:
      // If current question already has >= 4 options AND explicit answer (or next block is "A. ..."), start new question
      if (
        current &&
        current.options.length >= 2 &&
        (current.explicitAnswerLetter ||
          (i + 1 < blocks.length && blocks[i + 1].type === 'line' && /^\s*(?:\*)?A[\.\)\:]\s+/.test(blocks[i + 1].text)))
      ) {
        startNewQuestion(String(questions.length + 2), text, b);
        continue;
      }

      // Continuation line
      if (!current) {
        // Ignore document title banner before Question 1 unless next line is Option A
        if (i + 1 < blocks.length && blocks[i + 1].type === 'line' && /^\s*(?:\*)?A[\.\)\:]\s+/.test(blocks[i + 1].text)) {
          startNewQuestion('1', text, b);
        }
        continue;
      }

      if (inExplanation) {
        current.explanationParts.push(text);
      } else if (current.options.length > 0) {
        // Wrapped continuation of the most recent option
        const lastOpt = current.options[current.options.length - 1];
        lastOpt.text += ' ' + text;
        if (b.isHighlighted) lastOpt.isHighlighted = true;
        if (b.isColoredText) lastOpt.isColoredText = true;
      } else {
        current.stemParts.push({ type: 'text', text: text });
        updateStemBounds(b);
      }
    }

    finalizeCurrentQuestion();

    // Apply end-of-document answer key table if present
    if (endAnswerKeyLines.length > 0 && questions.length > 0) {
      applyBulkAnswerStringToQuestions(questions, endAnswerKeyLines.join('\n'), true);
    }

    return questions;
  }

  /* ------------------------------------------------------------------------
     7. BULK ANSWER KEY PARSER (Used by End-of-Doc Key & Manual Bulk Paste)
     ------------------------------------------------------------------------ */
  function applyBulkAnswerStringToQuestions(questions, rawKeyText, onlyFillMissing) {
    const text = String(rawKeyText || '').trim();
    if (!text || !questions.length) return 0;

    let applied = 0;

    // Pattern A: Code-mapped pairs like "1.2: B", "1.4 - C", "1.A", "1A", "2-B", "Câu 3: D"
    const pairRegex = /(?:Câu\s*)?(\d+(?:\.\d+)?)\s*[\.\:\-\–\)\s]*\s*([A-H])\b/gi;
    const pairs = [];
    let m;
    while ((m = pairRegex.exec(text)) !== null) {
      pairs.push({ key: m[1], letter: m[2].toUpperCase() });
    }

    if (pairs.length >= Math.min(2, questions.length)) {
      const byCode = {};
      questions.forEach(function (q, idx) {
        byCode[String(q.code).trim()] = q;
        byCode[String(idx + 1)] = byCode[String(idx + 1)] || q;
      });

      pairs.forEach(function (p) {
        const target = byCode[p.key];
        if (target && (!onlyFillMissing || target.correctIndex === -1)) {
          const optIdx = p.letter.charCodeAt(0) - 65;
          if (optIdx >= 0 && optIdx < target.options.length) {
            target.correctIndex = optIdx;
            target.answerSource = 'answer_table';
            applied++;
          }
        }
      });
      if (applied > 0) return applied;
    }

    // Pattern B: Pure sequence of letters "B C A B E..." or "BCABE..."
    const tokens = text.toUpperCase().replace(/[^A-H]/g, '').split('');
    if (tokens.length > 0) {
      for (let i = 0; i < Math.min(tokens.length, questions.length); i++) {
        if (onlyFillMissing && questions[i].correctIndex !== -1) continue;
        const idx = tokens[i].charCodeAt(0) - 65;
        if (idx >= 0 && idx < questions[i].options.length) {
          questions[i].correctIndex = idx;
          questions[i].answerSource = 'answer_table';
          applied++;
        }
      }
    }

    return applied;
  }

  global.QuizParser = {
    parseQuizFile: parseQuizFile,
    parsePlainTextQuiz: parsePlainTextQuiz,
    applyBulkAnswerStringToQuestions: applyBulkAnswerStringToQuestions,
    escapeHtml: escapeHtml
  };
})(window);

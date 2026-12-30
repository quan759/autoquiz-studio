/* ==========================================================================
   AutoQuiz Studio — Interactive Application Controller
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_LIBRARY_KEY = 'autoquiz_studio_library_v1';
  const STORAGE_THEME_KEY = 'autoquiz_studio_theme';

  const ANSWER_SOURCE_LABELS = {
    highlight: 'Highlight màu',
    color_text: 'Chữ tô màu',
    explicit_key: 'Đáp án văn bản',
    star_marker: 'Ký hiệu *',
    underline: 'Gạch chân',
    bold: 'In đậm',
    answer_table: 'Bảng đáp án',
    manual: 'Đã chọn thủ công',
    json: 'File JSON',
    none: 'Chưa có đáp án'
  };

  /* ---------------- APPLICATION STATE ---------------- */
  const state = {
    currentView: 'home', // 'home' | 'setup' | 'quiz' | 'result'
    activeQuiz: null,    // { id, title, sourceType, isMixed, questions: [...] }
    editingQuestionIdx: -1,

    // Multi-Exam Mixer Builder State
    mixBuilder: {
      decks: [],           // [{ uid, title, sourceType, questions, customTake }]
      takeAll: false,
      targetCount: 15,
      strategy: 'balanced', // 'balanced' | 'random_pool' | 'custom'
      dedupe: true
    },
    activeMixContext: null, // Retained source pool so user can re-roll new 15/30-question sets anytime

    // Active Quiz Session
    session: {
      mode: 'practice',  // 'practice' | 'exam'
      durationSec: 0,
      elapsedSec: 0,
      remainingSec: 0,
      timerId: null,
      items: [],         // Prepared runtime questions (shuffled if configured)
      currentIndex: 0,
      submitted: false,
      resultFilter: 'all'
    }
  };

  /* ---------------- DOM HELPERS ---------------- */
  function $(id) {
    return document.getElementById(id);
  }

  function showToast(message) {
    const container = $('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    container.appendChild(el);
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(function () { el.remove(); }, 260);
    }, 3000);
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function switchView(viewName) {
    stopSessionTimer();
    state.currentView = viewName;
    const views = {
      home: $('viewHome'),
      setup: $('viewSetup'),
      quiz: $('viewQuiz'),
      result: $('viewResult')
    };
    Object.keys(views).forEach(function (k) {
      views[k].classList.toggle('active', k === viewName);
    });

    $('btnBackToSetup').classList.toggle('hidden', !(viewName === 'quiz' || viewName === 'result'));
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (viewName === 'home') {
      renderSavedLibrary();
      renderMixWorkspace();
    }
  }

  function activateHomeTab(target) {
    document.querySelectorAll('.input-tab').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-input-tab') === target);
    });
    $('tabPanelFile').classList.toggle('active', target === 'file');
    $('tabPanelMix').classList.toggle('active', target === 'mix');
    $('tabPanelPaste').classList.toggle('active', target === 'paste');
    if (target === 'mix') {
      renderMixWorkspace();
    }
  }

  /* ---------------- THEME ---------------- */
  function initTheme() {
    const saved = localStorage.getItem(STORAGE_THEME_KEY) || 'light';
    document.documentElement.setAttribute('data-theme', saved);
    $('btnThemeToggle').addEventListener('click', function () {
      const cur = document.documentElement.getAttribute('data-theme') || 'light';
      const next = cur === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem(STORAGE_THEME_KEY, next);
    });
  }

  /* ---------------- LOCAL LIBRARY (PERSISTENCE) ---------------- */
  function loadLibrary() {
    try {
      const raw = localStorage.getItem(STORAGE_LIBRARY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveQuizToLibrary(quiz) {
    if (!quiz || !quiz.questions || !quiz.questions.length) return;
    try {
      const list = loadLibrary();
      // Strip heavy base64 PDF canvas snapshots before storing in localStorage quota
      const lightweightQuestions = quiz.questions.map(function (q) {
        return {
          id: q.id,
          code: q.code,
          stemText: q.stemText,
          stemHtml: (q.stemHtml || '').replace(/<img[^>]+src="data:image[^"]+"[^>]*>/gi, ''),
          hasTable: q.hasTable,
          options: q.options,
          correctIndex: q.correctIndex,
          answerSource: q.answerSource,
          explanation: q.explanation || '',
          sourceDeckTitle: q.sourceDeckTitle || ''
        };
      });

      const entry = {
        id: quiz.id || ('quiz_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
        title: quiz.title,
        sourceType: quiz.sourceType || 'FILE',
        isMixed: Boolean(quiz.isMixed),
        updatedAt: Date.now(),
        lastScore: quiz.lastScore || null,
        questions: lightweightQuestions
      };
      quiz.id = entry.id;

      const existingIdx = list.findIndex(function (item) {
        return item.id === entry.id || item.title === entry.title;
      });
      if (existingIdx !== -1) {
        entry.id = list[existingIdx].id;
        quiz.id = entry.id;
        if (!entry.lastScore && list[existingIdx].lastScore) {
          entry.lastScore = list[existingIdx].lastScore;
        }
        list.splice(existingIdx, 1);
      }
      list.unshift(entry);
      localStorage.setItem(STORAGE_LIBRARY_KEY, JSON.stringify(list.slice(0, 15)));
    } catch (e) {
      // Ignore storage quota errors gracefully
    }
  }

  function renderSavedLibrary() {
    const list = loadLibrary();
    const section = $('savedLibrarySection');
    const grid = $('savedQuizzesGrid');
    if (!list.length) {
      section.classList.add('hidden');
      return;
    }
    section.classList.remove('hidden');
    grid.innerHTML = '';

    list.forEach(function (item) {
      const answeredCount = item.questions.filter(function (q) { return q.correctIndex >= 0; }).length;
      const dateStr = new Date(item.updatedAt).toLocaleDateString('vi-VN');
      const scoreBadge = item.lastScore !== null && item.lastScore !== undefined
        ? '<span class="badge badge-success">Điểm gần nhất: ' + item.lastScore + '/10</span>'
        : '';

      const card = document.createElement('div');
      card.className = 'library-card';
      card.innerHTML =
        '<div>' +
          '<div class="flex-between">' +
            '<span class="badge badge-primary">' + QuizParser.escapeHtml(item.sourceType) + '</span>' +
            scoreBadge +
          '</div>' +
          '<div class="library-card-title">' + QuizParser.escapeHtml(item.title) + '</div>' +
          '<div class="library-card-meta">' + item.questions.length + ' câu (' + answeredCount + ' câu có đáp án) • ' + dateStr + '</div>' +
        '</div>' +
        '<div class="library-card-actions">' +
          '<button class="btn btn-primary btn-sm btn-open-saved" type="button" style="flex:1">Mở đề</button>' +
          '<button class="btn btn-outline btn-sm btn-add-to-mix" type="button" title="Đưa đề này vào danh sách Mix nhiều đề">+ Mix</button>' +
          '<button class="btn btn-ghost btn-sm text-danger btn-del-saved" type="button" title="Xóa">✕</button>' +
        '</div>';

      card.querySelector('.btn-open-saved').addEventListener('click', function () {
        state.activeMixContext = null;
        loadQuizIntoSetup(JSON.parse(JSON.stringify(item)));
      });
      card.querySelector('.btn-add-to-mix').addEventListener('click', function () {
        addParsedDeckToMixer(JSON.parse(JSON.stringify(item)));
        activateHomeTab('mix');
        showToast('Đã thêm "' + item.title + '" vào danh sách Mix!');
      });
      card.querySelector('.btn-del-saved').addEventListener('click', function () {
        const filtered = loadLibrary().filter(function (x) { return x.id !== item.id; });
        localStorage.setItem(STORAGE_LIBRARY_KEY, JSON.stringify(filtered));
        renderSavedLibrary();
        renderMixSavedQuickBar();
      });

      grid.appendChild(card);
    });
  }

  /* ---------------- UPLOAD & PARSE HANDLERS ---------------- */
  function initUploadHandlers() {
    // Tab switching (File vs Mix vs Paste)
    document.querySelectorAll('.input-tab').forEach(function (tabBtn) {
      tabBtn.addEventListener('click', function () {
        activateHomeTab(tabBtn.getAttribute('data-input-tab'));
      });
    });

    const dropzone = $('dropzone');
    const fileInput = $('fileInput');

    dropzone.addEventListener('click', function () {
      fileInput.value = '';
      fileInput.click();
    });
    dropzone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });

    ['dragenter', 'dragover'].forEach(function (evt) {
      dropzone.addEventListener(evt, function (e) {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach(function (evt) {
      dropzone.addEventListener(evt, function (e) {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove('dragover');
      });
    });

    dropzone.addEventListener('drop', function (e) {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (!files || !files.length) return;
      if (files.length >= 2) {
        activateHomeTab('mix');
        handleMixFilesSelected(Array.from(files));
      } else {
        handleFileSelected(files[0]);
      }
    });

    fileInput.addEventListener('change', function () {
      if (!fileInput.files || !fileInput.files.length) return;
      if (fileInput.files.length >= 2) {
        activateHomeTab('mix');
        handleMixFilesSelected(Array.from(fileInput.files));
      } else {
        handleFileSelected(fileInput.files[0]);
      }
    });

    // Paste text parse
    $('btnParsePasted').addEventListener('click', function () {
      const raw = $('pasteTextarea').value.trim();
      const customTitle = $('pasteQuizTitle').value.trim() || 'Đề trắc nghiệm dán trực tiếp';
      if (!raw) {
        showToast('Vui lòng dán nội dung câu hỏi trắc nghiệm trước!');
        return;
      }
      try {
        const quiz = QuizParser.parsePlainTextQuiz(raw, customTitle, 'VĂN BẢN');
        quiz.id = 'quiz_' + Date.now();
        state.activeMixContext = null;
        saveQuizToLibrary(quiz);
        loadQuizIntoSetup(quiz);
        showToast('Đã tạo ' + quiz.questions.length + ' câu hỏi thành công!');
      } catch (err) {
        showToast(err.message || 'Không thể phân tích nội dung văn bản.');
      }
    });

    $('btnClearLibrary').addEventListener('click', function () {
      localStorage.removeItem(STORAGE_LIBRARY_KEY);
      renderSavedLibrary();
      renderMixSavedQuickBar();
      showToast('Đã xóa lịch sử đề đã lưu.');
    });

    initMixerControls();
  }

  async function handleFileSelected(file) {
    const progressBox = $('parseProgressBox');
    const progressBar = $('parseProgressBar');
    const progressPct = $('parseProgressPercent');
    const progressDetail = $('parseProgressDetail');
    const progressTitle = $('parseProgressTitle');

    progressBox.classList.remove('hidden');
    progressTitle.textContent = 'Đang xử lý: ' + file.name;
    progressBar.style.width = '5%';
    progressPct.textContent = '5%';
    progressDetail.textContent = 'Đang đọc dữ liệu...';

    try {
      const parsed = await QuizParser.parseQuizFile(file, function (pct, msg) {
        progressBar.style.width = pct + '%';
        progressPct.textContent = pct + '%';
        if (msg) progressDetail.textContent = msg;
      });

      parsed.id = 'quiz_' + Date.now();
      state.activeMixContext = null;
      saveQuizToLibrary(parsed);

      setTimeout(function () {
        progressBox.classList.add('hidden');
        loadQuizIntoSetup(parsed);
        const withAns = parsed.questions.filter(function (q) { return q.correctIndex >= 0; }).length;
        showToast('Trích xuất ' + parsed.questions.length + ' câu (' + withAns + ' câu đã tự nhận diện đáp án)!');
      }, 220);
    } catch (err) {
      progressBox.classList.add('hidden');
      alert(err.message || 'Có lỗi xảy ra khi đọc file này.');
    }
  }

  /* ---------------- MULTI-EXAM MIXER (MIX NHIỀU ĐỀ) ---------------- */
  function initMixerControls() {
    const mixDropzone = $('mixDropzone');
    const mixFileInput = $('mixFileInput');

    mixDropzone.addEventListener('click', function () {
      mixFileInput.value = '';
      mixFileInput.click();
    });
    mixDropzone.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        mixFileInput.click();
      }
    });

    ['dragenter', 'dragover'].forEach(function (evt) {
      mixDropzone.addEventListener(evt, function (e) {
        e.preventDefault();
        e.stopPropagation();
        mixDropzone.classList.add('dragover');
      });
    });
    ['dragleave', 'drop'].forEach(function (evt) {
      mixDropzone.addEventListener(evt, function (e) {
        e.preventDefault();
        e.stopPropagation();
        mixDropzone.classList.remove('dragover');
      });
    });

    mixDropzone.addEventListener('drop', function (e) {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length > 0) {
        handleMixFilesSelected(Array.from(files));
      }
    });

    mixFileInput.addEventListener('change', function () {
      if (mixFileInput.files && mixFileInput.files.length > 0) {
        handleMixFilesSelected(Array.from(mixFileInput.files));
      }
    });

    // Preset question count pills (10, 15, 20, 30, 40, 50, all)
    document.querySelectorAll('#mixPresetPills .pill').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const val = btn.getAttribute('data-mix-count');
        if (val === 'all') {
          state.mixBuilder.takeAll = true;
        } else {
          state.mixBuilder.takeAll = false;
          state.mixBuilder.targetCount = Math.max(1, Number(val) || 15);
          $('mixCustomCountInput').value = String(state.mixBuilder.targetCount);
        }
        if (state.mixBuilder.strategy === 'custom') {
          state.mixBuilder.strategy = 'balanced';
          $('mixStrategySelect').value = 'balanced';
        }
        syncMixCountControls();
        renderMixDecksList();
      });
    });

    $('mixCustomCountInput').addEventListener('input', function () {
      const num = Math.max(1, parseInt($('mixCustomCountInput').value, 10) || 1);
      state.mixBuilder.takeAll = false;
      state.mixBuilder.targetCount = num;
      if (state.mixBuilder.strategy === 'custom') {
        state.mixBuilder.strategy = 'balanced';
        $('mixStrategySelect').value = 'balanced';
      }
      syncMixCountControls();
      renderMixDecksList();
    });

    $('mixStrategySelect').addEventListener('change', function () {
      state.mixBuilder.strategy = $('mixStrategySelect').value;
      if (state.mixBuilder.strategy === 'custom') {
        // Seed customTake values from current balanced quotas so it starts sensible
        const quotas = previewCurrentDeckQuotas();
        state.mixBuilder.decks.forEach(function (d, idx) {
          d.customTake = quotas[idx] || Math.min(5, d.questions.length);
        });
      }
      syncMixCountControls();
      renderMixDecksList();
    });

    $('chkMixDedupe').addEventListener('change', function () {
      state.mixBuilder.dedupe = $('chkMixDedupe').checked;
      syncMixCountControls();
      renderMixDecksList();
    });

    $('btnClearMixDecks').addEventListener('click', function () {
      state.mixBuilder.decks = [];
      $('mixQuizTitleInput').value = '';
      renderMixWorkspace();
    });

    $('btnGenerateMixedQuiz').addEventListener('click', function () {
      if (!state.mixBuilder.decks.length) {
        showToast('Hãy thêm ít nhất 1 đề vào danh sách Mix!');
        return;
      }
      const customTitle = $('mixQuizTitleInput').value.trim();
      const ctx = {
        decks: JSON.parse(JSON.stringify(state.mixBuilder.decks)),
        takeAll: state.mixBuilder.takeAll,
        targetCount: state.mixBuilder.targetCount,
        strategy: state.mixBuilder.strategy,
        dedupe: state.mixBuilder.dedupe,
        baseTitle: customTitle
      };
      const mixedQuiz = buildMixedQuizFromContext(ctx);
      if (!mixedQuiz || !mixedQuiz.questions.length) {
        showToast('Không rút được câu hỏi nào từ cấu hình hiện tại.');
        return;
      }
      state.activeMixContext = ctx;
      saveQuizToLibrary(mixedQuiz);
      loadQuizIntoSetup(mixedQuiz);
      showToast('Đã tạo đề Mix gồm ' + mixedQuiz.questions.length + ' câu từ ' + ctx.decks.length + ' đề!');
    });
  }

  async function handleMixFilesSelected(filesArray) {
    if (!filesArray || !filesArray.length) return;
    const progressBox = $('mixParseProgressBox');
    const progressBar = $('mixParseProgressBar');
    const progressPct = $('mixParseProgressPercent');
    const progressDetail = $('mixParseProgressDetail');
    const progressTitle = $('mixParseProgressTitle');

    progressBox.classList.remove('hidden');
    let addedDecks = 0;
    const errors = [];

    for (let i = 0; i < filesArray.length; i++) {
      const f = filesArray[i];
      progressTitle.textContent = 'Đang đọc đề (' + (i + 1) + '/' + filesArray.length + '): ' + f.name;
      try {
        const parsed = await QuizParser.parseQuizFile(f, function (filePct, msg) {
          const overall = Math.round(((i + filePct / 100) / filesArray.length) * 100);
          progressBar.style.width = overall + '%';
          progressPct.textContent = overall + '%';
          if (msg) progressDetail.textContent = msg;
        });
        parsed.id = 'quiz_' + Date.now() + '_' + i;
        saveQuizToLibrary(parsed);
        addParsedDeckToMixer(parsed);
        addedDecks++;
      } catch (err) {
        errors.push(f.name + ': ' + (err.message || 'Lỗi đọc file'));
      }
    }

    progressBox.classList.add('hidden');
    renderSavedLibrary();
    renderMixWorkspace();

    if (addedDecks > 0) {
      showToast('Đã nạp ' + addedDecks + ' đề vào danh sách Mix!');
    }
    if (errors.length > 0) {
      alert('Một số file không thể đọc:\n- ' + errors.join('\n- '));
    }
  }

  function addParsedDeckToMixer(parsedQuiz) {
    if (!parsedQuiz || !parsedQuiz.questions || !parsedQuiz.questions.length) return;
    const uid = 'mixdeck_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    state.mixBuilder.decks.push({
      uid: uid,
      sourceId: parsedQuiz.id || uid,
      title: parsedQuiz.title || ('Đề ' + (state.mixBuilder.decks.length + 1)),
      sourceType: parsedQuiz.sourceType || 'FILE',
      questions: parsedQuiz.questions,
      customTake: Math.min(5, parsedQuiz.questions.length)
    });
  }

  function renderMixSavedQuickBar() {
    const list = loadLibrary();
    const bar = $('mixSavedQuickBar');
    const chips = $('mixSavedChips');
    const inMixTitles = {};
    state.mixBuilder.decks.forEach(function (d) { inMixTitles[d.title] = true; });

    const available = list.filter(function (item) {
      return !item.isMixed && !inMixTitles[item.title];
    });

    if (!available.length) {
      bar.classList.add('hidden');
      return;
    }

    bar.classList.remove('hidden');
    chips.innerHTML = '';
    available.slice(0, 8).forEach(function (item) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mix-saved-chip';
      btn.innerHTML = '+ ' + QuizParser.escapeHtml(item.title) + ' <span class="text-muted">(' + item.questions.length + ')</span>';
      btn.addEventListener('click', function () {
        addParsedDeckToMixer(JSON.parse(JSON.stringify(item)));
        renderMixWorkspace();
      });
      chips.appendChild(btn);
    });
  }

  function renderMixWorkspace() {
    renderMixSavedQuickBar();
    const decks = state.mixBuilder.decks;
    $('mixEmptyHint').classList.toggle('hidden', decks.length > 0);
    $('mixWorkspace').classList.toggle('hidden', decks.length === 0);
    if (!decks.length) return;

    syncMixCountControls();
    renderMixDecksList();
  }

  function getQuestionFingerprint(q) {
    const stemClean = String(q.stemHtml || q.stemText || '')
      .replace(/<[^>]+>/g, ' ')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
    const optsClean = (q.options || [])
      .map(function (o) { return String(o.text || '').toLowerCase().replace(/\s+/g, ' ').trim(); })
      .join('|');
    return stemClean + '||' + optsClean;
  }

  function buildDeduplicatedDeckPools(decks, dedupeEnabled) {
    if (!dedupeEnabled) {
      return decks.map(function (d) { return d.questions.slice(); });
    }
    // Group occurrences by fingerprint so shared questions get assigned fairly to smaller pools
    const seenMap = {}; // fp -> [ { deckIdx, q } ]
    const order = [];
    decks.forEach(function (d, dIdx) {
      const localSeen = {};
      d.questions.forEach(function (q) {
        const fp = getQuestionFingerprint(q);
        if (localSeen[fp]) return; // Dedupe within same deck too
        localSeen[fp] = true;
        if (!seenMap[fp]) {
          seenMap[fp] = [];
          order.push(fp);
        }
        seenMap[fp].push({ deckIdx: dIdx, q: q });
      });
    });

    const pools = decks.map(function () { return []; });
    // Assign unique questions first, then shared questions to whichever eligible deck currently has fewer items
    order.forEach(function (fp) {
      const candidates = seenMap[fp];
      if (candidates.length === 1) {
        pools[candidates[0].deckIdx].push(candidates[0].q);
      }
    });
    order.forEach(function (fp) {
      const candidates = seenMap[fp];
      if (candidates.length > 1) {
        candidates.sort(function (a, b) {
          return pools[a.deckIdx].length - pools[b.deckIdx].length;
        });
        pools[candidates[0].deckIdx].push(candidates[0].q);
      }
    });
    return pools;
  }

  function computeBalancedQuotas(capacities, targetTotal, randomizeRemainder) {
    const n = capacities.length;
    const totalAvail = capacities.reduce(function (a, b) { return a + b; }, 0);
    if (targetTotal >= totalAvail) {
      return capacities.slice();
    }

    const quotas = new Array(n).fill(0);
    let remaining = Math.max(0, targetTotal);
    let active = [];
    for (let i = 0; i < n; i++) {
      if (capacities[i] > 0) active.push(i);
    }

    while (remaining > 0 && active.length > 0) {
      const share = Math.floor(remaining / active.length);
      if (share === 0) {
        const order = randomizeRemainder ? shuffleArray(active) : active.slice();
        for (let k = 0; k < remaining && k < order.length; k++) {
          quotas[order[k]]++;
        }
        remaining = 0;
        break;
      }

      const constrained = active.filter(function (idx) {
        return (capacities[idx] - quotas[idx]) <= share;
      });

      if (constrained.length > 0) {
        constrained.forEach(function (idx) {
          const capLeft = capacities[idx] - quotas[idx];
          quotas[idx] += capLeft;
          remaining -= capLeft;
        });
        active = active.filter(function (idx) {
          return capacities[idx] > quotas[idx];
        });
      } else {
        active.forEach(function (idx) {
          quotas[idx] += share;
        });
        remaining -= share * active.length;
        if (remaining > 0) {
          const order = randomizeRemainder ? shuffleArray(active) : active.slice();
          for (let k = 0; k < remaining && k < order.length; k++) {
            quotas[order[k]]++;
          }
          remaining = 0;
        }
        break;
      }
    }

    return quotas;
  }

  function previewCurrentDeckQuotas() {
    const mb = state.mixBuilder;
    const pools = buildDeduplicatedDeckPools(mb.decks, mb.dedupe);
    const caps = pools.map(function (p) { return p.length; });
    const totalAvail = caps.reduce(function (a, b) { return a + b; }, 0);
    const desired = mb.takeAll ? totalAvail : Math.min(mb.targetCount, totalAvail);
    return computeBalancedQuotas(caps, desired, false);
  }

  function syncMixCountControls() {
    const mb = state.mixBuilder;
    const pools = buildDeduplicatedDeckPools(mb.decks, mb.dedupe);
    const totalUnique = pools.reduce(function (acc, p) { return acc + p.length; }, 0);

    $('mixDeckCount').textContent = String(mb.decks.length);
    $('mixTotalPoolCount').textContent = String(totalUnique);

    let effectiveTotal = 0;
    if (mb.strategy === 'custom') {
      effectiveTotal = mb.decks.reduce(function (acc, d, idx) {
        const cap = pools[idx] ? pools[idx].length : d.questions.length;
        return acc + Math.min(Math.max(0, Number(d.customTake) || 0), cap);
      }, 0);
      $('mixCustomCountInput').value = String(effectiveTotal);
    } else if (mb.takeAll) {
      effectiveTotal = totalUnique;
      $('mixCustomCountInput').value = String(totalUnique);
    } else {
      effectiveTotal = Math.min(mb.targetCount, totalUnique);
    }

    document.querySelectorAll('#mixPresetPills .pill').forEach(function (btn) {
      const val = btn.getAttribute('data-mix-count');
      if (mb.strategy === 'custom') {
        btn.classList.remove('active');
      } else if (val === 'all') {
        btn.classList.toggle('active', mb.takeAll);
      } else {
        btn.classList.toggle('active', !mb.takeAll && Number(val) === mb.targetCount);
      }
    });

    $('btnGenerateMixedLabel').textContent = 'Tạo đề Mix (' + effectiveTotal + ' câu)';
  }

  function renderMixDecksList() {
    const mb = state.mixBuilder;
    const listEl = $('mixDecksList');
    listEl.innerHTML = '';

    const pools = buildDeduplicatedDeckPools(mb.decks, mb.dedupe);
    const balancedQuotas = previewCurrentDeckQuotas();

    mb.decks.forEach(function (deck, idx) {
      const uniqueCap = pools[idx].length;
      const ansCount = deck.questions.filter(function (q) { return q.correctIndex >= 0; }).length;

      let quotaUi = '';
      if (mb.strategy === 'custom') {
        const clampedVal = Math.min(Math.max(0, Number(deck.customTake) || 0), uniqueCap);
        quotaUi =
          '<label class="text-sm text-muted">Lấy:</label>' +
          '<input type="number" class="input input-sm-num mix-per-deck-input" min="0" max="' + uniqueCap + '" value="' + clampedVal + '" />' +
          '<span class="text-sm text-muted">/ ' + uniqueCap + ' câu</span>';
      } else if (mb.strategy === 'balanced') {
        quotaUi = '<span class="badge badge-primary">→ Lấy ' + balancedQuotas[idx] + ' câu</span>';
      } else {
        quotaUi = '<span class="badge badge-subtle">Ngẫu nhiên chung</span>';
      }

      const row = document.createElement('div');
      row.className = 'mix-deck-row';
      row.innerHTML =
        '<div class="mix-deck-info">' +
          '<span class="badge badge-subtle">Đề ' + (idx + 1) + '</span>' +
          '<div>' +
            '<div class="mix-deck-title">' + QuizParser.escapeHtml(deck.title) + '</div>' +
            '<div class="mix-deck-sub">' + deck.questions.length + ' câu gốc' +
              (uniqueCap !== deck.questions.length ? ' (' + uniqueCap + ' câu không trùng)' : '') +
              ' • ' + ansCount + ' câu có đáp án</div>' +
          '</div>' +
        '</div>' +
        '<div class="mix-deck-controls">' +
          quotaUi +
          '<button type="button" class="btn btn-ghost btn-sm text-danger btn-remove-mix-deck" title="Bỏ đề này">✕</button>' +
        '</div>';

      const perInput = row.querySelector('.mix-per-deck-input');
      if (perInput) {
        perInput.addEventListener('input', function () {
          const v = Math.min(Math.max(0, parseInt(perInput.value, 10) || 0), uniqueCap);
          deck.customTake = v;
          syncMixCountControls();
        });
      }

      row.querySelector('.btn-remove-mix-deck').addEventListener('click', function () {
        mb.decks.splice(idx, 1);
        renderMixWorkspace();
      });

      listEl.appendChild(row);
    });
  }

  function buildMixedQuizFromContext(ctx, overrideCount) {
    const pools = buildDeduplicatedDeckPools(ctx.decks, ctx.dedupe);
    const caps = pools.map(function (p) { return p.length; });
    const totalAvail = caps.reduce(function (a, b) { return a + b; }, 0);
    if (totalAvail === 0) return null;

    let selected = [];

    if (typeof overrideCount === 'number' && overrideCount > 0) {
      ctx.takeAll = false;
      ctx.targetCount = overrideCount;
      if (ctx.strategy === 'custom') ctx.strategy = 'balanced';
    }

    if (ctx.strategy === 'custom') {
      ctx.decks.forEach(function (deck, idx) {
        const take = Math.min(Math.max(0, Number(deck.customTake) || 0), pools[idx].length);
        const picked = shuffleArray(pools[idx]).slice(0, take);
        picked.forEach(function (q) {
          selected.push(cloneQuestionWithSource(q, deck.title));
        });
      });
    } else if (ctx.strategy === 'random_pool') {
      const combined = [];
      ctx.decks.forEach(function (deck, idx) {
        pools[idx].forEach(function (q) {
          combined.push(cloneQuestionWithSource(q, deck.title));
        });
      });
      const desired = ctx.takeAll ? combined.length : Math.min(ctx.targetCount, combined.length);
      selected = shuffleArray(combined).slice(0, desired);
    } else {
      // 'balanced': Equal / fair quota from each exam!
      const desired = ctx.takeAll ? totalAvail : Math.min(ctx.targetCount, totalAvail);
      const quotas = computeBalancedQuotas(caps, desired, true);
      ctx.decks.forEach(function (deck, idx) {
        const picked = shuffleArray(pools[idx]).slice(0, quotas[idx]);
        picked.forEach(function (q) {
          selected.push(cloneQuestionWithSource(q, deck.title));
        });
      });
    }

    selected = shuffleArray(selected);

    const autoTitle = ctx.baseTitle ||
      ('Đề tổng hợp (' + ctx.decks.length + ' đề - ' + selected.length + ' câu)');

    return {
      id: 'quiz_mix_' + Date.now(),
      title: autoTitle,
      sourceType: 'MIX ' + ctx.decks.length + ' ĐỀ',
      isMixed: true,
      questions: selected
    };
  }

  function cloneQuestionWithSource(q, deckTitle) {
    const copy = JSON.parse(JSON.stringify(q));
    copy.id = 'qmix_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    copy.sourceDeckTitle = deckTitle;
    return copy;
  }

  /* ---------------- VIEW 2: SETUP & INSPECTOR ---------------- */
  function loadQuizIntoSetup(quiz) {
    state.activeQuiz = quiz;
    $('setupSourceBadge').textContent = quiz.sourceType || 'QUIZ';
    $('setupQuizTitleInput').value = quiz.title || 'Đề trắc nghiệm';
    refreshSetupInspector();
    switchView('setup');
  }

  function refreshSetupInspector() {
    const quiz = state.activeQuiz;
    if (!quiz) return;

    const total = quiz.questions.length;
    const withAnswer = quiz.questions.filter(function (q) { return q.correctIndex >= 0; }).length;
    const missing = total - withAnswer;
    const tableCount = quiz.questions.filter(function (q) { return q.hasTable; }).length;

    // Show or hide Mix Re-roll box
    const rerollBox = $('setupMixRerollBox');
    if (quiz.isMixed && state.activeMixContext && state.activeMixContext.decks.length > 0) {
      const pools = buildDeduplicatedDeckPools(state.activeMixContext.decks, state.activeMixContext.dedupe);
      const bankSize = pools.reduce(function (a, p) { return a + p.length; }, 0);
      rerollBox.classList.remove('hidden');
      $('setupMixPoolSummary').textContent =
        'Trích từ ' + state.activeMixContext.decks.length + ' đề gốc (Ngân hàng: ' + bankSize + ' câu)';
      $('setupMixCountInput').value = String(total);
      $('setupMixCountInput').max = String(bankSize);
    } else {
      rerollBox.classList.add('hidden');
    }

    // Count answer detection method breakdown
    const sourceCounts = {};
    quiz.questions.forEach(function (q) {
      if (q.correctIndex >= 0) {
        const k = q.answerSource || 'manual';
        sourceCounts[k] = (sourceCounts[k] || 0) + 1;
      }
    });
    const topMethod = Object.keys(sourceCounts).sort(function (a, b) { return sourceCounts[b] - sourceCounts[a]; })[0];

    let statsHtml =
      '<span class="badge badge-primary">Tổng số: ' + total + ' câu hỏi</span>' +
      '<span class="badge ' + (missing === 0 ? 'badge-success' : 'badge-warning') + '">Đã có đáp án: ' + withAnswer + '/' + total + ' câu</span>';
    if (tableCount > 0) {
      statsHtml += '<span class="badge badge-subtle">Bảng / Ma trận: ' + tableCount + ' câu</span>';
    }
    if (topMethod && ANSWER_SOURCE_LABELS[topMethod]) {
      statsHtml += '<span class="badge badge-subtle">Nguồn đáp án chính: ' + ANSWER_SOURCE_LABELS[topMethod] + '</span>';
    }
    $('setupStatsRow').innerHTML = statsHtml;

    $('missingAnswersWarning').classList.toggle('hidden', missing === 0);
    $('missingAnswersCount').textContent = String(missing);
    $('previewQuestionCount').textContent = String(total);

    renderPreviewQuestionsList();
  }

  function renderPreviewQuestionsList() {
    const quiz = state.activeQuiz;
    if (!quiz) return;

    const showAns = $('chkShowAnswersInPreview').checked;
    const filter = $('previewFilterSelect').value;
    const container = $('previewQuestionsList');
    container.innerHTML = '';

    quiz.questions.forEach(function (q, qIdx) {
      if (filter === 'missing' && q.correctIndex >= 0) return;
      if (filter === 'has_table' && !q.hasTable) return;

      const item = document.createElement('div');
      item.className = 'preview-q-item';

      const srcLabel = q.correctIndex >= 0
        ? '<span class="badge badge-success">Đáp án: ' + String.fromCharCode(65 + q.correctIndex) + ' (' + (ANSWER_SOURCE_LABELS[q.answerSource] || 'Đã có') + ')</span>'
        : '<span class="badge badge-warning">Chưa chọn đáp án</span>';

      const deckBadge = q.sourceDeckTitle
        ? '<span class="badge badge-subtle">Đề gốc: ' + QuizParser.escapeHtml(q.sourceDeckTitle) + '</span>'
        : '';

      let optsHtml = '<div class="preview-opts-grid">';
      q.options.forEach(function (opt, oIdx) {
        const letter = String.fromCharCode(65 + oIdx);
        const isCorr = showAns && q.correctIndex === oIdx;
        optsHtml +=
          '<div class="preview-opt' + (isCorr ? ' is-correct' : '') + '" data-qidx="' + qIdx + '" data-oidx="' + oIdx + '" title="Nhấn để đặt ' + letter + ' làm đáp án đúng">' +
            '<span class="preview-opt-letter">' + letter + '.</span>' +
            '<span>' + QuizParser.escapeHtml(opt.text) + '</span>' +
          '</div>';
      });
      optsHtml += '</div>';

      item.innerHTML =
        '<div class="preview-q-head">' +
          '<div class="preview-q-badges">' +
            '<span class="badge badge-primary">Câu ' + (qIdx + 1) + (q.code && String(q.code) !== String(qIdx + 1) ? ' (Mã ' + QuizParser.escapeHtml(q.code) + ')' : '') + '</span>' +
            deckBadge +
            srcLabel +
          '</div>' +
          '<div class="preview-q-actions">' +
            '<button class="btn btn-ghost btn-sm btn-edit-q" type="button">Sửa</button>' +
            '<button class="btn btn-ghost btn-sm text-danger btn-del-q" type="button">Xóa</button>' +
          '</div>' +
        '</div>' +
        '<div class="question-stem" style="font-size:0.94rem;margin-bottom:8px;">' + q.stemHtml + '</div>' +
        optsHtml +
        (showAns && q.explanation ? '<div class="text-sm text-muted" style="margin-top:8px;"><strong>Giải thích:</strong> ' + QuizParser.escapeHtml(q.explanation) + '</div>' : '');

      // Click option to set correct answer directly
      item.querySelectorAll('.preview-opt').forEach(function (optEl) {
        optEl.addEventListener('click', function () {
          const oi = Number(optEl.getAttribute('data-oidx'));
          q.correctIndex = oi;
          q.answerSource = 'manual';
          saveQuizToLibrary(quiz);
          refreshSetupInspector();
          showToast('Đã đặt đáp án Câu ' + (qIdx + 1) + ' là ' + String.fromCharCode(65 + oi));
        });
      });

      item.querySelector('.btn-edit-q').addEventListener('click', function () {
        openQuestionEditorModal(qIdx);
      });

      item.querySelector('.btn-del-q').addEventListener('click', function () {
        if (quiz.questions.length <= 1) {
          showToast('Đề cần có ít nhất 1 câu hỏi.');
          return;
        }
        quiz.questions.splice(qIdx, 1);
        saveQuizToLibrary(quiz);
        refreshSetupInspector();
      });

      container.appendChild(item);
    });

    if (!container.children.length) {
      container.innerHTML = '<p class="text-muted text-sm" style="text-align:center;padding:24px;">Không có câu hỏi nào khớp bộ lọc hiện tại.</p>';
    }
  }

  function initSetupControls() {
    $('setupQuizTitleInput').addEventListener('change', function () {
      if (state.activeQuiz) {
        state.activeQuiz.title = $('setupQuizTitleInput').value.trim() || 'Đề trắc nghiệm';
        saveQuizToLibrary(state.activeQuiz);
      }
    });

    // Re-roll new random subset from activeMixContext right in Setup
    $('btnRerollMixedQuiz').addEventListener('click', function () {
      if (!state.activeMixContext) return;
      const newCount = Math.max(1, parseInt($('setupMixCountInput').value, 10) || 15);
      const rerolled = buildMixedQuizFromContext(state.activeMixContext, newCount);
      if (!rerolled) return;
      rerolled.id = state.activeQuiz ? state.activeQuiz.id : rerolled.id;
      state.activeQuiz = rerolled;
      $('setupQuizTitleInput').value = rerolled.title;
      saveQuizToLibrary(rerolled);
      refreshSetupInspector();
      showToast('Đã bốc ngẫu nhiên bộ mới gồm ' + rerolled.questions.length + ' câu!');
    });

    // Mode radio cards
    document.querySelectorAll('input[name="quizMode"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        const mode = document.querySelector('input[name="quizMode"]:checked').value;
        $('modeCardPractice').classList.toggle('active', mode === 'practice');
        $('modeCardExam').classList.toggle('active', mode === 'exam');
        $('examTimeGroup').classList.toggle('hidden', mode !== 'exam');
      });
    });

    $('chkShowAnswersInPreview').addEventListener('change', renderPreviewQuestionsList);
    $('previewFilterSelect').addEventListener('change', renderPreviewQuestionsList);

    // Export JSON
    $('btnExportJson').addEventListener('click', function () {
      if (!state.activeQuiz) return;
      const exportObj = {
        title: state.activeQuiz.title,
        exportedAt: new Date().toISOString(),
        questions: state.activeQuiz.questions.map(function (q) {
          return {
            code: q.code,
            stemText: q.stemText,
            stemHtml: q.stemHtml,
            hasTable: q.hasTable,
            options: q.options,
            correctIndex: q.correctIndex,
            explanation: q.explanation || '',
            sourceDeckTitle: q.sourceDeckTitle || ''
          };
        })
      };
      const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (state.activeQuiz.title || 'autoquiz').replace(/[^\w\u00C0-\u1EF9\- ]+/g, '').trim().replace(/\s+/g, '-') + '.json';
      a.click();
    });

    // Bulk Answer Modal
    $('btnOpenBulkAnswerModal').addEventListener('click', function () {
      $('bulkAnswerTextarea').value = '';
      $('modalBulkAnswers').classList.remove('hidden');
    });

    $('btnApplyBulkAnswers').addEventListener('click', function () {
      if (!state.activeQuiz) return;
      const raw = $('bulkAnswerTextarea').value.trim();
      const count = QuizParser.applyBulkAnswerStringToQuestions(state.activeQuiz.questions, raw, false);
      $('modalBulkAnswers').classList.add('hidden');
      if (count > 0) {
        saveQuizToLibrary(state.activeQuiz);
        refreshSetupInspector();
        showToast('Đã cập nhật đáp án cho ' + count + ' câu hỏi!');
      } else {
        showToast('Không nhận diện được chuỗi đáp án hợp lệ.');
      }
    });

    // Add / Edit Question Modal
    $('btnAddQuestion').addEventListener('click', function () {
      openQuestionEditorModal(-1);
    });

    $('btnAddEditOption').addEventListener('click', function () {
      appendEditOptionRow('', false);
    });

    $('btnSaveEditedQuestion').addEventListener('click', saveEditedQuestionFromModal);

    // Close modals
    document.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-close-modal');
        $(id).classList.add('hidden');
      });
    });

    // Start Quiz
    $('btnStartQuiz').addEventListener('click', function () {
      if (!state.activeQuiz || !state.activeQuiz.questions.length) return;
      startQuizSession(state.activeQuiz.questions);
    });
  }

  /* ---------------- QUESTION EDITOR MODAL ---------------- */
  function openQuestionEditorModal(qIdx) {
    state.editingQuestionIdx = qIdx;
    const listEl = $('editOptionsList');
    listEl.innerHTML = '';

    if (qIdx === -1) {
      $('editModalTitle').textContent = 'Thêm câu hỏi mới';
      $('editQCode').value = String((state.activeQuiz ? state.activeQuiz.questions.length : 0) + 1);
      $('editQTableStatus').textContent = 'Không có bảng đính kèm';
      $('editQText').value = '';
      $('editQExplanation').value = '';
      for (let i = 0; i < 4; i++) {
        appendEditOptionRow('', i === 0);
      }
    } else {
      const q = state.activeQuiz.questions[qIdx];
      $('editModalTitle').textContent = 'Chỉnh sửa Câu ' + (qIdx + 1);
      $('editQCode').value = q.code || String(qIdx + 1);
      $('editQTableStatus').textContent = q.hasTable ? 'Đang giữ nguyên bảng dữ liệu / ma trận gốc' : 'Không có bảng đính kèm';
      $('editQText').value = q.stemText || '';
      $('editQExplanation').value = q.explanation || '';
      q.options.forEach(function (opt, oIdx) {
        appendEditOptionRow(opt.text, q.correctIndex === oIdx);
      });
    }

    $('modalEditQuestion').classList.remove('hidden');
  }

  function appendEditOptionRow(text, isChecked) {
    const listEl = $('editOptionsList');
    const idx = listEl.children.length;
    const letter = String.fromCharCode(65 + idx);

    const row = document.createElement('div');
    row.className = 'edit-opt-row';
    row.innerHTML =
      '<input type="radio" name="editCorrectOpt" ' + (isChecked ? 'checked' : '') + ' title="Đặt làm đáp án đúng" />' +
      '<strong style="min-width:20px">' + letter + '.</strong>' +
      '<input type="text" class="input edit-opt-input" value="' + QuizParser.escapeHtml(text) + '" placeholder="Nội dung phương án ' + letter + '" />' +
      '<button class="btn-icon btn-remove-opt" type="button" style="width:34px;height:34px" title="Xóa phương án">&times;</button>';

    row.querySelector('.btn-remove-opt').addEventListener('click', function () {
      if (listEl.children.length <= 2) {
        showToast('Cần tối thiểu 2 phương án trả lời.');
        return;
      }
      row.remove();
      Array.from(listEl.children).forEach(function (child, i) {
        child.querySelector('strong').textContent = String.fromCharCode(65 + i) + '.';
      });
    });

    listEl.appendChild(row);
  }

  function saveEditedQuestionFromModal() {
    const quiz = state.activeQuiz;
    if (!quiz) return;

    const code = $('editQCode').value.trim() || String(quiz.questions.length + 1);
    const stemText = $('editQText').value.trim();
    const explanation = $('editQExplanation').value.trim();

    const optRows = Array.from($('editOptionsList').children);
    const options = [];
    let correctIndex = -1;

    optRows.forEach(function (r) {
      const val = r.querySelector('.edit-opt-input').value.trim();
      const checked = r.querySelector('input[type="radio"]').checked;
      if (val) {
        if (checked) correctIndex = options.length;
        options.push({ text: val });
      }
    });

    if (options.length < 2) {
      showToast('Vui lòng nhập ít nhất 2 phương án trả lời.');
      return;
    }

    if (state.editingQuestionIdx === -1) {
      quiz.questions.push({
        id: 'q_manual_' + Date.now(),
        code: code,
        stemText: stemText,
        stemHtml: '<p>' + QuizParser.escapeHtml(stemText) + '</p>',
        hasTable: false,
        options: options,
        correctIndex: correctIndex,
        answerSource: correctIndex >= 0 ? 'manual' : 'none',
        explanation: explanation
      });
    } else {
      const target = quiz.questions[state.editingQuestionIdx];
      const preservedTables = (target.stemHtml.match(/<div class="table-scroll-wrap">[\s\S]*?<\/div>|<img[^>]*>/gi) || []).join('');
      target.code = code;
      target.stemText = stemText;
      if (preservedTables) {
        target.stemHtml = '<p>' + QuizParser.escapeHtml(stemText) + '</p>' + preservedTables;
      } else {
        target.stemHtml = '<p>' + QuizParser.escapeHtml(stemText) + '</p>';
      }
      target.options = options;
      target.correctIndex = correctIndex;
      if (correctIndex >= 0 && target.answerSource === 'none') {
        target.answerSource = 'manual';
      }
      target.explanation = explanation;
    }

    $('modalEditQuestion').classList.add('hidden');
    saveQuizToLibrary(quiz);
    refreshSetupInspector();
    showToast('Đã lưu câu hỏi!');
  }

  /* ---------------- VIEW 3: QUIZ PLAYER ENGINE ---------------- */
  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function isPinnedTailOption(text) {
    return /^(?:Các\s+phương\s+án\s+khác\s+đều|Tất\s+cả\s+(?:các\s+)?(?:phương\s+án|đáp\s+án)|Cả\s+A,\s*B|None\s+of\s+the\s+above|All\s+of\s+the\s+above)/i.test(String(text || '').trim());
  }

  function startQuizSession(sourceQuestionsSubset) {
    const mode = document.querySelector('input[name="quizMode"]:checked').value;
    const shuffleQ = $('chkShuffleQuestions').checked;
    const shuffleOpt = $('chkShuffleOptions').checked;
    const durationMin = mode === 'exam' ? Number($('examDurationSelect').value || 0) : 0;

    let workingList = sourceQuestionsSubset.map(function (q) {
      let indexedOpts = q.options.map(function (o, idx) {
        return { text: o.text, isCorrect: idx === q.correctIndex };
      });

      if (shuffleOpt && indexedOpts.length >= 2) {
        const last = indexedOpts[indexedOpts.length - 1];
        if (isPinnedTailOption(last.text)) {
          const head = shuffleArray(indexedOpts.slice(0, -1));
          indexedOpts = head.concat([last]);
        } else {
          indexedOpts = shuffleArray(indexedOpts);
        }
      }

      const newCorrectIdx = indexedOpts.findIndex(function (o) { return o.isCorrect; });

      return {
        sourceId: q.id,
        code: q.code,
        sourceDeckTitle: q.sourceDeckTitle || '',
        stemHtml: q.stemHtml,
        options: indexedOpts.map(function (o) { return o.text; }),
        correctIndex: newCorrectIdx,
        explanation: q.explanation || '',
        pdfStemSnapshots: q.pdfStemSnapshots || [],
        selectedIndex: -1,
        flagged: false,
        showingSnapshot: false
      };
    });

    if (shuffleQ) {
      workingList = shuffleArray(workingList);
    }

    state.session = {
      mode: mode,
      durationSec: durationMin * 60,
      elapsedSec: 0,
      remainingSec: durationMin * 60,
      timerId: null,
      items: workingList,
      currentIndex: 0,
      submitted: false,
      resultFilter: 'all'
    };

    switchView('quiz');
    startSessionTimer();
    renderActiveQuestion();
    renderPaletteSidebar();
  }

  function startSessionTimer() {
    stopSessionTimer();
    updateTimerDisplay();
    state.session.timerId = setInterval(function () {
      state.session.elapsedSec++;
      if (state.session.durationSec > 0) {
        state.session.remainingSec = Math.max(0, state.session.durationSec - state.session.elapsedSec);
        updateTimerDisplay();
        if (state.session.remainingSec <= 0) {
          stopSessionTimer();
          showToast('Hết thời gian làm bài! Hệ thống tự động nộp bài.');
          submitQuizSession();
        }
      } else {
        updateTimerDisplay();
      }
    }, 1000);
  }

  function stopSessionTimer() {
    if (state.session && state.session.timerId) {
      clearInterval(state.session.timerId);
      state.session.timerId = null;
    }
  }

  function updateTimerDisplay() {
    const s = state.session;
    const box = $('quizTimerBox');
    if (s.durationSec > 0) {
      $('quizTimerLabel').textContent = 'Còn lại';
      $('quizTimerValue').textContent = formatTime(s.remainingSec);
      box.classList.toggle('low-time', s.remainingSec <= 60);
    } else {
      $('quizTimerLabel').textContent = 'Thời gian';
      $('quizTimerValue').textContent = formatTime(s.elapsedSec);
      box.classList.remove('low-time');
    }
  }

  function renderActiveQuestion() {
    const s = state.session;
    const item = s.items[s.currentIndex];
    if (!item) return;

    $('quizQuestionCounter').textContent = 'Câu ' + (s.currentIndex + 1) + ' / ' + s.items.length;
    const showCode = item.code && String(item.code) !== String(s.currentIndex + 1);
    $('quizOriginalCode').classList.toggle('hidden', !showCode);
    if (showCode) {
      $('quizOriginalCode').textContent = 'Mã câu: ' + item.code;
    }

    const deckBadge = $('quizSourceDeckBadge');
    if (deckBadge) {
      deckBadge.classList.toggle('hidden', !item.sourceDeckTitle);
      if (item.sourceDeckTitle) {
        deckBadge.textContent = 'Đề: ' + item.sourceDeckTitle;
      }
    }

    // PDF Stem Snapshot Toggle
    const hasSnaps = item.pdfStemSnapshots && item.pdfStemSnapshots.length > 0;
    $('btnViewPdfCrop').classList.toggle('hidden', !hasSnaps);
    const snapBox = $('quizPdfSnapshotBox');
    if (hasSnaps && item.showingSnapshot) {
      snapBox.classList.remove('hidden');
      $('quizPdfSnapshotImgs').innerHTML = item.pdfStemSnapshots.map(function (src) {
        return '<img src="' + src + '" alt="Ảnh chụp gốc đề PDF" />';
      }).join('');
    } else {
      snapBox.classList.add('hidden');
    }

    // Flag state
    const flagBtn = $('btnFlagQuestion');
    flagBtn.classList.toggle('is-flagged', item.flagged);
    flagBtn.querySelector('span').textContent = item.flagged ? 'Đã đánh dấu' : 'Đánh dấu';

    // Render Stem
    $('quizQuestionStem').innerHTML = item.stemHtml;

    // Render Options
    const optContainer = $('quizOptionsContainer');
    optContainer.innerHTML = '';
    const isPracticeAnswered = s.mode === 'practice' && item.selectedIndex !== -1;

    item.options.forEach(function (optText, oIdx) {
      const letter = String.fromCharCode(65 + oIdx);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'option-card';

      if (isPracticeAnswered) {
        btn.classList.add('locked');
        if (item.correctIndex >= 0) {
          if (oIdx === item.correctIndex) btn.classList.add('correct');
          else if (oIdx === item.selectedIndex) btn.classList.add('wrong');
        } else if (oIdx === item.selectedIndex) {
          btn.classList.add('selected');
        }
      } else if (item.selectedIndex === oIdx) {
        btn.classList.add('selected');
      }

      btn.innerHTML =
        '<span class="option-letter">' + letter + '</span>' +
        '<span class="option-text">' + QuizParser.escapeHtml(optText) + '</span>';

      btn.addEventListener('click', function () {
        handleSelectOption(oIdx);
      });

      optContainer.appendChild(btn);
    });

    // Render Instant Feedback in Practice Mode
    const fb = $('quizFeedbackBox');
    if (isPracticeAnswered) {
      fb.classList.remove('hidden', 'is-correct', 'is-wrong');
      if (item.correctIndex === -1) {
        fb.innerHTML = '<strong>Đã ghi nhận lựa chọn ' + String.fromCharCode(65 + item.selectedIndex) + '.</strong> (Câu hỏi này chưa được cài sẵn đáp án đúng).';
      } else if (item.selectedIndex === item.correctIndex) {
        fb.classList.add('is-correct');
        fb.innerHTML = '<strong>Chính xác!</strong> Đáp án đúng là <strong>' + String.fromCharCode(65 + item.correctIndex) + '</strong>.' +
          (item.explanation ? '<div style="margin-top:6px">' + QuizParser.escapeHtml(item.explanation) + '</div>' : '');
      } else {
        fb.classList.add('is-wrong');
        fb.innerHTML = '<strong>Chưa chính xác!</strong> Bạn chọn ' + String.fromCharCode(65 + item.selectedIndex) +
          ', đáp án đúng phải là <strong>' + String.fromCharCode(65 + item.correctIndex) + '</strong>.' +
          (item.explanation ? '<div style="margin-top:6px">' + QuizParser.escapeHtml(item.explanation) + '</div>' : '');
      }
    } else {
      fb.classList.add('hidden');
    }

    // Prev / Next button state
    $('btnPrevQuestion').disabled = s.currentIndex === 0;
    const nextBtn = $('btnNextQuestion');
    if (s.currentIndex === s.items.length - 1) {
      nextBtn.querySelector('span').textContent = 'Nộp bài';
    } else {
      nextBtn.querySelector('span').textContent = 'Câu tiếp';
    }

    updatePaletteHighlights();
  }

  function handleSelectOption(optionIdx) {
    const s = state.session;
    const item = s.items[s.currentIndex];
    if (!item) return;

    if (s.mode === 'practice' && item.selectedIndex !== -1 && item.correctIndex >= 0) {
      return;
    }

    item.selectedIndex = optionIdx;
    renderActiveQuestion();
  }

  function renderPaletteSidebar() {
    const s = state.session;
    const grid = $('quizPaletteGrid');
    grid.innerHTML = '';

    s.items.forEach(function (_, idx) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-btn';
      btn.textContent = String(idx + 1);
      btn.addEventListener('click', function () {
        s.currentIndex = idx;
        renderActiveQuestion();
      });
      grid.appendChild(btn);
    });

    updatePaletteHighlights();
  }

  function updatePaletteHighlights() {
    const s = state.session;
    const total = s.items.length;
    let answered = 0;
    let correctSoFar = 0;
    let gradedSoFar = 0;

    const buttons = $('quizPaletteGrid').children;
    s.items.forEach(function (it, idx) {
      if (it.selectedIndex !== -1) {
        answered++;
        if (s.mode === 'practice' && it.correctIndex >= 0) {
          gradedSoFar++;
          if (it.selectedIndex === it.correctIndex) correctSoFar++;
        }
      }
      const btn = buttons[idx];
      if (!btn) return;
      btn.className = 'palette-btn';
      if (idx === s.currentIndex) btn.classList.add('is-current');
      if (it.flagged) btn.classList.add('is-flagged');

      if (it.selectedIndex !== -1) {
        if (s.mode === 'practice' && it.correctIndex >= 0) {
          btn.classList.add(it.selectedIndex === it.correctIndex ? 'is-correct' : 'is-wrong');
        } else {
          btn.classList.add('is-answered');
        }
      }
    });

    $('quizAnsweredCount').textContent = answered + '/' + total;
    $('quizProgressBar').style.width = (total > 0 ? Math.round((answered / total) * 100) : 0) + '%';

    if (s.mode === 'practice' && gradedSoFar > 0) {
      $('quizLiveAccuracy').textContent = 'Đúng ' + correctSoFar + '/' + gradedSoFar;
    } else {
      $('quizLiveAccuracy').textContent = '';
    }
  }

  function initQuizPlayerControls() {
    $('btnPrevQuestion').addEventListener('click', function () {
      if (state.session.currentIndex > 0) {
        state.session.currentIndex--;
        renderActiveQuestion();
      }
    });

    $('btnNextQuestion').addEventListener('click', function () {
      const s = state.session;
      if (s.currentIndex < s.items.length - 1) {
        s.currentIndex++;
        renderActiveQuestion();
      } else {
        confirmAndSubmitQuiz();
      }
    });

    $('btnFlagQuestion').addEventListener('click', function () {
      const item = state.session.items[state.session.currentIndex];
      if (!item) return;
      item.flagged = !item.flagged;
      renderActiveQuestion();
    });

    $('btnViewPdfCrop').addEventListener('click', function () {
      const item = state.session.items[state.session.currentIndex];
      if (!item) return;
      item.showingSnapshot = !item.showingSnapshot;
      renderActiveQuestion();
    });

    $('btnSubmitQuiz').addEventListener('click', confirmAndSubmitQuiz);

    // Keyboard shortcuts inside active quiz view
    document.addEventListener('keydown', function (e) {
      if (state.currentView !== 'quiz') return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const key = e.key.toUpperCase();
      const item = state.session.items[state.session.currentIndex];
      if (!item) return;

      if (key >= 'A' && key <= 'H') {
        const idx = key.charCodeAt(0) - 65;
        if (idx < item.options.length) {
          e.preventDefault();
          handleSelectOption(idx);
        }
      } else if (key >= '1' && key <= '8') {
        const idx = Number(key) - 1;
        if (idx < item.options.length) {
          e.preventDefault();
          handleSelectOption(idx);
        }
      } else if (e.key === 'ArrowRight') {
        if (state.session.currentIndex < state.session.items.length - 1) {
          e.preventDefault();
          state.session.currentIndex++;
          renderActiveQuestion();
        }
      } else if (e.key === 'ArrowLeft') {
        if (state.session.currentIndex > 0) {
          e.preventDefault();
          state.session.currentIndex--;
          renderActiveQuestion();
        }
      } else if (key === 'F') {
        e.preventDefault();
        item.flagged = !item.flagged;
        renderActiveQuestion();
      }
    });
  }

  function confirmAndSubmitQuiz() {
    const s = state.session;
    const unanswered = s.items.filter(function (it) { return it.selectedIndex === -1; }).length;
    if (unanswered > 0 && s.mode === 'exam') {
      const ok = confirm('Bạn còn ' + unanswered + ' câu chưa chọn đáp án. Bạn có chắc muốn nộp bài ngay không?');
      if (!ok) return;
    }
    submitQuizSession();
  }

  /* ---------------- VIEW 4: RESULTS & REVIEW ---------------- */
  function submitQuizSession() {
    stopSessionTimer();
    const s = state.session;
    s.submitted = true;

    let correct = 0;
    let wrong = 0;
    let skipped = 0;
    let gradableTotal = 0;

    s.items.forEach(function (it) {
      if (it.correctIndex >= 0) gradableTotal++;
      if (it.selectedIndex === -1) {
        skipped++;
      } else if (it.correctIndex >= 0) {
        if (it.selectedIndex === it.correctIndex) correct++;
        else wrong++;
      }
    });

    const denom = gradableTotal > 0 ? gradableTotal : s.items.length;
    const score10 = denom > 0 ? ((correct / denom) * 10) : 0;
    const scoreStr = score10.toFixed(2).replace(/\.00$/, '.0');

    // Save last score to library
    if (state.activeQuiz && s.items.length === state.activeQuiz.questions.length) {
      state.activeQuiz.lastScore = scoreStr;
      saveQuizToLibrary(state.activeQuiz);
    }

    $('resultScore10').textContent = scoreStr;
    $('resultQuizTitle').textContent = (state.activeQuiz && state.activeQuiz.title) || 'Kết quả bài làm';
    $('resCorrectCount').textContent = String(correct);
    $('resWrongCount').textContent = String(wrong);
    $('resSkippedCount').textContent = String(skipped);
    $('resTimeSpent').textContent = formatTime(s.elapsedSec);

    // Grade label
    const gradeBadge = $('resultBadgeGrade');
    if (gradableTotal === 0) {
      gradeBadge.textContent = 'Đề chưa cài đáp án';
    } else if (score10 >= 8.5) {
      gradeBadge.textContent = 'Xuất sắc (' + Math.round((correct / denom) * 100) + '%)';
    } else if (score10 >= 7.0) {
      gradeBadge.textContent = 'Khá - Tốt (' + Math.round((correct / denom) * 100) + '%)';
    } else if (score10 >= 5.0) {
      gradeBadge.textContent = 'Đạt yêu cầu (' + Math.round((correct / denom) * 100) + '%)';
    } else {
      gradeBadge.textContent = 'Cần ôn tập thêm (' + Math.round((correct / denom) * 100) + '%)';
    }

    // Animate SVG progress ring (circumference = 2 * pi * 52 ≈ 326.7)
    const circumference = 326.7;
    const ratio = denom > 0 ? (correct / denom) : 0;
    setTimeout(function () {
      $('resultRingCircle').style.strokeDashoffset = String(circumference * (1 - ratio));
    }, 60);

    // Retry wrong button
    const wrongOrSkippedCount = s.items.filter(function (it) {
      return it.correctIndex >= 0 && it.selectedIndex !== it.correctIndex;
    }).length;
    const retryWrongBtn = $('btnRetryWrongOnly');
    retryWrongBtn.classList.toggle('hidden', wrongOrSkippedCount === 0);
    $('retryWrongBtnCount').textContent = String(wrongOrSkippedCount);

    // Re-roll new mixed set button on Result view
    const canRerollMix = Boolean(state.activeQuiz && state.activeQuiz.isMixed && state.activeMixContext);
    $('btnRerollFromResult').classList.toggle('hidden', !canRerollMix);

    s.resultFilter = 'all';
    document.querySelectorAll('#resultFilterPills .pill').forEach(function (p) {
      p.classList.toggle('active', p.getAttribute('data-res-filter') === 'all');
    });

    renderResultReviewList();
    switchView('result');
  }

  function renderResultReviewList() {
    const s = state.session;
    const filter = s.resultFilter;
    const list = $('resultReviewList');
    list.innerHTML = '';

    s.items.forEach(function (it, idx) {
      const isSkipped = it.selectedIndex === -1;
      const isCorrect = !isSkipped && it.correctIndex >= 0 && it.selectedIndex === it.correctIndex;
      const isWrong = !isSkipped && it.correctIndex >= 0 && it.selectedIndex !== it.correctIndex;

      if (filter === 'wrong' && !isWrong) return;
      if (filter === 'correct' && !isCorrect) return;
      if (filter === 'skipped' && !isSkipped) return;

      let statusBadge = '';
      if (isCorrect) statusBadge = '<span class="badge badge-success">Đúng</span>';
      else if (isWrong) statusBadge = '<span class="badge" style="background:var(--danger-soft);color:var(--danger);border:1px solid var(--danger-border)">Sai</span>';
      else statusBadge = '<span class="badge badge-warning">Chưa chọn</span>';

      const deckBadge = it.sourceDeckTitle
        ? '<span class="badge badge-subtle">Đề: ' + QuizParser.escapeHtml(it.sourceDeckTitle) + '</span>'
        : '';

      let optsHtml = '';
      it.options.forEach(function (optText, oIdx) {
        const letter = String.fromCharCode(65 + oIdx);
        let cls = 'review-opt';
        let tag = '';
        if (oIdx === it.correctIndex) {
          cls += ' is-correct';
          tag = ' <span class="text-sm" style="margin-left:auto;color:var(--success)">✓ Đáp án đúng</span>';
        } else if (oIdx === it.selectedIndex && it.selectedIndex !== it.correctIndex) {
          cls += ' is-user-wrong';
          tag = ' <span class="text-sm" style="margin-left:auto;color:var(--danger)">✕ Bạn chọn</span>';
        }
        optsHtml +=
          '<div class="' + cls + '">' +
            '<strong>' + letter + '.</strong>' +
            '<span>' + QuizParser.escapeHtml(optText) + '</span>' +
            tag +
          '</div>';
      });

      const card = document.createElement('div');
      card.className = 'review-card';
      card.innerHTML =
        '<div class="flex-between" style="margin-bottom:10px;">' +
          '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
            '<span class="badge badge-primary">Câu ' + (idx + 1) + (it.code && String(it.code) !== String(idx + 1) ? ' (Mã ' + QuizParser.escapeHtml(it.code) + ')' : '') + '</span>' +
            deckBadge +
            statusBadge +
          '</div>' +
        '</div>' +
        '<div class="question-stem" style="font-size:0.96rem;">' + it.stemHtml + '</div>' +
        optsHtml +
        (it.explanation ? '<div class="feedback-box" style="margin-top:10px;"><strong>Giải thích:</strong> ' + QuizParser.escapeHtml(it.explanation) + '</div>' : '');

      list.appendChild(card);
    });

    if (!list.children.length) {
      list.innerHTML = '<p class="text-muted text-sm" style="text-align:center;padding:20px;">Không có câu hỏi nào trong mục này.</p>';
    }
  }

  function initResultControls() {
    document.querySelectorAll('#resultFilterPills .pill').forEach(function (pill) {
      pill.addEventListener('click', function () {
        document.querySelectorAll('#resultFilterPills .pill').forEach(function (p) {
          p.classList.toggle('active', p === pill);
        });
        state.session.resultFilter = pill.getAttribute('data-res-filter');
        renderResultReviewList();
      });
    });

    $('btnRetryAll').addEventListener('click', function () {
      if (state.activeQuiz) {
        startQuizSession(state.activeQuiz.questions);
      }
    });

    $('btnRerollFromResult').addEventListener('click', function () {
      if (!state.activeMixContext) return;
      const rerolled = buildMixedQuizFromContext(state.activeMixContext);
      if (!rerolled) return;
      rerolled.id = state.activeQuiz ? state.activeQuiz.id : rerolled.id;
      state.activeQuiz = rerolled;
      saveQuizToLibrary(rerolled);
      showToast('Đã bốc bộ mới ' + rerolled.questions.length + ' câu từ ' + state.activeMixContext.decks.length + ' đề gốc!');
      startQuizSession(rerolled.questions);
    });

    $('btnRetryWrongOnly').addEventListener('click', function () {
      if (!state.activeQuiz) return;
      const wrongIds = {};
      state.session.items.forEach(function (it) {
        if (it.correctIndex >= 0 && it.selectedIndex !== it.correctIndex) {
          wrongIds[it.sourceId] = true;
        }
      });
      const subset = state.activeQuiz.questions.filter(function (q) { return wrongIds[q.id]; });
      if (subset.length) {
        startQuizSession(subset);
      }
    });

    $('btnResultToSetup').addEventListener('click', function () {
      refreshSetupInspector();
      switchView('setup');
    });
  }

  /* ---------------- NAVIGATION & BOOTSTRAP ---------------- */
  function initTopNav() {
    $('btnGoHome').addEventListener('click', function () {
      switchView('home');
    });
    $('btnBackToSetup').addEventListener('click', function () {
      refreshSetupInspector();
      switchView('setup');
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initTheme();
    initTopNav();
    initUploadHandlers();
    initSetupControls();
    initQuizPlayerControls();
    initResultControls();
    renderSavedLibrary();
    renderMixWorkspace();
  });
})();

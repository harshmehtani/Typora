(function (root, factory) {
  const api = factory(
    root && root.Typora ? root.Typora.WordList : null,
    root && root.Typora ? root.Typora.Calculations : null,
    root && root.Typora ? root.Typora.Storage : null
  );
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.Typora = root.Typora || {};
    root.Typora.TypingTest = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (WordListMod, CalcMod, StorageMod) {
  'use strict';

  const INITIAL_WORD_COUNT = 85;
  const REFILL_THRESHOLD = 35;
  const REFILL_BATCH_SIZE = 60;
  const MAX_EXTRA_CHARS = 15;

  function formatTimer(seconds) {
    const safe = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  }

  function createTypingTestController(elements, callbacks = {}) {
    const WordList = WordListMod || (typeof require === 'function' ? require('./wordList') : null);
    const Calc = CalcMod || (typeof require === 'function' ? require('./typingCalculations') : null);
    const Storage = StorageMod || (typeof require === 'function' ? require('./storage') : null);

    let duration = typeof callbacks.initialDuration === 'number' ? callbacks.initialDuration : 30;
    let punctuation = Boolean(callbacks.punctuation);
    let numbers = Boolean(callbacks.numbers);

    const wordGenerator = WordList.createWordGenerator({ punctuation, numbers });

    let status = 'idle'; // 'idle' | 'running' | 'finished'
    let words = [];
    let wordElements = [];
    let submittedInputs = [];
    let activeIndex = 0;
    let currentInput = '';

    let timeLeft = duration;
    let startTimeMs = 0;
    let endTimeMs = 0;
    let lastRecordedSecond = 0;
    let timerIntervalId = null;
    let typingIdleTimeoutId = null;
    let wpmHistory = [];
    let scrollOffset = 0;
    let firstLineTop = null;
    let secondLineTop = null;
    let hasCompleted = false;

    function clearTimers() {
      if (timerIntervalId !== null) {
        clearInterval(timerIntervalId);
        timerIntervalId = null;
      }
      if (typingIdleTimeoutId !== null) {
        clearTimeout(typingIdleTimeoutId);
        typingIdleTimeoutId = null;
      }
    }

    function markActivelyTyping() {
      elements.typingBox.classList.add('typing');
      if (typingIdleTimeoutId !== null) {
        clearTimeout(typingIdleTimeoutId);
      }
      typingIdleTimeoutId = setTimeout(() => {
        elements.typingBox.classList.remove('typing');
      }, 900);
    }

    function createWordElement(wordText) {
      const wordEl = document.createElement('div');
      wordEl.className = 'word';

      for (let i = 0; i < wordText.length; i++) {
        const span = document.createElement('span');
        span.className = 'letter';
        span.textContent = wordText[i];
        wordEl.appendChild(span);
      }
      return wordEl;
    }

    function appendWords(count) {
      const batch = wordGenerator.nextBatch(count);
      const fragment = document.createDocumentFragment();
      for (let i = 0; i < batch.length; i++) {
        const w = batch[i];
        words.push(w);
        const el = createWordElement(w);
        wordElements.push(el);
        fragment.appendChild(el);
      }
      elements.words.appendChild(fragment);
    }

    function renderActiveWordLetters() {
      const wordEl = wordElements[activeIndex];
      const expected = words[activeIndex];
      if (!wordEl || typeof expected !== 'string') return;

      // Remove any existing extra spans beyond expected.length
      while (wordEl.children.length > expected.length) {
        wordEl.removeChild(wordEl.lastElementChild);
      }

      for (let i = 0; i < expected.length; i++) {
        const span = wordEl.children[i];
        if (i < currentInput.length) {
          if (currentInput[i] === expected[i]) {
            span.className = 'letter correct';
          } else {
            span.className = 'letter incorrect';
          }
        } else {
          span.className = 'letter';
        }
      }

      // Append extra typed characters beyond expected.length
      for (let i = expected.length; i < currentInput.length; i++) {
        const extraSpan = document.createElement('span');
        extraSpan.className = 'letter incorrect extra';
        extraSpan.textContent = currentInput[i];
        wordEl.appendChild(extraSpan);
      }
    }

    function measureLineBreaks() {
      firstLineTop = null;
      secondLineTop = null;
      for (let i = 0; i < wordElements.length; i++) {
        const top = wordElements[i].offsetTop;
        if (firstLineTop === null) {
          firstLineTop = top;
        } else if (top > firstLineTop + 4) {
          secondLineTop = top;
          break;
        }
      }
    }

    function updateCaretAndScroll() {
      const wordEl = wordElements[activeIndex];
      if (!wordEl) return;

      if (firstLineTop === null || secondLineTop === null) {
        measureLineBreaks();
      }

      // Keep the active word on line 1 or line 2 (scrolling line 3+ up to line 2)
      let targetScroll = 0;
      if (secondLineTop !== null && wordEl.offsetTop > secondLineTop + 2) {
        targetScroll = wordEl.offsetTop - secondLineTop;
      }

      if (targetScroll !== scrollOffset) {
        scrollOffset = targetScroll;
        elements.words.style.transform = 'translateY(-' + scrollOffset + 'px)';
      }

      let caretX = wordEl.offsetLeft;
      let caretY = wordEl.offsetTop - scrollOffset;
      let refHeight = wordEl.offsetHeight;

      const typedLen = currentInput.length;
      if (typedLen === 0) {
        const firstLetter = wordEl.children[0];
        if (firstLetter) {
          caretX = wordEl.offsetLeft + firstLetter.offsetLeft;
          caretY = wordEl.offsetTop + firstLetter.offsetTop - scrollOffset;
          refHeight = firstLetter.offsetHeight;
        }
      } else {
        const targetIdx = Math.min(typedLen - 1, wordEl.children.length - 1);
        const targetLetter = wordEl.children[targetIdx];
        if (targetLetter) {
          caretX = wordEl.offsetLeft + targetLetter.offsetLeft + targetLetter.offsetWidth;
          caretY = wordEl.offsetTop + targetLetter.offsetTop - scrollOffset;
          refHeight = targetLetter.offsetHeight;
        }
      }

      const caretHeight = elements.caret.offsetHeight || refHeight * 0.8;
      const centeredTop = caretY + Math.max(0, (refHeight - caretHeight) / 2);

      elements.caret.style.left = caretX + 'px';
      elements.caret.style.top = centeredTop + 'px';
    }

    function getElapsedSeconds(forFinal = false) {
      if (status === 'idle') return 0;
      if (forFinal) return duration;
      if (startTimeMs <= 0) return 0;
      const elapsed = (Date.now() - startTimeMs) / 1000;
      return Math.min(duration, Math.max(0, elapsed));
    }

    function computeCurrentStats(elapsedSeconds, emptyAccuracy = 100) {
      const evaluation = Calc.evaluateTypingSession(
        words,
        submittedInputs,
        activeIndex,
        currentInput
      );
      return Calc.calculateSessionStats(evaluation, elapsedSeconds, { emptyAccuracy });
    }

    function updateLiveStatsUI(elapsedSeconds) {
      const stats = computeCurrentStats(elapsedSeconds, 100);
      elements.liveWpm.textContent = String(stats.rawWpm);
      elements.liveNetWpm.textContent = String(stats.actualWpm);
      elements.liveAcc.textContent = stats.accuracy + '%';
      elements.liveCorrect.textContent = String(stats.correctChars);
      elements.liveIncorrect.textContent = String(stats.incorrectChars);
      return stats;
    }

    function updateTimerUI(remainingSec) {
      elements.timer.textContent = formatTimer(remainingSec);
      const pct = duration > 0 ? Math.max(0, Math.min(100, (remainingSec / duration) * 100)) : 0;
      elements.timerFill.style.width = pct + '%';
    }

    function finishTest() {
      if (hasCompleted || status === 'finished') return;
      hasCompleted = true;
      status = 'finished';
      clearTimers();

      elements.typingBox.classList.remove('typing');
      elements.hiddenInput.disabled = true;
      elements.hiddenInput.blur();

      updateTimerUI(0);

      // Evaluate full test including any partial current word
      const finalStats = computeCurrentStats(duration, 0);
      elements.liveWpm.textContent = String(finalStats.rawWpm);
      elements.liveNetWpm.textContent = String(finalStats.actualWpm);
      elements.liveAcc.textContent = finalStats.accuracy + '%';
      elements.liveCorrect.textContent = String(finalStats.correctChars);
      elements.liveIncorrect.textContent = String(finalStats.incorrectChars);

      if (wpmHistory.length === 0 || wpmHistory[wpmHistory.length - 1].second < duration) {
        wpmHistory.push({
          second: duration,
          rawWpm: finalStats.rawWpm,
          actualWpm: finalStats.actualWpm
        });
      }

      const completedResult = {
        id: Storage ? Storage.generateResultId() : 'test-' + Date.now(),
        date: new Date().toISOString(),
        duration,
        rawWpm: finalStats.rawWpm,
        actualWpm: finalStats.actualWpm,
        accuracy: finalStats.accuracy,
        correctChars: finalStats.correctChars,
        incorrectChars: finalStats.incorrectChars,
        correctWordCount: finalStats.correctWordCount,
        incorrectWordCount: finalStats.incorrectWordCount,
        correctWords: finalStats.correctWords,
        incorrectWords: finalStats.incorrectWords,
        punctuation,
        numbers,
        wpmHistory: wpmHistory.slice()
      };

      if (typeof callbacks.onComplete === 'function') {
        callbacks.onComplete(completedResult);
      }
    }

    function tickTimer() {
      if (status !== 'running') return;

      const now = Date.now();
      const remainingMs = Math.max(0, endTimeMs - now);
      const remainingSeconds = Math.ceil(remainingMs / 1000);
      const elapsedWholeSeconds = Math.min(duration, duration - remainingSeconds);

      if (remainingSeconds !== timeLeft) {
        timeLeft = remainingSeconds;
        updateTimerUI(timeLeft);
      }

      if (elapsedWholeSeconds > lastRecordedSecond && elapsedWholeSeconds > 0) {
        while (lastRecordedSecond < elapsedWholeSeconds) {
          lastRecordedSecond++;
          const statsAtSec = updateLiveStatsUI(lastRecordedSecond);
          wpmHistory.push({
            second: lastRecordedSecond,
            rawWpm: statsAtSec.rawWpm,
            actualWpm: statsAtSec.actualWpm
          });
        }
      }

      if (remainingMs <= 0) {
        finishTest();
      }
    }

    function startTimerIfNeeded() {
      if (status !== 'idle') return;
      status = 'running';
      startTimeMs = Date.now();
      endTimeMs = startTimeMs + duration * 1000;
      lastRecordedSecond = 0;
      wpmHistory = [];

      if (timerIntervalId !== null) {
        clearInterval(timerIntervalId);
      }
      timerIntervalId = setInterval(tickTimer, 150);
    }

    function submitCurrentWord() {
      if (status === 'finished') return;
      // Ignore spacebar when current word input is empty (handles consecutive spaces & empty input)
      if (!currentInput || currentInput.length === 0) {
        elements.hiddenInput.value = '';
        return;
      }

      const wordEl = wordElements[activeIndex];
      const expected = words[activeIndex];
      if (wordEl && currentInput !== expected) {
        wordEl.classList.add('error-word');
      } else if (wordEl) {
        wordEl.classList.remove('error-word');
      }

      submittedInputs[activeIndex] = currentInput;
      activeIndex++;
      currentInput = '';
      elements.hiddenInput.value = '';

      if (words.length - activeIndex < REFILL_THRESHOLD) {
        appendWords(REFILL_BATCH_SIZE);
      }

      updateCaretAndScroll();
      updateLiveStatsUI(getElapsedSeconds(false));
    }

    function applyWordInput(rawValue) {
      if (status === 'finished') {
        elements.hiddenInput.value = '';
        return;
      }

      // Check if space was inserted (e.g. mobile soft keyboard)
      if (rawValue.includes(' ')) {
        const beforeSpace = rawValue.split(' ')[0];
        if (beforeSpace.length > 0) {
          startTimerIfNeeded();
          const expected = words[activeIndex] || '';
          currentInput = beforeSpace.slice(0, expected.length + MAX_EXTRA_CHARS);
          renderActiveWordLetters();
          submitCurrentWord();
        } else if (currentInput.length > 0) {
          submitCurrentWord();
        } else {
          elements.hiddenInput.value = '';
        }
        return;
      }

      const clean = rawValue.replace(/\s+/g, '');
      const expected = words[activeIndex] || '';
      const capped = clean.slice(0, expected.length + MAX_EXTRA_CHARS);

      if (capped.length > 0) {
        startTimerIfNeeded();
      }

      currentInput = capped;
      if (elements.hiddenInput.value !== capped) {
        elements.hiddenInput.value = capped;
      }

      markActivelyTyping();
      renderActiveWordLetters();
      updateCaretAndScroll();
      updateLiveStatsUI(getElapsedSeconds(false));
    }

    function handleKeyDown(e) {
      if (status === 'finished') {
        e.preventDefault();
        return;
      }

      // Prevent paste via keyboard shortcut too as extra defense
      if ((e.ctrlKey || e.metaKey) && e.key && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        markActivelyTyping();
        submitCurrentWord();
      }
    }

    function handleBeforeInput(e) {
      if (status === 'finished') {
        e.preventDefault();
        return;
      }
      if (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop') {
        e.preventDefault();
      }
    }

    function handleInput(e) {
      if (status === 'finished') {
        elements.hiddenInput.value = '';
        return;
      }
      if (e && (e.inputType === 'insertFromPaste' || e.inputType === 'insertFromDrop')) {
        elements.hiddenInput.value = currentInput;
        return;
      }
      applyWordInput(elements.hiddenInput.value);
    }

    function handlePaste(e) {
      e.preventDefault();
    }

    function handleDrop(e) {
      e.preventDefault();
    }

    function handleFocusChange() {
      if (!elements.focusStatus) return;
      const isFocused = document.activeElement === elements.hiddenInput;
      elements.focusStatus.textContent = isFocused ? 'Focused' : 'Click to focus';
    }

    function focusInput() {
      if (status !== 'finished') {
        elements.hiddenInput.disabled = false;
        elements.hiddenInput.focus({ preventScroll: true });
      }
    }

    function handleTypingBoxClick() {
      focusInput();
    }

    function handleResize() {
      firstLineTop = null;
      secondLineTop = null;
      scrollOffset = 0;
      elements.words.style.transform = 'translateY(0px)';
      updateCaretAndScroll();
    }

    function reset(newOptions = {}) {
      clearTimers();

      if (typeof newOptions.duration === 'number') {
        duration = newOptions.duration;
      }
      if (typeof newOptions.punctuation === 'boolean') {
        punctuation = newOptions.punctuation;
      }
      if (typeof newOptions.numbers === 'boolean') {
        numbers = newOptions.numbers;
      }

      status = 'idle';
      hasCompleted = false;
      words = [];
      wordElements = [];
      submittedInputs = [];
      activeIndex = 0;
      currentInput = '';
      timeLeft = duration;
      startTimeMs = 0;
      endTimeMs = 0;
      lastRecordedSecond = 0;
      wpmHistory = [];
      scrollOffset = 0;
      firstLineTop = null;
      secondLineTop = null;

      wordGenerator.reset({ punctuation, numbers });

      elements.typingBox.classList.remove('typing');
      elements.words.innerHTML = '';
      elements.words.style.transform = 'translateY(0px)';
      elements.hiddenInput.disabled = false;
      elements.hiddenInput.value = '';

      // Reset timer fill bar without lagging
      elements.timerFill.style.transition = 'none';
      updateTimerUI(duration);
      void elements.timerFill.offsetWidth;
      elements.timerFill.style.transition = '';

      elements.liveWpm.textContent = '0';
      elements.liveNetWpm.textContent = '0';
      elements.liveAcc.textContent = '100%';
      elements.liveCorrect.textContent = '0';
      elements.liveIncorrect.textContent = '0';

      appendWords(INITIAL_WORD_COUNT);

      requestAnimationFrame(() => {
        measureLineBreaks();
        updateCaretAndScroll();
      });

      if (newOptions.focus !== false) {
        focusInput();
      }
    }

    function attachEvents() {
      elements.hiddenInput.addEventListener('keydown', handleKeyDown);
      elements.hiddenInput.addEventListener('beforeinput', handleBeforeInput);
      elements.hiddenInput.addEventListener('input', handleInput);
      elements.hiddenInput.addEventListener('paste', handlePaste);
      elements.hiddenInput.addEventListener('drop', handleDrop);
      elements.hiddenInput.addEventListener('focus', handleFocusChange);
      elements.hiddenInput.addEventListener('blur', handleFocusChange);
      elements.typingBox.addEventListener('click', handleTypingBoxClick);
      window.addEventListener('resize', handleResize);
    }

    function destroy() {
      clearTimers();
      elements.hiddenInput.removeEventListener('keydown', handleKeyDown);
      elements.hiddenInput.removeEventListener('beforeinput', handleBeforeInput);
      elements.hiddenInput.removeEventListener('input', handleInput);
      elements.hiddenInput.removeEventListener('paste', handlePaste);
      elements.hiddenInput.removeEventListener('drop', handleDrop);
      elements.hiddenInput.removeEventListener('focus', handleFocusChange);
      elements.hiddenInput.removeEventListener('blur', handleFocusChange);
      elements.typingBox.removeEventListener('click', handleTypingBoxClick);
      window.removeEventListener('resize', handleResize);
    }

    attachEvents();
    reset({ focus: true });

    return {
      reset,
      focusInput,
      destroy,
      getState: () => ({
        status,
        duration,
        timeLeft,
        words: words.slice(),
        activeIndex,
        currentInput
      })
    };
  }

  return {
    formatTimer,
    createTypingTestController
  };
});

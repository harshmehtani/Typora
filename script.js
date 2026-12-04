(function () {
  'use strict';

  const DURATIONS = [15, 30, 60, 120];
  const { Storage, TypingTest, Results, History, Designs } = window.Typora;

  function initApp() {
    const html = document.documentElement;
    const themeMeta = document.querySelector('meta[name="theme-color"]');

    const testScreen = document.getElementById('testScreen');
    const resultsScreen = document.getElementById('resultsScreen');
    const historyScreen = document.getElementById('historyScreen');

    const navTest = document.getElementById('navTest');
    const navHistory = document.getElementById('navHistory');
    const brandLink = document.getElementById('brandLink');

    const themeBtn = document.getElementById('themeBtn');
    const settingsBtn = document.getElementById('settingsBtn');
    const settingsModal = document.getElementById('settingsModal');
    const designBtn = document.getElementById('designBtn');
    const designModal = document.getElementById('designModal');
    const designClose = document.getElementById('designClose');
    const designGrid = document.getElementById('designGrid');
    const settingsClose = document.getElementById('settingsClose');
    const settingsDone = document.getElementById('settingsDone');
    const punctuationToggle = document.getElementById('punctuationToggle');
    const numbersToggle = document.getElementById('numbersToggle');

    const configPills = document.getElementById('configPills');
    const modalPills = document.getElementById('modalPills');
    const restartBtn = document.getElementById('restartBtn');
    const tryAgainBtn = document.getElementById('tryAgainBtn');
    const backToTestBtn = document.getElementById('backToTestBtn');

    let settings = Storage.loadSettings();
    let currentTheme = Storage.loadTheme();
    let currentDesign = Storage.loadDesign();
    let lastCompletedResult = null;
    let tabPressedAt = 0;

    function applyTheme(theme) {
      currentTheme = theme === 'light' ? 'light' : 'dark';
      html.setAttribute('data-theme', currentTheme);
      if (themeMeta) {
        const background = getComputedStyle(html).getPropertyValue('--bg').trim();
        themeMeta.setAttribute('content', background || (currentTheme === 'light' ? '#f7f7f5' : '#0b0b0c'));
      }
      Storage.saveTheme(currentTheme);

      if (resultsScreen.classList.contains('active') && lastCompletedResult) {
        Results.drawWpmChart(document.getElementById('wpmChart'), lastCompletedResult.wpmHistory);
      }
    }

    function syncDesignOptions() {
      designGrid.querySelectorAll('[data-design]').forEach((option) => {
        const selected = option.dataset.design === currentDesign;
        option.classList.toggle('selected', selected);
        option.setAttribute('aria-pressed', String(selected));
      });
    }

    function applyDesign(designId) {
      const preset = Designs.apply(html, designId);
      currentDesign = preset.id;
      Storage.saveDesign(currentDesign);
      syncDesignOptions();
      const bg = getComputedStyle(html).getPropertyValue('--bg').trim();
      if (themeMeta && bg) themeMeta.setAttribute('content', bg);
      if (resultsScreen.classList.contains('active') && lastCompletedResult) {
        Results.drawWpmChart(document.getElementById('wpmChart'), lastCompletedResult.wpmHistory);
      }
    }

    function showScreen(screenName) {
      testScreen.classList.toggle('active', screenName === 'test');
      resultsScreen.classList.toggle('active', screenName === 'results');
      historyScreen.classList.toggle('active', screenName === 'history');

      navTest.classList.toggle('active', screenName === 'test' || screenName === 'results');
      navHistory.classList.toggle('active', screenName === 'history');

      if (screenName === 'history') {
        historyController.render();
      }
    }

    function renderDurationPills() {
      const containers = [configPills, modalPills];
      containers.forEach((container) => {
        if (!container) return;
        container.innerHTML = '';
        DURATIONS.forEach((sec) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'pill' + (settings.duration === sec ? ' active' : '');
          btn.textContent = sec + 's';
          btn.dataset.duration = String(sec);
          btn.setAttribute('aria-pressed', settings.duration === sec ? 'true' : 'false');
          btn.addEventListener('click', () => {
            if (settings.duration === sec) {
              typingTest.focusInput();
              return;
            }
            settings.duration = sec;
            Storage.saveSettings(settings);
            syncDurationPills();
            restartTest();
          });
          container.appendChild(btn);
        });
      });
    }

    function syncDurationPills() {
      const allPills = document.querySelectorAll('#configPills .pill, #modalPills .pill');
      allPills.forEach((pill) => {
        const isActive = Number(pill.dataset.duration) === settings.duration;
        pill.classList.toggle('active', isActive);
        pill.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });
    }

    function syncToggleSwitches() {
      punctuationToggle.classList.toggle('on', settings.punctuation);
      punctuationToggle.setAttribute('aria-checked', String(settings.punctuation));

      numbersToggle.classList.toggle('on', settings.numbers);
      numbersToggle.setAttribute('aria-checked', String(settings.numbers));
    }

    function openSettingsModal() {
      syncDurationPills();
      syncToggleSwitches();
      settingsModal.classList.add('open');
    }

    function closeSettingsModal() {
      settingsModal.classList.remove('open');
      if (testScreen.classList.contains('active')) {
        typingTest.focusInput();
      }
    }

    function openDesignModal() {
      syncDesignOptions();
      designModal.classList.add('open');
    }

    function closeDesignModal() {
      designModal.classList.remove('open');
    }

    const historyController = History.createHistoryController({
      historyList: document.getElementById('historyList'),
      historyDetail: document.getElementById('historyDetail'),
      exportCsvBtn: document.getElementById('exportCsvBtn'),
      clearHistoryBtn: document.getElementById('clearHistoryBtn'),
      confirmClearModal: document.getElementById('confirmClearModal'),
      confirmClearClose: document.getElementById('confirmClearClose'),
      confirmClearCancel: document.getElementById('confirmClearCancel'),
      confirmClearConfirm: document.getElementById('confirmClearConfirm')
    });

    const resultsElements = {
      resultMeta: document.getElementById('resultMeta'),
      finalWpm: document.getElementById('finalWpm'),
      finalNetWpm: document.getElementById('finalNetWpm'),
      finalAcc: document.getElementById('finalAcc'),
      finalCorrect: document.getElementById('finalCorrect'),
      finalIncorrect: document.getElementById('finalIncorrect'),
      finalCorrectWords: document.getElementById('finalCorrectWords'),
      finalIncorrectWords: document.getElementById('finalIncorrectWords'),
      finalDuration: document.getElementById('finalDuration'),
      resultDate: document.getElementById('resultDate'),
      correctWordSummary: document.getElementById('correctWordSummary'),
      incorrectWordSummary: document.getElementById('incorrectWordSummary'),
      wpmChart: document.getElementById('wpmChart')
    };

    const typingTest = TypingTest.createTypingTestController(
      {
        typingBox: document.getElementById('typingBox'),
        hiddenInput: document.getElementById('hiddenInput'),
        words: document.getElementById('words'),
        caret: document.getElementById('caret'),
        timer: document.getElementById('timer'),
        timerFill: document.getElementById('timerFill'),
        liveWpm: document.getElementById('liveWpm'),
        liveNetWpm: document.getElementById('liveNetWpm'),
        liveAcc: document.getElementById('liveAcc'),
        liveCorrect: document.getElementById('liveCorrect'),
        liveIncorrect: document.getElementById('liveIncorrect'),
        focusStatus: document.getElementById('focusStatus')
      },
      {
        initialDuration: settings.duration,
        punctuation: settings.punctuation,
        numbers: settings.numbers,
        onComplete: (completedResult) => {
          const saved = Storage.saveResult(completedResult) || completedResult;
          lastCompletedResult = saved;
          showScreen('results');
          Results.renderResultsScreen(resultsElements, saved);
          historyController.render();
        }
      }
    );

    function restartTest() {
      showScreen('test');
      typingTest.reset({
        duration: settings.duration,
        punctuation: settings.punctuation,
        numbers: settings.numbers,
        focus: true
      });
    }

    // Navigation events
    navTest.addEventListener('click', (e) => {
      e.preventDefault();
      if (!testScreen.classList.contains('active')) {
        restartTest();
      } else {
        typingTest.focusInput();
      }
    });

    brandLink.addEventListener('click', (e) => {
      e.preventDefault();
      restartTest();
    });

    navHistory.addEventListener('click', (e) => {
      e.preventDefault();
      showScreen('history');
    });

    // Action buttons
    restartBtn.addEventListener('click', () => {
      restartTest();
    });

    tryAgainBtn.addEventListener('click', () => {
      restartTest();
    });

    backToTestBtn.addEventListener('click', () => {
      restartTest();
    });

    // Theme & settings events
    themeBtn.addEventListener('click', () => {
      applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
    });

    designBtn.addEventListener('click', openDesignModal);
    designClose.addEventListener('click', closeDesignModal);
    designModal.addEventListener('click', (e) => {
      if (e.target === designModal) closeDesignModal();
    });
    designGrid.addEventListener('click', (e) => {
      const option = e.target.closest('[data-design]');
      if (!option) return;
      const preset = Designs.getPreset(option.dataset.design);
      applyDesign(preset.id);
      applyTheme(preset.theme);
    });

    settingsBtn.addEventListener('click', openSettingsModal);
    settingsClose.addEventListener('click', closeSettingsModal);
    settingsDone.addEventListener('click', closeSettingsModal);

    settingsModal.addEventListener('click', (e) => {
      if (e.target === settingsModal) {
        closeSettingsModal();
      }
    });

    punctuationToggle.addEventListener('click', () => {
      settings.punctuation = !settings.punctuation;
      Storage.saveSettings(settings);
      syncToggleSwitches();
      restartTest();
    });

    numbersToggle.addEventListener('click', () => {
      settings.numbers = !settings.numbers;
      Storage.saveSettings(settings);
      syncToggleSwitches();
      restartTest();
    });

    // Global keyboard shortcuts (Tab + Enter to restart, Escape to close modal)
    function handleGlobalKeyDown(e) {
      if (e.key === 'Escape') {
        if (settingsModal.classList.contains('open')) {
          closeSettingsModal();
        }
        if (designModal.classList.contains('open')) {
          closeDesignModal();
        }
        const confirmModal = document.getElementById('confirmClearModal');
        if (confirmModal && confirmModal.classList.contains('open')) {
          confirmModal.classList.remove('open');
        }
        return;
      }

      if (e.key === 'Tab' && testScreen.classList.contains('active') && !settingsModal.classList.contains('open')) {
        e.preventDefault();
        tabPressedAt = Date.now();
        restartBtn.focus();
        return;
      }

      if (
        e.key === 'Enter' &&
        testScreen.classList.contains('active') &&
        !settingsModal.classList.contains('open') &&
        (Date.now() - tabPressedAt < 2000 || document.activeElement === restartBtn)
      ) {
        e.preventDefault();
        tabPressedAt = 0;
        restartTest();
      }
    }

    function handleGlobalResize() {
      if (resultsScreen.classList.contains('active') && lastCompletedResult) {
        Results.drawWpmChart(resultsElements.wpmChart, lastCompletedResult.wpmHistory);
      }
    }

    document.addEventListener('keydown', handleGlobalKeyDown);
    window.addEventListener('resize', handleGlobalResize);
    window.addEventListener('beforeunload', () => {
      document.removeEventListener('keydown', handleGlobalKeyDown);
      window.removeEventListener('resize', handleGlobalResize);
      typingTest.destroy();
    });

    // Initial render
    applyTheme(currentTheme);
    applyDesign(currentDesign);
    renderDurationPills();
    syncToggleSwitches();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
})();

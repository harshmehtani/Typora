(function (root, factory) {
  const api = factory(
    root && root.Typora ? root.Typora.Storage : null,
    root && root.Typora ? root.Typora.Results : null,
    root && root.Typora ? root.Typora.ExportCSV : null
  );
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.Typora = root.Typora || {};
    root.Typora.History = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (StorageMod, ResultsMod, ExportMod) {
  'use strict';

  function createHistoryController(elements) {
    const Storage = StorageMod || (typeof require === 'function' ? require('./storage') : null);
    const Results = ResultsMod || (typeof require === 'function' ? require('./results') : null);
    const ExportCSV = ExportMod || (typeof require === 'function' ? require('./exportCSV') : null);

    let selectedId = null;

    function createStatBadge(label, value, extraClass) {
      const wrap = document.createElement('div');
      wrap.className = 'history-metric';

      const lbl = document.createElement('span');
      lbl.className = 'mini-label';
      lbl.textContent = label;

      const val = document.createElement('span');
      val.className = 'history-metric-val' + (extraClass ? ' ' + extraClass : '');
      val.textContent = value;

      wrap.appendChild(lbl);
      wrap.appendChild(val);
      return wrap;
    }

    function renderDetail(result) {
      const detailEl = elements.historyDetail;
      if (!detailEl) return;

      if (!result) {
        detailEl.hidden = true;
        detailEl.innerHTML = '';
        return;
      }

      detailEl.hidden = false;
      detailEl.innerHTML = '';

      const header = document.createElement('div');
      header.className = 'history-detail-head';

      const titleGroup = document.createElement('div');
      const meta = document.createElement('div');
      meta.className = 'meta-label';
      const dot = document.createElement('span');
      dot.className = 'label-dot';
      const metaText = document.createElement('span');
      metaText.textContent = result.duration + 's test / ' + Results.formatTestDate(result.date);
      meta.appendChild(dot);
      meta.appendChild(metaText);

      const heading = document.createElement('h2');
      heading.className = 'history-detail-title';
      heading.textContent = 'Result summary';

      titleGroup.appendChild(meta);
      titleGroup.appendChild(heading);

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'btn btn-ghost history-close-btn';
      closeBtn.textContent = 'Close';
      closeBtn.addEventListener('click', () => {
        selectedId = null;
        render();
      });

      header.appendChild(titleGroup);
      header.appendChild(closeBtn);
      detailEl.appendChild(header);

      const statsGrid = document.createElement('div');
      statsGrid.className = 'history-detail-stats';
      statsGrid.appendChild(createStatBadge('Raw WPM', String(result.rawWpm), 'is-accent'));
      statsGrid.appendChild(createStatBadge('Actual WPM', String(result.actualWpm)));
      statsGrid.appendChild(createStatBadge('Accuracy', result.accuracy + '%'));
      statsGrid.appendChild(createStatBadge('Correct chars', String(result.correctChars)));
      statsGrid.appendChild(createStatBadge('Incorrect chars', String(result.incorrectChars), 'is-error'));
      statsGrid.appendChild(createStatBadge('Correct words', String(result.correctWordCount)));
      statsGrid.appendChild(createStatBadge('Incorrect words', String(result.incorrectWordCount), 'is-error'));
      statsGrid.appendChild(createStatBadge('Duration', result.duration + 's'));
      detailEl.appendChild(statsGrid);

      const summaryGrid = document.createElement('div');
      summaryGrid.className = 'word-summary-grid';

      const correctCard = document.createElement('div');
      correctCard.className = 'chart-card';
      const correctHead = document.createElement('div');
      correctHead.className = 'chart-head';
      const correctH2 = document.createElement('h2');
      correctH2.textContent = 'Correctly typed words';
      correctHead.appendChild(correctH2);
      const correctBody = document.createElement('div');
      correctBody.className = 'word-summary correct-summary';
      correctCard.appendChild(correctHead);
      correctCard.appendChild(correctBody);

      const incorrectCard = document.createElement('div');
      incorrectCard.className = 'chart-card';
      const incorrectHead = document.createElement('div');
      incorrectHead.className = 'chart-head';
      const incorrectH2 = document.createElement('h2');
      incorrectH2.textContent = 'Incorrectly typed words';
      incorrectHead.appendChild(incorrectH2);
      const incorrectBody = document.createElement('div');
      incorrectBody.className = 'word-summary incorrect-summary';
      incorrectCard.appendChild(incorrectHead);
      incorrectCard.appendChild(incorrectBody);

      summaryGrid.appendChild(correctCard);
      summaryGrid.appendChild(incorrectCard);
      detailEl.appendChild(summaryGrid);

      Results.renderWordSummary(correctBody, incorrectBody, result);
    }

    function render() {
      const results = Storage.getResults();
      const hasResults = results.length > 0;

      if (elements.exportCsvBtn) {
        elements.exportCsvBtn.disabled = !hasResults;
      }
      if (elements.clearHistoryBtn) {
        elements.clearHistoryBtn.disabled = !hasResults;
      }

      elements.historyList.innerHTML = '';

      if (!hasResults) {
        selectedId = null;
        renderDetail(null);

        const empty = document.createElement('div');
        empty.className = 'history-empty';
        empty.textContent = 'No completed tests yet. Finish a typing test to save your result here.';
        elements.historyList.appendChild(empty);
        return;
      }

      const frag = document.createDocumentFragment();
      let selectedResult = null;

      for (let i = 0; i < results.length; i++) {
        const item = results[i];
        if (item.id === selectedId) {
          selectedResult = item;
        }

        const card = document.createElement('div');
        card.className = 'history-item' + (item.id === selectedId ? ' is-selected' : '');

        const info = document.createElement('div');
        info.className = 'history-item-main';

        const metaRow = document.createElement('div');
        metaRow.className = 'history-item-date';
        metaRow.textContent = Results.formatTestDate(item.date) + ' · ' + item.duration + 's';

        const metricsRow = document.createElement('div');
        metricsRow.className = 'history-item-metrics';
        metricsRow.appendChild(createStatBadge('Actual WPM', String(item.actualWpm), 'is-accent'));
        metricsRow.appendChild(createStatBadge('Raw WPM', String(item.rawWpm)));
        metricsRow.appendChild(createStatBadge('Accuracy', item.accuracy + '%'));
        metricsRow.appendChild(createStatBadge('Words', item.correctWordCount + '/' + (item.correctWordCount + item.incorrectWordCount)));

        info.appendChild(metaRow);
        info.appendChild(metricsRow);

        const actions = document.createElement('div');
        actions.className = 'history-item-actions';

        const inspectBtn = document.createElement('button');
        inspectBtn.type = 'button';
        inspectBtn.className = 'btn btn-ghost history-btn-sm';
        inspectBtn.textContent = item.id === selectedId ? 'Hide' : 'Inspect';
        inspectBtn.addEventListener('click', () => {
          selectedId = selectedId === item.id ? null : item.id;
          render();
        });

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'btn btn-ghost history-btn-sm is-error';
        deleteBtn.setAttribute('aria-label', 'Delete test result');
        deleteBtn.textContent = 'Delete';
        deleteBtn.addEventListener('click', () => {
          Storage.deleteResult(item.id);
          if (selectedId === item.id) {
            selectedId = null;
          }
          render();
        });

        actions.appendChild(inspectBtn);
        actions.appendChild(deleteBtn);

        card.appendChild(info);
        card.appendChild(actions);
        frag.appendChild(card);
      }

      elements.historyList.appendChild(frag);
      renderDetail(selectedResult);
    }

    function openClearConfirm() {
      if (!elements.confirmClearModal) return;
      elements.confirmClearModal.classList.add('open');
    }

    function closeClearConfirm() {
      if (!elements.confirmClearModal) return;
      elements.confirmClearModal.classList.remove('open');
    }

    function confirmClearAll() {
      Storage.clearResults();
      selectedId = null;
      closeClearConfirm();
      render();
    }

    function handleExportCsv() {
      const results = Storage.getResults();
      ExportCSV.exportResultsToCsv(results, 'typing-test-results.csv');
    }

    function attachEvents() {
      if (elements.exportCsvBtn) {
        elements.exportCsvBtn.addEventListener('click', handleExportCsv);
      }
      if (elements.clearHistoryBtn) {
        elements.clearHistoryBtn.addEventListener('click', openClearConfirm);
      }
      if (elements.confirmClearCancel) {
        elements.confirmClearCancel.addEventListener('click', closeClearConfirm);
      }
      if (elements.confirmClearClose) {
        elements.confirmClearClose.addEventListener('click', closeClearConfirm);
      }
      if (elements.confirmClearConfirm) {
        elements.confirmClearConfirm.addEventListener('click', confirmClearAll);
      }
      if (elements.confirmClearModal) {
        elements.confirmClearModal.addEventListener('click', (e) => {
          if (e.target === elements.confirmClearModal) {
            closeClearConfirm();
          }
        });
      }
    }

    attachEvents();
    render();

    return {
      render,
      selectResult: (id) => {
        selectedId = id;
        render();
      }
    };
  }

  return {
    createHistoryController
  };
});

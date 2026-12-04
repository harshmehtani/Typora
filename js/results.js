(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.Typora = root.Typora || {};
    root.Typora.Results = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function formatTestDate(isoString) {
    if (!isoString) return '';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return String(isoString);
    try {
      return new Intl.DateTimeFormat(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }).format(date);
    } catch (_) {
      return date.toLocaleString();
    }
  }

  function renderWordSummary(correctContainer, incorrectContainer, result) {
    if (correctContainer) {
      correctContainer.innerHTML = '';
      const correctWords = Array.isArray(result.correctWords) ? result.correctWords : [];
      if (correctWords.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'summary-empty';
        empty.textContent = 'No correctly typed words recorded.';
        correctContainer.appendChild(empty);
      } else {
        const frag = document.createDocumentFragment();
        for (let i = 0; i < correctWords.length; i++) {
          const pill = document.createElement('span');
          pill.className = 'summary-word is-correct';
          pill.textContent = correctWords[i];
          frag.appendChild(pill);
        }
        correctContainer.appendChild(frag);
      }
    }

    if (incorrectContainer) {
      incorrectContainer.innerHTML = '';
      const incorrectWords = Array.isArray(result.incorrectWords) ? result.incorrectWords : [];
      if (incorrectWords.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'summary-empty';
        empty.textContent = 'No mistakes — every typed word matched.';
        incorrectContainer.appendChild(empty);
      } else {
        const frag = document.createDocumentFragment();
        for (let i = 0; i < incorrectWords.length; i++) {
          const item = incorrectWords[i] || {};
          const pill = document.createElement('span');
          pill.className = 'summary-word is-incorrect';

          const enteredSpan = document.createElement('span');
          enteredSpan.className = 'word-entered';
          enteredSpan.textContent = item.entered || '(empty)';

          const sepSpan = document.createElement('span');
          sepSpan.className = 'word-arrow';
          sepSpan.setAttribute('aria-hidden', 'true');
          sepSpan.textContent = '→';

          const expectedSpan = document.createElement('span');
          expectedSpan.className = 'word-expected';
          expectedSpan.textContent = item.expected || '';

          pill.appendChild(enteredSpan);
          pill.appendChild(sepSpan);
          pill.appendChild(expectedSpan);
          frag.appendChild(pill);
        }
        incorrectContainer.appendChild(frag);
      }
    }
  }

  function ensureChartTooltip(canvas) {
    const wrap = canvas.parentElement;
    if (!wrap) return null;
    let tooltip = wrap.querySelector('.chart-tooltip');
    if (!tooltip) {
      tooltip = document.createElement('div');
      tooltip.className = 'chart-tooltip';
      tooltip.setAttribute('role', 'status');
      tooltip.setAttribute('aria-live', 'polite');
      tooltip.hidden = true;
      tooltip.innerHTML = '<div class="chart-tooltip-time"></div><div class="chart-tooltip-actual"></div><div class="chart-tooltip-raw"></div>';
      wrap.appendChild(tooltip);
    }

    if (!canvas.__wpmHoverBound) {
      canvas.__wpmHoverBound = true;
      canvas.setAttribute('aria-label', 'WPM over time. Move the pointer across the chart to inspect each second.');
      canvas.addEventListener('pointermove', (event) => {
        const geometry = canvas.__wpmGeometry;
        const points = canvas.__wpmPoints;
        if (!geometry || !points || points.length === 0) return;
        const rect = canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        if (x < geometry.left || x > geometry.left + geometry.width || y < geometry.top || y > geometry.top + geometry.height) {
          tooltip.hidden = true;
          if (canvas.__wpmHoverIndex !== null) {
            canvas.__wpmHoverIndex = null;
            if (canvas.__redrawWpmChart) canvas.__redrawWpmChart();
          }
          return;
        }

        const ratio = (x - geometry.left) / geometry.width;
        const index = points.length === 1 ? 0 : Math.max(0, Math.min(points.length - 1, Math.round(ratio * (points.length - 1))));
        if (canvas.__wpmHoverIndex !== index) {
          canvas.__wpmHoverIndex = index;
          if (canvas.__redrawWpmChart) canvas.__redrawWpmChart();
        }

        const point = points[index];
        tooltip.querySelector('.chart-tooltip-time').textContent = point.second + ' seconds';
        tooltip.querySelector('.chart-tooltip-actual').textContent = 'Actual WPM  ' + (point.actualWpm || 0);
        tooltip.querySelector('.chart-tooltip-raw').textContent = 'Raw WPM  ' + (point.rawWpm || 0);
        tooltip.hidden = false;
        const wrapRect = wrap.getBoundingClientRect();
        const left = event.clientX - wrapRect.left + 14;
        const top = event.clientY - wrapRect.top - tooltip.offsetHeight - 12;
        tooltip.style.left = Math.max(8, Math.min(left, wrap.clientWidth - tooltip.offsetWidth - 8)) + 'px';
        tooltip.style.top = Math.max(8, top) + 'px';
      });
      canvas.addEventListener('pointerleave', () => {
        tooltip.hidden = true;
        if (canvas.__wpmHoverIndex !== null) {
          canvas.__wpmHoverIndex = null;
          if (canvas.__redrawWpmChart) canvas.__redrawWpmChart();
        }
      });
    }
    return tooltip;
  }

  function colorWithAlpha(color, alpha) {
    const hex = color.match(/^#([\da-f]{3}|[\da-f]{6})$/i);
    if (hex) {
      let value = hex[1];
      if (value.length === 3) value = value.split('').map((part) => part + part).join('');
      const rgb = [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16));
      return 'rgba(' + rgb.join(',') + ',' + alpha + ')';
    }
    const rgb = color.match(/^rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    return rgb ? 'rgba(' + rgb[1] + ',' + rgb[2] + ',' + rgb[3] + ',' + alpha + ')' : color;
  }

  function drawWpmChart(canvas, wpmHistory) {
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.clientWidth || 640;
    const height = canvas.clientHeight || 230;
    const dpr = typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const styles = typeof getComputedStyle === 'function'
      ? getComputedStyle(document.documentElement)
      : null;

    const accent = (styles && styles.getPropertyValue('--accent').trim()) || '#f5c518';
    const textDim = (styles && styles.getPropertyValue('--text-dim').trim()) || '#a1a1aa';
    const textFaint = (styles && styles.getPropertyValue('--text-faint').trim()) || '#63636b';
    const borderSoft = (styles && styles.getPropertyValue('--border-soft').trim()) || '#1e1e22';
    const monoFont = (styles && styles.getPropertyValue('--font-mono').trim()) || 'monospace';

    const points = Array.isArray(wpmHistory) && wpmHistory.length > 0
      ? wpmHistory
      : [{ second: 1, rawWpm: 0, actualWpm: 0 }];

    if (canvas.__wpmPoints !== points) canvas.__wpmHoverIndex = null;
    canvas.__wpmPoints = points;
    canvas.__redrawWpmChart = () => drawWpmChart(canvas, canvas.__wpmPoints);
    ensureChartTooltip(canvas);

    const pad = { top: 18, right: 16, bottom: 28, left: 38 };
    const plotW = Math.max(40, width - pad.left - pad.right);
    const plotH = Math.max(40, height - pad.top - pad.bottom);
    canvas.__wpmGeometry = { left: pad.left, top: pad.top, width: plotW, height: plotH };

    let maxVal = 20;
    for (let i = 0; i < points.length; i++) {
      maxVal = Math.max(maxVal, points[i].rawWpm || 0, points[i].actualWpm || 0);
    }
    const yMax = Math.ceil(maxVal / 20) * 20;

    // Horizontal grid lines & Y labels
    ctx.font = '500 11px ' + monoFont;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const gridSteps = 4;
    for (let s = 0; s <= gridSteps; s++) {
      const val = Math.round((yMax / gridSteps) * s);
      const y = pad.top + plotH - (plotH * s) / gridSteps;

      ctx.strokeStyle = borderSoft;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(pad.left + plotW, y);
      ctx.stroke();

      ctx.fillStyle = textFaint;
      ctx.fillText(String(val), pad.left - 8, y);
    }

    const getX = (index) => {
      if (points.length === 1) return pad.left + plotW / 2;
      return pad.left + (index / (points.length - 1)) * plotW;
    };
    const getY = (val) => pad.top + plotH - (Math.min(yMax, Math.max(0, val)) / yMax) * plotH;

    // X labels
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = textFaint;
    const xLabelCount = Math.min(6, points.length);
    for (let i = 0; i < xLabelCount; i++) {
      const idx = xLabelCount === 1
        ? 0
        : Math.round((i / (xLabelCount - 1)) * (points.length - 1));
      const x = getX(idx);
      ctx.fillText(points[idx].second + 's', x, pad.top + plotH + 8);
    }

    // Raw WPM dashed line
    if (points.length > 1) {
      ctx.save();
      ctx.strokeStyle = textDim;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      for (let i = 0; i < points.length; i++) {
        const x = getX(i);
        const y = getY(points[i].rawWpm || 0);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Actual WPM area + solid accent line
    ctx.save();
    const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
    grad.addColorStop(0, colorWithAlpha(accent, .24));
    grad.addColorStop(1, colorWithAlpha(accent, 0));

    if (points.length > 1) {
      ctx.beginPath();
      ctx.moveTo(getX(0), pad.top + plotH);
      for (let i = 0; i < points.length; i++) {
        ctx.lineTo(getX(i), getY(points[i].actualWpm || 0));
      }
      ctx.lineTo(getX(points.length - 1), pad.top + plotH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < points.length; i++) {
        const x = getX(i);
        const y = getY(points[i].actualWpm || 0);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Endpoint dots
    ctx.fillStyle = accent;
    const stepDot = points.length > 25 ? Math.ceil(points.length / 20) : 1;
    for (let i = 0; i < points.length; i += stepDot) {
      ctx.beginPath();
      ctx.arc(getX(i), getY(points[i].actualWpm || 0), 3, 0, Math.PI * 2);
      ctx.fill();
    }

    const hoverIndex = canvas.__wpmHoverIndex;
    if (Number.isInteger(hoverIndex) && points[hoverIndex]) {
      const point = points[hoverIndex];
      const x = getX(hoverIndex);
      ctx.save();
      ctx.strokeStyle = borderSoft;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, pad.top + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = accent;
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--bg-card').trim() || '#151517';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, getY(point.actualWpm || 0), 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = textDim;
      ctx.beginPath();
      ctx.arc(x, getY(point.rawWpm || 0), 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function renderResultsScreen(elements, result) {
    if (!result) return;

    const tags = [result.duration + 's test', 'english'];
    if (result.punctuation) tags.push('punctuation');
    if (result.numbers) tags.push('numbers');

    elements.resultMeta.textContent = tags.join(' / ');
    elements.finalWpm.textContent = String(result.rawWpm);
    elements.finalNetWpm.textContent = String(result.actualWpm);
    elements.finalAcc.textContent = result.accuracy + '%';
    elements.finalCorrect.textContent = String(result.correctChars);
    elements.finalIncorrect.textContent = String(result.incorrectChars);
    elements.finalCorrectWords.textContent = String(result.correctWordCount);
    elements.finalIncorrectWords.textContent = String(result.incorrectWordCount);
    elements.finalDuration.textContent = result.duration + 's';
    elements.resultDate.textContent = 'Completed on ' + formatTestDate(result.date);

    renderWordSummary(
      elements.correctWordSummary,
      elements.incorrectWordSummary,
      result
    );

    requestAnimationFrame(() => {
      drawWpmChart(elements.wpmChart, result.wpmHistory);
    });
  }

  return {
    formatTestDate,
    renderWordSummary,
    drawWpmChart,
    renderResultsScreen
  };
});
